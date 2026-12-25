/* Core preprocessing and scoring logic. Runs in the browser and in Node (for tests). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  // Grayscale with the same weights OpenCV uses.
  function rgbaToGray(data, n) {
    const g = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      g[i] = 0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2];
    }
    return g;
  }

  // Bilinear resize that follows OpenCV's INTER_LINEAR (half-pixel centres, edge clamp, no antialiasing),
  // because the training pipeline used cv2.resize.
  function resizeBilinear(src, sw, sh, dw, dh) {
    const out = new Float32Array(dw * dh);
    const sx = sw / dw, sy = sh / dh;
    for (let y = 0; y < dh; y++) {
      let fy = (y + 0.5) * sy - 0.5;
      let y0 = Math.floor(fy); const wy = fy - y0;
      let y1 = y0 + 1; y0 = Math.max(0, Math.min(sh - 1, y0)); y1 = Math.max(0, Math.min(sh - 1, y1));
      for (let x = 0; x < dw; x++) {
        let fx = (x + 0.5) * sx - 0.5;
        let x0 = Math.floor(fx); const wx = fx - x0;
        let x1 = x0 + 1; x0 = Math.max(0, Math.min(sw - 1, x0)); x1 = Math.max(0, Math.min(sw - 1, x1));
        const top = src[y0 * sw + x0] * (1 - wx) + src[y0 * sw + x1] * wx;
        const bot = src[y1 * sw + x0] * (1 - wx) + src[y1 * sw + x1] * wx;
        out[y * dw + x] = top * (1 - wy) + bot * wy;
      }
    }
    return out;
  }

  // True when the background is light. The training images are mostly white strokes on a black
  // background, so a light-background picture is flipped to match. The border ring decides.
  function hasLightBackground(r, size) {
    let sum = 0, n = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (y < 2 || y >= size - 2 || x < 2 || x >= size - 2) { sum += r[y * size + x]; n++; }
    }
    return sum / n / 255 > 0.5;
  }

  // Gray image (0..255) -> CNN input of size*size values in [0, 1].
  // mode: 'auto' (flip light backgrounds), 'asis' (no change), 'invert' (always flip).
  function prepareImage(gray, sw, sh, size, mode) {
    if (mode === true) mode = 'invert'; else if (!mode) mode = 'asis';
    const r = resizeBilinear(gray, sw, sh, size, size);
    const flip = mode === 'invert' || (mode === 'auto' && hasLightBackground(r, size));
    const out = new Float32Array(size * size);
    for (let i = 0; i < out.length; i++) {
      let v = r[i] / 255;
      if (flip) v = 1 - v;
      out[i] = Math.min(1, Math.max(0, v));
    }
    out.flipped = flip;
    return out;
  }


  // Quick checks on a picture before it is scored. gray is 0..255 at up to 128 pixels on the long side;
  // origW and origH are the size of the file as uploaded. Returns plain-language problems, never blocks.
  // Thresholds were set on the project's sample letters, which score 17 or more on sharpness and 187 or more on contrast.
  function imageQuality(gray, w, h, origW, origH) {
    const n = w * h, issues = [];
    if (Math.min(origW, origH) < 32) issues.push('is only ' + origW + ' by ' + origH + ' pixels. The model uses 32 by 32, so a smaller picture is stretched and may score unreliably.');
    const sorted = Float32Array.from(gray).sort();
    const p5 = sorted[Math.floor(0.05 * (n - 1))], p95 = sorted[Math.floor(0.95 * (n - 1))], med = sorted[Math.floor(0.5 * (n - 1))];
    const range = p95 - p5;
    let ink = 0;
    if (range > 20) { const t = 0.35 * range; for (let i = 0; i < n; i++) if (Math.abs(gray[i] - med) > t) ink++; ink /= n; }
    if (range <= 20 || ink < 0.01) return { issues: ['looks almost blank. Check that the letter is in the picture.'], contrast: range, ink: ink, sharp: 0 };
    let sharp = 0;
    if (w >= 3 && h >= 3) {
      let sum = 0, sum2 = 0, m = 0;
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x, l = gray[i - 1] + gray[i + 1] + gray[i - w] + gray[i + w] - 4 * gray[i];
        sum += l; sum2 += l * l; m++;
      }
      const v = sum2 / m - (sum / m) * (sum / m);
      sharp = v / (range * range) * 1000;
    }
    if (range < 60) issues.push('has low contrast. Write darker, or retake the photo in better light.');
    if (ink > 0.6) issues.push('is mostly covered by ink or shadow. Crop closer to the letter, on a plain background.');
    if (sharp < 5 && origW * origH >= 64 * 64) issues.push('looks blurry. Hold the camera steady and retake the photo.');
    return { issues: issues, contrast: range, ink: ink, sharp: sharp };
  }

  // Parse a CSV text and keep the named columns. Returns {rows, error}.
  function parseCsv(text, columns) {
    const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim().length);
    if (lines.length < 2) return { error: 'The file has no data rows.' };
    const head = lines[0].split(',').map(s => s.trim().replace(/^"|"$/g, ''));
    const idx = columns.map(c => head.indexOf(c));
    const missing = columns.filter((c, i) => idx[i] < 0);
    if (missing.length) return { error: 'Missing column(s): ' + missing.join(', ') + '. Expected: ' + columns.join(', ') + '.' };
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const p = lines[i].split(',');
      const r = idx.map(j => parseFloat(p[j]));
      if (r.some(v => !isFinite(v))) return { error: 'Row ' + (i + 1) + ' has a missing or non-numeric value.' };
      rows.push(r);
    }
    return { rows };
  }

  // Scale only the real timesteps, then pad with zeros after the end (same as training).
  function prepareSequence(rows, cfg) {
    const L = cfg.max_len, F = cfg.columns.length;
    const out = new Float32Array(L * F);
    const n = Math.min(rows.length, L);
    for (let t = 0; t < n; t++) {
      for (let f = 0; f < F; f++) out[t * F + f] = (rows[t][f] - cfg.scaler_mean[f]) / cfg.scaler_scale[f];
    }
    return { tensor: out, used: n, truncated: rows.length > L };
  }

  // Six summary numbers computed from the whole fixation recording, then scaled. The definitions were
  // recovered from the ETDD70 files and reproduce the saved scaler's mean and spread to six digits.
  // rows: [duration_ms, fix_x, fix_y, ...] in time order. Returns {raw, tensor} or {error}.
  function engineeredFeatures(rows, cfg) {
    const N = rows.length;
    if (N < 2) return { error: 'At least 2 fixations are needed.' };
    let regress = 0, sumDur = 0, sumAmp = 0, sumVel = 0;
    for (let i = 0; i < N; i++) {
      if (!(rows[i][0] > 0)) return { error: 'Row ' + (i + 2) + ' has a fixation duration of zero or less.' };
      sumDur += rows[i][0];
    }
    for (let i = 0; i < N - 1; i++) {
      const dx = rows[i + 1][1] - rows[i][1], dy = rows[i + 1][2] - rows[i][2];
      if (dx < 0) regress++;
      const amp = Math.sqrt(dx * dx + dy * dy);
      sumAmp += amp;
      sumVel += amp / rows[i][0];
    }
    const meanDur = sumDur / N;
    let ss = 0;
    for (let i = 0; i < N; i++) ss += (rows[i][0] - meanDur) * (rows[i][0] - meanDur);
    const raw = [regress, regress / N, meanDur, Math.sqrt(ss / (N - 1)), sumAmp / N, sumVel / N];
    const tensor = new Float32Array(6);
    for (let k = 0; k < 6; k++) tensor[k] = (raw[k] - cfg.eng_scaler_mean[k]) / cfg.eng_scaler_scale[k];
    return { raw: raw, tensor: tensor };
  }

  const sigmoid = z => 1 / (1 + Math.exp(-z));
  const writingScore = p => p[1] + p[2];                       // P(Reversal) + P(Corrected)
  const fuse = (pw, pr, f) => sigmoid(f.coef[0] * pw + f.coef[1] * pr + f.intercept);

  return { rgbaToGray, resizeBilinear, hasLightBackground, imageQuality, prepareImage, parseCsv, prepareSequence, engineeredFeatures, sigmoid, writingScore, fuse };
});
