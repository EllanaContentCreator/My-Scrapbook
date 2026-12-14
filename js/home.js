/* Home & contents, calendar, photo collection, adding memories, categories */
'use strict';
const RIBBONS = ['lav', 'rose', 'gold', 'sea'];
function hashNum(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function ribbonClass(m, i) {
  const r = S.settings.ribbon;
  if (r && r !== 'mixed') return 'r-' + r;
  return 'r-' + RIBBONS[(m.when && m.when.kind === 'recurring') ? 0 : (hashNum(m.id) % RIBBONS.length)];
}
function memMatches(m, q) {
  if (!q) return true;
  q = q.toLowerCase();
  const hay = [m.title, m.story, whenLabel(m), (m.notes || []).join(' '), (m.cats || []).map(c => (catById(c) || {}).name).join(' '), memPhotos(m).map(p => p.caption).join(' ')].join(' ').toLowerCase();
  return q.split(/\s+/).every(w => hay.indexOf(w) >= 0);
}
function filteredMems() {
  const f = S.ui.filter;
  return memList().filter(m => (f === 'all' || (f === 'fav' ? m.fav : (m.cats || []).indexOf(f) >= 0)) && memMatches(m, S.ui.search));
}
function cardHTML(m, i, wide) {
  const cov = coverPhoto(m); const n = (m.photos || []).length;
  const deco = ['', 'lav', '', 'flower', 'tape', ''][hashNum(m.id + 'd') % 6];
  return '<article class="card' + (wide ? ' wide' : '') + '" data-act="open" data-id="' + m.id + '" role="button" tabindex="0" aria-label="' + esc(m.title || 'Untitled memory') + '">' +
    '<div class="card-pic">' +
    (cov ? '<img src="' + esc(photoSrc(cov)) + '" alt="' + esc(cov.caption || m.title || '') + '" loading="lazy">' : '<div class="card-blank">' + icon(memIcon(m)) + '</div>') +
    '</div>' +
    '<span class="ribbon ' + ribbonClass(m, i) + '"><b>' + esc(whenLabel(m)) + '</b></span>' +
    (n ? '<span class="count">' + icon('stack') + n + (n === 1 ? ' photo' : ' photos') + '</span>' : '') +
    (deco === 'lav' ? '<img class="deco deco-lav" src="img/st-lavender2.webp" alt="">' : deco === 'flower' ? '<img class="deco deco-flower" src="img/st-flower-pink.webp" alt="">' : deco === 'tape' ? '<i class="deco deco-tape"></i>' : '') +
    '<div class="card-body"><h3>' + esc(m.title || 'Untitled memory') + '</h3><span class="doodle">' + (m.fav ? icon('heartfill') : icon(memIcon(m))) + '</span>' + underline() + '</div>' +
    '</article>';
}
function cardsHTML(list) {
  const arr = S.settings.arrange || 'feature';
  return '<div class="cards' + (arr === 'list' ? ' as-list' : '') + '">' + list.map((m, i) => {
    let wide = arr === 'list' || (arr === 'feature' && (i % 5 === 4));
    if (arr !== 'grid' && !wide && i === list.length - 1) { const before = list.slice(0, i).filter((x, j) => !(arr === 'feature' && j % 5 === 4)).length; if (before % 2 === 0 && list.length > 1) wide = true; }
    return cardHTML(m, i, wide);
  }).join('') + '</div>';
}
function timelineHTML(list) {
  const groups = {};
  list.forEach(m => { const k = (m.when && m.when.date && m.when.kind !== 'recurring' && m.when.kind !== 'ongoing') ? m.when.date.slice(0, 7) : 'always'; (groups[k] = groups[k] || []).push(m); });
  const keys = Object.keys(groups).sort((a, b) => a === 'always' ? -1 : b === 'always' ? 1 : b.localeCompare(a));
  return '<div class="timeline">' + keys.map(k => '<h3 class="tl-month">' + (k === 'always' ? 'Always part of my days' : esc(fmtMonth(k))) + '</h3>' +
    groups[k].map(m => { const c = coverPhoto(m); return '<button class="tl-row" data-act="open" data-id="' + m.id + '">' + (c ? '<img src="' + esc(photoSrc(c)) + '" alt="" loading="lazy">' : '<span class="tl-blank">' + icon(memIcon(m)) + '</span>') + '<span><b>' + esc(m.title || 'Untitled memory') + '</b><small>' + esc(whenLabel(m)) + '</small></span>' + (m.fav ? icon('heartfill', 'tl-fav') : '') + icon('right', 'chev') + '</button>'; }).join('')).join('') + '</div>';
}
VIEWS.home = {
  render() {
    const s = S.settings, now = bneNow();
    const greet = now.hour < 12 ? 'Good morning' : now.hour < 17 ? 'Good afternoon' : 'Good evening';
    const aff = (typeof currentAffirmation === 'function') ? currentAffirmation() : null;
    const sug = memList({ suggestions: true }).length;
    const list = filteredMems(); const total = memList().length;
    const chip = (id, label, ic) => '<button class="chip' + (S.ui.filter === id ? ' on' : '') + '" data-act="filter" data-f="' + id + '">' + (ic ? icon(ic) : '') + '<span>' + esc(label) + '</span></button>';
    const emptyMsg = total === 0
      ? '<div class="empty"><p class="script big">Your first page is waiting…</p><p>Tap “Add a memory” to begin your scrapbook.</p><button class="btn" data-act="add-memory">' + icon('plus') + 'Add a memory</button></div>'
      : '<div class="empty"><p class="script big">Nothing here just yet</p><p>' + (S.ui.search ? 'No memories match those words.' : 'No memories in this collection yet.') + '</p><button class="btn ghost" data-act="filter" data-f="all">Show all memories</button></div>';
    return '<section class="hero art"><div class="hero-img"></div>' + (typeof themeMotifs === 'function' ? themeMotifs() : '') + header({ home: true }) +
      '<div class="hero-tag script"><span>little moments,</span><span>beautifully remembered ' + '<svg viewBox="0 0 60 24" class="tag-heart" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 16c12-5 24-3 34-4"/><path d="M48 20s-6-4-6-8.500a3.300 3.300 0 016-1.600 3.300 3.300 0 016 1.600C54 16 48 20 48 20z"/></svg></span></div>' +
      '<button class="btn hero-add" data-act="add-memory">' + icon('plus') + '<span>Add a memory</span></button></section>' +
      '<section class="welcome">' +
      '<button class="daynote" data-act="go" data-to="affirm"><i class="tapeb"></i><b>' + esc(greet + (s.name ? ', ' + s.name : '')) + ' ' + icon('heart') + '</b>' +
      (aff ? '<em>' + esc(String(aff.text || '').replace(/\*/g, '')) + '</em><small>' + (aff.slot === 'pm' ? "Tonight's reflection" : "Today's affirmation") + ' — tap to open</small>' : '<em>Your affirmation for today is on its way…</em><small>Tap to open your affirmation sanctuary</small>') + '</button>' +
      (sug ? '<button class="sugnote" data-act="go" data-to="review">' + icon('sparkle') + '<span>' + sug + (sug === 1 ? ' little moment is' : ' little moments are') + ' waiting for you to look at</span>' + icon('right') + '</button>' : '') +
      (typeof inboxNote === 'function' ? inboxNote() : '') +
      '</section>' +
      '<section class="contents">' +
      '<div class="contents-head">' + flourish('fl-l') + '<h2>Contents</h2>' + flourish('fl-r') + '</div>' +
      '<div class="tools"><button class="tool' + (S.ui.mode === 'cards' ? ' on' : '') + '" data-act="mode" data-m="cards">' + icon('grid') + 'Pages</button><button class="tool' + (S.ui.mode === 'timeline' ? ' on' : '') + '" data-act="mode" data-m="timeline">' + icon('list') + 'By date</button><button class="tool" data-act="go" data-to="calendar">' + icon('calendar') + 'Calendar</button><button class="tool" data-act="go" data-to="gallery">' + icon('image') + 'Photos</button></div>' +
      (S.ui.searchOpen ? '<label class="searchbar">' + icon('search') + '<input type="search" id="search" data-input="search" placeholder="Search your memories…" value="' + esc(S.ui.search) + '" autocomplete="off"><button data-act="toggle-search" aria-label="Close search">' + icon('close') + '</button></label>' : '') +
      '<div class="chips" role="tablist">' + chip('all', 'All') + cats().map(c => chip(c.id, c.short || c.name, c.icon)).join('') + chip('fav', 'Favourites', 'heart') +
      '<button class="chip edit" data-act="edit-cats">' + icon('pencil') + '<span>Edit</span></button></div>' +
      '<div id="results">' + (list.length ? (S.ui.mode === 'timeline' ? timelineHTML(list) : cardsHTML(list)) : emptyMsg) + '</div>' +
      '</section>' + footArt('');
  },
  after(root) { if (S.ui.searchOpen && S.ui.focusSearch) { S.ui.focusSearch = false; const i = $('#search', root); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } } }
};
ACT.filter = el => { S.ui.filter = el.dataset.f; if (el.dataset.f === 'all' && !S.ui.searchOpen) S.ui.search = ''; render(); };
ACT.mode = el => { S.ui.mode = el.dataset.m; render(); };
ACT['toggle-search'] = () => { S.ui.searchOpen = !S.ui.searchOpen; if (!S.ui.searchOpen) S.ui.search = ''; else S.ui.focusSearch = true; render(); if (S.ui.searchOpen) { const c = $('.contents'); if (c) c.scrollIntoView({ behavior: 'smooth' }); } };
ONINPUT.search = el => {
  S.ui.search = el.value; const list = filteredMems(); const r = $('#results');
  if (r) r.innerHTML = list.length ? (S.ui.mode === 'timeline' ? timelineHTML(list) : cardsHTML(list)) : '<div class="empty"><p class="script big">Nothing here just yet</p><p>No memories match those words.</p></div>';
};
ACT.open = el => go('page-' + el.dataset.id);

