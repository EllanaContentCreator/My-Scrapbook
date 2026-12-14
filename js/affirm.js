/* Affirmation sanctuary */
'use strict';
const AFF_ART = {
  sunset: { name: 'Coastal sunset', filter: 'none' },
  golden: { name: 'Golden sunrise', filter: 'sepia(0.3) saturate(1.45) hue-rotate(-8deg) brightness(1.03)' },
  rose: { name: 'Pink clouds', filter: 'hue-rotate(14deg) saturate(1.2) brightness(1.02)' },
  lavender: { name: 'Lavender dusk', filter: 'hue-rotate(-22deg) saturate(1.1) brightness(0.99)' },
  pearl: { name: 'Pearl morning', filter: 'saturate(0.62) brightness(1.05) contrast(0.97)' }
};
const AFF_THEMES = ['gratitude', 'confidence', 'happiness', 'creativity', 'abundance', 'self-love', 'peace', 'personal growth'];
const AFF_LIBRARY = [
  'I am grateful for the *beautiful life* I am creating.', "Look how far you've come. *The best* is still to come.", 'My imagination is a gift, and my possibilities are *endless*.',
  'The little things are often the *biggest blessings*.', 'I am proud of who I am and excited about *who I am becoming*.', 'Life is filled with *beautiful possibilities*.',
  'Today I choose *joy*, one small moment at a time.', 'I welcome calm into my day like *a gentle tide*.', 'My creativity flows *freely* and brings good things my way.',
  'I am worthy of rest, of love, and of *lovely surprises*.', 'There is *so much good* already here.', 'I trust the timing of *my own unfolding*.',
  'I bloom at *my own pace*, and that is enough.', 'Small steps still carry me *somewhere wonderful*.', 'I give myself the same kindness I *give to others*.',
  'My home, my heart and my days are *full of love*.', 'I notice the *magic* tucked into ordinary days.', 'Good things are *finding their way* to me.',
  'I am allowed to be a *masterpiece* and a work in progress.', 'Today, I let *peace* lead the way.', 'What I create matters, and it *makes people smile*.',
  'I am open to *abundance* in every form.', 'My story is still being written, and *I hold the pen*.', 'I breathe in *calm* and breathe out what I cannot control.',
  'I celebrate *every little win* today.', 'I am *exactly where* I need to be.', 'My heart knows the way, and *I trust it*.',
  'I carry *sunshine* with me, whatever the weather.', 'I honour how far I have come with *a grateful heart*.', 'Every day I grow a little more *into myself*.',
  'I make room for *wonder* today.', 'I am *enough*, just as I am, right now.', 'Kindness I give returns to me in *beautiful ways*.',
  'I choose to see *the beauty* in today.', 'My dreams are valid, and *I am capable* of reaching them.', 'I let go gently and *make space* for new joy.'
];
function affDoc(id) { const a = S.affirmations.get(id); return a ? Object.assign({ id }, a) : null; }
function currentAffirmation() {
  const now = bneNow(), r = S.settings.routine;
  const pm = affDoc(now.iso + '-pm'), am = affDoc(now.iso + '-am');
  if (pm && now.mins >= hmToMins(r.evening)) return pm;
  return am || pm || null;
}
function recentAffTexts(n) { return Array.from(S.affirmations.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, n || 40).map(a => String(a.text || '').replace(/\*/g, '')); }
function pickLibrary() {
  const used = new Set(recentAffTexts(60)); const free = AFF_LIBRARY.filter(t => !used.has(t.replace(/\*/g, '')));
  const pool = free.length ? free : AFF_LIBRARY; return pool[hashNum(todayISO() + pool.length + S.affirmations.size) % pool.length];
}
function pickArt(seed) { const keys = Object.keys(AFF_ART); return keys[hashNum(seed) % keys.length]; }
let affBusy = false;
function lovedAffs() {
  const mine = (S.settings.loved || []).map(String);
  const favs = Array.from(S.affirmations.values()).filter(x => x.fav).map(x => String(x.text).replace(/\*/g, ''));
  return Array.from(new Set(mine.concat(favs))).slice(-24);
}
ACT['loved-add'] = async () => {
  const t = await askText('An affirmation I love', '', { multiline: true, rows: 3, placeholder: 'Type or paste one you love…', hint: 'Your new morning affirmations will take after the ones you love, without repeating them.', ok: 'Keep it' });
  if (!t) return; Store.saveSettings({ loved: (S.settings.loved || []).concat([t.slice(0, 240)]).slice(-40) }); render(); toast('Kept. Tomorrow morning will take after it', 'ok', 3500);
};
ACT['loved-del'] = el => { const l = (S.settings.loved || []).slice(); l.splice(+el.dataset.i, 1); Store.saveSettings({ loved: l }); render(); };
async function makeAffirmation(slot, force) {
  const now = bneNow(); const id = now.iso + '-' + slot;
  if (affBusy) return null; if (!force && S.affirmations.has(id)) return affDoc(id);
  affBusy = true;
  try {
    const theme = AFF_THEMES[hashNum(id + (force ? Date.now() : '')) % AFF_THEMES.length];
    const todays = memList().filter(m => m.when && m.when.date === now.iso).map(m => m.title).filter(Boolean).slice(0, 6);
    const recent = recentAffTexts(40);
    let text = null, intro = slot === 'pm' ? 'A gentle thought for tonight' : 'A gentle reminder for today', source = 'library';
    const prompt = 'Write ONE short ' + (slot === 'pm' ? 'evening reflection' : 'morning affirmation') + ' for a private scrapbook belonging to a woman named ' + (S.settings.name || 'her') + '.\n' +
      'Theme to lean towards: ' + theme + '. Tone: warm, gentle, sincere, feminine, never preachy. 8 to 16 words. Australian spelling. First or second person. No hashtags, emoji or quotation marks.\n' +
      'Wrap the two or three most uplifting words in *asterisks* (exactly one pair).\n' +
      (slot === 'pm' ? (todays.length ? 'Today her scrapbook pages were titled: ' + todays.join('; ') + '. The reflection may echo the spirit of the day in a general way, but must NOT state events or feelings as facts and must not name people.\n' : 'Nothing was recorded today, so keep it restful and general.\n') : '') +
      'It must be clearly different in wording and idea from all of these recent ones:\n- ' + (recent.length ? recent.join('\n- ') : '(none yet)') + '\n' +
      (lovedAffs().length ? 'She has told us she LOVES these. Match their voice, rhythm and warmth, but never reuse their wording or central image:\n- ' + lovedAffs().join('\n- ') + '\n' : '') +
      'Also give "intro": a 4 to 6 word lead-in such as "A gentle reminder for today".\nReply with only JSON: {"text": "...", "intro": "..."}';
    const r = await askClaude(prompt, { tier: 'quick' });
    if (r.ok && r.value && typeof r.value.text === 'string' && r.value.text.trim().length > 8 && r.value.text.length < 200) {
      text = r.value.text.trim().replace(/^["“]|["”]$/g, ''); if (typeof r.value.intro === 'string' && r.value.intro.length < 60) intro = r.value.intro.trim().replace(/[.♡]+$/, ''); source = 'claude';
    }
    if (!text) text = pickLibrary();
    if (S.affirmations.has(id) && !force) return affDoc(id);
    const old = S.affirmations.get(id) || {};
    const doc = { text, intro, slot, date: now.iso, art: old.art || pickArt(id), fav: false, source, createdAt: new Date().toISOString() };
    Store.put('affirmations', id, doc);
    return Object.assign({ id }, doc);
  } finally { affBusy = false; }
}
async function ensureAffirmations() {
  const now = bneNow(), r = S.settings.routine; let made = false;
  if (r.affirmOn && now.mins >= hmToMins(r.morning) && !S.affirmations.has(now.iso + '-am')) { await makeAffirmation('am'); made = true; }
  if (r.eveningOn && now.mins >= hmToMins(r.evening) && !S.affirmations.has(now.iso + '-pm')) { await makeAffirmation('pm'); made = true; }
  if (made) requestRender();
}
function affTextHTML(text) { return esc(text).replace(/\*([^*]+)\*/g, '<em>$1</em>'); }
function affSizeClass(text) { const n = String(text).replace(/\*/g, '').length; return n < 46 ? 'xl' : n < 72 ? 'l' : n < 100 ? 'm' : 's'; }
function artFor(a) {
  if (a.art && a.art.indexOf('own:') === 0) { const p = getPhoto(a.art.slice(4)); if (p) return { custom: photoSrc(p, true), filter: 'none', name: 'My own artwork' }; }
  return AFF_ART[a.art] || AFF_ART.sunset;
}
function affLabel(a) { return a.slot === 'pm' ? "TONIGHT'S REFLECTION" : (a.date === todayISO() ? "TODAY'S AFFIRMATION" : 'AFFIRMATION'); }
let ribN = 0;
/* The words follow the curve of the painted ribbon and stay between its two sparkles. */
function ribbonSVG(label, straight) {
  const id = 'rib' + (++ribN); const long = label.length > 14;
  return '<svg class="poster-ribbon" viewBox="0 0 941 400" aria-hidden="true">' + (straight ? '<rect x="205" y="272" width="531" height="62" rx="10" fill="#b5688a" stroke="#e3c891" stroke-width="2"/>' : '') +
    '<path id="' + id + '" d="' + (straight ? 'M250 314 L706 314' : 'M250 337 Q478 293 706 337') + '" fill="none"/>' +
    '<text font-size="' + (long ? 37 : 39) + '"' + (long ? ' textLength="424" lengthAdjust="spacing"' : ' letter-spacing="5"') + '><textPath href="#' + id + '" startOffset="50%" text-anchor="middle"' + (long ? ' textLength="424" lengthAdjust="spacing"' : '') + '>' + esc(label) + '</textPath></text></svg>';
}
function posterHTML(a, mini) {
  const art = artFor(a);
  return '<div class="poster art' + (art.custom ? ' own' : '') + (mini ? ' mini' : '') + '">' +
    '<div class="poster-img" style="' + (art.custom ? 'background-image:url(&quot;' + esc(art.custom) + '&quot;)' : 'filter:' + art.filter) + '"></div>' + (art.custom ? '<div class="poster-veil"></div>' : '') +
    ribbonSVG(affLabel(a), art.custom) +
    '<p class="poster-intro script">' + esc(a.intro || 'A gentle reminder for today') + ' <svg viewBox="0 0 24 24" class="mini-heart" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0112 7.200 4.300 4.300 0 0119.500 10c0 5.400-7.500 10-7.500 10z"/></svg></p>' +
    '<div class="poster-text ' + affSizeClass(a.text) + '"><p>' + affTextHTML(a.text) + '</p></div>' +
    '<div class="poster-end"><span></span>' + icon('heart') + '<span></span></div>' +
    (mini ? '' : '<p class="poster-date">' + esc(fmtLong(a.date)) + '</p>') + '</div>';
}
VIEWS.affirm = {
  render() {
    const now = bneNow();
    let a = S.ui.affId ? affDoc(S.ui.affId) : null; if (!a) a = currentAffirmation();
    const am = affDoc(now.iso + '-am'), pm = affDoc(now.iso + '-pm');
    if (!a) {
      const early = now.mins < hmToMins(S.settings.routine.morning);
      return '<section class="plain-top art">' + header() + '</section><section class="pad"><div class="empty"><p class="script big">' + (affBusy ? 'Writing something lovely for you…' : early ? 'Good morning, early bird' : 'Your affirmation is on its way…') + '</p><p>' + (affBusy ? 'One moment.' : early ? 'Your new affirmation arrives at ' + esc(S.settings.routine.morning) + '. Would you like it now?' : 'Tap below to bring it in.') + '</p>' + (affBusy ? '' : '<button class="btn" data-act="aff-now">' + icon('sparkle') + "Bring today's affirmation</button>") + '<button class="btn ghost" data-act="go" data-to="past">' + icon('book') + 'Previous affirmations</button></div></section>' + footArt('one lovely thought at a time');
    }
    const isToday = a.date === now.iso;
    const tool = (act, ic, label) => '<button class="ptool" data-act="' + act + '">' + icon(ic) + '<span>' + label + '</span></button>';
    return '<section class="aff-top">' + header() + posterHTML(a) + '</section>' +
      '<section class="aff-actions">' +
      (isToday && am && pm ? '<div class="seg"><button class="' + (a.slot === 'am' ? 'on' : '') + '" data-act="aff-slot" data-id="' + am.id + '">' + icon('sun') + 'This morning</button><button class="' + (a.slot === 'pm' ? 'on' : '') + '" data-act="aff-slot" data-id="' + pm.id + '">' + icon('moon') + 'This evening</button></div>' : '') +
      (!isToday ? '<button class="linkbtn" data-act="aff-today">Back to today</button>' : '') +
      '<button class="btn wide' + (a.fav ? ' is-on' : '') + '" data-act="aff-fav" aria-pressed="' + (a.fav ? 'true' : 'false') + '">' + icon(a.fav ? 'heartfill' : 'heart') + '<span>' + (a.fav ? 'Saved in favourites' : 'Save to favourites') + '</span></button>' +
      '<button class="btn wide ghost" data-act="aff-scrap">' + icon(a.memId && getMem(a.memId) && !getMem(a.memId).deleted ? 'check' : 'plus') + '<span>' + (a.memId && getMem(a.memId) && !getMem(a.memId).deleted ? 'In your scrapbook — open page' : 'Add to scrapbook') + '</span></button>' +
      '<div class="ptools aff-tools">' + tool('go-past', 'book', 'Previous affirmations') + tool('aff-share', 'share', 'Share') + tool('aff-save', 'download', 'Save as picture') + tool('aff-wall', 'phone', 'Phone wallpaper') + tool('aff-art', 'palette', 'Change artwork') + tool('aff-new', 'wand', 'Different words') + '</div>' +
      '<p class="aff-source">' + (a.source === 'claude' ? 'Written for you this ' + (a.slot === 'pm' ? 'evening' : 'morning') + ' by Claude.' : a.source === 'chatgpt' ? 'Brought in from your daily inbox.' : a.source === 'mine' ? 'Your own words.' : 'From your scrapbook’s built-in collection.') + '</p>' +
      '</section>' + footArt('one lovely thought at a time');
  },
  after() { ensureAffirmations(); }
};
ACT['go-past'] = () => go('past');
ACT['aff-now'] = async () => { render(); const p = makeAffirmation('am', true); render(); await p; render(); };
ACT['aff-slot'] = el => { S.ui.affId = el.dataset.id; render(); };
ACT['aff-today'] = () => { S.ui.affId = null; render(); window.scrollTo(0, 0); };
function shownAff() { return (S.ui.affId && affDoc(S.ui.affId)) || currentAffirmation(); }
function patchAff(id, patch) { const a = S.affirmations.get(id); if (!a) return; Store.put('affirmations', id, Object.assign({}, a, patch)); }
ACT['aff-fav'] = () => { const a = shownAff(); if (!a) return; patchAff(a.id, { fav: !a.fav }); render(); toast(a.fav ? 'Removed from favourites' : 'Saved to your favourites', 'ok'); };
ACT['aff-new'] = async () => {
  const a = shownAff(); if (!a) return;
  const w = openModal('<h2 class="modal-title">Different words?</h2><p class="modal-text">I can write a fresh one for you, or you can write your own.</p><div class="modal-btns col"><button class="btn" data-k="new">' + icon('wand') + 'Write me a fresh one</button><button class="btn ghost" data-k="own">' + icon('pencil') + 'Write my own</button><button class="btn ghost" data-act="close-top">Keep this one</button></div>', 'small');
  w.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return; closeTop();
    if (b.dataset.k === 'own') { const v = await askText('Your own affirmation', String(a.text).replace(/\*/g, ''), { multiline: true, rows: 3, hint: 'Tip: put *stars* around the words you want in fancy writing.', ok: 'Use these words' }); if (v) { patchAff(a.id, { text: v, source: 'mine' }); render(); } return; }
    if (a.date !== todayISO()) { toast('Fresh words can only be written for today.', 'warn'); return; }
    const t = toast('Writing something lovely…', 'busy', 0); const keepArt = a.art; const n = await makeAffirmation(a.slot, true); t.remove(); if (n) patchAff(n.id, { art: keepArt }); render();
  });
};
ACT['aff-art'] = () => {
  const a = shownAff(); if (!a) return;
  const own = Array.from(S.photos.entries()).filter(([id, p]) => p.kind === 'art' && p.slot === 'affirm');
  const w = openSheet('<h2 class="sheet-title">Choose the artwork</h2><div class="artgrid">' + Object.keys(AFF_ART).map(k => '<button data-k="' + k + '" class="' + (a.art === k ? 'on' : '') + '"><i style="filter:' + AFF_ART[k].filter + '"></i><span>' + AFF_ART[k].name + '</span></button>').join('') + own.map(([id, p]) => '<button data-k="own:' + id + '" class="' + (a.art === 'own:' + id ? 'on' : '') + '"><i class="ownart" style="background-image:url(&quot;' + esc(photoSrc(p)) + '&quot;)"></i><span>My artwork</span></button>').join('') + '</div><button class="btn wide ghost" data-k="upload">' + icon('plus') + 'Use my own artwork</button><p class="sheet-sub">Have a picture made elsewhere (a sunset, a garden, a starry sky)? Add it here and your words will be placed over it.</p>');
  w.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === 'upload') { const ids = await addPhotosFlow({ kind: 'art', slot: 'affirm' }); if (ids.length) { patchAff(a.id, { art: 'own:' + ids[0] }); closeAllOverlays(); render(); } return; }
    patchAff(a.id, { art: b.dataset.k }); closeAllOverlays(); render();
  });
};

