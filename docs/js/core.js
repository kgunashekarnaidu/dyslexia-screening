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

  // Decides whether a picture looks like one handwritten letter. The CNN has only three classes, so it gives a
  // confident score to any picture, a face included. This check runs first and rejects pictures that are not
  // a single letter on a plain background. gray is 0..255 at up to 128 pixels on the long side.
  // Returns {ok:true} or {ok:false, why:'blank'|'many'|'frame'|'tones'}. Thresholds were set on the 45 project
  // letters (all pass) and on 30 photos and textures (all rejected), see tests/test_letter_gate.py.
  function letterCheck(gray, w, h) {
    const n = w * h;
    const sorted = Float32Array.from(gray).sort();
    const p5 = sorted[Math.floor(0.05 * (n - 1))], p95 = sorted[Math.floor(0.95 * (n - 1))];
    const range = p95 - p5;
    if (range <= 20) return { ok: false, why: 'blank' };
    const z = new Float32Array(n), hist = new Float64Array(256);
    for (let i = 0; i < n; i++) {
      const v = Math.min(1, Math.max(0, (gray[i] - p5) / range));
      z[i] = v; hist[Math.min(255, Math.round(v * 255))]++;
    }
    // Otsu threshold
    let sumAll = 0; for (let t = 0; t < 256; t++) sumAll += t * hist[t];
    let wB = 0, sumB = 0, best = -1, thr = 127;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue; const wF = n - wB; if (!wF) break;
      sumB += t * hist[t];
      const mB = sumB / wB, mF = (sumAll - sumB) / wF, bv = wB * wF * (mB - mF) * (mB - mF);
      if (bv > best) { best = bv; thr = t; }
    }
    let mid = 0; for (let t = 64; t < 192; t++) mid += hist[t]; mid /= n;
    let fg = new Uint8Array(n), cnt = 0;
    for (let i = 0; i < n; i++) if (Math.round(z[i] * 255) > thr) { fg[i] = 1; cnt++; }
    if (cnt > n / 2) { for (let i = 0; i < n; i++) fg[i] ^= 1; cnt = n - cnt; }
    if (cnt / n < 0.01) return { ok: false, why: 'blank' };
    // connected shapes (8 neighbours) and the box around the ink
    const seen = new Uint8Array(n); let ncomp = 0, ncomp3 = 0, big = 0, x0 = w, x1 = -1, y0 = h, y1 = -1; const stack = [];
    for (let s0 = 0; s0 < n; s0++) {
      if (!fg[s0] || seen[s0]) continue;
      ncomp++; let area = 0; stack.push(s0); seen[s0] = 1;
      while (stack.length) {
        const i = stack.pop(); area++;
        const x = i % w, y = (i / w) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx; if (fg[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
        }
      }
      if (area / n >= 0.003) ncomp3++;
      if (area / n >= 0.01) big++;
    }
    const bb = ((x1 - x0 + 1) * (y1 - y0 + 1)) / n;
    let edge = 0;
    const zb = new Float32Array(n);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      zb[i] = (z[i - w - 1] + z[i - w] + z[i - w + 1] + z[i - 1] + z[i] + z[i + 1] + z[i + w - 1] + z[i + w] + z[i + w + 1]) / 9;
    }
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      const gx = (zb[i - w + 1] + 2 * zb[i + 1] + zb[i + w + 1]) - (zb[i - w - 1] + 2 * zb[i - 1] + zb[i + w - 1]);
      const gy = (zb[i + w - 1] + 2 * zb[i + w] + zb[i + w + 1]) - (zb[i - w - 1] + 2 * zb[i - w] + zb[i - w + 1]);
      if (Math.sqrt(gx * gx + gy * gy) > 0.5) edge++;
    }
    edge /= n;
    if (mid > 0.2 || ncomp3 > 8 || (edge > 0.3 && Math.max(w, h) >= 64)) return { ok: false, why: 'tones' };
    if (big >= 4) return { ok: false, why: 'many' };
    if (bb > 0.85) return { ok: false, why: 'frame' };
    return { ok: true };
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

  // Sanity checks on a fixation recording before it is scored. The LSTM will give a score to any table of
  // numbers, so this rejects files that cannot be a recording of someone reading a passage, and warns about files
  // that differ from the ETDD70 recordings it was trained on (136 to 497 fixations, median fixation 200 to 560 ms,
  // x spread of at least 1370 px, summary z-scores never above 2.8 across all 70 children).
  // rows: [duration_ms, fix_x, fix_y, ...]. Returns {reject:[{k,n}], warn:[{k,n}]}.
  function eyeCheck(rows, cfg) {
    const N = rows.length, reject = [], warn = [];
    const dur = rows.map(r => r[0]).sort((a, b) => a - b), med = dur[Math.floor((N - 1) / 2)];
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (const r of rows) { if (r[1] < xmin) xmin = r[1]; if (r[1] > xmax) xmax = r[1]; if (r[2] < ymin) ymin = r[2]; if (r[2] > ymax) ymax = r[2]; }
    if (N < 20) reject.push({ k: 'few', n: N }); else if (N < 100) warn.push({ k: 'fewwarn', n: N });
    if (med < 40 || med > 2000) reject.push({ k: 'dur', n: Math.round(med) });
    if (xmax - xmin < 20 && ymax - ymin < 20) reject.push({ k: 'spot' });
    else if (xmax <= 5 && ymax <= 5) reject.push({ k: 'unit' });
    else if (xmax - xmin < 800) warn.push({ k: 'narrow' });
    if (!reject.length && cfg && cfg.eng_scaler_mean) {
      const ef = engineeredFeatures(rows, cfg);
      if (!ef.error) {
        let zmax = 0; for (let i = 0; i < ef.tensor.length; i++) zmax = Math.max(zmax, Math.abs(ef.tensor[i]));
        if (zmax > 8) reject.push({ k: 'far' }); else if (zmax > 4) warn.push({ k: 'unusual' });
      }
    }
    return { reject: reject, warn: warn };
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

  return { rgbaToGray, resizeBilinear, hasLightBackground, imageQuality, letterCheck, prepareImage, parseCsv, prepareSequence, engineeredFeatures, eyeCheck, sigmoid, writingScore, fuse };
});
