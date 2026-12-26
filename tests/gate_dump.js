// Reads gray images (JSON) and prints the letter-gate verdict for each.
const Core = require('../docs/js/core.js');
const items = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
console.log(JSON.stringify(items.map(c => Core.letterCheck(Float32Array.from(c.data), c.w, c.h))));
