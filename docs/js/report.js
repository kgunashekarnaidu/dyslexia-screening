/* Builds the screening report from a plain record, as an HTML block and as a PDF.
   The same record is used for a live result and for a saved one, so both look alike.

   Record fields:
     code, childName (optional), sex (optional), age (number or null), notes, createdAt (ms), model_version,
     pw, pr, fz            writing, reading and combined scores (0 to 1, or null)
     nLetters, flagged     handwriting letters used, and how many scored 50% or more
     nFixations            fixations read from the eye-tracking file
     perLetter             [{label, w, file?}]  (file is only present on a live result)
     which, verdict        wording for the headline result
*/
(function (root) {
  'use strict';

  var NOTICE_BODY = 'This is not a diagnosis, and the scores cannot say whether a child has dyslexia. Only a qualified professional can assess that. If you have concerns about a child\'s reading or writing, speak to a teacher first.';
  var NOTICE = 'Screening aid. ' + NOTICE_BODY;
  // Age limit. The site is for primary-school children only. Ages 8 to 11 sit closest to the training data.
  // At 6 to 7 a reversed letter can be normal, and at 12 the child is past the age of the training data, so those get a caution.
  var AGE_MIN = 6, AGE_MAX = 12, AGE_CORE_MIN = 8, AGE_CORE_MAX = 11;
  function ageStatus(a) {
    if (a === null || a === undefined || a === '' || !isFinite(a) || Math.floor(a) !== Number(a)) return 'missing';
    a = Number(a);
    if (a < AGE_MIN || a > AGE_MAX) return 'out';
    return (a < AGE_CORE_MIN || a > AGE_CORE_MAX) ? 'caution' : 'ok';
  }
  function ageNote(rec) {
    var a = rec && rec.age, st = ageStatus(a);
    if (st === 'caution') return 'A score for a child aged ' + a + ' is less reliable. ' + (a < AGE_CORE_MIN ? 'Reversed letters are common while children are still learning to write. ' : 'The models were trained mostly on younger children. ') + 'Take extra care with this result.';
    if (st === 'out') return 'This tool is made for children aged ' + AGE_MIN + ' to ' + AGE_MAX + '. A score for a child aged ' + a + ' is not reliable.';
    return '';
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
  function loc(forPdf) { return forPdf ? 'en-GB' : (root.I18N ? root.I18N.locale() : undefined); }
  function dateStr(ms, forPdf) { return new Date(ms).toLocaleDateString(loc(forPdf), { day: 'numeric', month: 'long', year: 'numeric' }); }
  function timeStr(ms, forPdf) { return new Date(ms).toLocaleTimeString(loc(forPdf), { hour: 'numeric', minute: '2-digit', hour12: true }); }
  function stampStr(ms, forPdf) { return dateStr(ms, forPdf) + ', ' + timeStr(ms, forPdf); }
  // Plain local date and time, for tables and files: 2026-12-31 and 12:07 (24 hour clock, the clock of the device that saved it).
  function p2(n) { return ('0' + n).slice(-2); }
  function localDate(ms) { var d = new Date(ms); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function localTime(ms) { var d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  // Who ran the screening: the name typed on the Screening page, else the login email. The organisation is optional.
  function screener(rec) { return rec.screenerName || rec.screenedBy || 'not given'; }
  function orgOf(rec) { return rec.organisation || 'not given'; }

  // ---------- identifiers, masked the way a bank statement does it: a fixed block of X, then only the last few characters.
  function maskCode(code) {
    var c = String(code || '').replace(/[^A-Za-z0-9]/g, '');
    if (!c) return 'not given';
    var keep = Math.min(3, c.length - 1);
    return 'XXXX' + (keep ? c.slice(-keep) : '');
  }
  // Each word of the name keeps its first letter, so "Ravi Kumar" becomes "R*** K***". The length of the real name is not shown.
  function maskName(name) {
    var w = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!w.length) return 'not given';
    return w.map(function (x) { return Array.from(x)[0] + '***'; }).join(' ');
  }
  function shownName(rec, mask) { return rec.childName ? (mask ? maskName(rec.childName) : rec.childName) : 'not given'; }
  function shownCode(rec, mask) { return rec.code ? (mask ? maskCode(rec.code) : rec.code) : 'not given'; }
  // The report number comes from the save time, so the same screening always has the same number and nothing extra has to be stored.
  function reportNo(rec) {
    var d = new Date(rec.createdAt);
    var tail = ('0000' + Math.floor(rec.createdAt / 1000).toString(36).toUpperCase()).slice(-4);
    return 'DRS-' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + tail;
  }
  function ageSex(rec) {
    var a = (rec.age ? rec.age + ' years' : 'age not given');
    return rec.sex ? a + ' / ' + rec.sex : a;
  }
  function mainScore(rec) { return rec.fz !== null && rec.fz !== undefined ? rec.fz : (rec.pw !== null && rec.pw !== undefined ? rec.pw : rec.pr); }
  // Ten yes/no questions for a parent or teacher. They were written by the team from common signs of reading difficulty.
  // They are not a validated test and they are not part of the model scores.
  var QUIZ = [
    'Reads much more slowly than classmates of the same age.',
    'Mixes up similar letters such as b and d, or p and q, when reading or writing.',
    'Finds spelling very hard, or spells the same word in different ways.',
    'Skips words, guesses words or loses the place while reading a line.',
    'Avoids reading aloud, or gets upset when asked to.',
    'Finds it hard to learn letter sounds or to hear rhymes.',
    'Finds it hard to remember a sequence, such as the days of the week or the months.',
    'Understands a story well when it is read out, but struggles to read it alone.',
    'Handwriting is slow, untidy or uneven in size for the age.',
    'A parent, brother or sister has had trouble with reading or spelling.'
  ];
  // quiz is a 10 character string: 1 = yes, 0 = no, - = not answered.
  function quizInfo(rec) {
    var q = rec && rec.quiz;
    if (typeof q !== 'string' || !/^[01-]{10}$/.test(q)) return null;
    var yes = 0, ans = 0, items = [];
    for (var i = 0; i < 10; i++) { if (q[i] === '1') { yes++; ans++; items.push(QUIZ[i]); } else if (q[i] === '0') ans++; }
    if (!ans) return null;
    var band = ans < 5 ? 'partial' : (yes >= 6 ? 'many' : (yes >= 3 ? 'some' : 'few'));
    return { yes: yes, ans: ans, items: items, band: band };
  }
  function quizLine(qi) {
    var w = { many: 'Many signs on the checklist.', some: 'Some signs on the checklist.', few: 'Few signs on the checklist.', partial: 'Fewer than 5 questions were answered, so the checklist is not summarised.' }[qi.band];
    return qi.yes + ' of ' + qi.ans + ' answered questions were yes. ' + w;
  }
  // Risk band used by the class view. It follows the same 40% and 60% lines as the report.
  function band(rec) { var m = mainScore(rec); return m >= HIGH ? 'high' : ((m >= LOW || isSplit(rec)) ? 'mid' : 'low'); }
  // Re-screen date: 3 months after a result that is uncertain or above, 6 months after a result below the uncertain zone.
  function followUp(rec) {
    var months = (mainScore(rec) >= LOW || isSplit(rec)) ? 3 : 6, d = new Date(rec.createdAt), day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + months);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return { months: months, ms: d.getTime(), ymd: localDate(d.getTime()) };
  }
  function isOverdue(rec) { return followUp(rec).ms < Date.now(); }
  function icsEsc(t) { return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function ymd8(ms, plusDays) { var d = new Date(ms); d.setDate(d.getDate() + (plusDays || 0)); return d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()); }
  // A calendar app may sync to the cloud, so the reminder carries only the masked code, never the name.
  function reminderTitle(rec) { return 'Re-screen child ' + (rec.code ? maskCode(rec.code) : '(no code)'); }
  function reminderNote(rec) { return 'Run a follow-up screening on the Dyslexia Risk Screening site and compare it with the earlier result on the History page (report ' + reportNo(rec) + '). This is a screening aid, not a diagnosis.'; }
  function icsText(rec) {
    var f = followUp(rec), st = new Date(), z = st.getUTCFullYear() + p2(st.getUTCMonth() + 1) + p2(st.getUTCDate()) + 'T' + p2(st.getUTCHours()) + p2(st.getUTCMinutes()) + p2(st.getUTCSeconds()) + 'Z';
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dyslexia Risk Screening//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      'UID:' + reportNo(rec) + '-rescreen@dyslexia-screening', 'DTSTAMP:' + z, 'DTSTART;VALUE=DATE:' + ymd8(f.ms), 'DTEND;VALUE=DATE:' + ymd8(f.ms, 1),
      'SUMMARY:' + icsEsc(reminderTitle(rec)), 'DESCRIPTION:' + icsEsc(reminderNote(rec)),
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(reminderTitle(rec)), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
  }
  function gcalUrl(rec) {
    var f = followUp(rec);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(reminderTitle(rec)) + '&dates=' + ymd8(f.ms) + '/' + ymd8(f.ms, 1) + '&details=' + encodeURIComponent(reminderNote(rec));
  }
  function downloadIcs(rec) {
    var blob = new Blob([icsText(rec)], { type: 'text/calendar;charset=utf-8' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'rescreen-' + String(reminderTitle(rec).split(' ').pop()).replace(/[^A-Za-z0-9_-]+/g, '-') + '-' + followUp(rec).ymd + '.ics';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function followHtml(rec, id) {
    var f = followUp(rec);
    return '<div class="card noprint"><h3>Screen again later</h3><p class="small">Suggested date to screen this child again: <b>' + esc(dateStr(f.ms)) + '</b> (in ' + f.months + ' months). ' +
      (f.months === 3 ? 'The result was uncertain or above, so a shorter gap is suggested.' : 'The result was below the uncertain zone, so a longer gap is suggested.') + ' Use the same child code, then the History page shows how the scores change.</p>' +
      '<p class="row"><button class="btn ghost" id="' + id + '-ics" type="button">Add to calendar (.ics file)</button> <a class="btn ghost" id="' + id + '-g" href="' + esc(gcalUrl(rec)) + '" target="_blank" rel="noopener">Add to Google Calendar</a></p>' +
      '<p class="small muted">The calendar entry has only the masked child code, never the name.</p></div>';
  }
  function followWire(id, getRec) { var b = document.getElementById(id + '-ics'); if (b) b.addEventListener('click', function () { downloadIcs(getRec()); }); }

  // The writing and the eye-tracking scores can point in opposite directions: one at 60% or above and the other below 40%.
  // The combined score then lands in the middle or below, which would read as an all-clear, so such a result is treated as uncertain.
  function split(pw, pr) { return pw !== null && pw !== undefined && pr !== null && pr !== undefined && Math.max(pw, pr) >= HIGH && Math.min(pw, pr) < LOW; }
  function isSplit(rec) { return split(rec.pw, rec.pr) && mainScore(rec) < HIGH; }
  // What to do with the result, in two sentences. The wording follows the same bands as the headline.
  function nextStep(rec) {
    var m = mainScore(rec), qi = quizInfo(rec), base;
    if (isSplit(rec)) base = 'The handwriting and eye-tracking scores point in opposite directions, so treat this result as uncertain. Repeat the screening on another day with 10 to 20 clearly written letters and a new eye-tracking recording, and speak to the class teacher if you are concerned.';
    else if (m >= LOW && m < HIGH) base = 'Repeat the screening on another day with 10 to 20 clearly written letters, and a new eye-tracking recording if you have one. If you are still concerned, take the steps for a higher score.';
    else if (m >= 0.5) base = 'Share this report with the class teacher or a school counsellor and ask about a full assessment by a qualified professional. Please do not tell the child or the family that the child has dyslexia.';
    else base = 'No warning signs were found, which does not rule out dyslexia. If the child keeps struggling with reading or writing, speak to the teacher whatever the score says.';
    if (qi && qi.band === 'many') base += ((m >= LOW || isSplit(rec)) ? ' The checklist also shows many signs.' : ' The checklist shows many signs, so please speak to the teacher even though the score is below the uncertain zone.');
    return base;
  }

  // Headline wording, kept in one place so the screen, the print view and the PDF agree.
  function summarise(pw, pr, fz) {
    var main = fz !== null ? fz : (pw !== null ? pw : pr);
    var which = fz !== null ? 'combined score' : (pw !== null ? 'handwriting score' : 'eye-tracking score');
    var verdict = (split(pw, pr) && main < HIGH)
      ? 'The handwriting score and the eye-tracking score disagree: one is above 60% and the other is below 40%. The ' + which + ' is ' + pc(main) + ', but with scores that far apart the result is uncertain. Repeat the screening with more letters and a new recording, and speak to a teacher if you are concerned.'
      : (main >= LOW && main < HIGH)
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
    var mk = !!opts.mask;
    out += '<div class="card report"><div class="rephead"><h2>Screening report</h2><span class="small muted">Report no. <b>' + esc(reportNo(rec)) + '</b></span></div>' +
      '<dl class="pat">' +
      '<div><dt>Child name</dt><dd>' + esc(shownName(rec, mk)) + '</dd></div>' +
      '<div><dt>Age / sex</dt><dd>' + esc(ageSex(rec)) + '</dd></div>' +
      '<div><dt>Child code</dt><dd>' + esc(shownCode(rec, mk)) + '</dd></div>' +
      '<div><dt>Date and time</dt><dd>' + esc(stampStr(rec.createdAt)) + '</dd></div>' +
      '<div><dt>Screened by</dt><dd>' + esc(screener(rec)) + '</dd></div>' +
      '<div><dt>Organisation</dt><dd>' + esc(orgOf(rec)) + '</dd></div>' +
      '<div><dt>Model set</dt><dd>' + esc(rec.model_version) + '</dd></div></dl>' +
      (rec.notes && !mk ? '<p class="small"><b>Note:</b> ' + esc(rec.notes) + '</p>' : '') +
      '<div class="verdict">' + esc(sm.verdict) + '</div>' +
      '<p class="small"><b>Suggested next step:</b> ' + esc(nextStep(rec)) + '</p>' +
      '<p class="small"><b>Validation status:</b> ' + esc(VALIDATION.replace('Validation status: ', '')) + '</p>' +
      (ageNote(rec) ? '<p class="small err">' + esc(ageNote(rec)) + '</p>' : '') + '</div>';
    var qi = quizInfo(rec);
    if (qi) {
      out += '<div class="card"><h3>Checklist from a parent or teacher</h3><p class="small"><b>' + esc(quizLine(qi)) + '</b></p>' +
        (qi.items.length ? '<ul class="small">' + qi.items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
        '<p class="small muted">These ten questions were written by the team. They are not a validated test, and they are not part of the model scores. They only change the suggested next step when many signs are present.</p></div>';
    }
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
    out += '<div class="notice"><b>Screening aid.</b> ' + esc(NOTICE_BODY) + '</div>';
    return out;
  }

  // ---------- PDF (jsPDF is loaded from vendor/jspdf.umd.min.js)
  function latin(t) { return String(t).replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?'); }

  function buildPdf(rec, opts) {
    opts = opts || {}; var mk = !!opts.mask;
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

    // title bar with the report number, the way a lab report carries it
    doc.setFillColor.apply(doc, NAVY); doc.rect(0, 0, W, 14, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(255, 255, 255);
    doc.text('Dyslexia Risk Screening', M, 9);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    doc.text('Report no. ' + reportNo(rec), W - M, 9, { align: 'right' });
    y = 26;
    text('Screening report', 20, true, NAVY); gap(3);

    // child details box: two columns of label and value
    // The built-in PDF fonts cannot draw Telugu or Hindi letters, so a name typed in those scripts is not printed rather than printed as "?".
    function pdfSafe(t) { return /[^\x20-\x7E\u00A0-\u00FF]/.test(t || '') ? 'In another script, see the screen' : t; }
    var pdfName = /[^\x20-\x7E\u00A0-\u00FF]/.test(rec.childName || '') ? 'In another script, see the screen' : shownName(rec, mk);
    var det = [['Child name', pdfName], ['Age / sex', ageSex(rec)], ['Child code', shownCode(rec, mk)], ['Date and time', stampStr(rec.createdAt, true)], ['Screened by', pdfSafe(screener(rec))], ['Organisation', pdfSafe(orgOf(rec))], ['Model set', rec.model_version], ['Report no.', reportNo(rec)]];
    var dh = Math.ceil(det.length / 2) * 11 + 5;
    need(dh + 4);
    doc.setFillColor(238, 242, 250); doc.rect(M, y, CW, dh, 'F');
    det.forEach(function (d, i) {
      var cx = M + 5 + (i % 2) * (CW / 2), cy = y + 7 + Math.floor(i / 2) * 11;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, GREY); doc.text(latin(d[0]), cx, cy);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(0, 0, 0); doc.text(latin(String(d[1])).slice(0, 40), cx, cy + 5);
    });
    y += dh + 5;
    // A free-text note can hold a name or a school, so a masked copy leaves it out.
    if (rec.notes && !mk) { text('Note: ' + rec.notes, 10.5, false); gap(2); }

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

    var pq = quizInfo(rec);
    if (pq) {
      text('Checklist from a parent or teacher', 11, true, NAVY); gap(1);
      text(quizLine(pq), 10, true); gap(1);
      pq.items.forEach(function (t) { text('- ' + t, 9.5, false, null, M + 3); });
      text('Written by the team. Not a validated test, and not part of the model scores.', 9, false, GREY); gap(4);
    }
    text('Suggested next step', 11, true, NAVY); gap(1);
    text(nextStep(rec), 10); gap(3);
    text('Suggested date to screen again: ' + dateStr(followUp(rec).ms, true) + ' (in ' + followUp(rec).months + ' months).', 10); gap(4);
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

    // sign-off line, so a teacher or professional who reviews the report can sign it
    gap(12); need(22);
    doc.setDrawColor(120, 120, 120); doc.setLineWidth(0.3);
    doc.line(M, y + 8, M + 82, y + 8); doc.line(M + 96, y + 8, M + CW, y + 8);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, GREY);
    doc.text('Reviewed by (teacher, counsellor or professional)', M, y + 12.5); doc.text('Date', M + 96, y + 12.5);
    y += 14;

    // footer on every page
    var pages = doc.getNumberOfPages();
    for (var p = 1; p <= pages; p++) {
      doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, GREY);
      doc.text('Dyslexia Risk Screening, ' + reportNo(rec) + '. Screening aid, not a medical device and not a diagnosis.', M, H - 10);
      doc.text('Page ' + p + ' of ' + pages, W - M, H - 10, { align: 'right' });
    }
    return doc;
  }

  function fileName(rec, opts) {
    var iso = localDate(rec.createdAt);
    var code = String((opts && opts.mask) ? maskCode(rec.code) : (rec.code || 'no-code')).replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 20);
    return 'screening-report-' + code + '-' + iso + '.pdf';
  }
  function downloadPdf(rec, opts) { buildPdf(rec, opts).save(fileName(rec, opts)); }
  function pdfBlob(rec, opts) { return buildPdf(rec, opts).output('blob'); }

  // Plain-text version for the body of an email. It carries the headline and the three scores, and nothing else.
  function summaryText(rec, opts) {
    var mk = !!(opts && opts.mask), sm = summarise(rec.pw, rec.pr, rec.fz), L = [];
    L.push('Dyslexia Risk Screening report', 'Report no.: ' + reportNo(rec), '');
    L.push('Child: ' + shownName(rec, mk), 'Child code: ' + shownCode(rec, mk), 'Age / sex: ' + ageSex(rec), 'Date and time: ' + stampStr(rec.createdAt, true), 'Screened by: ' + screener(rec) + (rec.organisation ? ', ' + rec.organisation : ''), '');
    L.push('Result: ' + sm.verdict, '');
    if (rec.pw !== null && rec.pw !== undefined) L.push('Handwriting score: ' + pc(rec.pw));
    if (rec.pr !== null && rec.pr !== undefined) L.push('Eye-tracking score: ' + pc(rec.pr));
    if (rec.fz !== null && rec.fz !== undefined) L.push('Combined score: ' + pc(rec.fz));
    L.push('', 'Suggested next step: ' + nextStep(rec), '', NOTICE);
    return L.join('\n');
  }

  var api = {
    isSplit: isSplit,
    QUIZ: QUIZ, quizInfo: quizInfo, quizLine: quizLine, band: band, mainScore: mainScore, followUp: followUp, isOverdue: isOverdue, icsText: icsText, gcalUrl: gcalUrl, downloadIcs: downloadIcs, followHtml: followHtml, followWire: followWire, dateStr: dateStr,
    AGE_MIN: AGE_MIN, AGE_MAX: AGE_MAX, ageStatus: ageStatus, ageNote: ageNote, html: html, summarise: summarise, buildPdf: buildPdf, downloadPdf: downloadPdf, pdfBlob: pdfBlob, fileName: fileName, summaryText: summaryText, reportNo: reportNo, localDate: localDate, localTime: localTime, stampStr: stampStr, maskCode: maskCode, maskName: maskName, nextStep: nextStep, pc: pc, esc: esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Report = api;
})(typeof window !== 'undefined' ? window : globalThis);
