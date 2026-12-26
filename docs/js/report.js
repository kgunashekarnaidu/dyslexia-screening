/* Builds the screening report from a plain record, as an HTML block and as a PDF.
   The same record is used for a live result and for a saved one, so both look alike.

   Record fields:
     code, age (number or null), notes, createdAt (ms), model_version,
     pw, pr, fz            writing, reading and combined scores (0 to 1, or null)
     nLetters, flagged     handwriting letters used, and how many scored 50% or more
     nFixations            fixations read from the eye-tracking file
     perLetter             [{label, w, file?}]  (file is only present on a live result)
     which, verdict        wording for the headline result
*/
(function (root) {
  'use strict';

  var NOTICE = 'Research prototype. These scores are not a diagnosis, and they cannot say whether a child has dyslexia. Only a qualified professional can assess that. If you have concerns about a child\'s reading or writing, speak to a teacher first.';
  function ageNote(rec) {
    var a = rec && rec.age;
    return (isFinite(a) && a !== null && (a > 13 || a < 5)) ? 'The models were trained on data from young school-age children. A score for a child aged ' + a + ' is less reliable.' : '';
  }
  var VALIDATION = 'Validation status: not yet clinically validated. The models were trained on public datasets whose labels are not clinical diagnoses. Their accuracy on real children, and the sensitivity and specificity of this tool, have not been measured.';
  var FUSION_NOTE = 'The fusion layer was trained on simulated pairing, so treat this number as a demonstration of the design, not as a measured accuracy. It also follows the handwriting score most strongly, because of how the fusion layer was trained.';

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pc(x) { return (x * 100).toFixed(1) + '%'; }
  // Scores from 40% to 60% are treated as uncertain. This band is a precaution chosen by the team, not a clinically derived range.
  var LOW = 0.4, HIGH = 0.6;
  function tag(p) {
    if (p >= LOW && p < HIGH) return '<span class="tag mid">Close to 50%</span>';
    return p >= 0.5 ? '<span class="tag hi">Score above 50%</span>' : '<span class="tag lo">Score below 50%</span>';
  }
  // The PDF stays in English (its built-in fonts cannot draw Telugu or Hindi), so it asks for the English date.
  function dateStr(ms, forPdf) { return new Date(ms).toLocaleDateString(forPdf || !root.I18N ? undefined : root.I18N.locale(), { day: 'numeric', month: 'long', year: 'numeric' }); }

  // Headline wording, kept in one place so the screen, the print view and the PDF agree.
  function summarise(pw, pr, fz) {
    var main = fz !== null ? fz : (pw !== null ? pw : pr);
    var which = fz !== null ? 'combined score' : (pw !== null ? 'handwriting score' : 'eye-tracking score');
    var verdict = (main >= LOW && main < HIGH)
      ? 'The ' + which + ' is close to the 50% line (between 40% and 60%), so the result is uncertain. It is neither a clear flag nor a clear all-clear. Repeat the screening with more letters or a new recording, and speak to a teacher if you are concerned.'
      : main >= 0.5
      ? 'The ' + which + ' is above 50%. This child may benefit from a professional assessment.'
      : 'The ' + which + ' is below 50%. This screening raises no flag, but it does not rule out dyslexia.';
    return { which: which, verdict: verdict };
  }

  function letterName(r, i) { return 'Letter ' + (i + 1) + (r.file ? ' (' + r.file + ')' : ''); }

  function html(rec, opts) {
    opts = opts || {};
    var out = '', n = rec.nLetters || 0, sm = summarise(rec.pw, rec.pr, rec.fz);
    out += '<div class="card report"><h2>Screening report</h2><div class="meta">' +
      '<span>Child code: <b>' + (rec.code ? esc(rec.code) : 'not given') + '</b></span>' +
      '<span>Age: <b>' + (rec.age ? esc(rec.age) + ' years' : 'not given') + '</b></span>' +
      '<span>Date: <b>' + dateStr(rec.createdAt) + '</b></span>' +
      '<span>Model set: <b>' + esc(rec.model_version) + '</b></span></div>' +
      (rec.notes ? '<p class="small"><b>Note:</b> ' + esc(rec.notes) + '</p>' : '') +
      '<div class="verdict">' + esc(sm.verdict) + '</div>' +
      '<p class="small"><b>Validation status:</b> ' + esc(VALIDATION.replace('Validation status: ', '')) + '</p>' +
      (ageNote(rec) ? '<p class="small err">' + esc(ageNote(rec)) + '</p>' : '') + '</div>';
    if (rec.pw !== null && n) {
      var rows = (rec.perLetter || []).map(function (r, i) {
        return '<tr><td>' + esc(letterName(r, i)) + '</td><td>' + esc(r.label) + '</td><td class="n">' + pc(r.w) + '</td></tr>';
      }).join('');
      out += '<div class="card"><h3>Handwriting (CNN), ' + n + ' letter' + (n > 1 ? 's' : '') + '</h3>' +
        '<div class="row"><span class="score">' + rec.flagged + ' of ' + n + '</span><span class="muted">letters look like a Reversal or Corrected letter (' + (rec.flagged / n * 100).toFixed(0) + '%)</span></div>' +
        '<p class="small">Average writing score: <b>' + pc(rec.pw) + '</b>. The writing score for one letter is the chance of Reversal plus Corrected.</p>' +
        (n < 5 ? '<p class="small err">Only ' + n + ' letter' + (n > 1 ? 's were' : ' was') + ' used. Five or more are needed for a steady summary, and 10 to 20 is better.</p>' : '') +
        '<div class="tablewrap"><table><thead><tr><th>Letter</th><th>Most likely class</th><th class="n">Writing score</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
    }
    if (rec.pr !== null) {
      out += '<div class="card"><h3>Eye tracking (LSTM)</h3><div class="bar"><i style="width:' + (rec.pr * 100).toFixed(1) + '%"></i></div>' +
        '<div class="row"><span class="score">' + pc(rec.pr) + '</span>' + tag(rec.pr) + '</div><p class="small muted">Reading score from ' + rec.nFixations + ' fixations. It is the chance that the recording looks like those of the dyslexic group in ETDD70.</p>' + (opts.eyeExtra || '') + '</div>';
    }
    if (rec.fz !== null) {
      out += '<div class="card"><h3>Combined score (fusion layer)</h3><div class="row"><span class="score">' + pc(rec.fz) + '</span>' + tag(rec.fz) + '</div>' +
        '<p class="small muted">' + esc(FUSION_NOTE) + '</p></div>';
    }
    out += '<div class="notice"><b>Research prototype.</b> ' + esc(NOTICE.replace('Research prototype. ', '')) + '</div>';
    return out;
  }

  // ---------- PDF (jsPDF is loaded from vendor/jspdf.umd.min.js)
  function latin(t) { return String(t).replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?'); }

  function buildPdf(rec) {
    var J = (root.jspdf && root.jspdf.jsPDF) || (typeof require === 'function' ? require('jspdf').jsPDF : null);
    if (!J) throw new Error('The PDF library did not load. Use Print instead.');
    var doc = new J({ unit: 'mm', format: 'a4' });
    var W = 210, H = 297, M = 18, CW = W - 2 * M, y = M;
    var NAVY = [27, 42, 86], GREY = [90, 90, 90];

    function need(h) { if (y + h > H - 20) { doc.addPage(); y = M; } }
    function text(t, size, bold, color, x) {
      doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor.apply(doc, color || [0, 0, 0]);
      var lines = doc.splitTextToSize(latin(t), CW - ((x || M) - M));
      var lh = size * 0.45;
      lines.forEach(function (l) { need(lh); doc.text(l, x || M, y); y += lh; });
      return lines.length;
    }
    function gap(h) { y += h; }

    // title bar
    doc.setFillColor.apply(doc, NAVY); doc.rect(0, 0, W, 14, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(255, 255, 255);
    doc.text('Dyslexia Risk Screening: report', M, 9);
    y = 26;
    text('Screening report', 20, true, NAVY); gap(3);

    text('Child code: ' + (rec.code || 'not given') + '     Age: ' + (rec.age ? rec.age + ' years' : 'not given'), 11, true); gap(1.5);
    text('Date: ' + dateStr(rec.createdAt, true) + '     Model set: ' + rec.model_version, 11, false, GREY); gap(2);
    if (rec.notes) { text('Note: ' + rec.notes, 10.5, false); gap(2); }

    // verdict box
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
    var vlines = doc.splitTextToSize(latin(summarise(rec.pw, rec.pr, rec.fz).verdict), CW - 14);
    var bh = vlines.length * 5.6 + 8;
    need(bh + 4);
    doc.setFillColor.apply(doc, NAVY); doc.rect(M, y, CW, bh, 'F');
    doc.setFillColor(244, 214, 76); doc.rect(M, y, 2.5, bh, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(255, 255, 255);
    vlines.forEach(function (l, i) { doc.text(l, M + 7, y + 7 + i * 5.6); });
    y += bh + 10;

    // scores table
    text('Scores', 13, true, NAVY); gap(1.5);
    var rows = [];
    if (rec.pw !== null) rows.push(['Handwriting (CNN)', 'Average writing score over ' + rec.nLetters + ' letter' + (rec.nLetters > 1 ? 's' : ''), pc(rec.pw)]);
    if (rec.pr !== null) rows.push(['Eye tracking (LSTM)', 'Reading score from ' + rec.nFixations + ' fixations', pc(rec.pr)]);
    if (rec.fz !== null) rows.push(['Combined (fusion)', 'Demonstration of the design only', pc(rec.fz)]);
    function table(head, body, widths, rightCol) {
      var rh = 7;
      need(rh * 2);
      doc.setFillColor.apply(doc, NAVY); doc.rect(M, y, CW, rh, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(255, 255, 255);
      var x = M; head.forEach(function (h, i) { doc.text(latin(h), i === rightCol ? x + widths[i] - 2 : x + 2, y + 4.8, i === rightCol ? { align: 'right' } : undefined); x += widths[i]; });
      y += rh;
      body.forEach(function (r, ri) {
        need(rh);
        if (ri % 2) { doc.setFillColor(238, 242, 250); doc.rect(M, y, CW, rh, 'F'); }
        doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(0, 0, 0);
        var xx = M; r.forEach(function (c, i) { var t = latin(c); doc.text(t, i === rightCol ? xx + widths[i] - 2 : xx + 2, y + 4.8, i === rightCol ? { align: 'right' } : undefined); xx += widths[i]; });
        y += rh;
      });
      doc.setDrawColor(200, 200, 200); doc.line(M, y, M + CW, y);
    }
    table(['Part', 'What it is', 'Score'], rows, [48, 96, CW - 144], 2);
    gap(7);
    if (rec.pw !== null) {
      text(rec.flagged + ' of ' + rec.nLetters + ' letters look like a Reversal or Corrected letter (' + (rec.flagged / rec.nLetters * 100).toFixed(0) + '%).', 10.5);
      if (rec.nLetters < 5) { gap(1); text('Only ' + rec.nLetters + ' letter' + (rec.nLetters > 1 ? 's were' : ' was') + ' used. Five or more are needed for a steady summary, and 10 to 20 is better.', 10, true, [163, 32, 15]); }
      gap(5);
      text('Handwriting by letter', 13, true, NAVY); gap(1.5);
      table(['Letter', 'Most likely class', 'Writing score'],
        (rec.perLetter || []).map(function (r, i) { return ['Letter ' + (i + 1), r.label, pc(r.w)]; }), [40, 90, CW - 130], 2);
      gap(5);
    }
    if (rec.fz !== null) { text(FUSION_NOTE, 9.5, false, GREY); gap(5); }

    text('Validation status', 11, true, NAVY); gap(1);
    text('Not yet clinically validated. ' + VALIDATION.replace('Validation status: not yet clinically validated. ', ''), 10); gap(2);
    if (ageNote(rec)) { text(ageNote(rec), 10, true, [163, 32, 15]); gap(2); }
    gap(2);
    // notice box
    var nl = doc.splitTextToSize(latin(NOTICE), CW - 8), nh = nl.length * 4.6 + 7;
    need(nh + 2);
    doc.setDrawColor.apply(doc, NAVY); doc.setLineWidth(0.5); doc.rect(M, y, CW, nh);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(0, 0, 0);
    nl.forEach(function (l, i) { doc.text(l, M + 4, y + 6 + i * 4.6); });
    y += nh;

    // footer on every page
    var pages = doc.getNumberOfPages();
    for (var p = 1; p <= pages; p++) {
      doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, GREY);
      doc.text('Dyslexia Risk Screening, research prototype. Not a medical device and not a diagnosis.', M, H - 10);
      doc.text('Page ' + p + ' of ' + pages, W - M, H - 10, { align: 'right' });
    }
    return doc;
  }

  function fileName(rec) {
    var d = new Date(rec.createdAt), iso = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    var code = (rec.code || 'no-code').replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 20);
    return 'screening-report-' + code + '-' + iso + '.pdf';
  }
  function downloadPdf(rec) { buildPdf(rec).save(fileName(rec)); }

  var api = { html: html, summarise: summarise, buildPdf: buildPdf, downloadPdf: downloadPdf, fileName: fileName, pc: pc, esc: esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Report = api;
})(typeof window !== 'undefined' ? window : globalThis);
