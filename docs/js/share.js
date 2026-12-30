/* Sending a soft copy of a report: Gmail, the default mail app, the phone share sheet, or a plain download.

   A web page cannot send an email or attach a file by itself, because it has no mail server. What it can do is open
   a message that is already written. The details in that message are masked by default (name, child code), so a
   copy that leaves the app does not carry the full identifiers. The PDF is made on the device and is never uploaded. */
(function (root) {
  'use strict';
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function html(pre) {
    return '<div class="card noprint sharebox" id="' + pre + '-box"><h3>Send a soft copy</h3>' +
      '<p class="small muted">Type the parent or guardian\'s email. The address is used only to open your mail app and is not stored.</p>' +
      '<div class="sharefields"><div><label for="' + pre + '-email">Email address</label><input id="' + pre + '-email" type="email" autocomplete="off" placeholder="parent@example.com"></div></div>' +
      '<label class="check small"><input type="checkbox" id="' + pre + '-mask" checked> <span>Hide the child\'s name, code and note in the copy (recommended)</span></label>' +
      '<p class="row"><button class="btn" type="button" id="' + pre + '-gmail">Open in Gmail</button> <button class="btn ghost" type="button" id="' + pre + '-mailto">Other mail app</button> ' +
      '<button class="btn ghost" type="button" id="' + pre + '-share" style="display:none">Share PDF</button> <button class="btn ghost" type="button" id="' + pre + '-pdf">Download PDF</button></p>' +
      '<p class="small muted">Gmail and the mail app open a message with the result already written, but your browser cannot attach the PDF to it. Download the PDF and attach it, or use Share PDF on a phone, which attaches it for you.</p>' +
      '<p class="small" id="' + pre + '-msg" role="status"></p></div>';
  }

  function wire(pre, getRec) {
    var $ = function (s) { return document.getElementById(pre + '-' + s); };
    if (!$('box')) return;
    function msg(t, bad) { var m = $('msg'); m.className = bad ? 'small err' : 'small'; m.textContent = t || ''; }
    function opts() { return { mask: $('mask').checked }; }
    function compose() {
      var rec = getRec(), em = $('email').value.trim();
      if (!EMAIL.test(em)) { msg('Type a valid email address first.', true); $('email').focus(); return null; }
      var o = opts();
      return { to: em, su: 'Screening report ' + Report.reportNo(rec) + ' for ' + (rec.childName ? (o.mask ? Report.maskName(rec.childName) : rec.childName) : (rec.code ? (o.mask ? Report.maskCode(rec.code) : rec.code) : 'your child')), body: Report.summaryText(rec, o) + '\n\nA PDF copy of this report should be attached to this email. If it is missing, please ask the sender to send it again.' };
    }
    $('gmail').addEventListener('click', function () {
      var c = compose(); if (!c) return;
      window.open('https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(c.to) + '&su=' + encodeURIComponent(c.su) + '&body=' + encodeURIComponent(c.body), '_blank', 'noopener');
      msg('Gmail opened in a new tab. Attach the PDF before you send. Use Download PDF if you have not saved it yet.');
    });
    $('mailto').addEventListener('click', function () {
      var c = compose(); if (!c) return;
      window.location.href = 'mailto:' + encodeURIComponent(c.to) + '?subject=' + encodeURIComponent(c.su) + '&body=' + encodeURIComponent(c.body);
      msg('Your mail app should open. Attach the PDF before you send.');
    });
    $('pdf').addEventListener('click', function () {
      try { Report.downloadPdf(getRec(), opts()); msg('PDF downloaded.'); } catch (e) { msg(e.message, true); }
    });
    // Share PDF needs a browser that can share files (most phones). Where it cannot, the button stays hidden.
    try {
      var probe = new File([''], 'x.pdf', { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [probe] })) {
        $('share').style.display = '';
        $('share').addEventListener('click', async function () {
          try {
            var rec = getRec(), o = opts(), file = new File([Report.pdfBlob(rec, o)], Report.fileName(rec, o), { type: 'application/pdf' });
            await navigator.share({ files: [file], title: 'Screening report ' + Report.reportNo(rec), text: 'Screening report ' + Report.reportNo(rec) });
            msg('Shared.');
          } catch (e) { if (e && e.name !== 'AbortError') msg(e.message || 'Sharing did not work.', true); }
        });
      }
    } catch (e) { /* file sharing is not available here */ }
  }

  root.Share = { html: html, wire: wire };
})(typeof window !== 'undefined' ? window : globalThis);
