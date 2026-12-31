/* Class view for the History page.
   Groups the saved screenings by class or section, shows each child's latest result, and makes a one-page summary PDF for a school.
   It only reads what is already saved. Nothing new is stored. */
(function (root) {
  'use strict';
  var R = root.Report || (typeof require === 'function' ? require('./report.js') : null);

  var LABEL = { high: 'Share with teacher', mid: 'Repeat screening', low: 'No flag' };
  var NONE = '(no class)';

  function esc(t) { return R.esc(t); }
  function key(r) { var c = String(r.code || '').trim().toLowerCase(); return c ? 'c:' + c : 'id:' + r.id; }

  // One row per child: the latest screening for each child code.
  function latest(rows) {
    var m = {};
    rows.forEach(function (r) { var k = key(r); if (!m[k] || r.createdAt > m[k].createdAt) m[k] = r; });
    return Object.keys(m).map(function (k) { return m[k]; });
  }
  function classNames(rows) {
    var seen = {}, out = [];
    rows.forEach(function (r) { var c = String(r.className || '').trim(); if (c && !seen[c.toLowerCase()]) { seen[c.toLowerCase()] = 1; out.push(c); } });
    out.sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); });
    if (rows.some(function (r) { return !String(r.className || '').trim(); })) out.push('');
    return out;
  }
  // sel: '__all', '' (no class) or a class name
  function pick(rows, sel) {
    var list = latest(rows).filter(function (r) {
      var c = String(r.className || '').trim();
      return sel === '__all' || (sel === '' ? !c : c.toLowerCase() === String(sel).toLowerCase());
    });
    list.sort(function (a, b) { return R.mainScore(b) - R.mainScore(a); });
    return list;
  }
  function counts(list) {
    var o = { n: list.length, high: 0, mid: 0, low: 0, due: 0, many: 0, oor: 0 };
    list.forEach(function (r) {
      o[R.band(r)]++;
      if (R.isOverdue(r)) o.due++;
      if (R.ageStatus(r.age) === 'out') o.oor++;
      var q = R.quizInfo(r); if (q && q.band === 'many') o.many++;
    });
    return o;
  }
  // A saved age outside 6 to 12 can only come from a record saved before the limit existed.
  function ageOut(r) { return R.ageStatus(r.age) === 'out'; }
  function qText(r) { var q = R.quizInfo(r); return q ? q.yes + ' of ' + q.ans + ' yes' : '-'; }
  function nameOf(r, mask) { return r.childName ? (mask ? R.maskName(r.childName) : r.childName) : '-'; }
  function codeOf(r, mask) { return r.code ? (mask ? R.maskCode(r.code) : r.code) : '-'; }
  function pc(x) { return (x * 100).toFixed(1) + '%'; }

  function html(rows, sel, mask) {
    var names = classNames(rows);
    if (!rows.length) return '';
    if (sel !== '__all' && names.indexOf(sel) < 0) sel = '__all';
    var list = pick(rows, sel), c = counts(list);
    var opts = '<option value="__all"' + (sel === '__all' ? ' selected' : '') + '>All classes</option>' + names.map(function (n) {
      return '<option value="' + esc(n) + '"' + (n === sel ? ' selected' : '') + '>' + esc(n || NONE) + '</option>';
    }).join('');
    var body = list.map(function (r) {
      var b = R.band(r), f = R.followUp(r), od = R.isOverdue(r);
      return '<tr><td>' + esc(nameOf(r, mask)) + '</td><td>' + esc(codeOf(r, mask)) + '</td><td>' + esc(r.age === null || r.age === undefined ? '-' : r.age) + (ageOut(r) ? ' <span class="tag due">Outside 6 to 12</span>' : '') + '</td><td class="n">' + pc(R.mainScore(r)) + '</td>' +
        '<td><span class="tag ' + ({ high: 'hi', mid: 'mid', low: 'lo' })[b] + '">' + esc(LABEL[b]) + '</span></td><td>' + esc(qText(r)) + '</td><td>' + esc(f.ymd) + (od ? ' <span class="tag due">Due</span>' : '') + '</td></tr>';
    }).join('');
    return '<div class="card"><h3>Class view</h3>' +
      '<div class="row noprint"><div><label for="classsel">Class or section</label><select id="classsel">' + opts + '</select></div>' +
      '<button class="btn" id="classpdf" type="button">Download class summary (PDF)</button> <span id="classmsg" class="small err"></span></div>' +
      '<p class="small muted">One row per child, using the latest saved screening for each child code. Children with the highest score are listed first. The score is the combined score if both inputs were used, otherwise the one that was used.</p>' +
      '<div class="chips"><div class="chip"><b>' + c.n + '</b><span class="small">children</span></div>' +
      '<div class="chip hi"><b>' + c.high + '</b><span class="small">share with teacher</span></div>' +
      '<div class="chip mid"><b>' + c.mid + '</b><span class="small">repeat screening</span></div>' +
      '<div class="chip lo"><b>' + c.low + '</b><span class="small">no flag</span></div>' +
      '<div class="chip"><b>' + c.due + '</b><span class="small">due for re-screening</span></div>' + (c.oor ? '<div class="chip"><b>' + c.oor + '</b><span class="small">age outside 6 to 12</span></div>' : '') + '</div>' +
      '<div class="tablewrap"><table class="hist"><thead><tr><th>Child</th><th>Code</th><th>Age</th><th class="n">Score</th><th>Result</th><th>Checklist</th><th>Screen again</th></tr></thead><tbody>' + body + '</tbody></table></div></div>';
  }

  // ---------- PDF for the school
  function pdfSafe(t) { return /[^\x20-\x7E\u00A0-\u00FF]/.test(t || '') ? '(see screen)' : t; }
  function buildPdf(rows, sel, mask) {
    var J = (root.jspdf && root.jspdf.jsPDF) || (typeof require === 'function' ? require('jspdf').jsPDF : null);
    if (!J) throw new Error('The PDF library did not load. Use Print instead.');
    var list = pick(rows, sel), c = counts(list);
    var doc = new J({ unit: 'mm', format: 'a4' }), W = 210, H = 297, M = 16, CW = W - 2 * M, y = 0, NAVY = [27, 42, 86], GREY = [90, 90, 90];
    var org = ''; list.forEach(function (r) { if (!org && r.organisation) org = r.organisation; });
    var label = sel === '__all' ? 'All classes' : (sel === '' ? NONE : 'Class ' + sel);
    function need(h) { if (y + h > H - 18) { doc.addPage(); y = M; } }
    function line(t, size, bold, color) {
      doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor.apply(doc, color || [0, 0, 0]);
      doc.splitTextToSize(String(t), CW).forEach(function (l) { need(size * 0.45); doc.text(l, M, y); y += size * 0.45; });
    }
    doc.setFillColor.apply(doc, NAVY); doc.rect(0, 0, W, 14, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(255, 255, 255); doc.text('Dyslexia Risk Screening', M, 9);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.text('Class summary', W - M, 9, { align: 'right' });
    y = 26;
    line(label, 20, true, NAVY); y += 2;
    line((org ? pdfSafe(org) + '. ' : '') + 'Made on ' + R.dateStr(Date.now(), true) + '. Latest screening for each child.', 10, false, GREY); y += 4;
    line(c.n + ' children screened. ' + c.high + ' to share with the teacher, ' + c.mid + ' to repeat, ' + c.low + ' with no flag. ' + c.due + ' due for re-screening.' + (c.many ? ' ' + c.many + ' with many checklist signs.' : '') + (c.oor ? ' ' + c.oor + ' with an age outside 6 to 12 (marked *).' : ''), 10.5, true); y += 5;

    var widths = [40, 24, 12, 20, 34, 22, CW - 152], head = ['Child', 'Code', 'Age', 'Score', 'Result', 'Checklist', 'Screen again'], rh = 7;
    function header() {
      need(rh * 2); doc.setFillColor.apply(doc, NAVY); doc.rect(M, y, CW, rh, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(255, 255, 255);
      var x = M; head.forEach(function (h, i) { doc.text(h, x + 2, y + 4.8); x += widths[i]; }); y += rh;
    }
    header();
    list.forEach(function (r, ri) {
      if (y + rh > H - 18) { doc.addPage(); y = M; header(); }
      if (ri % 2) { doc.setFillColor(238, 242, 250); doc.rect(M, y, CW, rh, 'F'); }
      var b = R.band(r);
      var cells = [pdfSafe(nameOf(r, mask)), codeOf(r, mask), (r.age === null || r.age === undefined ? '-' : String(r.age)) + (ageOut(r) ? '*' : ''), pc(R.mainScore(r)), LABEL[b], qText(r), R.followUp(r).ymd + (R.isOverdue(r) ? ' (due)' : '')];
      doc.setFont('helvetica', b === 'high' ? 'bold' : 'normal'); doc.setFontSize(9); doc.setTextColor(0, 0, 0);
      var x = M; cells.forEach(function (t, i) { doc.text(String(t).slice(0, i === 0 ? 24 : 22), x + 2, y + 4.8); x += widths[i]; }); y += rh;
    });
    doc.setDrawColor(200, 200, 200); doc.line(M, y, M + CW, y); y += 8;
    line('How to read this page', 11, true, NAVY); y += 1;
    line('Share with teacher: the score is 60% or above. Repeat screening: the score is between 40% and 60%, which is uncertain. No flag: below 40%, which does not rule out dyslexia. The checklist is ten yes or no questions from a parent or teacher, written by the team, and is not a validated test.', 9.5); y += 3;
    if (c.oor) { line('* The age is outside 6 to 12, the range this tool is made for. The score for that child is not reliable.', 9.5, true, [163, 32, 15]); y += 3; }
    line('This is a screening aid. It is not a diagnosis and it has not been clinically validated. Only a qualified professional can assess dyslexia. Please do not tell a child or family that the child has dyslexia because of this page.', 9.5, true);
    var pages = doc.getNumberOfPages();
    for (var p = 1; p <= pages; p++) { doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, GREY); doc.text(mask ? 'Names and codes are hidden.' : 'Contains child names. Keep it private.', M, H - 10); doc.text('Page ' + p + ' of ' + pages, W - M, H - 10, { align: 'right' }); }
    return doc;
  }
  function fileName(sel, mask) {
    var n = sel === '__all' ? 'all-classes' : (sel === '' ? 'no-class' : String(sel).replace(/[^A-Za-z0-9_-]+/g, '-'));
    return 'class-summary-' + n + '-' + R.localDate(Date.now()) + '.pdf';
  }
  function download(rows, sel, mask) { buildPdf(rows, sel, mask).save(fileName(sel, mask)); }

  var api = { latest: latest, classNames: classNames, pick: pick, counts: counts, html: html, buildPdf: buildPdf, download: download, fileName: fileName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ClassView = api;
})(typeof window !== 'undefined' ? window : globalThis);
