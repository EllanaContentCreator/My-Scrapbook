/* A scrapbook page: story, photos, stickers, styling, and the photo viewer */
'use strict';
const PAPERS = { ivory: { name: 'Warm ivory', tint: 'transparent', sw: '#fbf1e8' }, blush: { name: 'Soft blush', tint: '#f7d3d9', sw: '#f6dcdd' }, lavender: { name: 'Lavender', tint: '#ded2f0', sw: '#e6dcf3' }, seafoam: { name: 'Sea foam', tint: '#cfe9e4', sw: '#d9eee9' }, butter: { name: 'Buttercream', tint: '#f8eaba', sw: '#f9efcb' }, sky: { name: 'Sky', tint: '#d3e6f3', sw: '#dcebf5' } };
const TEXTURES = { smooth: 'Smooth', lined: 'Lined', dots: 'Dotted', linen: 'Linen', wash: 'Watercolour wash' };
const BORDERS = { torn: 'Torn paper', gold: 'Gold line', lace: 'Lace edge', plain: 'Simple' };
const BGS = { coastal: 'Coastal waves', ocean: 'Ocean wash', lavender: 'Lavender wash', blush: 'Blush wash', sand: 'Golden sand' };
const LAYOUTS = { classic: 'Story beside photo', big: 'Big photo on top', gallery: 'Photo gallery', strip: 'Film strip' };
const TAPES = { lavender: 'Lavender', blush: 'Blush', gold: 'Gold', sea: 'Sea glass', none: 'No tape' };
const FRAMES = { polaroid: 'Polaroid', torn: 'Torn edge', round: 'Soft corners', gold: 'Gold frame' };
const STICKER_ART = ['st-shell', 'st-shell2', 'st-frangipani', 'st-frangipani2', 'st-flower-pink', 'st-hibiscus', 'st-lavender2'];
const STICKER_ICONS = ['heart', 'star', 'sparkle', 'bird', 'paw', 'flower', 'butterfly', 'rose', 'leaf', 'shell', 'wave', 'sun', 'moon', 'music', 'gift', 'cup', 'cake', 'cat', 'dog', 'bolt', 'hat', 'holly', 'snow', 'camera'];
function pageStyle(m) {
  const s = S.settings, st = m.style || {};
  return { paper: st.paper || s.paper || 'ivory', texture: st.texture || s.texture || 'smooth', border: st.border || (s.border === 'coastal' ? 'torn' : s.border) || 'torn', bg: st.bg || 'coastal', layout: st.layout || 'classic', tape: st.tape || s.tape || 'lavender', frame: st.frame || s.frame || 'polaroid', side: st.side || 'right' };
}
function polaroid(p, st, i, opts) {
  opts = opts || {};
  const tilt = ['tl', 'tr', 'tc'][hashNum(p.id) % 3];
  return '<figure class="pol frame-' + st.frame + ' ' + tilt + (opts.cls ? ' ' + opts.cls : '') + '" data-act="lightbox" data-pid="' + p.id + '" data-ctx="page" role="button" tabindex="0" aria-label="Open photo' + (p.caption ? ': ' + esc(p.caption) : '') + '">' +
    (st.tape !== 'none' ? '<i class="tape t-' + st.tape + '"></i>' : '') +
    '<img src="' + esc(photoSrc(p)) + '" alt="' + esc(p.caption || '') + '" loading="lazy">' +
    (opts.note ? '' : (p.caption ? '<figcaption class="hand">' + esc(p.caption) + '</figcaption>' : '')) +
    (opts.note && p.caption ? '<span class="stickynote hand">' + esc(p.caption) + '<i class="clip"></i></span>' : '') + '</figure>';
}
function stickerHTML(s, i, edit) {
  const inner = s.k.indexOf('ic:') === 0 ? '<span class="st-ic">' + icon(s.k.slice(3)) + '</span>' : s.k.indexOf('tape:') === 0 ? '<i class="st-tape t-' + esc(s.k.slice(5)) + '"></i>' : '<img src="img/' + esc(s.k) + '.webp" alt="" draggable="false">';
  return '<div class="sticker' + (edit ? ' movable' : '') + '" data-i="' + i + '" style="left:' + (+s.x || 0) + '%;top:calc(var(--sw) * ' + ((+s.y || 0) / 100) + ');--r:' + (+s.r || 0) + 'deg;--s:' + (+s.s || 1) + '">' + inner + '</div>';
}
VIEWS.page = {
  render(route) {
    const m = getMem(route.id);
    if (!m || m.deleted) return '<section class="plain-top art">' + header() + '</section><section class="pad"><div class="empty"><p class="script big">This page has been put away</p><p>' + (m ? 'It is in the trash. You can bring it back from Backup, export and trash.' : "It isn't in your scrapbook any more.") + '</p><button class="btn" data-act="go" data-to="home">' + icon('back') + 'Back to contents</button></div></section>';
    const st = pageStyle(m), edit = S.edit, ps = memPhotos(m), cov = coverPhoto(m);
    const rest = ps.filter(p => !cov || p.id !== cov.id);
    const tagBtns = (m.cats || []).map(catById).filter(Boolean).slice(0, 4).map(c => '<button class="tagc" data-act="edit-mem-cats">' + icon(c.icon) + '<span>' + esc(c.short || c.name) + '</span></button>').join('') +
      ((edit || !(m.cats || []).length) ? '<button class="tagc add" data-act="edit-mem-cats" aria-label="Choose collections">' + icon('plus') + '<span>Label</span></button>' : '');
    const ce = edit ? ' contenteditable="plaintext-only" data-input="field" spellcheck="true"' : '';
    let body = '';
    const storyHTML = '<div class="story hand' + (m.story ? '' : ' is-empty') + '"' + ce + ' data-field="story" data-ph="' + (edit ? 'Write your story here…' : 'Tap the pencil to write this story…') + '"' + (!edit && !m.story ? ' data-act="toggle-edit"' : '') + '>' + esc(m.story || '') + '</div>';
    const grid = list => list.length ? '<div class="pgrid">' + list.map((p, i) => polaroid(p, st, i)).join('') + '</div>' : '';
    if (st.layout === 'gallery') body = grid(ps) + storyHTML;
    else if (st.layout === 'strip') body = (ps.length ? '<div class="strip">' + ps.map((p, i) => polaroid(p, st, i)).join('') + '</div>' : '') + storyHTML;
    else if (st.layout === 'big') body = (cov ? polaroid(cov, st, 0, { cls: 'bigpol' }) : '') + storyHTML + grid(rest);
    else body = '<div class="wrap side-' + st.side + '">' + (cov ? polaroid(cov, st, 0, { cls: 'cover', note: true }) : '') + storyHTML + '</div>' + grid(rest);
    const notes = (m.notes || []).map((n, i) => '<div class="pnote hand" data-act="edit-note" data-i="' + i + '" role="button" tabindex="0">' + esc(n) + '</div>').join('');
    const sug = m.status === 'suggestion' ? '<div class="sugbar"><b>' + icon('sparkle') + ((m.sug && m.sug.confidence === 'confirmed') ? 'A suggested memory' : 'Please check: did this happen?') + '</b><p>' + esc((m.sug && (m.sug.question || m.sug.evidence)) || 'Your memory companion suggested this page.') + '</p><div><button class="btn sm" data-act="sug-approve" data-id="' + m.id + '">' + icon('check') + 'Add to my scrapbook</button><button class="btn sm ghost" data-act="sug-dismiss" data-id="' + m.id + '">Not this one</button></div></div>' : '';
    const tool = (act, ic, label, extra) => '<button class="ptool" data-act="' + act + '"' + (extra || '') + '>' + icon(ic) + '<span>' + label + '</span></button>';
    return '<section class="sheet bg-' + st.bg + ' border-' + st.border + ' tex-' + st.texture + (edit ? ' editing' : '') + '" style="--tint:' + PAPERS[st.paper].tint + ';--papersw:' + PAPERS[st.paper].sw + '">' +
      '<div class="sheet-frame art"></div><div class="sheet-tint"></div><div class="sheet-tex"></div>' + header() +
      '<div class="sheet-in" id="sheet-in">' + sug +
      '<div class="sheet-head"><button class="ribbon big ' + ribbonClass(m, 0) + '" data-act="edit-when"><b>' + esc(whenLabel(m)) + '</b></button><div class="tags">' + tagBtns + '</div></div>' +
      '<div class="title-row"><h2 class="page-title' + (m.title ? '' : ' is-empty') + '"' + ce + ' data-field="title" data-ph="Give this page a title…">' + esc(m.title || '') + '</h2>' +
      '<button class="title-doodle" data-act="cat-icon" data-mem="' + m.id + '" aria-label="Change the little picture">' + icon(memIcon(m)) + '</button>' +
      '<button class="rbtn sm pencil' + (edit ? ' on' : '') + '" data-act="toggle-edit" aria-label="' + (edit ? 'Finish editing' : 'Edit this page') + '">' + icon(edit ? 'check' : 'pencil') + '</button></div>' +
      '<div class="title-rule">' + underline() + '</div>' +
      body + (notes ? '<div class="pnotes">' + notes + '</div>' : '') +
      '<div class="story-end">' + underline() + '<button class="favbtn' + (m.fav ? ' on' : '') + '" data-act="fav-mem" aria-label="' + (m.fav ? 'Remove from favourites' : 'Add to favourites') + '" aria-pressed="' + (m.fav ? 'true' : 'false') + '">' + icon(m.fav ? 'heartfill' : 'heart') + '</button></div>' +
      (edit ? '<div class="ptools">' + tool('style-page', 'palette', 'Paper & style') + tool('add-sticker', 'flower', 'Stickers') + tool('edit-when', 'calendar', 'Date') + tool('edit-mem-cats', 'star', 'Collections') + tool('pick-existing', 'image', 'From my photos') + tool('add-note', 'chat', 'Little note') + tool('pic-prompt', 'wand', 'Picture idea') + '</div>' : '') +
      '<button class="btn tape-btn" data-act="tape-photo">' + icon('plus') + '<span>Tape in a photo</span></button>' +
      '<label class="capbar">' + icon('chat') + '<input type="text" class="hand" data-change="cap-next" placeholder="A little caption for it…" maxlength="140" aria-label="A little caption for your newest photo"></label>' +
      '<div class="pfoot">' + tool('toggle-edit', edit ? 'check' : 'pencil', edit ? 'Done' : 'Edit page') + tool('style-page', 'palette', 'Style') + tool('export-page', 'download', 'Save page') + tool('del-mem', 'trash', 'Put away') + '</div>' +
      '<div class="stickers" id="stickers">' + (m.stickers || []).map((s, i) => stickerHTML(s, i, edit)).join('') + '</div>' +
      '</div>' +
      '<button class="btn ghost back-contents" data-act="go" data-to="home">' + icon('back') + '<span>Back to contents</span></button>' +
      '</section>';
  },
  after(root, route) {
    const inEl = $('#sheet-in', root); if (!inEl) return;
    const setW = () => inEl.style.setProperty('--sw', inEl.clientWidth + 'px'); setW();
    if (!VIEWS.page._ro) { VIEWS.page._ro = true; window.addEventListener('resize', () => { const e = $('#sheet-in'); if (e) e.style.setProperty('--sw', e.clientWidth + 'px'); }); }
    if (S.edit) bindStickerDrag(inEl, route.id);
    if (S.ui.focusField) { const f = $('[data-field="' + S.ui.focusField + '"]', root); S.ui.focusField = null; if (f) { f.focus(); const r = document.createRange(); r.selectNodeContents(f); r.collapse(false); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); } }
  }
};
function commitField(el) {
  const id = S.route.id, m = getMem(id); if (!m || S.route.name !== 'page') return;
  const f = el.dataset.field; let val = (el.innerText || '').replace(/ /g, ' ').replace(/\r/g, '');
  val = f === 'title' ? val.replace(/\s+/g, ' ').trim() : val.replace(/\n{3,}/g, '\n\n').trim();
  el.classList.toggle('is-empty', !val);
  if ((m[f] || '') === val) return;
  saveMem(id, { [f]: val });
}
ONINPUT.field = el => { clearTimeout(el._t); el._t = setTimeout(() => commitField(el), 700); el.classList.toggle('is-empty', !(el.innerText || '').trim()); };
document.addEventListener('focusout', ev => { const el = ev.target && ev.target.closest && ev.target.closest('[data-input="field"]'); if (el) { clearTimeout(el._t); commitField(el); } });
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches && ev.target.matches('.page-title[contenteditable]')) { ev.preventDefault(); const s = $('.story[contenteditable]'); if (s) s.focus(); } });
ACT['toggle-edit'] = () => {
  $$('[data-input="field"]').forEach(commitField);
  S.edit = !S.edit; const m = getMem(S.route.id);
  if (S.edit && m) S.ui.focusField = m.title ? 'story' : 'title';
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  render(); if (!S.edit) toast('Saved', 'ok');
};
ACT['fav-mem'] = () => { const m = getMem(S.route.id); if (!m) return; saveMem(m.id, { fav: !m.fav }); render(); toast(m.fav ? 'Removed from favourites' : 'Added to your favourites', 'ok'); };
ACT['del-mem'] = async () => {
  const m = getMem(S.route.id); if (!m) return;
  const ok = await confirmBox('Put this page away?', 'It moves to the trash, where it stays safe until you choose to bring it back or remove it for good. Its photos stay in your photo collection.', 'Put it away', true);
  if (!ok) return;
  saveMem(m.id, { deleted: new Date().toISOString() }); go('home'); toast('Moved to the trash. You can bring it back any time.', 'ok', 4500);
};
ACT['tape-photo'] = async () => {
  const id = S.route.id; const m0 = getMem(id); if (!m0) return;
  const date = (m0.when && m0.when.date) || todayISO();
  await addPhotosFlow({ kind: 'photo', date }, pid => { const m = getMem(id); saveMem(id, { photos: (m.photos || []).concat([{ pid }]), cover: m.cover || pid }); render(); });
};
ONCHANGE['cap-next'] = el => {
  const v = el.value.trim(); if (!v) return; const m = getMem(S.route.id); if (!m) return;
  const refs = (m.photos || []).slice(); let idx = -1;
  for (let i = refs.length - 1; i >= 0; i--) { const p = getPhoto(refs[i].pid); if (p && !(refs[i].caption != null ? refs[i].caption : p.caption)) { idx = i; break; } }
  if (idx >= 0) { refs[idx] = Object.assign({}, refs[idx], { caption: v }); saveMem(m.id, { photos: refs }); toast('Caption added to your photo', 'ok'); }
  else { saveMem(m.id, { notes: (m.notes || []).concat([v]) }); toast('Added as a little note', 'ok'); }
  el.value = ''; el.blur(); render();
};
ACT['add-note'] = async () => { const v = await askText('A little note', '', { multiline: true, rows: 3, placeholder: 'Something small you want to remember…', ok: 'Add note' }); if (!v) return; const m = getMem(S.route.id); saveMem(m.id, { notes: (m.notes || []).concat([v]) }); render(); };
ACT['edit-note'] = async el => {
  const m = getMem(S.route.id); const i = +el.dataset.i; const cur = (m.notes || [])[i];
  const w = openModal('<h2 class="modal-title">Your little note</h2><textarea class="field hand" rows="4">' + esc(cur) + '</textarea><div class="modal-btns"><button class="btn ghost danger-t" data-k="del">Remove</button><button class="btn" data-k="save">Save</button></div>', 'small');
  w.querySelector('[data-k="save"]').onclick = () => { const v = w.querySelector('textarea').value.trim(); const n = (m.notes || []).slice(); if (v) n[i] = v; else n.splice(i, 1); saveMem(m.id, { notes: n }); closeTop(); render(); };
  w.querySelector('[data-k="del"]').onclick = () => { const n = (m.notes || []).slice(); n.splice(i, 1); saveMem(m.id, { notes: n }); closeTop(); render(); };
};
ACT['edit-when'] = () => {
  const m = getMem(S.route.id); if (!m) return; const w0 = m.when || {};
  const kinds = [['date', 'One day'], ['range', 'Several days'], ['recurring', 'A regular routine'], ['ongoing', 'An ongoing collection']];
  const w = openSheet('<form id="whenform"><h2 class="sheet-title">When is this memory from?</h2><div class="picks col">' + kinds.map(k => '<label class="pick"><input type="radio" name="kind" value="' + k[0] + '"' + ((w0.kind || 'date') === k[0] ? ' checked' : '') + '><span>' + k[1] + '</span></label>').join('') + '</div>' +
    '<label class="lab f-date">Date<input class="field" type="date" name="date" value="' + esc(w0.date || todayISO()) + '"></label>' +
    '<label class="lab f-end">Last day<input class="field" type="date" name="end" value="' + esc(w0.end || '') + '"></label>' +
    '<label class="lab f-label">Words for the ribbon<input class="field" name="label" maxlength="40" value="' + esc(w0.label || '') + '" placeholder="Every morning"></label>' +
    '<button class="btn wide" type="submit">Save</button></form>');
  const f = $('#whenform', w);
  const sync = () => { const k = f.kind.value; $('.f-date', f).hidden = !(k === 'date' || k === 'range'); $('.f-end', f).hidden = k !== 'range'; $('.f-label', f).hidden = !(k === 'recurring' || k === 'ongoing'); };
  f.addEventListener('change', sync); sync();
  f.addEventListener('submit', ev => {
    ev.preventDefault(); const k = f.kind.value; let when;
    if (k === 'date') when = { kind: 'date', date: f.date.value || todayISO() };
    else if (k === 'range') { const d = f.date.value || todayISO(); const e = f.end.value && f.end.value >= d ? f.end.value : d; when = e > d ? { kind: 'range', date: d, end: e } : { kind: 'date', date: d }; }
    else when = { kind: k, label: f.label.value.trim() || (k === 'ongoing' ? 'Ongoing' : 'Every day') };
    saveMem(m.id, { when, type: k === 'recurring' ? 'routine' : k === 'ongoing' ? 'collection' : (m.type === 'routine' || m.type === 'collection' ? 'daily' : m.type) }); closeAllOverlays(); render();
  });
};
ACT['edit-mem-cats'] = () => {
  const m = getMem(S.route.id); if (!m) return;
  const w = openSheet('<h2 class="sheet-title">Which collections?</h2><div class="picks" id="mcats">' + cats().map(c => '<label class="pick small"><input type="checkbox" value="' + c.id + '"' + ((m.cats || []).indexOf(c.id) >= 0 ? ' checked' : '') + '><span>' + icon(c.icon) + esc(c.name) + '</span></label>').join('') + '</div><button class="btn wide" data-k="ok">Done</button><button class="linkbtn" data-act="edit-cats">Rename or add collections</button>');
  w.querySelector('[data-k="ok"]').onclick = () => { saveMem(m.id, { cats: $$('#mcats input:checked', w).map(i => i.value) }); closeAllOverlays(); render(); };
};
ACT['pick-existing'] = () => {
  const m = getMem(S.route.id); if (!m) return; const have = new Set((m.photos || []).map(r => r.pid));
  const list = Array.from(S.photos.entries()).map(([id, p]) => Object.assign({ id }, p)).filter(p => p.kind !== 'art' && p.kind !== 'reference' && !have.has(p.id)).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const w = openSheet('<h2 class="sheet-title">From my photo collection</h2><p class="sheet-sub">Tap the pictures you would like on this page. Nothing is copied, so no space is wasted.</p>' + (list.length ? '<div class="pickgrid">' + list.map(p => '<button data-pid="' + p.id + '"><img src="' + esc(photoSrc(p)) + '" alt="' + esc(p.caption || '') + '" loading="lazy">' + icon('check') + '</button>').join('') + '</div><button class="btn wide" data-k="ok">Add to this page</button>' : '<p class="sheet-sub">Every picture in your collection is already on this page.</p>'));
  w.addEventListener('click', ev => { const b = ev.target.closest('[data-pid]'); if (b) b.classList.toggle('on'); });
  const ok = w.querySelector('[data-k="ok"]');
  if (ok) ok.onclick = () => { const add = $$('.pickgrid .on', w).map(b => ({ pid: b.dataset.pid })); if (add.length) { const mm = getMem(m.id); saveMem(m.id, { photos: (mm.photos || []).concat(add), cover: mm.cover || add[0].pid }); } closeAllOverlays(); render(); };
};

