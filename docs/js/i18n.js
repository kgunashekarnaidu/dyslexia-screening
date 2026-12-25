/* Language switcher for the pages people use (home, screening, history, next steps).
   English is the source text. A dictionary (i18n-data.js) maps each English sentence to Telugu and Hindi.
   The page is translated by swapping text nodes, so the English code and the English page stay the reference
   and any sentence without an entry simply stays in English. A sentence that changes with numbers is written with
   {0}, {1} ... placeholders. The translations are drafts: they have not been checked by a native speaker. */
(function (root) {
  'use strict';
  var KEY = 'dys_lang', NAMES = { en: 'English', te: 'తెలుగు', hi: 'हिन्दी' }, LOCALE = { en: undefined, te: 'te-IN', hi: 'hi-IN' };
  var CODES = ['en', 'te', 'hi'];
  var exact = { te: {}, hi: {} }, pats = { te: [], hi: [] }, orig = new WeakMap(), missing = [];
  var lang = 'en';
  try { var saved = root.localStorage.getItem(KEY); if (NAMES[saved]) lang = saved; } catch (e) { /* storage blocked */ }

  function norm(s) { return String(s).replace(/\s+/g, ' ').trim(); }
  function reEsc(s) { return s.replace(/[.*+?^$()|[\]\\]/g, '\\$&'); }

  (root.I18N_DATA || []).forEach(function (row) {
    var en = norm(row[0]);
    [1, 2].forEach(function (i) {
      var code = CODES[i], tr = row[i];
      if (!tr) return;
      if (en.indexOf('{') < 0) { exact[code][en] = tr; return; }
      var order = [], src = reEsc(en).replace(/\{(n?)(\d)\}/g, function (m, n, d) { order.push(+d); return n ? '(\\d[\\d,.]*)' : '(.+?)'; });
      pats[code].push({ re: new RegExp('^' + src + '$'), order: order, tr: tr, weight: en.replace(/\{n?\d\}/g, '').length });
    });
  });
  CODES.slice(1).forEach(function (c) { pats[c].sort(function (a, b) { return b.weight - a.weight; }); });

  function lookup(code, s) {
    var k = norm(s);
    if (exact[code][k] !== undefined) return exact[code][k];
    var ps = pats[code];
    for (var i = 0; i < ps.length; i++) {
      var m = ps[i].re.exec(k);
      if (!m) continue;
      var vals = {};
      ps[i].order.forEach(function (d, j) { var g = m[j + 1], t = lookup(code, g); vals[d] = t === null ? g : t; });
      return ps[i].tr.replace(/\{(\d)\}/g, function (x, d) { return vals[d] === undefined ? x : vals[d]; });
    }
    return null;
  }

  function t(s) { return lang === 'en' ? s : (lookup(lang, s) || s); }

  var SKIP = { SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1, NOSCRIPT: 1 };
  function skipped(el) { for (; el; el = el.parentElement) if (SKIP[el.tagName] || (el.hasAttribute && el.hasAttribute('data-notr'))) return true; return false; }

  function doText(n) {
    var rec = orig.get(n), cur = n.nodeValue, en = (rec && cur === rec.tr) ? rec.en : cur;
    if (!n.parentElement || skipped(n.parentElement)) return;
    if (lang === 'en') { if (rec && cur === rec.tr) { n.nodeValue = rec.en; } orig.delete(n); return; }
    if (!/[A-Za-z]/.test(en)) return;
    var tr = lookup(lang, en);
    if (tr === null) { var k = norm(en); if (missing.indexOf(k) < 0) missing.push(k); return; }
    var lead = (en.match(/^\s*/) || [''])[0], trail = (en.match(/\s*$/) || [''])[0], val = lead + tr + trail;
    if (val === cur) { orig.set(n, { en: en, tr: val }); return; }
    orig.set(n, { en: en, tr: val }); n.nodeValue = val;
  }
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  function doAttrs(el) {
    if (!el.getAttribute || skipped(el)) return;
    ATTRS.forEach(function (a) {
      if (!el.hasAttribute(a)) return;
      var store = 'data-en-' + a, en = el.hasAttribute(store) ? el.getAttribute(store) : el.getAttribute(a);
      if (!/[A-Za-z]/.test(en)) return;
      if (lang === 'en') { if (el.hasAttribute(store)) { el.setAttribute(a, en); el.removeAttribute(store); } return; }
      var tr = lookup(lang, en);
      if (tr === null) { var k = norm(en); if (missing.indexOf(k) < 0) missing.push(k); return; }
      el.setAttribute(store, en); el.setAttribute(a, tr);
    });
  }
  function walk(root0) {
    if (root0.nodeType === 3) { doText(root0); return; }
    if (root0.nodeType !== 1) return;
    doAttrs(root0);
    var w = document.createTreeWalker(root0, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
  }

  var origTitle = null;
  function doTitle() {
    if (origTitle === null) origTitle = document.title;
    document.title = lang === 'en' ? origTitle : origTitle.split(' | ').map(function (p) { return lookup(lang, p) || p; }).join(' | ');
  }

  var BANNER = 'Draft translation. This text has not been checked by a native speaker, so the English page is the reference. Only the home, screening, history and next steps pages are translated. The PDF report and the other pages stay in English.';
  function banner() {
    var b = document.getElementById('i18nbanner');
    if (lang === 'en') { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'i18nbanner'; b.className = 'i18nbanner noprint'; b.setAttribute('role', 'note');
      var h = document.querySelector('header.site'); (h && h.parentNode ? h.parentNode : document.body).insertBefore(b, h ? h.nextSibling : document.body.firstChild);
      b.textContent = BANNER;
    }
  }

  var obs = null;
  function start() {
    if (obs || !root.MutationObserver) return;
    obs = new MutationObserver(function (list) {
      if (lang === 'en') return;
      list.forEach(function (m) {
        if (m.type === 'characterData') { var r = orig.get(m.target); if (!r || m.target.nodeValue !== r.tr) doText(m.target); }
        else m.addedNodes.forEach(function (n) { walk(n); });
      });
    });
    obs.observe(document.body, { childList: true, characterData: true, subtree: true });
  }

  function apply() {
    document.documentElement.setAttribute('lang', lang);
    banner(); doTitle();
    walk(document.body);
    var sel = document.getElementById('langsel'); if (sel) sel.value = lang;
  }
  function set(l) {
    if (!NAMES[l]) return;
    lang = l; try { root.localStorage.setItem(KEY, l); } catch (e) { /* ignore */ }
    apply();
    root.dispatchEvent(new CustomEvent('i18n-change', { detail: l }));
  }

  function init() {
    var h = document.querySelector('header.site .wrap');
    if (h && !document.getElementById('langsel')) {
      var s = document.createElement('select'); s.id = 'langsel'; s.className = 'langsel noprint'; s.setAttribute('aria-label', 'Language');
      CODES.forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = NAMES[c]; o.setAttribute('data-notr', ''); s.appendChild(o); });
      s.value = lang; s.addEventListener('change', function () { set(s.value); });
      h.appendChild(s);
    }
    apply(); start();
  }

  var api = { t: t, lang: function () { return lang; }, locale: function () { return LOCALE[lang]; }, set: set, missing: missing, lookup: lookup, norm: norm, init: init };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.I18N = api;
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init(); }
})(typeof window !== 'undefined' ? window : globalThis);
