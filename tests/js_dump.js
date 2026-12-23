// Runs the JS preprocessing on the shared cases and prints tensors for Python to compare.
const Core = require('../docs/js/core.js');
const cfg = require('../docs/models/config.json');
const cases = require('./cases.json');
const out = { images: [], images_auto: [], sequences: [], features: [] };
for (const c of cases.images) {
  const t = Core.prepareImage(Float32Array.from(c.data), c.w, c.h, cfg.cnn.size, false);
  out.images.push(Array.from(t));
  const a = Core.prepareImage(Float32Array.from(c.data), c.w, c.h, cfg.cnn.size, 'auto');
  out.images_auto.push({ t: Array.from(a), flipped: a.flipped });
}
for (const s of cases.sequences) {
  out.sequences.push(Array.from(Core.prepareSequence(s, cfg.lstm).tensor));
  const f = Core.engineeredFeatures(s, cfg.lstm);
  out.features.push({ raw: f.raw, z: Array.from(f.tensor) });
}
require('fs').writeFileSync(__dirname + '/js_out.json', JSON.stringify(out));