/* ----- add a memory ----- */
ACT['add-memory'] = (el) => { openAddMemory(el && el.dataset.date); };
function openAddMemory(date, preset) {
  preset = preset || {};
  const typeBtns = TYPES.map((t, i) => '<label class="pick"><input type="radio" name="type" value="' + t.id + '"' + ((preset.type ? preset.type === t.id : i === 0) ? ' checked' : '') + '><span>' + esc(t.name) + '</span></label>').join('');
  const catBtns = cats().map(c => '<label class="pick small"><input type="checkbox" name="cat" value="' + c.id + '"' + ((preset.cats || []).indexOf(c.id) >= 0 ? ' checked' : '') + '><span>' + icon(c.icon) + esc(c.short || c.name) + '</span></label>').join('');
  const w = openSheet('<form class="addform" id="addform"><h2 class="sheet-title">A new memory</h2>' +
    '<label class="lab">What would you like to call it?<input class="field title-field" name="title" maxlength="90" placeholder="Breakfast with the birds…" autocomplete="off" value="' + esc(preset.title || '') + '"></label>' +
    '<div class="lab">What kind of memory is it?<div class="picks col">' + typeBtns + '</div></div>' +
    '<div class="when when-date"><label class="lab">When was it?<input class="field" type="date" name="date" value="' + esc(date || todayISO()) + '"></label>' +
    '<label class="lab opt">Did it go for more than one day? Last day (optional)<input class="field" type="date" name="end"></label></div>' +
    '<div class="when when-label" hidden><label class="lab">How would you describe when it happens?<input class="field" name="label" maxlength="40" placeholder="Every morning"></label></div>' +
    '<div class="lab">Which collections does it belong to?<div class="picks">' + catBtns + '</div></div>' +
    '<button class="btn wide" type="submit">' + icon('plus') + 'Create this page</button></form>');
  const form = $('#addform', w);
  const sync = () => {
    const t = TYPES.find(x => x.id === form.type.value) || TYPES[0];
    $('.when-date', form).hidden = !(t.when === 'date'); $('.when-label', form).hidden = (t.when === 'date');
    form.label.placeholder = t.when === 'ongoing' ? 'Ongoing' : 'Every morning';
  };
  form.addEventListener('change', sync); sync();
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    const t = TYPES.find(x => x.id === form.type.value) || TYPES[0];
    let when;
    if (t.when === 'date') { const d = form.date.value || todayISO(); const e = form.end.value; when = (e && e > d) ? { kind: 'range', date: d, end: e } : { kind: 'date', date: d }; }
    else when = { kind: t.when, label: form.label.value.trim() || (t.when === 'ongoing' ? 'Ongoing' : 'Every day') };
    const catsSel = $$('input[name="cat"]:checked', form).map(i => i.value);
    const id = createMem({ title: form.title.value.trim(), type: t.id, when, cats: catsSel });
    closeAllOverlays(); go('page-' + id); S.edit = true; render();
    toast('Your new page is ready', 'ok');
  });
}

