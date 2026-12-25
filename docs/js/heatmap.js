/* Occlusion map: which parts of a letter the handwriting model relied on.
   An 8 by 8 square is blanked out at many positions. Where blanking lowers the model's
   confidence in its own answer the most, the map is hottest. It is a way for people to look
   at the model's behaviour, not proof that those strokes are the cause of a result. */
(function (root) {
  'use strict';
  var PATCH = 8, STEP = 2;

  function html(n) {
    return '<div class="card heatcard"><h3>What the model looked at</h3>' +
      '<p class="small muted">Each letter is shown twice: as the model saw it (32 by 32), and with warm colours over the strokes that mattered most to its answer. ' +
      'The map is made by hiding small squares and seeing how much the answer changes. It helps people look at the model\'s behaviour. It does not show why a child writes a letter a certain way, and it is not a measurement.</p>' +
      '<p id="heatstatus" class="small muted">Working out the maps for ' + n + ' letter' + (n > 1 ? 's' : '') + '...</p><div id="heatgrid" class="heatgrid"></div></div>';
  }

  // sess: ort session, tensor: Float32Array size*size, topIdx: class to explain. Returns {grid, base}
  async function compute(sess, tensor, size, topIdx) {
    var pos = [];
    for (var y = 0; y + PATCH <= size; y += STEP) for (var x = 0; x + PATCH <= size; x += STEP) pos.push([x, y]);
    var N = pos.length, batch = new Float32Array((N + 1) * size * size);
    batch.set(tensor, 0);
    for (var k = 0; k < N; k++) {
      var off = (k + 1) * size * size; batch.set(tensor, off);
      for (var yy = pos[k][1]; yy < pos[k][1] + PATCH; yy++) for (var xx = pos[k][0]; xx < pos[k][0] + PATCH; xx++) batch[off + yy * size + xx] = 0;
    }
    var out = await sess.run({ [sess.inputNames[0]]: new ort.Tensor('float32', batch, [N + 1, size, size, 1]) });
    var p = out[sess.outputNames[0]].data, C = p.length / (N + 1), base = p[topIdx];
    var acc = new Float32Array(size * size), cnt = new Float32Array(size * size);
    for (var j = 0; j < N; j++) {
      var drop = Math.max(0, base - p[(j + 1) * C + topIdx]);
      for (var y2 = pos[j][1]; y2 < pos[j][1] + PATCH; y2++) for (var x2 = pos[j][0]; x2 < pos[j][0] + PATCH; x2++) { acc[y2 * size + x2] += drop; cnt[y2 * size + x2]++; }
    }
    var grid = new Float32Array(size * size), mx = 0, i;
    for (i = 0; i < grid.length; i++) { grid[i] = cnt[i] ? acc[i] / cnt[i] : 0; if (grid[i] > mx) mx = grid[i]; }
    // mx under 0.02 means hiding any square barely moved the answer: report that instead of stretching noise to full colour
    return { grid: grid, max: mx, flat: mx < 0.02, base: base };
  }

  function draw(cv, tensor, res, size) {
    var S = 128, c = cv.getContext('2d'); cv.width = S * 2 + 8; cv.height = S;
    var tmp = document.createElement('canvas'); tmp.width = size; tmp.height = size;
    var t = tmp.getContext('2d'), img = t.createImageData(size, size), i;
    for (i = 0; i < size * size; i++) { var v = Math.round(255 * (1 - tensor[i])); img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
    t.putImageData(img, 0, 0);
    c.imageSmoothingEnabled = false; c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(tmp, 0, 0, S, S); c.drawImage(tmp, S + 8, 0, S, S);
    if (res.flat) return;
    var hm = document.createElement('canvas'); hm.width = size; hm.height = size;
    var h = hm.getContext('2d'), him = h.createImageData(size, size);
    for (i = 0; i < size * size; i++) {
      var a = res.grid[i] / res.max;
      him.data[i * 4] = 230; him.data[i * 4 + 1] = Math.round(120 - 90 * a); him.data[i * 4 + 2] = 20; him.data[i * 4 + 3] = Math.round(235 * Math.pow(a, 1.3));
    }
    h.putImageData(him, 0, 0);
    c.imageSmoothingEnabled = true; c.drawImage(hm, S + 8, 0, S, S);
  }

  var api = { html: html, compute: compute, draw: draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Heatmap = api;
})(typeof window !== 'undefined' ? window : globalThis);
