(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var rows = [];

  function esc(t) { return Report.esc(t); }
  function pct(x) { return x === null || x === undefined ? '-' : (x * 100).toFixed(1) + '%'; }

  function draw() {
    var f = $('histfilter').value.trim().toLowerCase();
    var list = rows.filter(function (r) { return !f || String(r.code || '').toLowerCase().indexOf(f) >= 0; });
    if (!rows.length) { $('histlist').innerHTML = '<p class="muted">Nothing saved yet. Run a screening, then choose Save to history.</p>'; return; }
    if (!list.length) { $('histlist').innerHTML = '<p class="muted">No saved screening matches that code.</p>'; return; }
    var h = '<div class="tablewrap"><table class="hist"><thead><tr><th>Date</th><th>Code</th><th>Age</th><th>Writing</th><th>Eye</th><th>Combined</th><th>Note</th><th></th></tr></thead><tbody>';
    list.forEach(function (r) {
      var d = new Date(r.createdAt);
      h += '<tr><td>' + esc(d.toISOString().slice(0, 10)) + '</td><td>' + esc(r.code || '-') + '</td><td>' + esc(r.age === null || r.age === undefined ? '-' : r.age) + '</td>' +
        '<td>' + pct(r.pw) + '</td><td>' + pct(r.pr) + '</td><td>' + pct(r.fz) + '</td><td>' + esc(r.notes || '') + '</td>' +
        '<td class="acts"><button class="btn ghost sm" data-view="' + esc(r.id) + '" type="button">Open</button> <button class="btn ghost sm" data-del="' + esc(r.id) + '" type="button">Delete</button></td></tr>';
    });
    $('histlist').innerHTML = h + '</tbody></table></div>';
  }

  function msg(t, bad) { var m = $('histmsg'); m.className = bad ? 'small err' : 'small'; m.textContent = t || ''; }

  async function load() {
    $('histtools').style.display = Store.canSave() ? '' : 'none';
    $('histview').innerHTML = '';
    if (!Store.canSave()) { rows = []; $('histlist').innerHTML = '<p class="muted">Log in to see your saved screenings.</p>'; return; }
    $('histlist').innerHTML = '<p class="muted">Loading...</p>';
    try { rows = await Store.list(); draw(); } catch (e) { $('histlist').innerHTML = ''; msg(e.message, true); }
  }

  function find(id) { return rows.filter(function (r) { return r.id === id; })[0]; }

  function open(id) {
    var r = find(id); if (!r) return;
    $('histview').innerHTML = '<hr class="noprint">' + Report.html(r) +
      '<p class="noprint row"><button class="btn" id="hv-pdf" type="button">Download PDF</button> <button class="btn ghost" id="hv-print" type="button">Print</button> <button class="btn ghost" id="hv-close" type="button">Close</button> <span id="hv-msg" class="small err"></span></p>';
    $('hv-pdf').addEventListener('click', function () { try { Report.downloadPdf(r); } catch (e) { $('hv-msg').textContent = e.message; } });
    $('hv-print').addEventListener('click', function () { window.print(); });
    $('hv-close').addEventListener('click', function () { $('histview').innerHTML = ''; });
    $('histview').scrollIntoView({ behavior: 'smooth' });
  }

  document.addEventListener('DOMContentLoaded', function () {
    Store.mountAuth($('histauth'), load);
    $('histfilter').addEventListener('input', draw);
    $('histlist').addEventListener('click', async function (ev) {
      var v = ev.target.getAttribute('data-view'), d = ev.target.getAttribute('data-del');
      if (v) open(v);
      if (d && confirm('Delete this saved screening? This cannot be undone.')) {
        try { await Store.remove(d); msg('Deleted.'); await load(); } catch (e) { msg(e.message, true); }
      }
    });
    $('histcsv').addEventListener('click', function () {
      var blob = new Blob(['\ufeff' + Store.toCsv(rows)], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'screenings.csv';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    $('histdelall').addEventListener('click', async function () {
      if (!rows.length) return;
      if (!confirm('Delete ALL ' + rows.length + ' saved screenings? This cannot be undone.')) return;
      try { await Store.removeAll(); msg('Everything deleted.'); await load(); } catch (e) { msg(e.message, true); }
    });
  });
})();
