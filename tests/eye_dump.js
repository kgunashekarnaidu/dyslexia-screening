// Reads CSV paths from argv and prints the recording-check verdict for each.
const fs = require('fs'), Core = require('../docs/js/core.js'), cfg = JSON.parse(fs.readFileSync(__dirname + '/../docs/models/config.json', 'utf8')).lstm;
const out = process.argv.slice(2).map(f => {
  const p = Core.parseCsv(fs.readFileSync(f, 'utf8'), cfg.columns);
  if (p.error) return { error: p.error };
  return Core.eyeCheck(p.rows, cfg);
});
console.log(JSON.stringify(out));
