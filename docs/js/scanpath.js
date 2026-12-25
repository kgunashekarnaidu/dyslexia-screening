/* Draws the order and length of a child's fixations from the eye-tracking file.
   rows: [duration_ms, fix_x, fix_y, disp_x, disp_y] in time order.
   Dots are fixations (bigger means longer), lines show the order, colour runs from green (first) to red (last).
   The picture is for people to look at. The model does not use it. */
(function (root) {
  'use strict';
  var W = 760, H = 300, PAD = 24;

  function html() {
    return '<div class="scanpath"><p class="small muted"><b>Where the eyes went.</b> Each dot is one fixation and a bigger dot is a longer one. Lines show the order, from green (first) to red (last). Reading is left to right, so a line that jumps back to the left is a regression.</p>' +
      '<canvas id="scanpath" width="' + W + '" height="' + H + '" role="img" aria-label="Plot of the fixation points in reading order"></canvas></div>';
  }

  function draw(cv, rows) {
    var dpr = Math.min(2, (root.devicePixelRatio || 1));
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = '100%'; cv.style.maxWidth = W + 'px';
    var c = cv.getContext('2d'); c.scale(dpr, dpr);
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    var n = rows.length, minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity, maxd = 0;
    rows.forEach(function (r) { minx = Math.min(minx, r[1]); maxx = Math.max(maxx, r[1]); miny = Math.min(miny, r[2]); maxy = Math.max(maxy, r[2]); maxd = Math.max(maxd, r[0]); });
    var sx = (W - 2 * PAD) / Math.max(1, maxx - minx), sy = (H - 2 * PAD) / Math.max(1, maxy - miny);
    function X(v) { return PAD + (v - minx) * sx; }
    function Y(v) { return PAD + (v - miny) * sy; }          // screen coordinates: y grows downward
    function col(i) { var t = n > 1 ? i / (n - 1) : 0; return 'hsl(' + Math.round(130 - 130 * t) + ',70%,40%)'; }
    c.lineWidth = 1.5;
    for (var i = 1; i < n; i++) {
      c.strokeStyle = col(i); c.globalAlpha = 0.55;
      c.beginPath(); c.moveTo(X(rows[i - 1][1]), Y(rows[i - 1][2])); c.lineTo(X(rows[i][1]), Y(rows[i][2])); c.stroke();
    }
    c.globalAlpha = 0.85;
    for (var j = 0; j < n; j++) {
      var rad = 2.5 + 7 * Math.sqrt(rows[j][0] / maxd);
      c.fillStyle = col(j); c.beginPath(); c.arc(X(rows[j][1]), Y(rows[j][2]), rad, 0, 2 * Math.PI); c.fill();
    }
    c.globalAlpha = 1; c.fillStyle = '#061B3D'; c.font = '12px sans-serif';
    c.fillText('start', Math.max(2, X(rows[0][1]) - 12), Math.max(12, Y(rows[0][2]) - 12));
    c.fillText('end', Math.min(W - 24, X(rows[n - 1][1]) - 8), Math.min(H - 4, Y(rows[n - 1][2]) + 22));
  }

  var api = { html: html, draw: draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Scanpath = api;
})(typeof window !== 'undefined' ? window : globalThis);