/* ----- categories ----- */
ACT['edit-cats'] = () => openCats();
function openCats() {
  closeAllOverlays();
  const rows = cats().map((c, i) => '<div class="catrow" data-id="' + c.id + '"><button class="iconpick" data-act="cat-icon" data-id="' + c.id + '" aria-label="Change picture">' + icon(c.icon) + '</button>' +
    '<input class="field" value="' + esc(c.name) + '" data-change="cat-name" data-id="' + c.id + '" maxlength="40" aria-label="Collection name">' +
    '<button class="mini" data-act="cat-move" data-id="' + c.id + '" data-d="-1" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + icon('up') + '</button>' +
    '<button class="mini" data-act="cat-move" data-id="' + c.id + '" data-d="1" aria-label="Move down"' + (i === cats().length - 1 ? ' disabled' : '') + '>' + icon('down') + '</button>' +
    '<button class="mini" data-act="cat-del" data-id="' + c.id + '" aria-label="Remove collection">' + icon('trash') + '</button></div>').join('');
  openSheet('<h2 class="sheet-title">My collections</h2><p class="sheet-sub">Rename them, change their order, or make your own.</p><div class="catlist">' + rows + '</div>' +
    '<button class="btn wide ghost" data-act="cat-add">' + icon('plus') + 'Add a collection</button>');
}
function saveCats(list) { Store.saveSettings({ cats: list }); }
ONCHANGE['cat-name'] = el => { const v = el.value.trim(); if (!v) return; saveCats(cats().map(c => c.id === el.dataset.id ? Object.assign({}, c, { name: v, short: v.length > 14 ? v.split(/\s+/)[0] : v }) : c)); toast('Renamed', 'ok'); requestRender(); };
ACT['cat-move'] = el => { const l = cats().slice(); const i = l.findIndex(c => c.id === el.dataset.id); const j = i + (+el.dataset.d); if (i < 0 || j < 0 || j >= l.length) return; const t = l[i]; l[i] = l[j]; l[j] = t; saveCats(l); openCats(); render(); };
ACT['cat-del'] = async el => {
  const c = catById(el.dataset.id); if (!c) return;
  const used = memList().filter(m => (m.cats || []).indexOf(c.id) >= 0).length;
  const ok = await confirmBox('Remove “' + c.name + '”?', used ? used + (used === 1 ? ' memory is' : ' memories are') + ' in this collection. They stay safely in your scrapbook, just without this label.' : 'No memories use this collection.', 'Remove', true);
  if (!ok) { openCats(); return; }
  saveCats(cats().filter(x => x.id !== c.id)); if (S.ui.filter === c.id) S.ui.filter = 'all'; openCats(); render();
};
ACT['cat-add'] = async () => {
  const name = await askText('Name your new collection', '', { placeholder: 'Concerts, Grandkids, Road trips…', ok: 'Add' });
  if (!name) { openCats(); return; }
  const id = 'c' + newId();
  saveCats(cats().concat([{ id, name, short: name.length > 14 ? name.split(/\s+/)[0] : name, icon: 'star' }])); openCats(); render();
};
ACT['cat-icon'] = el => {
  const id = el.dataset.id;
  const names = ['calendar', 'star', 'users', 'paw', 'leaf', 'wave', 'home', 'palette', 'briefcase', 'bag', 'lotus', 'heart', 'bird', 'cat', 'dog', 'flower', 'shell', 'music', 'gift', 'camera', 'sun', 'moon', 'cup', 'car', 'cake', 'book', 'bolt', 'sparkle', 'butterfly', 'rose', 'hat', 'holly'];
  const w = openModal('<h2 class="modal-title">Choose a little picture</h2><div class="icongrid">' + names.map(n => '<button data-n="' + n + '" aria-label="' + n + '">' + icon(n) + '</button>').join('') + '</div>', 'small');
  w.addEventListener('click', ev => { const b = ev.target.closest('[data-n]'); if (!b) return; closeTop(); if (el.dataset.mem) { saveMem(el.dataset.mem, { icon: b.dataset.n }); render(); return; } saveCats(cats().map(c => c.id === id ? Object.assign({}, c, { icon: b.dataset.n }) : c)); openCats(); render(); });
};

