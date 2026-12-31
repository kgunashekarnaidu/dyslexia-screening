(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var rows = [], classSel = '__all';

  function esc(t) { return Report.esc(t); }
  function tr(t) { return window.I18N ? I18N.t(t) : t; }
  function pct(x) { return x === null || x === undefined ? '-' : (x * 100).toFixed(1) + '%'; }

  function draw() {
    var f = $('histfilter').value.trim().toLowerCase(), mk = !$('histshow').checked;
    drawClass(mk);
    var list = rows.filter(function (r) { return !f || String(r.code || '').toLowerCase().indexOf(f) >= 0 || String(r.childName || '').toLowerCase().indexOf(f) >= 0; });
    if (!rows.length) { $('histlist').innerHTML = '<p class="muted">Nothing saved yet. Run a screening, then choose Save to history.</p>'; return; }
    if (!list.length) { $('histlist').innerHTML = '<p class="muted">No saved screening matches that name or code.</p>'; return; }
    var h = '<div class="tablewrap"><table class="hist"><thead><tr><th>Date and time</th><th>Child</th><th>Code</th><th>Class</th><th>Age</th><th>Writing</th><th>Eye</th><th>Combined</th><th>Screened by</th><th>Note</th><th>Screen again</th><th></th></tr></thead><tbody>';
    list.forEach(function (r) {
      h += '<tr><td>' + esc(Report.localDate(r.createdAt) + ' ' + Report.localTime(r.createdAt)) + '</td><td>' + esc(r.childName ? (mk ? Report.maskName(r.childName) : r.childName) : '-') + '</td><td>' + esc(r.code ? (mk ? Report.maskCode(r.code) : r.code) : '-') + '</td><td>' + esc(r.className || '-') + '</td><td>' + esc(r.age === null || r.age === undefined ? '-' : r.age) + (Report.ageStatus(r.age) === 'out' ? ' <span class="tag due">Outside 6 to 12</span>' : '') + '</td>' +
        '<td>' + pct(r.pw) + '</td><td>' + pct(r.pr) + '</td><td>' + pct(r.fz) + '</td><td>' + esc(r.screenerName || r.screenedBy || '-') + '</td><td>' + esc(r.notes || '') + '</td><td>' + esc(Report.followUp(r).ymd) + (isLatest(r) && Report.isOverdue(r) ? ' <span class="tag due">Due</span>' : '') + '</td>' +
        '<td class="acts"><button class="btn ghost sm" data-view="' + esc(r.id) + '" type="button">Open</button> <button class="btn ghost sm" data-del="' + esc(r.id) + '" type="button">Delete</button></td></tr>';
    });
    $('histlist').innerHTML = h + '</tbody></table></div>';
  }

  function key(r) { var c = String(r.code || '').trim().toLowerCase(); return c ? 'c:' + c : 'id:' + r.id; }
  // A re-screening reminder only matters for a child's newest screening.
  function isLatest(r) { var k = key(r); return !rows.some(function (o) { return key(o) === k && o.createdAt > r.createdAt; }); }
  function drawClass(mk) {
    var box = $('classbox');
    if (!rows.length) { box.innerHTML = ''; return; }
    box.innerHTML = ClassView.html(rows, classSel, mk);
    var sel = $('classsel'); if (!sel) return;
    sel.addEventListener('change', function () { classSel = this.value; drawClass(!$('histshow').checked); });
    $('classpdf').addEventListener('click', function () {
      try { ClassView.download(rows, classSel, false); $('classmsg').textContent = ''; } catch (e) { $('classmsg').textContent = e.message; }
    });
  }

  var SERIES = [['fz', 'Combined', '#061B3D'], ['pw', 'Handwriting', '#C2410C'], ['pr', 'Eye tracking', '#0F766E']];
  var trendCode = null;

  function trend() {
    var box = $('trendbox'), byCode = {};
    rows.forEach(function (r) { var c = String(r.code || '').trim().toLowerCase(); if (c) (byCode[c] = byCode[c] || []).push(r); });
    var codes = Object.keys(byCode).filter(function (c) { return byCode[c].length >= 2; }).sort();
    if (!codes.length) { box.innerHTML = rows.length ? '<p class="small muted noprint">Save two or more screenings with the same child code to see how the scores change over time.</p>' : ''; return; }
    if (codes.indexOf(trendCode) < 0) trendCode = codes[0];
    var recs = byCode[trendCode].slice().sort(function (a, b) { return a.createdAt - b.createdAt; });
    var W = 720, H = 280, L = 44, R = 16, T = 14, B = 46, pw = W - L - R, ph = H - T - B;
    function X(i) { return L + (recs.length === 1 ? pw / 2 : pw * i / (recs.length - 1)); }
    function Y(v) { return T + ph * (1 - v); }
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="trendsvg" role="img" aria-label="Score trend for ' + esc(String(recs[0].code).trim()) + '">';
    svg += '<rect x="' + L + '" y="' + Y(0.6) + '" width="' + pw + '" height="' + (Y(0.4) - Y(0.6)) + '" fill="#FFE9A8" opacity="0.6"/>';
    [0, 0.25, 0.5, 0.75, 1].forEach(function (v) {
      svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + (v === 0.5 ? '#061B3D' : '#cfd6e2') + '" stroke-dasharray="' + (v === 0.5 ? '5 4' : '0') + '"/>' +
        '<text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" font-size="12" fill="#333">' + Math.round(v * 100) + '%</text>';
    });
    recs.forEach(function (r, i) {
      svg += '<text x="' + X(i) + '" y="' + (H - 24) + '" text-anchor="' + (recs.length > 1 && i === recs.length - 1 ? 'end' : (recs.length > 1 && i === 0 ? 'start' : 'middle')) + '" font-size="11" fill="#333">' + esc(Report.localDate(r.createdAt)) + '</text>';
    });
    SERIES.forEach(function (s) {
      var pts = [];
      recs.forEach(function (r, i) { if (r[s[0]] !== null && r[s[0]] !== undefined) pts.push([X(i), Y(r[s[0]]), r[s[0]]]); });
      if (pts.length > 1) svg += '<polyline fill="none" stroke="' + s[2] + '" stroke-width="2.5" points="' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>';
      pts.forEach(function (p) { svg += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4" fill="' + s[2] + '"><title>' + s[1] + ' ' + (p[2] * 100).toFixed(1) + '%</title></circle>'; });
    });
    svg += '</svg>';
    var legend = SERIES.map(function (s) { return '<span class="lg"><i style="background:' + s[2] + '"></i>' + s[1] + '</span>'; }).join('');
    var shown = String(recs[recs.length - 1].code).trim();
    var opts = codes.map(function (c) { return '<option value="' + esc(c) + '"' + (c === trendCode ? ' selected' : '') + '>' + esc(String(byCode[c][0].code).trim()) + '</option>'; }).join('');
    box.innerHTML = '<div class="card trendcard"><h3>Score trend</h3><div class="row noprint"><div><label for="trendsel">Child code</label><select id="trendsel">' + opts + '</select></div></div>' +
      '<p class="small muted">' + recs.length + ' screenings for ' + esc(shown) + '. The dashed line is 50%. The shaded band, 40 to 60%, is the uncertain zone. A change between two screenings is not a diagnosis, and small changes are within the normal noise of the models, so look at the overall direction and talk to a professional rather than reading too much into one point.</p>' +
      '<div class="legend">' + legend + '</div>' + svg + '</div>';
    $('trendsel').addEventListener('change', function () { trendCode = this.value; trend(); });
  }

  function msg(t, bad) { var m = $('histmsg'); m.className = bad ? 'small err' : 'small'; m.textContent = t || ''; }

  async function load() {
    $('histtools').style.display = Store.canSave() ? '' : 'none';
    $('histview').innerHTML = '';
    if (!Store.canSave()) { rows = []; $('trendbox').innerHTML = ''; $('classbox').innerHTML = ''; $('histlist').innerHTML = '<p class="muted">' + (Store.mode() === 'offline' ? 'You are offline. The history is kept online, so connect to the internet and reload this page.' : 'Log in to see your saved screenings.') + '</p>'; return; }
    $('histlist').innerHTML = '<p class="muted">Loading...</p>';
    try { rows = await Store.list(); draw(); trend(); } catch (e) { $('histlist').innerHTML = ''; msg(e.message, true); }
  }

  function find(id) { return rows.filter(function (r) { return r.id === id; })[0]; }

  // Change since the same child's previous screening, so a follow-up can be read at a glance.
  function compare(r) {
    var k = key(r), prev = null;
    rows.forEach(function (o) { if (o !== r && key(o) === k && o.createdAt < r.createdAt && (!prev || o.createdAt > prev.createdAt)) prev = o; });
    if (!prev) return '';
    var a = Report.mainScore(prev), b = Report.mainScore(r), d = (b - a) * 100;
    return '<div class="card"><h3>Change since the last screening</h3><p class="small">Previous screening: ' + esc(Report.localDate(prev.createdAt)) + ', ' + Report.pc(a) + '. This screening: ' + Report.pc(b) + '. ' +
      (Math.abs(d) < 5 ? 'The change of ' + Math.abs(d).toFixed(1) + ' points is small and is within the normal noise of the models.' : 'The score went ' + (d > 0 ? 'up' : 'down') + ' by ' + Math.abs(d).toFixed(1) + ' points.') +
      ' A change between two screenings is not a diagnosis, so look at the overall direction and talk to a professional.</p></div>';
  }

  function open(id) {
    var r = find(id); if (!r) return;
    $('histview').innerHTML = '<hr class="noprint">' + Report.html(r) + compare(r) + Report.followHtml(r, 'hf') +
      '<p class="noprint row"><button class="btn" id="hv-pdf" type="button">Download PDF</button> <button class="btn ghost" id="hv-print" type="button">Print</button> <button class="btn ghost" id="hv-close" type="button">Close</button> <span id="hv-msg" class="small err"></span></p>' + Share.html('hs');
    Share.wire('hs', function () { return r; });
    Report.followWire('hf', function () { return r; });
    $('hv-pdf').addEventListener('click', function () { try { Report.downloadPdf(r); } catch (e) { $('hv-msg').textContent = e.message; } });
    $('hv-print').addEventListener('click', function () { window.print(); });
    $('hv-close').addEventListener('click', function () { $('histview').innerHTML = ''; });
    $('histview').scrollIntoView({ behavior: 'smooth' });
  }

  document.addEventListener('DOMContentLoaded', function () {
    Store.mountAuth($('histauth'), load);
    $('histfilter').addEventListener('input', draw);
    $('histshow').addEventListener('change', draw);
    $('histlist').addEventListener('click', async function (ev) {
      var v = ev.target.getAttribute('data-view'), d = ev.target.getAttribute('data-del');
      if (v) open(v);
      if (d && confirm(tr('Delete this saved screening? This cannot be undone.'))) {
        try { await Store.remove(d); msg('Deleted.'); await load(); } catch (e) { msg(e.message, true); }
      }
    });
    $('histcsv').addEventListener('click', function () {
      var blob = new Blob(['\ufeff' + Store.toCsv(rows, false)], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'screenings.csv';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    $('histdelall').addEventListener('click', async function () {
      if (!rows.length) return;
      if (!confirm(tr('Delete ALL ' + rows.length + ' saved screenings? This cannot be undone.'))) return;
      try { await Store.removeAll(); msg('Everything deleted.'); await load(); } catch (e) { msg(e.message, true); }
    });
  });
})();
