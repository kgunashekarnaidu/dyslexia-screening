(function(){
  var pages=[['index.html','Home'],['screening.html','Screening'],['history.html','History']];
  var here=location.pathname.split('/').pop()||'index.html';
  var nav=pages.map(function(p){return '<a href="'+p[0]+'"'+(p[0]===here?' class="on" aria-current="page"':'')+'>'+p[1]+'</a>';}).join('');
  var h=document.createElement('header');h.className='site';
  h.innerHTML='<div class="wrap"><a class="brand" href="index.html"><svg viewBox="0 0 26 26" aria-hidden="true"><path d="M3 18 9 8l6 9 8-12" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="3" cy="18" r="2.4" fill="#F2B544"/><circle cx="9" cy="8" r="3.2" fill="#F2B544"/><circle cx="15" cy="17" r="2.4" fill="#F2B544"/><circle cx="23" cy="5" r="3.6" fill="#F2B544"/></svg><span>Dyslexia Risk Screening</span></a><nav>'+nav+'</nav></div>';
  var sk=document.querySelector('a.skip');document.body.insertBefore(h,sk?sk.nextSibling:document.body.firstChild);
  var f=document.createElement('footer');f.className='site';
  f.innerHTML='<div class="wrap"><p class="footlinks"><a href="privacy.html">Privacy and about</a><a href="consent.html">Consent sheet</a><a href="mailto:gunashekarkhandapu@gmail.com">Contact</a></p>A screening aid. It is not a medical device and does not give a diagnosis. Pictures and eye-tracking files never leave your device. Godavari Institute of Engineering and Technology, Rajahmundry.</div>';
  document.body.appendChild(f);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
  // On the screening page, fetch the models while the person fills in the form, so the first Run is quick
  // and the page works offline afterwards. Skipped when the browser asks to save data.
  if (here === 'screening.html' && !(navigator.connection && navigator.connection.saveData)) {
    var warm = function () { ['models/cnn.onnx', 'models/lstm.onnx', 'models/letter_gate.onnx', 'vendor/ort-wasm-simd-threaded.mjs', 'vendor/ort-wasm-simd-threaded.wasm'].forEach(function (f) { fetch(f).catch(function () {}); }); };
    window.addEventListener('load', function () { (window.requestIdleCallback || function (fn) { setTimeout(fn, 1500); })(warm); });
  }
  var ip = null;
  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault(); ip = ev;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost sm noprint installbtn'; b.textContent = 'Install app';
    b.addEventListener('click', function () { ip.prompt(); ip.userChoice.then(function () { b.remove(); ip = null; }); });
    var n2 = document.querySelector('footer.site .wrap'); if (n2) { b.style.marginTop = '16px'; n2.appendChild(b); }
  });
})();