/* ----- calendar ----- */
VIEWS.calendar = {
  render() {
    const ym = S.ui.calMonth || todayISO().slice(0, 7);
    const first = dOf(ym + '-01'); const startDow = first.getUTCDay();
    const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    const byDay = {};
    memList().forEach(m => {
      const w = m.when || {};
      if (w.kind === 'date' && w.date) (byDay[w.date] = byDay[w.date] || []).push(m);
      else if (w.kind === 'range' && w.date) { let d = w.date, n = 0; while (d <= (w.end || w.date) && n < 62) { (byDay[d] = byDay[d] || []).push(m); d = addDays(d, 1); n++; } }
    });
    const today = todayISO();
    let cells = '';
    for (let i = 0; i < startDow; i++) cells += '<span class="cal-cell off"></span>';
    for (let d = 1; d <= days; d++) {
      const iso = ym + '-' + String(d).padStart(2, '0'); const ms = byDay[iso] || []; const cov = ms.map(coverPhoto).find(Boolean);
      const aff = S.affirmations.get(iso + '-am') || S.affirmations.get(iso + '-pm');
      cells += '<button class="cal-cell' + (iso === today ? ' today' : '') + (ms.length ? ' has' : '') + '" data-act="cal-day" data-date="' + iso + '" aria-label="' + esc(fmtLong(iso)) + (ms.length ? ', ' + ms.length + ' memories' : '') + '">' +
        (cov ? '<img src="' + esc(photoSrc(cov)) + '" alt="" loading="lazy">' : '') + '<b>' + d + '</b>' + (ms.length > 1 ? '<i>' + ms.length + '</i>' : (ms.length && !cov ? '<i class="pip"></i>' : '')) + (aff && aff.fav ? icon('heartfill', 'cal-heart') : '') + '</button>';
    }
    const always = memList().filter(m => m.when && (m.when.kind === 'recurring' || m.when.kind === 'ongoing'));
    return '<section class="plain-top art">' + header() + '</section><section class="pad">' +
      '<div class="contents-head">' + flourish('fl-l') + '<h2>Calendar</h2>' + flourish('fl-r') + '</div>' +
      '<div class="cal paper-card"><div class="cal-nav"><button class="rbtn sm" data-act="cal-nav" data-d="-1" aria-label="Earlier month">' + icon('back') + '</button><h3>' + esc(fmtMonth(ym)) + '</h3><button class="rbtn sm" data-act="cal-nav" data-d="1" aria-label="Later month">' + icon('right') + '</button></div>' +
      '<div class="cal-dow">' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(x => '<span>' + x + '</span>').join('') + '</div><div class="cal-grid">' + cells + '</div>' +
      '<button class="linkbtn" data-act="cal-today">Back to this month</button></div>' +
      (always.length ? '<h3 class="sub-h">Always part of my days</h3>' + '<div class="timeline">' + always.map(m => { const c = coverPhoto(m); return '<button class="tl-row" data-act="open" data-id="' + m.id + '">' + (c ? '<img src="' + esc(photoSrc(c)) + '" alt="">' : '<span class="tl-blank">' + icon(memIcon(m)) + '</span>') + '<span><b>' + esc(m.title || 'Untitled memory') + '</b><small>' + esc(whenLabel(m)) + '</small></span>' + icon('right', 'chev') + '</button>'; }).join('') + '</div>' : '') +
      '</section>' + footArt('');
  }
};
ACT['cal-nav'] = el => { const ym = S.ui.calMonth || todayISO().slice(0, 7); const d = dOf(ym + '-15'); d.setUTCMonth(d.getUTCMonth() + (+el.dataset.d)); S.ui.calMonth = isoOf(d).slice(0, 7); render(); };
ACT['cal-today'] = () => { S.ui.calMonth = null; render(); };
ACT['cal-day'] = el => {
  const iso = el.dataset.date;
  const ms = memList().filter(m => { const w = m.when || {}; return (w.kind === 'date' && w.date === iso) || (w.kind === 'range' && w.date <= iso && (w.end || w.date) >= iso); });
  const affs = ['am', 'pm'].map(s => S.affirmations.get(iso + '-' + s)).filter(Boolean);
  openSheet('<h2 class="sheet-title">' + esc(fmtLong(iso)) + '</h2>' +
    (ms.length ? '<div class="timeline">' + ms.map(m => { const c = coverPhoto(m); return '<button class="tl-row" data-act="open-close" data-id="' + m.id + '">' + (c ? '<img src="' + esc(photoSrc(c)) + '" alt="">' : '<span class="tl-blank">' + icon(memIcon(m)) + '</span>') + '<span><b>' + esc(m.title || 'Untitled memory') + '</b><small>' + esc(whenLabel(m)) + '</small></span>' + icon('right', 'chev') + '</button>'; }).join('') + '</div>' : '<p class="sheet-sub">No memories on this day yet.</p>') +
    affs.map(a => '<p class="aff-line script">“' + esc(String(a.text).replace(/\*/g, '')) + '”</p>').join('') +
    (iso <= todayISO() ? '<button class="btn wide" data-act="add-memory" data-date="' + iso + '">' + icon('plus') + 'Add a memory for this day</button>' : '<p class="sheet-sub">This day is still to come.</p>'));
};
ACT['open-close'] = el => { closeAllOverlays(); go('page-' + el.dataset.id); };

