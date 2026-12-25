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
        var gray = Core.rgbaToGray(d, w * h);
        resolve({ name: file.name, gray: gray, w: w, h: h, issues: Core.imageQuality(gray, w, h, img.naturalWidth, img.naturalHeight).issues });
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
    if (bad.length) {
      var ie = $('imgerr'); ie.textContent = '';
      bad.forEach(function (m, i) { var sp = document.createElement('span'); sp.textContent = (i ? ' ' : '') + m; ie.appendChild(sp); });
      ie.appendChild(document.createTextNode(' Those files will be ignored. Please use PNG or JPG pictures.'));
    }
    refreshPreview(); updateRun();
  }
  function refreshPreview() {
    var box = $('thumbs'); box.innerHTML = '';
    if (!letters.length) { $('previewbox').style.display = 'none'; $('polnote').textContent = ''; $('qualnote').innerHTML = ''; return; }
    var c = cfg || { cnn: { size: 32 } }, flipped = 0;
    letters.forEach(function (L) {
      var t = Core.prepareImage(L.gray, L.w, L.h, c.cnn.size, $('polarity').value);
      if (t.flipped) flipped++;
      var cv = thumb(t, c.cnn.size); cv.title = L.name; box.appendChild(cv);
    });
    var warn = [];
    letters.forEach(function (L) { (L.issues || []).forEach(function (m) { warn.push(L.name + ' ' + m); }); });
    $('qualnote').innerHTML = warn.length
      ? '<b>Picture check.</b> ' + warn.length + ' warning' + (warn.length > 1 ? 's' : '') + '. You can still run the models, but scores from poor pictures are less reliable.<ul>' + warn.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>'
      : '<span class="muted">Picture check: no problems found.</span>';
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
    function csvErr(m) { var e = $('csverr'); e.textContent = ''; var sp = document.createElement('span'); sp.textContent = m; e.appendChild(sp); e.appendChild(document.createTextNode(' This file will be ignored.')); }
    if (p.error) { csvErr(p.error); }
    else if (cfg.lstm.eng_scaler_mean && Core.engineeredFeatures(p.rows, cfg.lstm).error) {
      csvErr(Core.engineeredFeatures(p.rows, cfg.lstm).error);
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

  var lastRec = null, saved = false, liveTensors = [];

  async function run() {
    $('run').disabled = true; $('results').innerHTML = ''; setStatus('Running the models in your browser. The first run loads about 12 MB.', false);
    try {
      await loadConfig();
      var pw = null, pr = null, flagged = 0, perLetter = []; liveTensors = [];
      if (letters.length) {
        var s = await session('cnn', cfg.cnn.file), sum = 0;
        for (var i = 0; i < letters.length; i++) {
          var L = letters[i];
          var t = Core.prepareImage(L.gray, L.w, L.h, cfg.cnn.size, $('polarity').value);
          var out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, cfg.cnn.size, cfg.cnn.size, 1]) });
          var probs = Array.from(out[s.outputNames[0]].data), w = Core.writingScore(probs);
          var top = probs.indexOf(Math.max.apply(null, probs));
          perLetter.push({ file: L.name, label: cfg.cnn.classes[top], w: w }); liveTensors.push({ t: t, top: top, name: L.name, label: cfg.cnn.classes[top] });
          sum += w; if (w >= 0.5) flagged++;
        }
        pw = sum / letters.length;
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
      }
      var fz = (pw !== null && pr !== null) ? Core.fuse(pw, pr, cfg.fusion) : null;
      var sm = Report.summarise(pw, pr, fz), ageN = parseInt($('childage').value, 10);
      lastRec = {
        code: $('childcode').value.trim(), age: isFinite(ageN) ? ageN : null, notes: $('childnote').value.trim(),
        createdAt: Date.now(), model_version: cfg.model_version, pw: pw, pr: pr, fz: fz,
        nLetters: letters.length, flagged: flagged, nFixations: seqRows ? seqRows.length : null,
        perLetter: perLetter, which: sm.which, verdict: sm.verdict
      };
      saved = false;
      showResult();
      setStatus('', false);
    } catch (e) { setStatus('Something went wrong: ' + e.message, true); }
    updateRun();
  }

  function showResult() {
    var r = lastRec;
    var extra = (r.pw !== null && r.pr === null) ? '<p class="small muted noprint">Add an eye-tracking file as well to see the combined score.</p>' : ((r.pw === null && r.pr !== null) ? '<p class="small muted noprint">Add handwriting letters as well to see the combined score.</p>' : '');
    var buttons = '<p class="noprint row"><button class="btn" id="pdfbtn" type="button">Download PDF</button> <button class="btn ghost" id="printbtn" type="button">Print</button> <span id="pdfmsg" class="small err"></span></p>';
    var savebox = '<div class="card noprint" id="savepanel"><h3>Save to history</h3>' +
      '<p class="small muted">Saves the code, age, note and scores so you can open the report again later. The pictures and the eye-tracking file are not saved.</p>' +
      '<div id="savedauth"></div>' +
      '<label class="check"><input type="checkbox" id="saveok"> <span>I have permission to keep these results, and the code and note contain no names.</span></label>' +
      '<p class="row"><button class="btn" id="savebtn" type="button" disabled>Save to history</button> <a class="btn ghost" href="history.html">Open history</a> <span id="savemsg" class="small" role="status"></span></p><div id="dupbox" class="dupbox small" role="alert"></div></div>';
    $('results').innerHTML = Report.html(r, { eyeExtra: seqRows && window.Scanpath ? Scanpath.html() : '' }) + extra + (liveTensors.length && window.Heatmap ? Heatmap.html(liveTensors.length) : '') + buttons + savebox;
    if (seqRows && window.Scanpath && $('scanpath')) Scanpath.draw($('scanpath'), seqRows);
    if (liveTensors.length && window.Heatmap && $('heatgrid')) makeHeat(lastRec);
    $('printbtn').addEventListener('click', function () { window.print(); });
    $('pdfbtn').addEventListener('click', function () {
      try { Report.downloadPdf(lastRec); $('pdfmsg').textContent = ''; } catch (e) { $('pdfmsg').textContent = e.message; }
    });
    $('saveok').addEventListener('change', updateSave);
    $('savebtn').addEventListener('click', onSave);
    Store.mountAuth($('savedauth'), updateSave);
    updateSave();
  }
  async function makeHeat(rec) {
    var mine = liveTensors.slice(), st = $('heatstatus'), grid = $('heatgrid');
    try {
      var s = await session('cnn', cfg.cnn.file), flat = 0;
      for (var i = 0; i < mine.length; i++) {
        if (rec !== lastRec) return;
        var res = await Heatmap.compute(s, mine[i].t, cfg.cnn.size, mine[i].top);
        var fig = document.createElement('figure'), cv = document.createElement('canvas');
        cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Letter ' + (i + 1) + ' and its heat map');
        var cap = document.createElement('figcaption'); cap.className = 'small';
        cap.textContent = 'Letter ' + (i + 1) + ': ' + mine[i].label + (res.flat ? '. No single area stood out.' : '');
        if (res.flat) flat++;
        fig.appendChild(cv); fig.appendChild(cap); grid.appendChild(fig);
        Heatmap.draw(cv, mine[i].t, res, cfg.cnn.size);
        await new Promise(function (r) { setTimeout(r, 0); });
      }
      st.textContent = 'Left: the letter as the model saw it. Right: warmer colour means that part mattered more to the answer shown under the picture.';
    } catch (e) { if (st) st.textContent = 'The map could not be made: ' + e.message; }
  }
  function updateSave() {
    var b = $('savebtn'); if (!b) return;
    b.disabled = saved || !$('saveok').checked || !Store.canSave();
    if (!Store.canSave() && Store.mode() === 'offline') $('savemsg').textContent = 'You are offline, so this cannot be saved. You can still print or download the report.';
    else if (!Store.canSave() && Store.mode() === 'cloud') $('savemsg').textContent = 'Log in or create an account to save.';
    else if (!saved && /^(Log in or create|You are offline)/.test($('savemsg').textContent) && Store.canSave()) $('savemsg').textContent = '';
  }
  async function doSave() {
    var m = $('savemsg'); m.className = 'small muted'; m.textContent = 'Saving...'; $('savebtn').disabled = true; $('dupbox').innerHTML = '';
    try {
      await Store.save(lastRec); saved = true;
      m.className = 'small'; m.textContent = 'Saved. You can find it on the History page.';
    } catch (e) { m.className = 'small err'; m.textContent = e.message; $('savebtn').disabled = false; }
  }
  // A code that is already in history may be the same child seen again (a follow-up) or a clash with another child.
  // The user has to say which before anything is saved, so two children never end up under one code by accident.
  async function onSave() {
    var m = $('savemsg'), code = (lastRec.code || '').trim().toLowerCase();
    if (code) {
      m.className = 'small muted'; m.textContent = 'Checking the code...'; $('savebtn').disabled = true;
      try {
        var same = (await Store.list()).filter(function (r) { return String(r.code || '').trim().toLowerCase() === code; });
        if (same.length) {
          var last = same.reduce(function (a, b) { return a.createdAt > b.createdAt ? a : b; });
          m.textContent = '';
          $('dupbox').innerHTML = '<p><b>The code ' + esc(lastRec.code) + ' is already in your history</b> (' + same.length + ' saved, the latest on ' + esc(new Date(last.createdAt).toISOString().slice(0, 10)) + '). Is this a follow-up screening of the same child?</p>' +
            '<p class="row"><button class="btn" id="dupyes" type="button">Yes, same child. Save as a follow-up</button> <button class="btn ghost" id="dupno" type="button">No, I will use a different code</button></p>';
          $('dupyes').addEventListener('click', doSave);
          $('dupno').addEventListener('click', function () {
            $('dupbox').innerHTML = ''; m.className = 'small'; m.textContent = 'Not saved. Type a new code in the "Child code" box at the top, press Run again, then save.';
            $('childcode').focus(); $('savebtn').disabled = false;
          });
          return;
        }
      } catch (e) { m.className = 'small err'; m.textContent = e.message; $('savebtn').disabled = false; return; }
    }
    await doSave();
  }

  window.addEventListener('DOMContentLoaded', function () {
    $('imgfile').addEventListener('change', onImage);
    $('csvfile').addEventListener('change', onCsv);
    $('polarity').addEventListener('change', function () { clearResults(); refreshPreview(); });
    $('childcode').addEventListener('input', clearResults); $('childage').addEventListener('input', clearResults); $('childnote').addEventListener('input', clearResults);
    $('run').addEventListener('click', run);
    loadConfig().catch(function () {});
    updateRun();
  });
})();
