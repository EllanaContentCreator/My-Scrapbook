/* Start-up */
'use strict';
const _go = ACT.go;
ACT.go = el => { if (el.dataset.to === 'affirm') S.ui.affId = null; if (el.dataset.to !== 'studio' && S.ui.preview) { S.ui.preview = null; applyLook(); } _go(el); };
function onReady() {
  applyLook();
  S.route = parseHash(location.hash);
  render();
  setSyncBadge();
  if (!S.settings.name && !S.settings.welcomed) setTimeout(async () => { const n = await askText('Welcome to your scrapbook', '', { placeholder: 'Your first name', hint: 'What should I call you? Your name goes on the cover. You can change it any time.', ok: 'Begin', max: 30 }); Store.saveSettings(n ? { name: n, welcomed: true } : { welcomed: true }); render(); }, 600);
  setTimeout(() => {
    try { ensureAffirmations(); } catch (e) { /* shown on the affirmation screen */ }
    try { ensureWeekly(); } catch (e) { /* tried again next visit */ }
  }, 400);
  setInterval(() => { try { ensureAffirmations(); if (S.route.name === 'home' && !isTyping() && !document.querySelector('#modal-root > *, #drawer-root > *')) render(); } catch (e) { /* next tick */ } }, 10 * 60 * 1000);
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

if ('serviceWorker' in navigator && window.top === window && location.protocol === 'https:') { window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* still works online */ }); }); }
