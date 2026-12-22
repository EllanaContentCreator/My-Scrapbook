/* Start-up */
'use strict';
const _go = ACT.go;
ACT.go = el => { if (el.dataset.to === 'affirm') S.ui.affId = null; if (el.dataset.to !== 'studio' && S.ui.preview) { S.ui.preview = null; applyLook(); } _go(el); };
async function onReady() {
  try { await InboxDisk.init(); } catch (e) { toast('Your waiting inbox could not be opened. Existing scrapbook pages are safe.', 'warn'); }
  applyLook();
  S.route = parseHash(location.hash);
  render();
  setSyncBadge();
  if (!S.settings.name && !S.settings.welcomed) setTimeout(async () => { const n = await askText('Welcome to your scrapbook', '', { placeholder: 'Your first name', hint: 'What should I call you? Your name goes on the cover. You can change it any time.', ok: 'Begin', max: 30 }); Store.saveSettings(n ? { name: n, welcomed: true } : { welcomed: true }); render(); }, 600);
  setTimeout(() => {
    try { ensureAffirmations(); } catch (e) { /* shown on the affirmation screen */ }
    try { ensureWeekly(); } catch (e) { /* tried again next visit */ }
    try { magicSync(false); } catch (e) { /* next visit */ }
    try { inboxIntake(); } catch (e) { /* shared things wait until next time */ }
  }, 400);
  setInterval(() => { try { magicSync(false); ensureAffirmations(); if (S.route.name === 'home' && !isTyping() && !document.querySelector('#modal-root > *, #drawer-root > *')) render(); } catch (e) { /* next tick */ } }, 10 * 60 * 1000);
}
window.addEventListener('error', () => { if (!S.ready) { S.loadNote = 'Something went wrong while opening. Please reload the page.'; renderLoading(); } });
Store.init().catch(() => { S.loadNote = 'Your scrapbook could not be opened. Please reload the page.'; renderLoading(); });
/* Shrinks affirmation lettering until it sits inside its space on the artwork. */
function fitPosters() {
  $$('.poster-text').forEach(box => {
    const p = box.firstElementChild; if (!p) return;
    box.style.fontSize = ''; let size = parseFloat(getComputedStyle(box).fontSize), n = 0;
    while ((p.scrollHeight > box.clientHeight || p.scrollWidth > box.clientWidth) && size > 9 && n++ < 60) { size *= 0.95; box.style.fontSize = size + 'px'; }
  });
}
['affirm', 'past'].forEach(k => { const v = VIEWS[k], old = v.after; v.after = function () { if (old) old.apply(this, arguments); fitPosters(); try { document.fonts.ready.then(fitPosters); } catch (e) { /* fits on next draw */ } }; });
window.addEventListener('resize', () => { if (S.route.name === 'affirm' || S.route.name === 'past') fitPosters(); });

if ('serviceWorker' in navigator && window.top === window && (location.protocol === 'https:' || location.hostname === 'localhost')) { window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* still works online */ }); }); }

/* Install as a real app: a clear button instead of hunting through browser menus. */
(function () {
  const standalone = () => (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches)) || navigator.standalone === true;
  let deferred = null, bar = null;
  const android = /Android/i.test(navigator.userAgent);
  const chromeLink = 'intent://' + location.host + location.pathname + '#Intent;scheme=https;package=com.android.chrome;end';
  function hide() { if (bar) { bar.remove(); bar = null; } }
  function show() {
    if (bar || standalone() || window.top !== window) return;
    try { if (sessionStorage.getItem('install-later')) return; } catch (e) { /* show it */ }
    bar = document.createElement('div'); bar.className = 'install-bar';
    bar.innerHTML = '<img src="icon-192.png" alt=""><div class="install-txt"><b>Install as an app</b><span>Full screen, own icon, works offline</span></div><button class="btn sm" data-act="install-app">Install</button><button class="install-x" data-act="install-later" aria-label="Not now">×</button>';
    document.body.appendChild(bar);
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; show(); });
  window.addEventListener('appinstalled', () => { deferred = null; hide(); toast('Installed. Open it from the new icon on your home screen.', '', 6000); });
  ACT['install-later'] = () => { try { sessionStorage.setItem('install-later', '1'); } catch (e) { /* fine */ } hide(); };
  ACT['install-app'] = async () => {
    if (deferred) { const d = deferred; deferred = null; d.prompt(); try { const r = await d.userChoice; if (r && r.outcome === 'accepted') hide(); } catch (e) { /* closed */ } return; }
    openModal('<h2>Install the app</h2>' +
      (android
        ? '<p>This browser can only make a plain shortcut. To get the real app, open this page in Chrome, then tap the <b>Install</b> button there.</p><a class="btn wide" href="' + chromeLink + '">Open in Chrome</a><p class="hint">If you are already in Chrome: tap the three dots at the top right, then <b>Add to Home screen</b>, then choose <b>Install</b> (not “Create shortcut”).</p>'
        : '<p><b>iPhone or iPad:</b> open this page in Safari, tap the Share button, then <b>Add to Home Screen</b>.</p><p><b>Computer:</b> in Chrome or Edge, click the install icon at the right of the address bar.</p>') +
      '<div class="modal-btns"><button class="btn ghost sm" data-act="close-top">Close</button></div>');
  };
  window.addEventListener('load', () => setTimeout(show, 1500));
})();

