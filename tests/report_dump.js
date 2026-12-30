// Prints what the report and the email text show for one record, masked and unmasked, as JSON.
const R = require('../docs/js/report.js');
const rec = { code: 'C-013', childName: 'Ravi Kumar Naidu', sex: 'Female', age: 9, notes: 'Class 4B, Ravi school', createdAt: Date.UTC(2026, 11, 30, 10, 0, 0), model_version: 'final',
  pw: 0.62, pr: null, fz: null, nLetters: 2, flagged: 1, nFixations: null, perLetter: [{ label: 'Normal', w: 0.2 }, { label: 'Reversal', w: 0.9 }] };
const out = {
  codes: ['C-013', 'C14', 'AB12345', 'A', '', null].map(c => R.maskCode(c)),
  names: ['Ravi Kumar', 'Ravi', '  Ravi   Kumar Naidu ', '', null].map(n => R.maskName(n)),
  masked_text: R.summaryText(rec, { mask: true }), full_text: R.summaryText(rec, { mask: false }),
  masked_html: R.html(rec, { mask: true }), full_html: R.html(rec, {}),
  file_masked: R.fileName(rec, { mask: true }), file_full: R.fileName(rec),
  no1: R.reportNo(rec), no2: R.reportNo(Object.assign({}, rec)),
  steps: [0.1, 0.5, 0.45, 0.9].map(p => R.nextStep(Object.assign({}, rec, { pw: p })))
};
console.log(JSON.stringify(out));