/* ----- page style ----- */
ACT['style-page'] = () => {
  const m = getMem(S.route.id); if (!m) return; const before = clone(m.style || {});
  const st = pageStyle(m);
  const sw = (group, key, label, cur, extra) => '<button class="sw' + (cur === key ? ' on' : '') + '" data-g="' + group + '" data-k="' + key + '"><i class="sw-box sw-' + group + '-' + key + '"' + (extra || '') + '></i><span>' + esc(label) + '</span></button>';
  const sec = (title, group, obj, cur, extraFn) => '<h3 class="sec-h">' + title + '</h3><div class="swrow">' + Object.keys(obj).map(k => sw(group, k, typeof obj[k] === 'string' ? obj[k] : obj[k].name, cur, extraFn ? extraFn(k) : '')).join('') + '</div>';
  const w = openSheet('<h2 class="sheet-title">Paper &amp; style</h2><p class="sheet-sub">Tap anything to try it on this page. It saves as you go.</p>' +
    sec('Arrangement', 'layout', LAYOUTS, st.layout) +
    (st.layout === 'classic' ? '<div class="swrow"><button class="sw' + (st.side === 'right' ? ' on' : '') + '" data-g="side" data-k="right"><span>Photo on the right</span></button><button class="sw' + (st.side === 'left' ? ' on' : '') + '" data-g="side" data-k="left"><span>Photo on the left</span></button></div>' : '') +
    sec('Paper colour', 'paper', PAPERS, st.paper, k => ' style="background:' + PAPERS[k].sw + '"') +
    sec('Paper texture', 'texture', TEXTURES, st.texture) +
    sec('Background', 'bg', BGS, st.bg) +
    sec('Border', 'border', BORDERS, st.border) +
    sec('Washi tape', 'tape', TAPES, st.tape) +
    sec('Photo frames', 'frame', FRAMES, st.frame) +
    '<div class="modal-btns"><button class="btn ghost" data-k="undo">' + icon('undo') + 'Undo changes</button><button class="btn" data-act="close-top">Looks lovely</button></div>', 'style-sheet');
  w.addEventListener('click', ev => {
    const b = ev.target.closest('.sw'); if (b) { const mm = getMem(m.id); saveMem(m.id, { style: Object.assign({}, mm.style || {}, { [b.dataset.g]: b.dataset.k }) }); render(); $$('.sw[data-g="' + b.dataset.g + '"]', w).forEach(x => x.classList.toggle('on', x === b)); return; }
    if (ev.target.closest('[data-k="undo"]')) { saveMem(m.id, { style: before }); render(); closeTop(); toast('Back to how it was', 'ok'); }
  });
};