/* ----- photo collection ----- */
function galleryList() {
  const f = S.ui.galFilter, q = (S.ui.galSearch || '').toLowerCase();
  let a = Array.from(S.photos.entries()).map(([id, p]) => Object.assign({ id }, p)).filter(p => p.kind !== 'art' && p.kind !== 'reference');
  a = a.filter(p => f === 'all' || (f === 'fav' ? p.fav : f === 'photo' ? p.kind === 'photo' : f === 'illus' ? (p.kind === 'illustration' || p.kind === 'affirmation') : (photoUses(p.id).some(m => (m.cats || []).indexOf(f) >= 0))));
  if (q) a = a.filter(p => { const hay = [p.caption, fmtShort(p.date || ''), photoUses(p.id).map(m => m.title + ' ' + ((m.photos || []).find(r => r.pid === p.id) || {}).caption).join(' ')].join(' ').toLowerCase(); return q.split(/\s+/).every(w => hay.indexOf(w) >= 0); });
  a.sort((x, y) => ((y.date || '') + (y.createdAt || '')).localeCompare((x.date || '') + (x.createdAt || '')));
  return a;
}
function galleryGridHTML(list) {
  if (!list.length) return '<div class="empty"><p class="script big">No pictures here yet</p><p>Add photos from your phone, tablet or computer, or pictures you have saved from other apps.</p></div>';
  return '<div class="masonry">' + list.map(p => '<button class="mas-item" data-act="lightbox" data-pid="' + p.id + '" data-ctx="gallery"><img src="' + esc(photoSrc(p)) + '" alt="' + esc(p.caption || 'Photo') + '" loading="lazy" style="aspect-ratio:' + (p.w && p.h ? p.w + '/' + p.h : '1/1') + '">' + (p.fav ? icon('heartfill', 'mas-fav') : '') + (p.kind !== 'photo' ? '<i class="mas-kind">' + (p.kind === 'affirmation' ? 'Affirmation' : 'Illustration') + '</i>' : '') + (p.caption ? '<span class="mas-cap">' + esc(p.caption) + '</span>' : '') + '</button>').join('') + '</div>';
}
VIEWS.gallery = {
  render() {
    const chip = (id, label, ic) => '<button class="chip' + (S.ui.galFilter === id ? ' on' : '') + '" data-act="gal-filter" data-f="' + id + '">' + (ic ? icon(ic) : '') + '<span>' + esc(label) + '</span></button>';
    const list = galleryList();
    return '<section class="plain-top art">' + header() + '</section><section class="pad">' +
      '<div class="contents-head">' + flourish('fl-l') + '<h2>Photo collection</h2>' + flourish('fl-r') + '</div>' +
      '<p class="lead script">every picture, safely kept</p>' +
      '<button class="btn center" data-act="gal-upload">' + icon('plus') + 'Add photos</button>' +
      '<label class="searchbar">' + icon('search') + '<input type="search" data-input="gal-search" placeholder="Search captions and pages…" value="' + esc(S.ui.galSearch || '') + '" autocomplete="off"></label>' +
      '<div class="chips">' + chip('all', 'All') + chip('photo', 'My photos', 'camera') + chip('illus', 'Illustrations', 'palette') + chip('fav', 'Favourites', 'heart') + cats().map(c => chip(c.id, c.short || c.name, c.icon)).join('') + '</div>' +
      '<div id="gal-results">' + galleryGridHTML(list) + '</div></section>' + footArt('');
  }
};
ACT['gal-filter'] = el => { S.ui.galFilter = el.dataset.f; render(); };
ONINPUT['gal-search'] = el => { S.ui.galSearch = el.value; const r = $('#gal-results'); if (r) r.innerHTML = galleryGridHTML(galleryList()); };
ACT['gal-upload'] = async () => { await addPhotosFlow({ kind: 'photo' }); render(); };
