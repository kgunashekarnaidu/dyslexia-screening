/* Saved screenings: login, save, list, delete.

   Two modes, chosen by docs/js/firebase-config.js:
     local  no Firebase config. Records stay in this browser (localStorage). No login.
     cloud  Firebase Authentication and Firestore (free Spark plan). Each user sees only
            their own records, enforced by the rules in firestore.rules.

   Only the summary is stored: code, optional name, sex and class, age, note, the checklist answers, scores and the model set.
   Pictures and eye-tracking files are never stored. */
(function (root) {
  'use strict';

  var FB_VERSION = '10.14.1';
  var FB_BASE = 'https://www.gstatic.com/firebasejs/' + FB_VERSION + '/';
  var LS_KEY = 'dyslexia_screenings_v1';
  var cfg = root.FIREBASE_CONFIG || null;
  var cloud = !!(cfg && cfg.apiKey && cfg.projectId);
  var A = null, F = null, auth = null, db = null;      // firebase modules and handles
  var user = null, listeners = [];

  var FIELDS = ['code', 'age', 'notes', 'createdAt', 'model_version', 'pw', 'pr', 'fz', 'nLetters', 'flagged', 'nFixations', 'perLetter', 'which', 'verdict'];

  // Name and sex are optional, and are added to a record only when they were filled in. A record without them keeps
  // exactly the fields it always had, so saving still works if the Firestore rules have not been updated yet.
  // Keep only the known fields, and drop file names so no names leak into a saved record.
  function clean(rec) {
    var o = {};
    FIELDS.forEach(function (k) { o[k] = rec[k] === undefined ? null : rec[k]; });
    o.code = String(o.code || '').slice(0, 20);
    o.notes = String(o.notes || '').slice(0, 300);
    var nm = String(rec.childName || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (nm) o.childName = nm;
    if (['Female', 'Male', 'Other'].indexOf(rec.sex) >= 0) o.sex = rec.sex;
    // Who ran the screening. The login email comes from the signed-in account, never from the form, and the Firestore rules check it too.
    var sn = String(rec.screenerName || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (sn) o.screenerName = sn;
    var og = String(rec.organisation || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (og) o.organisation = og;
    var cl = String(rec.className || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (cl) o.className = cl;
    if (typeof rec.quiz === 'string' && /^[01-]{10}$/.test(rec.quiz) && rec.quiz !== '----------') o.quiz = rec.quiz;
    if (cloud && user && user.email) o.screenedBy = String(user.email).slice(0, 100);
    o.perLetter = (rec.perLetter || []).slice(0, 60).map(function (r) { return { label: r.label, w: r.w }; });
    return o;
  }

  function emit() { listeners.forEach(function (f) { try { f(user); } catch (e) { /* ignore */ } }); }

  var ready = (async function () {
    if (!cloud) { user = { email: 'this browser', local: true }; return; }
    A = await import(FB_BASE + 'firebase-auth.js');
    F = await import(FB_BASE + 'firebase-firestore.js');
    var M = await import(FB_BASE + 'firebase-app.js');
    var app = M.initializeApp(cfg);
    auth = A.getAuth(app); db = F.getFirestore(app);
    await new Promise(function (resolve) {
      var first = true;
      A.onAuthStateChanged(auth, function (u) {
        user = u ? { email: u.email, uid: u.uid } : null;
        if (first) { first = false; resolve(); } else emit();
      });
    });
  })();
  var offline = false;
  // If cloud login was meant to be on but Firebase could not start (no internet), do not quietly fall back to browser storage:
  // records saved there would never reach the account. Screening still works, saving is switched off until the page is reloaded online.
  var readyOk = ready.catch(function (e) {
    Store.initError = e.message;
    if (cfg) { cloud = false; offline = true; user = null; } else { cloud = false; user = { email: 'this browser', local: true }; }
  });

  // ---------- friendly messages for the common Firebase errors
  function nice(e) {
    var c = (e && e.code) || '';
    var m = {
      'auth/invalid-credential': 'The email or password is not right.',
      'auth/wrong-password': 'The email or password is not right.',
      'auth/user-not-found': 'The email or password is not right.',
      'auth/invalid-email': 'That email address does not look right.',
      'auth/email-already-in-use': 'An account with that email already exists. Use Log in instead.',
      'auth/weak-password': 'Use a password with at least 6 characters.',
      'auth/missing-password': 'Enter a password.',
      'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
      'auth/network-request-failed': 'No internet connection, or it is blocked.',
      'auth/unauthorized-domain': 'This website address is not on the Firebase authorised domains list yet. See FIREBASE_SETUP.md, step 4.',
      'auth/operation-not-allowed': 'Email and password sign-in is not switched on in Firebase yet. See FIREBASE_SETUP.md, step 3.',
      'permission-denied': 'Firebase refused this request. Check that the rules in firestore.rules are published.'
    };
    return m[c] || (e && e.message) || 'Something went wrong.';
  }

  // ---------- local mode
  function lsRead() { try { return JSON.parse(root.localStorage.getItem(LS_KEY) || '[]'); } catch (e) { return []; } }
  function lsWrite(a) { root.localStorage.setItem(LS_KEY, JSON.stringify(a)); }

  var Store = {
    initError: null,
    ready: function () { return readyOk; },
    mode: function () { return cloud ? 'cloud' : (offline ? 'offline' : 'local'); },
    user: function () { return user; },
    canSave: function () { return offline ? false : (cloud ? !!(user && user.uid) : true); },
    onAuth: function (f) { listeners.push(f); },
    nice: nice,

    signIn: async function (email, pw) { try { await A.signInWithEmailAndPassword(auth, email, pw); } catch (e) { throw new Error(nice(e)); } },
    signUp: async function (email, pw) { try { await A.createUserWithEmailAndPassword(auth, email, pw); } catch (e) { throw new Error(nice(e)); } },
    signOut: async function () { await A.signOut(auth); },
    resetPassword: async function (email) { try { await A.sendPasswordResetEmail(auth, email); } catch (e) { throw new Error(nice(e)); } },

    save: async function (rec) {
      var o = clean(rec);
      if (!cloud) {
        var all = lsRead(); o.id = 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        all.push(o); lsWrite(all); return o.id;
      }
      if (!user || !user.uid) throw new Error('Log in first.');
      try {
        var ref = await F.addDoc(F.collection(db, 'users', user.uid, 'screenings'), o);
        return ref.id;
      } catch (e) { throw new Error(nice(e)); }
    },

    list: async function () {
      if (!cloud) return lsRead().sort(function (a, b) { return b.createdAt - a.createdAt; });
      if (!user || !user.uid) return [];
      try {
        var q = F.query(F.collection(db, 'users', user.uid, 'screenings'), F.orderBy('createdAt', 'desc'), F.limit(300));
        var snap = await F.getDocs(q);
        return snap.docs.map(function (d) { var r = d.data(); r.id = d.id; return r; });
      } catch (e) { throw new Error(nice(e)); }
    },

    remove: async function (id) {
      if (!cloud) { lsWrite(lsRead().filter(function (r) { return r.id !== id; })); return; }
      try { await F.deleteDoc(F.doc(db, 'users', user.uid, 'screenings', id)); } catch (e) { throw new Error(nice(e)); }
    },

    removeAll: async function () {
      if (!cloud) { lsWrite([]); return; }
      try {
        var snap = await F.getDocs(F.collection(db, 'users', user.uid, 'screenings'));
        for (var i = 0; i < snap.docs.length; i += 400) {
          var b = F.writeBatch(db);
          snap.docs.slice(i, i + 400).forEach(function (d) { b.delete(d.ref); });
          await b.commit();
        }
      } catch (e) { throw new Error(nice(e)); }
    },

    // CSV for a spreadsheet. A cell that starts with = + - or @ is prefixed so Excel will not treat it as a formula.
    toCsv: function (list, mask) {
      function cell(v) {
        var s = v === null || v === undefined ? '' : String(v);
        if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
        return '"' + s.replace(/"/g, '""') + '"';
      }
      function p(x) { return x === null || x === undefined ? '' : (x * 100).toFixed(1); }
      var R = root.Report;
      var head = ['date', 'time', 'screened_by', 'screener_name', 'organisation', 'child_name', 'child_code', 'class', 'sex', 'age', 'note', 'handwriting_score_pct', 'eye_score_pct', 'combined_score_pct', 'letters', 'letters_flagged', 'fixations', 'checklist_yes', 'checklist_answered', 'rescreen_on', 'model_set'];
      var lines = [head.join(',')];
      list.forEach(function (r) {
        var nm = r.childName ? (mask && R ? R.maskName(r.childName) : r.childName) : '', cd = mask && R && r.code ? R.maskCode(r.code) : r.code;
        var qi = R.quizInfo(r);
        lines.push([R.localDate(r.createdAt), R.localTime(r.createdAt), r.screenedBy, r.screenerName, r.organisation, nm, cd, r.className, r.sex, r.age, r.notes, p(r.pw), p(r.pr), p(r.fz), r.nLetters, r.flagged, r.nFixations, qi ? qi.yes : '', qi ? qi.ans : '', R.followUp(r).ymd, r.model_version].map(cell).join(','));
      });
      return lines.join('\r\n') + '\r\n';
    },

    // ---------- small login panel, used on the Screening and History pages
    mountAuth: function (el, onChange) {
      function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
      function draw() {
        if (!el.isConnected) return;
        if (offline) {
          el.innerHTML = '<p class="small muted">You are offline, so saving and the history are switched off. Screening still works. Connect to the internet and reload the page to log in.</p>';
          return;
        }
        if (!cloud) {
          el.innerHTML = '<p class="small muted">Cloud login is not switched on for this site, so saved screenings stay in this browser only. They are lost if you clear the browser data.' + (Store.initError ? ' (Firebase did not start: ' + esc(Store.initError) + ')' : '') + '</p>';
          return;
        }
        if (user && user.uid) {
          el.innerHTML = '<p class="row small">Signed in as <b>' + esc(user.email) + '</b> <button class="btn ghost" type="button" id="auth-out">Log out</button></p>';
          el.querySelector('#auth-out').addEventListener('click', function () { Store.signOut(); });
          return;
        }
        el.innerHTML = '<div class="authbox"><div class="authfields"><div><label for="auth-email">Email</label><input id="auth-email" type="text" autocomplete="username"></div>' +
          '<div><label for="auth-pw">Password</label><input id="auth-pw" type="password" autocomplete="current-password"></div></div>' +
          '<p class="row"><button class="btn" type="button" id="auth-in">Log in</button> <button class="btn ghost" type="button" id="auth-up">Create account</button> <button class="btn ghost" type="button" id="auth-reset">Forgot password</button></p>' +
          '<p id="auth-msg" class="small" role="status"></p></div>';
        var msg = el.querySelector('#auth-msg');
        function go(fn, okText) {
          var em = el.querySelector('#auth-email').value.trim(), pw = el.querySelector('#auth-pw').value;
          msg.className = 'small muted'; msg.textContent = 'Working...';
          fn(em, pw).then(function () { if (okText) { msg.className = 'small'; msg.textContent = okText; } }, function (e) { msg.className = 'small err'; msg.textContent = e.message; });
        }
        el.querySelector('#auth-in').addEventListener('click', function () { go(Store.signIn); });
        el.querySelector('#auth-up').addEventListener('click', function () { go(Store.signUp); });
        el.querySelector('#auth-reset').addEventListener('click', function () {
          if (!el.querySelector('#auth-email').value.trim()) { msg.className = 'small err'; msg.textContent = 'Type your email first, then click Forgot password.'; return; }
          go(function (em) { return Store.resetPassword(em); }, 'If that email has an account, a reset link is on its way. Check the spam folder too.');
        });
      }
      Store.ready().then(function () { draw(); });
      Store.onAuth(function (u) { draw(); if (onChange) onChange(u); });
      if (onChange) Store.ready().then(function () { onChange(user); });
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Store; else root.Store = Store;
})(typeof window !== 'undefined' ? window : globalThis);