/* ----- drawing the poster as a picture ----- */
async function fontsReady() { try { await Promise.all(['600 80px "Cormorant Garamond"', '80px "Allura"', '800 40px "Nunito"', '600 40px "Caveat"'].map(f => document.fonts.load(f))); } catch (e) { /* fall back to system fonts */ } }
function layoutAff(ctx, text, maxW, size) {
  const head = getComputedStyle(document.documentElement).getPropertyValue('--head') || 'serif';
  const fN = '600 ' + size + 'px ' + head, fE = Math.round(size * 1.22) + 'px Allura, cursive';
  const tokens = []; String(text).split(/(\*[^*]+\*)/).forEach(part => { if (!part) return; const em = /^\*.*\*$/.test(part); (em ? part.slice(1, -1) : part).split(/\s+/).filter(Boolean).forEach(wd => tokens.push({ t: wd, em })); });
  const lines = []; let line = [], w = 0; const space = size * 0.27;
  tokens.forEach(tk => { ctx.font = tk.em ? fE : fN; tk.w = ctx.measureText(tk.t).width; if (line.length && w + space + tk.w > maxW) { lines.push({ items: line, w }); line = []; w = 0; } w += (line.length ? space : 0) + tk.w; line.push(tk); });
  if (line.length) lines.push({ items: line, w });
  return { lines, fN, fE, space, lh: size * 1.2 };
}
async function drawPoster(a, W) {
  await fontsReady();
  const art = artFor(a); const H = Math.round(W * 1290 / 941);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8ebe4'; ctx.fillRect(0, 0, W, H);
  if (art.custom) {
    try { const im = await loadImg(art.custom); const k = Math.max(W / im.width, H / im.height); ctx.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); } catch (e) { /* plain paper */ }
    const g = ctx.createRadialGradient(W / 2, H * 0.5, W * 0.1, W / 2, H * 0.5, W * 0.62); g.addColorStop(0, 'rgba(255,247,238,.92)'); g.addColorStop(0.7, 'rgba(255,247,238,.72)'); g.addColorStop(1, 'rgba(255,247,238,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else {
    const im = await loadImg('img/poster.webp'); ctx.filter = art.filter || 'none'; ctx.drawImage(im, 0, 0, W, H); ctx.filter = 'none';
  }
  const u = W / 941; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const label = a.slot === 'pm' ? "TONIGHT'S REFLECTION" : "TODAY'S AFFIRMATION";
  if (art.custom) { ctx.fillStyle = '#b5688a'; ctx.beginPath(); ctx.roundRect(205 * u, 272 * u, 531 * u, 62 * u, 10 * u); ctx.fill(); }
  { // letters follow the ribbon's curve, between its sparkles
    const long = label.length > 14, fs = (long ? 37 : 39) * u; ctx.font = '700 ' + fs + 'px ' + (getComputedStyle(document.documentElement).getPropertyValue('--head') || 'serif'); ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
    const chars = label.split(''), ws = chars.map(ch => ctx.measureText(ch).width), nat = ws.reduce((x, y) => x + y, 0);
    const total = long ? 424 * u : nat + 5 * u * (chars.length - 1), gap = (total - nat) / (chars.length - 1);
    const P = t => art.custom ? [(250 + 456 * t) * u, 314 * u, 0] : [((1 - t) * (1 - t) * 250 + 2 * t * (1 - t) * 478 + t * t * 706) * u, ((1 - t) * (1 - t) * 337 + 2 * t * (1 - t) * 293 + t * t * 337) * u, Math.atan2(2 * (1 - t) * (291 - 335) + 2 * t * (335 - 291), 2 * (1 - t) * (478 - 250) + 2 * t * (706 - 478))];
    let x = (456 * u - total) / 2;
    chars.forEach((ch, k) => { const t = (x + ws[k] / 2) / (456 * u), q = P(t); ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(q[2]); ctx.fillText(ch, 0, 0); ctx.restore(); x += ws[k] + gap; });
    ctx.textBaseline = 'middle';
  }
  ctx.fillStyle = '#8c4a6c'; ctx.font = Math.round(50 * u) + 'px Allura, cursive'; ctx.fillText(a.intro || 'A gentle reminder for today', W / 2, 432 * u);
  ctx.strokeStyle = '#c9a15b'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(W / 2 - 110 * u, 466 * u); ctx.quadraticCurveTo(W / 2, 452 * u, W / 2 + 120 * u, 462 * u); ctx.stroke();
  const maxW = 600 * u, maxH = 340 * u; let size = 96 * u, lay;
  for (; size > 34 * u; size -= 4 * u) { lay = layoutAff(ctx, a.text, maxW, size); if (lay.lines.length * lay.lh <= maxH && lay.lines.every(l => l.w <= maxW)) break; }
  let y = 665 * u - (lay.lines.length - 1) * lay.lh / 2; ctx.textAlign = 'left';
  lay.lines.forEach(l => {
    let x = (W - l.w) / 2;
    l.items.forEach(tk => {
      ctx.font = tk.em ? lay.fE : lay.fN; ctx.fillStyle = tk.em ? '#7a3558' : '#512d43'; ctx.fillText(tk.t, x, y + (tk.em ? size * 0.04 : 0));
      if (tk.em) { ctx.strokeStyle = '#c9a15b'; ctx.lineWidth = Math.max(2, 3 * u); ctx.beginPath(); ctx.moveTo(x - 4 * u, y + size * 0.48); ctx.quadraticCurveTo(x + tk.w / 2, y + size * 0.4, x + tk.w + 6 * u, y + size * 0.46); ctx.stroke(); }
      x += tk.w + lay.space;
    }); y += lay.lh;
  });
  const hy = 892 * u; ctx.strokeStyle = '#c9a15b'; ctx.lineWidth = 2.4 * u; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(W / 2 - 140 * u, hy); ctx.lineTo(W / 2 - 34 * u, hy); ctx.moveTo(W / 2 + 34 * u, hy); ctx.lineTo(W / 2 + 140 * u, hy); ctx.stroke();
  ctx.beginPath(); const hs = 20 * u; ctx.moveTo(W / 2, hy + hs); ctx.bezierCurveTo(W / 2 - hs * 2, hy - hs * 0.2, W / 2 - hs * 0.7, hy - hs * 1.5, W / 2, hy - hs * 0.4); ctx.bezierCurveTo(W / 2 + hs * 0.7, hy - hs * 1.5, W / 2 + hs * 2, hy - hs * 0.2, W / 2, hy + hs); ctx.stroke();
  return c;
}
async function posterBlob(a, wallpaper) {
  const pc = await drawPoster(a, wallpaper ? 1200 : 1500);
  if (!wallpaper) { const c = document.createElement('canvas'); const top = Math.round(pc.height * 112 / 1290); c.width = pc.width; c.height = pc.height - top; c.getContext('2d').drawImage(pc, 0, -top); return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); }
  const dpr = Math.min(3, window.devicePixelRatio || 2); let W = Math.round((screen.width || 412) * dpr), H = Math.round((screen.height || 915) * dpr);
  if (W > H) { const t = W; W = H; H = t; } if (W < 720) { H = Math.round(H * 1080 / W); W = 1080; }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f6e4e6'); g.addColorStop(0.5, '#fbf1e8'); g.addColorStop(1, '#e3f0f1'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const ph = W * pc.height / pc.width; const y = Math.round((H - ph) / 2);
  ctx.drawImage(pc, 0, y, W, ph);
  try { const f = await loadImg('img/foot.webp'); const fh = W * f.height / f.width; ctx.drawImage(f, 0, H - fh, W, fh); } catch (e) { /* fine without */ }
  return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
}
ACT['aff-save'] = async () => { const a = shownAff(); if (!a) return; const t = toast('Making your picture…', 'busy', 0); try { const b = await posterBlob(a, false); t.remove(); await saveFile('affirmation-' + a.date + '.jpg', b); } catch (e) { t.remove(); toast("The picture couldn't be made just now. Please try again.", 'warn'); } };
ACT['aff-wall'] = async () => { const a = shownAff(); if (!a) return; const t = toast('Making your wallpaper…', 'busy', 0); try { const b = await posterBlob(a, true); t.remove(); const ok = await saveFile('affirmation-wallpaper-' + a.date + '.jpg', b); if (ok) openModal('<h2 class="modal-title">Wallpaper saved</h2><p class="modal-text">To use it: open your Gallery, find the picture, tap the three dots, then “Set as wallpaper”.</p><div class="modal-btns"><button class="btn" data-act="close-top">Lovely</button></div>', 'small'); } catch (e) { t.remove(); toast("The wallpaper couldn't be made just now. Please try again.", 'warn'); } };
ACT['aff-share'] = () => {
  const a = shownAff(); if (!a) return; const words = String(a.text).replace(/\*/g, '');
  const w = openSheet('<h2 class="sheet-title">Share this affirmation</h2><p class="sheet-sub">Save the picture, then share it from your Gallery to Facebook, Messenger, Pinterest or anywhere you like.</p><button class="btn wide" data-k="pic">' + icon('download') + 'Save the picture to share</button><button class="btn wide ghost" data-k="copy">' + icon('copy') + 'Copy the words</button>');
  w.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === 'copy') { copyText(words); return; }
    const t = toast('Making your picture…', 'busy', 0);
    try {
      const blob = await posterBlob(a, false); t.remove();
      const file = new File([blob], 'affirmation-' + a.date + '.jpg', { type: 'image/jpeg' });
      let shared = false;
      try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: words }); shared = true; } } catch (e) { shared = false; }
      if (!shared) await saveFile('affirmation-' + a.date + '.jpg', blob);
    } catch (e) { t.remove(); toast("The picture couldn't be made just now. Please try again.", 'warn'); }
  });
};
ACT['aff-scrap'] = async () => {
  const a = shownAff(); if (!a) return;
  if (a.memId && getMem(a.memId) && !getMem(a.memId).deleted) { go('page-' + a.memId); return; }
  let pid = null; const t = toast('Adding to your scrapbook…', 'busy', 0);
  if (S.caps.assets) { try { const b = await posterBlob(a, false); const up = await uploadBlob(b, 'image/jpeg'); pid = newId(); Store.put('photos', pid, { asset: up.id, w: 1500, h: 1876, caption: String(a.text).replace(/\*/g, ''), date: a.date, kind: 'affirmation', fav: false, createdAt: new Date().toISOString() }); } catch (e) { pid = null; } }
  const id = createMem({ title: a.slot === 'pm' ? "Tonight's reflection" : "Today's affirmation", story: String(a.text).replace(/\*/g, ''), type: 'daily', when: { kind: 'date', date: a.date }, cats: catById('affirm') ? ['affirm'] : [], photos: pid ? [{ pid }] : [], cover: pid, icon: 'heart', style: { layout: 'big' } });
  patchAff(a.id, { memId: id }); t.remove(); render(); toast(pid ? 'Added to your scrapbook' : 'Added to your scrapbook (words only — the picture could not be saved here)', 'ok', 3500);
};
VIEWS.past = {
  render() {
    const f = S.ui.pastFilter || 'all';
    let list = Array.from(S.affirmations.entries()).map(([id, a]) => Object.assign({ id }, a)).sort((x, y) => y.id.localeCompare(x.id));
    if (f === 'fav') list = list.filter(a => a.fav);
    return '<section class="plain-top art">' + header() + '</section><section class="pad"><div class="contents-head">' + flourish('fl-l') + '<h2>My affirmations</h2>' + flourish('fl-r') + '</div>' +
      '<div class="chips center"><button class="chip' + (f === 'all' ? ' on' : '') + '" data-act="past-f" data-f="all"><span>All</span></button><button class="chip' + (f === 'fav' ? ' on' : '') + '" data-act="past-f" data-f="fav">' + icon('heart') + '<span>Favourites</span></button></div>' +
      (list.length ? '<div class="pastgrid">' + list.map(a => '<button class="pastcard" data-act="past-open" data-id="' + a.id + '">' + posterHTML(a, true) + '<span class="past-date">' + esc(fmtShort(a.date)) + (a.slot === 'pm' ? ' · evening' : '') + (a.fav ? ' ' + icon('heartfill') : '') + '</span></button>').join('') + '</div>'
        : '<div class="empty"><p class="script big">' + (f === 'fav' ? 'No favourites yet' : 'Nothing here yet') + '</p><p>' + (f === 'fav' ? 'Tap “Save to favourites” on any affirmation you love.' : 'Your affirmations will gather here, one each morning.') + '</p></div>') +
      '<h3 class="sub-h">Ones I love</h3><p class="note-box">Each new morning affirmation takes after the ones you love and your favourites, in fresh words every day.</p>' +
      ((S.settings.loved || []).length ? '<ul class="fixes">' + S.settings.loved.map((t, i) => '<li>' + esc(t) + '<button class="mini" data-act="loved-del" data-i="' + i + '" aria-label="Remove">' + icon('close') + '</button></li>').join('') + '</ul>' : '') +
      '<button class="btn center ghost" data-act="loved-add">' + icon('plus') + 'Add one I love</button>' +
      '</section>' + footArt('one lovely thought at a time');
  }
};
ACT['past-f'] = el => { S.ui.pastFilter = el.dataset.f; render(); };
ACT['past-open'] = el => { S.ui.affId = el.dataset.id; go('affirm'); };
