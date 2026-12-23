(function () {
  var cfg = null, sessions = {};
  var $ = function (id) { return document.getElementById(id); };

  function setStatus(msg, isErr) { var s = $('status'); s.textContent = msg; s.className = isErr ? 'err' : 'muted'; }

  async function loadConfig() {
    if (cfg) return cfg;
    var r = await fetch('models/config.json'); cfg = await r.json();
    if (cfg.model_version === 'baseline') $('baselinenote').style.display = 'block';
    $('modelinfo').textContent = 'Model set loaded: ' + cfg.model_version + '. ' + cfg.description;
    return cfg;
  }
  async function session(name, file) {
    if (sessions[name]) return sessions[name];
    ort.env.wasm.wasmPaths = new URL('vendor/', document.baseURI).href;
    ort.env.wasm.numThreads = 1;
    sessions[name] = await ort.InferenceSession.create(file, { executionProviders: ['wasm'] });
    return sessions[name];
  }

  // ---------- image handling (one or many letters)
  var letters = [];   // {name, gray, w, h}
  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, maxd = 128;
        // Large photos are shrunk with the browser's smoothing first, so the final 32x32 step does not alias.
        if (Math.max(w, h) > maxd) { var k = maxd / Math.max(w, h); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k)); }
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
        x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);          // transparent pixels become white
        x.drawImage(img, 0, 0, w, h);
        var d = x.getImageData(0, 0, w, h).data;
        URL.revokeObjectURL(url);
        resolve({ name: file.name, gray: Core.rgbaToGray(d, w * h), w: w, h: h });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error(file.name + ' could not be read as an image.')); };
      img.src = url;
    });
  }
  function thumb(tensor, size) {
    var c = document.createElement('canvas'); c.width = size; c.height = size;
    var x = c.getContext('2d'), im = x.createImageData(size, size);
    for (var i = 0; i < size * size; i++) { var v = Math.round(tensor[i] * 255); im.data[4*i] = im.data[4*i+1] = im.data[4*i+2] = v; im.data[4*i+3] = 255; }
    x.putImageData(im, 0, 0); return c;
  }
  function clearResults() { $('results').innerHTML = ''; setStatus('', false); }
  async function onImage() {
    clearResults(); $('imgerr').textContent = '';
    letters = []; $('previewbox').style.display = 'none';
    var files = Array.from($('imgfile').files); if (!files.length) return updateRun();
    var bad = [];
    for (var i = 0; i < files.length; i++) {
      try { letters.push(await loadImage(files[i])); } catch (e) { bad.push(e.message); }
    }
    if (bad.length) $('imgerr').textContent = bad.join(' ') + ' Those files will be ignored. Please use PNG or JPG pictures.';
    refreshPreview(); updateRun();
  }
  function refreshPreview() {
    var box = $('thumbs'); box.innerHTML = '';
    if (!letters.length) { $('previewbox').style.display = 'none'; $('polnote').textContent = ''; return; }
    var c = cfg || { cnn: { size: 32 } }, flipped = 0;
    letters.forEach(function (L) {
      var t = Core.prepareImage(L.gray, L.w, L.h, c.cnn.size, $('polarity').value);
      if (t.flipped) flipped++;
      var cv = thumb(t, c.cnn.size); cv.title = L.name; box.appendChild(cv);
    });
    $('previewbox').style.display = 'block';
    $('polnote').textContent = $('polarity').value === 'auto'
      ? (flipped ? flipped + ' of ' + letters.length + ' pictures had a light background and were flipped to white strokes on black.' : 'Dark backgrounds detected, so the pictures were left as they are.')
      : letters.length + ' picture(s) loaded.';
  }

  // ---------- csv handling
  var seqRows = null;
  async function onCsv() {
    clearResults(); seqRows = null; $('csvinfo').textContent = ''; $('csverr').textContent = '';
    var f = $('csvfile').files[0]; if (!f) return updateRun();
    await loadConfig();
    var text = await f.text(), p = Core.parseCsv(text, cfg.lstm.columns);
    if (p.error) { $('csverr').textContent = p.error + ' This file will be ignored.'; }
    else if (cfg.lstm.eng_scaler_mean && Core.engineeredFeatures(p.rows, cfg.lstm).error) {
      $('csverr').textContent = Core.engineeredFeatures(p.rows, cfg.lstm).error + ' This file will be ignored.';
    } else {
      seqRows = p.rows;
      $('csvinfo').textContent = p.rows.length + ' fixations read' + (p.rows.length > cfg.lstm.max_len ? '; only the first ' + cfg.lstm.max_len + ' are used.' : '.');
    }
    updateRun();
  }
  function updateRun() { $('run').disabled = !(letters.length || seqRows); }

  // ---------- run
  function bars(names, vals) {
    return names.map(function (n, i) {
      return '<div class="small">' + n + ' <b>' + (vals[i] * 100).toFixed(1) + '%</b></div><div class="bar"><i style="width:' + (vals[i] * 100).toFixed(1) + '%"></i></div>';
    }).join('');
  }
  function tag(p) { return p >= 0.5 ? '<span class="tag hi">Score above 50%</span>' : '<span class="tag lo">Score below 50%</span>'; }

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  async function run() {
    $('run').disabled = true; $('results').innerHTML = ''; setStatus('Running the models in your browser. The first run loads about 12 MB.', false);
    try {
      await loadConfig();
      var pw = null, pr = null, flagged = 0, perLetter = [], hwHtml = '', rdHtml = '', fzHtml = '';
      if (letters.length) {
        var s = await session('cnn', cfg.cnn.file), sum = 0;
        for (var i = 0; i < letters.length; i++) {
          var L = letters[i];
          var t = Core.prepareImage(L.gray, L.w, L.h, cfg.cnn.size, $('polarity').value);
          var out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, cfg.cnn.size, cfg.cnn.size, 1]) });
          var probs = Array.from(out[s.outputNames[0]].data), w = Core.writingScore(probs);
          var top = probs.indexOf(Math.max.apply(null, probs));
          perLetter.push({ name: L.name, label: cfg.cnn.classes[top], w: w });
          sum += w; if (w >= 0.5) flagged++;
        }
        pw = sum / letters.length;
        var n = letters.length;
        var rows = perLetter.map(function (r) { return '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.label) + '</td><td class="n">' + (r.w * 100).toFixed(1) + '%</td></tr>'; }).join('');
        hwHtml = '<div class="card"><h3>Handwriting (CNN), ' + n + ' letter' + (n > 1 ? 's' : '') + '</h3>' +
          '<div class="row"><span class="score">' + flagged + ' of ' + n + '</span><span class="muted">letters look like a Reversal or Corrected letter (' + (flagged / n * 100).toFixed(0) + '%)</span></div>' +
          '<p class="small">Average writing score: <b>' + (pw * 100).toFixed(1) + '%</b>. The writing score for one letter is the chance of Reversal plus Corrected.</p>' +
          (n < 5 ? '<p class="small err">Only ' + n + ' letter' + (n > 1 ? 's were' : ' was') + ' used. Five or more are needed for a steady summary, and 10 to 20 is better.</p>' : '') +
          '<div class="tablewrap"><table><thead><tr><th>File</th><th>Most likely class</th><th class="n">Writing score</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
      }
      if (seqRows) {
        var s2 = await session('lstm', cfg.lstm.file);
        var q = Core.prepareSequence(seqRows, cfg.lstm);
        var feeds = { seq_input: new ort.Tensor('float32', q.tensor, [1, cfg.lstm.max_len, cfg.lstm.columns.length]) };
        if (cfg.lstm.eng_scaler_mean) {
          var ef = Core.engineeredFeatures(seqRows, cfg.lstm);
          if (ef.error) throw new Error(ef.error);
          feeds.eng_input = new ort.Tensor('float32', ef.tensor, [1, 6]);
        }
        var o2 = await s2.run(feeds);
        pr = o2[s2.outputNames[0]].data[0];
        rdHtml = '<div class="card"><h3>Eye tracking (LSTM)</h3><div class="bar"><i style="width:' + (pr * 100).toFixed(1) + '%"></i></div>' +
          '<div class="row"><span class="score">' + (pr * 100).toFixed(1) + '%</span>' + tag(pr) + '</div><p class="small muted">Reading score from ' + seqRows.length + ' fixations. It is the chance that the recording looks like those of the dyslexic group in ETDD70.</p></div>';
      }
      var fz = null;
      if (pw !== null && pr !== null) {
        fz = Core.fuse(pw, pr, cfg.fusion);
        fzHtml = '<div class="card"><h3>Combined score (fusion layer)</h3><div class="row"><span class="score">' + (fz * 100).toFixed(1) + '%</span>' + tag(fz) + '</div>' +
          '<p class="small muted">The fusion layer was trained on simulated pairing, so treat this number as a demonstration of the design, not as a measured accuracy. It also follows the handwriting score most strongly, because of how the fusion layer was trained.</p></div>';
      }
      // overall wording: a screening flag, never a diagnosis
      var main = fz !== null ? fz : (pw !== null ? pw : pr);
      var which = fz !== null ? 'combined score' : (pw !== null ? 'handwriting score' : 'eye-tracking score');
      var verdict = main >= 0.5
        ? 'The ' + which + ' is above 50%. This child may benefit from a professional assessment.'
        : 'The ' + which + ' is below 50%. This screening raises no flag, but it does not rule out dyslexia.';
      var code = $('childcode').value.trim(), ageN = parseInt($('childage').value, 10), age = isFinite(ageN) ? String(ageN) : '';
      var d = new Date(), ds = d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
      var head = '<div class="card report"><h2>Screening report</h2><div class="meta"><span>Child code: <b>' + (code ? esc(code) : 'not given') + '</b></span><span>Age: <b>' + (age ? esc(age) + ' years' : 'not given') + '</b></span><span>Date: <b>' + ds + '</b></span><span>Model set: <b>' + esc(cfg.model_version) + '</b></span></div>' +
        '<div class="verdict">' + verdict + '</div>' +
        '<p class="small"><b>Validation status:</b> not yet clinically validated. The models were trained on public datasets whose labels are not clinical diagnoses. Their accuracy on real children, and the sensitivity and specificity of this tool, have not been measured.</p></div>';
      var foot = '<div class="notice"><b>Research prototype.</b> These scores are not a diagnosis, and they cannot say whether a child has dyslexia. Only a qualified professional can assess that. If you have concerns about a child\'s reading or writing, speak to a teacher first.</div>' +
        '<p class="noprint row"><button class="btn ghost" id="printbtn" type="button">Print or save as PDF</button></p>';
      var extra = (pw !== null && pr === null) ? '<p class="small muted noprint">Add an eye-tracking file as well to see the combined score.</p>' : ((pw === null && pr !== null) ? '<p class="small muted noprint">Add handwriting letters as well to see the combined score.</p>' : '');
      $('results').innerHTML = head + hwHtml + rdHtml + fzHtml + extra + foot;
      $('printbtn').addEventListener('click', function () { window.print(); });
      setStatus('', false);
    } catch (e) { setStatus('Something went wrong: ' + e.message, true); }
    updateRun();
  }

  window.addEventListener('DOMContentLoaded', function () {
    $('imgfile').addEventListener('change', onImage);
    $('csvfile').addEventListener('change', onCsv);
    $('polarity').addEventListener('change', function () { clearResults(); refreshPreview(); });
    $('childcode').addEventListener('input', clearResults); $('childage').addEventListener('input', clearResults);
    $('run').addEventListener('click', run);
    loadConfig().catch(function () {});
    updateRun();
  });
})();
