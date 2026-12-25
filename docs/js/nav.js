(function(){
  var pages=[['index.html','Home'],['screening.html','Screening'],['history.html','History'],['how-it-works.html','How it works'],['results.html','Results'],['limitations.html','Limitations'],['next-steps.html','Next steps'],['team.html','Team and privacy']];
  var here=location.pathname.split('/').pop()||'index.html';
  var nav=pages.map(function(p){return '<a href="'+p[0]+'"'+(p[0]===here?' class="on"':'')+'>'+p[1]+'</a>';}).join('');
  var h=document.createElement('header');h.className='site';
  h.innerHTML='<div class="wrap"><a class="brand" href="index.html">Dyslexia Risk Screening</a><nav>'+nav+'</nav></div>';
  document.body.insertBefore(h,document.body.firstChild);
  var f=document.createElement('footer');f.className='site';
  f.innerHTML='<div class="wrap">Research prototype from a final-year project at Godavari Institute of Engineering and Technology, Rajahmundry. It is not a medical device and does not give a diagnosis. Pictures and eye-tracking files never leave your device.</div>';
  document.body.appendChild(f);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
  var ip = null;
  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault(); ip = ev;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost sm noprint installbtn'; b.textContent = 'Install app';
    b.addEventListener('click', function () { ip.prompt(); ip.userChoice.then(function () { b.remove(); ip = null; }); });
    var n2 = document.querySelector('header.site .wrap'); if (n2) n2.appendChild(b);
  });
})();