/* ----- stickers ----- */
ACT['add-sticker'] = () => {
  const w = openSheet('<h2 class="sheet-title">Stickers &amp; decorations</h2><p class="sheet-sub">Tap one to place it, then drag it where you like. Tap a sticker on the page to resize, turn or remove it.</p>' +
    '<div class="stgrid">' + STICKER_ART.map(k => '<button data-k="' + k + '"><img src="img/' + k + '.webp" alt=""></button>').join('') + Object.keys(TAPES).filter(t => t !== 'none').map(t => '<button data-k="tape:' + t + '"><i class="st-tape t-' + t + '"></i></button>').join('') + STICKER_ICONS.map(n => '<button data-k="ic:' + n + '" class="gold">' + icon(n) + '</button>').join('') + '</div>');
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return; const m = getMem(S.route.id); const n = (m.stickers || []).length;
    saveMem(m.id, { stickers: (m.stickers || []).concat([{ k: b.dataset.k, x: 62 + (n % 3) * 9, y: 6 + (n % 4) * 9, r: (n % 2 ? 8 : -8), s: 1 }]) });
    closeAllOverlays(); if (!S.edit) S.edit = true; render(); toast('Drag your sticker into place', 'ok');
  });
};
function bindStickerDrag(inEl, memId) {
  const layer = $('#stickers', inEl); if (!layer) return;
  let drag = null;
  layer.addEventListener('pointerdown', ev => {
    const el = ev.target.closest('.sticker'); if (!el) return; ev.preventDefault();
    const r = inEl.getBoundingClientRect(), b = el.getBoundingClientRect();
    drag = { el, i: +el.dataset.i, dx: ev.clientX - (b.left + b.width / 2), dy: ev.clientY - (b.top + b.height / 2), sx: ev.clientX, sy: ev.clientY, moved: false, r };
    el.setPointerCapture(ev.pointerId); S.dragging = true;
  });
  layer.addEventListener('pointermove', ev => {
    if (!drag) return; if (Math.abs(ev.clientX - drag.sx) + Math.abs(ev.clientY - drag.sy) > 5) drag.moved = true; if (!drag.moved) return;
    const r = inEl.getBoundingClientRect(); const x = Math.max(0, Math.min(100, (ev.clientX - drag.dx - r.left) / r.width * 100)); const y = Math.max(0, (ev.clientY - drag.dy - r.top) / r.width * 100);
    drag.x = x; drag.y = Math.min(y, r.height / r.width * 100); drag.el.style.left = x + '%'; drag.el.style.top = 'calc(var(--sw) * ' + (drag.y / 100) + ')';
  });
  const end = () => {
    if (!drag) return; const d = drag; drag = null; S.dragging = false; const m = getMem(memId); if (!m) return;
    if (d.moved && d.x != null) { const st = (m.stickers || []).slice(); st[d.i] = Object.assign({}, st[d.i], { x: Math.round(d.x * 10) / 10, y: Math.round(d.y * 10) / 10 }); saveMem(memId, { stickers: st }); }
    else stickerMenu(memId, d.i);
  };
  layer.addEventListener('pointerup', end); layer.addEventListener('pointercancel', () => { drag = null; S.dragging = false; });
}
function stickerMenu(memId, i) {
  const w = openModal('<h2 class="modal-title">This sticker</h2><div class="stmenu"><button data-k="big">' + icon('plus') + 'Bigger</button><button data-k="small"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M5 12h14"/></svg>Smaller</button><button data-k="left">' + icon('undo') + 'Turn left</button><button data-k="right">' + icon('refresh') + 'Turn right</button><button data-k="del" class="danger-t">' + icon('trash') + 'Remove</button></div><div class="modal-btns"><button class="btn" data-act="close-top">Done</button></div>', 'small');
  w.addEventListener('click', ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return; const m = getMem(memId); const st = (m.stickers || []).slice(); const s = Object.assign({}, st[i]); const k = b.dataset.k;
    if (k === 'del') { st.splice(i, 1); saveMem(memId, { stickers: st }); closeTop(); render(); return; }
    if (k === 'big') s.s = Math.min(3, (s.s || 1) * 1.2); if (k === 'small') s.s = Math.max(0.4, (s.s || 1) / 1.2); if (k === 'left') s.r = (s.r || 0) - 12; if (k === 'right') s.r = (s.r || 0) + 12;
    st[i] = s; saveMem(memId, { stickers: st }); render();
  });
}

/* ----- photo viewer ----- */
ACT.lightbox = el => openLightbox(el.dataset.pid, el.dataset.ctx);
function openLightbox(pid, ctx) {
  const memId = ctx === 'page' ? S.route.id : null;
  const listIds = () => ctx === 'page' ? ((getMem(memId) || {}).photos || []).map(r => r.pid) : galleryList().map(p => p.id);
  let cur = pid;
  const w = openModal('', 'lightbox');
  const draw = () => {
    const p = getPhoto(cur); if (!p) { closeTop(); return; }
    const m = memId ? getMem(memId) : null; const ref = m ? (m.photos || []).find(r => r.pid === cur) : null;
    const cap = ref && ref.caption != null ? ref.caption : (p.caption || '');
    const ids = listIds(); const idx = ids.indexOf(cur);
    const uses = photoUses(cur);
    const b = (k, ic, label, cls) => '<button class="lb-btn ' + (cls || '') + '" data-k="' + k + '">' + icon(ic) + '<span>' + label + '</span></button>';
    $('.modal', w).innerHTML = '<button class="sheet-x" data-act="close-top" aria-label="Close">' + icon('close') + '</button>' +
      '<div class="lb-pic">' + (idx > 0 ? '<button class="lb-nav prev" data-k="prev" aria-label="Previous photo">' + icon('back') + '</button>' : '') + '<img src="' + esc(photoSrc(p, true)) + '" alt="' + esc(cap) + '">' + (idx >= 0 && idx < ids.length - 1 ? '<button class="lb-nav next" data-k="next" aria-label="Next photo">' + icon('right') + '</button>' : '') + '</div>' +
      '<div class="lb-info"><label class="capbar">' + icon('chat') + '<input class="hand" type="text" maxlength="140" value="' + esc(cap) + '" placeholder="A little caption for it…" data-k="cap" aria-label="Caption"></label>' +
      '<p class="lb-meta">' + esc(p.date ? fmtLong(p.date) : '') + (p.kind === 'illustration' ? ' · Illustration' : p.kind === 'affirmation' ? ' · Affirmation' : '') + (uses.length ? ' · On: ' + esc(uses.map(u => u.title || 'Untitled').slice(0, 3).join(', ')) : ' · Not on a page yet') + '</p>' +
      '<div class="lb-btns">' + b('fav', p.fav ? 'heartfill' : 'heart', p.fav ? 'Favourite' : 'Favourite', p.fav ? 'on' : '') +
      (memId ? b('cover', 'star', 'Main photo', m && m.cover === cur ? 'on' : '') + b('earlier', 'up', 'Move earlier') + b('later', 'down', 'Move later') : b('topage', 'book', 'Add to a page')) +
      b('save', 'download', 'Save') + b('replace', 'refresh', 'Replace') + b('kind', 'palette', p.kind === 'photo' ? 'Mark as illustration' : 'Mark as my photo') +
      (memId ? b('remove', 'close', 'Take off page', 'danger-t') : '') + b('delete', 'trash', 'Delete forever', 'danger-t') + '</div></div>';
  };
  draw();
  w.addEventListener('change', ev => {
    if (!ev.target.matches('[data-k="cap"]')) return; const v = ev.target.value.trim();
    if (memId) { const m = getMem(memId); saveMem(memId, { photos: (m.photos || []).map(r => r.pid === cur ? Object.assign({}, r, { caption: v }) : r) }); if (!getPhoto(cur).caption) Store.put('photos', cur, Object.assign({}, S.photos.get(cur), { caption: v })); }
    else Store.put('photos', cur, Object.assign({}, S.photos.get(cur), { caption: v }));
    toast('Caption saved', 'ok'); render();
  });
  w.addEventListener('click', async ev => {
    const btn = ev.target.closest('[data-k]'); if (!btn || btn.dataset.k === 'cap') return; const k = btn.dataset.k; const p = getPhoto(cur); if (!p) return;
    const ids = listIds(); const idx = ids.indexOf(cur);
    if (k === 'prev') { cur = ids[idx - 1]; draw(); }
    else if (k === 'next') { cur = ids[idx + 1]; draw(); }
    else if (k === 'fav') { Store.put('photos', cur, Object.assign({}, S.photos.get(cur), { fav: !p.fav })); draw(); render(); }
    else if (k === 'kind') { Store.put('photos', cur, Object.assign({}, S.photos.get(cur), { kind: p.kind === 'photo' ? 'illustration' : 'photo' })); draw(); render(); }
    else if (k === 'cover') { saveMem(memId, { cover: cur }); draw(); render(); toast('This is now the main photo', 'ok'); }
    else if (k === 'earlier' || k === 'later') { const m = getMem(memId); const a = (m.photos || []).slice(); const i = a.findIndex(r => r.pid === cur); const j = i + (k === 'earlier' ? -1 : 1); if (j < 0 || j >= a.length) return; const t = a[i]; a[i] = a[j]; a[j] = t; saveMem(memId, { photos: a }); draw(); render(); }
    else if (k === 'remove') { const m = getMem(memId); const a = (m.photos || []).filter(r => r.pid !== cur); saveMem(memId, { photos: a, cover: m.cover === cur ? (a[0] ? a[0].pid : null) : m.cover }); closeTop(); render(); toast('Taken off this page. It is still in your photo collection.', 'ok', 4000); }
    else if (k === 'save') { try { const blob = await (await fetch(photoSrc(p, true))).blob(); const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg'); await saveFile('scrapbook-photo-' + (p.date || todayISO()) + '.' + ext, blob); } catch (e) { toast("That picture couldn't be fetched to save. Please try again.", 'warn'); } }
    else if (k === 'replace') {
      const files = await pickFiles(false); if (!files.length) return; const t = toast('Replacing your photo…', 'busy', 0);
      try { const tmp = await storePhotoFile(files[0], {}); const np = S.photos.get(tmp); const merged = Object.assign({}, S.photos.get(cur), { asset: np.asset, thumb: np.thumb || null, w: np.w, h: np.h, replacedAsset: p.asset }); if (!merged.thumb) delete merged.thumb; Store.put('photos', cur, merged); Store.remove('photos', tmp); toast('Photo replaced', 'ok'); }
      catch (e) { toast(UPLOAD_COPY[e && e.code] || "That photo couldn't be added.", 'warn'); }
      t.remove(); draw(); render();
    }
    else if (k === 'topage') {
      const ms = memList(); closeTop();
      const s = openSheet('<h2 class="sheet-title">Add this photo to…</h2>' + (ms.length ? '<div class="timeline">' + ms.map(m => '<button class="tl-row" data-mid="' + m.id + '"><span class="tl-blank">' + icon(memIcon(m)) + '</span><span><b>' + esc(m.title || 'Untitled memory') + '</b><small>' + esc(whenLabel(m)) + '</small></span>' + ((m.photos || []).some(r => r.pid === cur) ? icon('check', 'chev') : icon('plus', 'chev')) + '</button>').join('') + '</div>' : '<p class="sheet-sub">You have no pages yet.</p>'));
      s.addEventListener('click', e2 => { const r = e2.target.closest('[data-mid]'); if (!r) return; const m = getMem(r.dataset.mid); if (!(m.photos || []).some(x => x.pid === cur)) saveMem(m.id, { photos: (m.photos || []).concat([{ pid: cur }]), cover: m.cover || cur }); closeAllOverlays(); toast('Added to “' + (m.title || 'your page') + '”', 'ok'); render(); });
    }
    else if (k === 'delete') {
      const uses = photoUses(cur);
      const ok = await confirmBox('Delete this picture forever?', (uses.length ? 'It will also come off ' + uses.length + (uses.length === 1 ? ' page' : ' pages') + '. ' : '') + 'This cannot be undone.', 'Delete forever', true);
      if (!ok) return;
      uses.forEach(m => { const a = (m.photos || []).filter(r => r.pid !== cur); saveMem(m.id, { photos: a, cover: m.cover === cur ? (a[0] ? a[0].pid : null) : m.cover }); });
      Store.remove('photos', cur);
      if (S.caps.assets) { [p.asset, p.thumb].filter(x => x && !/^img\//.test(x)).forEach(a => S.caps.assets.delete(a).catch(() => { })); }
      closeAllOverlays(); render(); toast('Deleted', 'ok');
    }
  });
}
