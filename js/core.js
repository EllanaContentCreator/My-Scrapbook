/* My Scrapbook — core: state, saving, navigation, dialogs, photos */
'use strict';
const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Australia/Brisbane'; } catch (e) { return 'Australia/Brisbane'; } })();
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newId = () => (Date.now().toString(36) + Math.random().toString(36).slice(2, 7)).toLowerCase();
const clone = o => JSON.parse(JSON.stringify(o));
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- dates (always Brisbane time) ---------- */
function bneNow() {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' });
  const o = {}; f.formatToParts(new Date()).forEach(p => o[p.type] = p.value);
  const h = +o.hour % 24;
  return { iso: o.year + '-' + o.month + '-' + o.day, mins: h * 60 + +o.minute, hour: h, weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday) };
}
const todayISO = () => bneNow().iso;
const dOf = iso => new Date(iso + 'T12:00:00Z');
const isoOf = d => d.toISOString().slice(0, 10);
const addDays = (iso, n) => { const d = dOf(iso); d.setUTCDate(d.getUTCDate() + n); return isoOf(d); };
const fmt = (iso, opt) => { try { return new Intl.DateTimeFormat('en-AU', Object.assign({ timeZone: 'UTC' }, opt)).format(dOf(iso)); } catch (e) { return iso; } };
const fmtRibbon = iso => fmt(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(/,/g, '').toUpperCase();
const fmtLong = iso => fmt(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = iso => fmt(iso, { day: 'numeric', month: 'short', year: 'numeric' });
const fmtMonth = ym => fmt(ym + '-01', { month: 'long', year: 'numeric' });
const hmToMins = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? (+m[1]) * 60 + (+m[2]) : 0; };

/* ---------- defaults ---------- */
const DEFAULT_CATS = [
  { id: 'daily', name: 'Daily life', short: 'Daily', icon: 'calendar' },
  { id: 'events', name: 'Special events', short: 'Events', icon: 'star' },
  { id: 'family', name: 'Family', short: 'Family', icon: 'users' },
  { id: 'pets', name: 'Fur babies', short: 'Pets', icon: 'paw' },
  { id: 'garden', name: 'Garden and wildlife', short: 'Garden', icon: 'leaf' },
  { id: 'beach', name: 'Beach and adventures', short: 'Beach', icon: 'wave' },
  { id: 'home', name: 'Home', short: 'Home', icon: 'home' },
  { id: 'creative', name: 'Creative projects', short: 'Creative', icon: 'palette' },
  { id: 'business', name: 'Business achievements', short: 'Business', icon: 'briefcase' },
  { id: 'shopping', name: 'Shopping adventures', short: 'Shopping', icon: 'bag' },
  { id: 'selfcare', name: 'Self-care', short: 'Self-care', icon: 'lotus' },
  { id: 'affirm', name: 'Affirmations', short: 'Affirmations', icon: 'heart' }
];
const DEFAULT_SETTINGS = {
  name: '', theme: 'coastal', headFont: 'Cormorant Garamond', handFont: 'Caveat',
  paper: 'ivory', texture: 'smooth', tape: 'lavender', frame: 'polaroid', ribbon: 'mixed', arrange: 'feature', border: 'coastal',
  art: {},
  routine: { morning: '07:00', evening: '19:00', weeklyDay: 0, affirmOn: true, eveningOn: true, weeklyOn: true, autoAdd: false },
  connect: { gmail: true, calendar: true, claude: true },
  cats: DEFAULT_CATS
};
const TYPES = [
  { id: 'daily', name: 'A little moment from a day', when: 'date' },
  { id: 'event', name: 'A special event', when: 'date' },
  { id: 'routine', name: 'A regular routine', when: 'recurring' },
  { id: 'collection', name: 'An ongoing collection', when: 'ongoing' },
  { id: 'freeform', name: 'Anything I want to remember', when: 'date' }
];

/* ---------- state ---------- */
const S = {
  ready: false, loadNote: '', sync: 'loading', local: false,
  caps: { db: null, assets: null, sample: null, mcp: null, downloads: null, user: null },
  memories: new Map(), photos: new Map(), affirmations: new Map(), people: new Map(), runs: new Map(),
  settings: clone(DEFAULT_SETTINGS), settingsLoaded: false, seen: {},
  route: { name: 'home' }, edit: false,
  ui: { filter: 'all', search: '', searchOpen: false, mode: 'cards', calMonth: null, galFilter: 'all', galSearch: '' }
};
const COLLS = ['memories', 'photos', 'affirmations', 'people', 'runs'];

function settings() { return S.settings; }
function bookTitle() { return S.settings.name ? S.settings.name + "'s Scrapbook" : 'My Scrapbook'; }
function cats() { return (S.settings.cats && S.settings.cats.length) ? S.settings.cats : DEFAULT_CATS; }
function catById(id) { return cats().find(c => c.id === id); }

/* ---------- photos kept on this device ---------- */
const LocalPhotos = {
  dbp: null, urls: new Map(),
  open() { return new Promise((res, rej) => { const r = indexedDB.open('my-scrapbook-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('blobs'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async init() {
    try {
      const d = await this.open(); this.dbp = d;
      await new Promise((res, rej) => { const tx = d.transaction('blobs'); const c = tx.objectStore('blobs').openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { this.urls.set(cur.key, URL.createObjectURL(cur.value)); cur.continue(); } else res(); }; c.onerror = () => rej(c.error); });
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* best effort */ }
      window.__mockAsset = id => this.urls.get(id);
      return { upload: blob => this.put(blob) };
    } catch (e) { return null; }
  },
  put(blob) { return new Promise((res, rej) => { const id = 'p' + newId(); const tx = this.dbp.transaction('blobs', 'readwrite'); tx.objectStore('blobs').put(blob, id); tx.oncomplete = () => { this.urls.set(id, URL.createObjectURL(blob)); res({ id }); }; tx.onerror = tx.onabort = () => rej({ code: 'quota_or_state' }); }); }
};

/* ---------- store ---------- */
const Store = {
  pending: new Map(), writing: new Set(), DELETE: { __del: true }, errors: 0,
  async init() {
    const use = n => { try { return (window.claude && claude.use) ? claude.use(n).catch(() => null) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } };
    const downloads = await use('downloads'); const db = null;
    S.caps = { db: null, assets: await LocalPhotos.init(), sample: null, mcp: null, downloads, user: null };
    if (true) { this.initLocal(); return; }
    let got = 0; const need = COLLS.length + 2;
    const mark = () => { got++; if (got >= need && !S.ready) { S.ready = true; clearTimeout(slow); S.loadNote = ''; onReady(); } };
    const slow = setTimeout(() => { if (!S.ready) { S.loadNote = "Still reaching your saved scrapbook. It will appear as soon as it answers."; renderLoading(); } }, 10000);
    const first = new Set();
    COLLS.forEach(c => {
      db.collection(c).onSnapshot(snap => {
        this.applySnap(c, snap);
        if (!first.has(c)) { first.add(c); mark(); } else requestRender();
      }, err => { this.fail(err); if (!first.has(c)) { first.add(c); mark(); } });
    });
    const oneDoc = (path, apply, key) => db.doc(path).onSnapshot(snap => {
      if (!(this.pending.has(path) || this.writing.has(path))) apply(snap.exists ? snap.data() : null);
      if (!first.has(key)) { first.add(key); mark(); } else requestRender();
    }, err => { this.fail(err); if (!first.has(key)) { first.add(key); mark(); } });
    oneDoc('settings/main', d => { S.settingsLoaded = true; if (d) { S.settings = mergeSettings(d); applyLook(); } }, 's');
    oneDoc('settings/seen', d => { S.seen = (d && d.keys) ? Object.assign({}, d.keys) : {}; }, 'k');
  },
  initLocal() {
    S.local = true; S.sync = 'local';
    try {
      const raw = JSON.parse(localStorage.getItem('my-scrapbook-v1') || 'null');
      if (raw) {
        COLLS.forEach(c => { S[c] = new Map(Object.entries(raw[c] || {})); });
        if (raw.settings) S.settings = mergeSettings(raw.settings);
        S.seen = raw.seen || {};
      }
    } catch (e) { /* nothing saved here */ }
    S.ready = true; onReady();
  },
  saveLocal() {
    try {
      const out = { settings: S.settings, seen: S.seen };
      COLLS.forEach(c => { out[c] = Object.fromEntries(S[c]); });
      localStorage.setItem('my-scrapbook-v1', JSON.stringify(out));
    } catch (e) {
      S.sync = 'error'; setSyncBadge();
      throw Object.assign(new Error('This device could not save your scrapbook.'), { code: 'quota_or_state' });
    }
  },
  applySnap(c, snap) {
    const map = S[c]; const seen = new Set();
    snap.docs.forEach(d => {
      seen.add(d.id); const key = c + '/' + d.id;
      if (this.pending.has(key) || this.writing.has(key)) return;
      map.set(d.id, d.data());
    });
    Array.from(map.keys()).forEach(id => { const key = c + '/' + id; if (!seen.has(id) && !this.pending.has(key) && !this.writing.has(key)) map.delete(id); });
    if (!snap.metadata || !snap.metadata.fromCache) { if (S.sync !== 'error' && !this.pending.size && !this.writing.size) S.sync = 'saved'; }
  },
  fail(err) {
    const code = err && err.code;
    if (code === 'quota_exceeded') toast('Your scrapbook storage is full. Remove a few things from the trash to make room.', 'warn');
    else if (code === 'revoked' || code === 'not_granted') { S.sync = 'error'; toast('This view has lost its connection to your saved scrapbook. Please reload the page.', 'warn'); }
    setSyncBadge();
  },
  put(c, id, obj) {
    const had = S[c].has(id), previous = S[c].get(id);
    S[c].set(id, obj);
    try { this.queue(c + '/' + id, obj); }
    catch (e) { if (had) S[c].set(id, previous); else S[c].delete(id); throw e; }
  },
  remove(c, id) {
    S[c].delete(id);
    this.queue(c + '/' + id, this.DELETE);
  },
  queue(path, obj) {
    if (S.local) { this.saveLocal(); S.sync = 'local'; setSyncBadge(); return; }
    this.pending.set(path, obj); S.sync = 'saving'; setSyncBadge(); this.pump(path);
  },
  async pump(path) {
    if (this.writing.has(path)) return;
    this.writing.add(path);
    while (this.pending.has(path)) {
      const obj = this.pending.get(path); this.pending.delete(path);
      const ref = S.caps.db.doc(path);
      let ok = false;
      for (let attempt = 0; attempt < 2 && !ok; attempt++) {
        try { if (obj === this.DELETE) await ref.delete(); else await ref.set(obj); ok = true; }
        catch (e) {
          if (e && e.code === 'unavailable' && attempt === 0) { await sleep(600 + Math.random() * 600); continue; }
          this.errors++; S.sync = 'error'; this.fail(e);
          if (!(e && (e.code === 'quota_exceeded' || e.code === 'revoked' || e.code === 'not_granted'))) toast("That change couldn't be saved just now. Please try again in a moment.", 'warn');
          break;
        }
      }
    }
    this.writing.delete(path);
    if (!this.pending.size && !this.writing.size && S.sync !== 'error') S.sync = 'saved';
    setSyncBadge();
  },
  saveSettings(patch) {
    S.settings = mergeSettings(Object.assign({}, S.settings, patch));
    this.queue('settings/main', clone(S.settings));
    applyLook();
  },
  markSeen(keys) {
    const cutoff = addDays(todayISO(), -45); const t = todayISO();
    keys.forEach(k => { S.seen[String(k).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80)] = t; });
    Object.keys(S.seen).forEach(k => { if (S.seen[k] < cutoff) delete S.seen[k]; });
    this.queue('settings/seen', { keys: Object.assign({}, S.seen) });
  }
};
function mergeSettings(d) {
  const o = Object.assign({}, clone(DEFAULT_SETTINGS), d || {});
  o.routine = Object.assign({}, DEFAULT_SETTINGS.routine, (d && d.routine) || {});
  o.connect = Object.assign({}, DEFAULT_SETTINGS.connect, (d && d.connect) || {});
  o.art = Object.assign({}, (d && d.art) || {});
  if (!Array.isArray(o.cats) || !o.cats.length) o.cats = clone(DEFAULT_CATS);
  return o;
}
function setSyncBadge() {
  let b = $('#sync-badge');
  if (!b) { b = document.createElement('div'); b.id = 'sync-badge'; document.body.appendChild(b); }
  const st = S.sync;
  b.className = 'sync ' + st;
  b.textContent = st === 'saving' ? 'Saving…' : st === 'error' ? 'Not saved — tap to retry' : '';
  b.hidden = !(st === 'saving' || st === 'error');
  b.onclick = st === 'error' ? () => {
    if (S.local) { try { Store.saveLocal(); S.sync = 'local'; } catch (e) { S.sync = 'error'; } setSyncBadge(); return; }
    S.sync = 'saving'; Array.from(Store.pending.keys()).forEach(p => Store.pump(p)); if (!Store.pending.size) { S.sync = 'saved'; } setSyncBadge();
  } : null;
}

/* ---------- memories & photos ---------- */
function memSortKey(m) {
  if (m.when && (m.when.kind === 'date' || m.when.kind === 'range') && m.when.date) return m.when.date + 'T' + (m.createdAt || '').slice(11);
  return (m.updatedAt || m.createdAt || '');
}
function memList(opts) {
  opts = opts || {};
  let a = Array.from(S.memories.entries()).map(([id, m]) => Object.assign({ id }, m)).filter(m => !m.deleted && (opts.suggestions ? m.status === 'suggestion' : m.status !== 'suggestion'));
  a.sort((x, y) => memSortKey(y).localeCompare(memSortKey(x)));
  return a;
}
function getMem(id) { const m = S.memories.get(id); return m ? Object.assign({ id }, m) : null; }
function saveMem(id, patch) {
  const old = S.memories.get(id) || {};
  const m = Object.assign({}, old, patch, { updatedAt: new Date().toISOString() });
  delete m.id;
  Store.put('memories', id, m);
  return m;
}
function createMem(partial) {
  const id = newId(); const now = new Date().toISOString();
  const m = Object.assign({ title: '', story: '', type: 'daily', when: { kind: 'date', date: todayISO() }, cats: [], photos: [], fav: false, status: 'published', style: {}, stickers: [], notes: [], createdAt: now, updatedAt: now }, partial || {});
  Store.put('memories', id, m);
  return id;
}
function whenLabel(m) {
  const w = m.when || {};
  if (w.kind === 'recurring') return (w.label || 'Every day').toUpperCase();
  if (w.kind === 'ongoing') return (w.label || 'Ongoing').toUpperCase();
  if (w.kind === 'range' && w.date && w.end) {
    const a = dOf(w.date), b = dOf(w.end);
    if (a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()) return (a.getUTCDate() + '–' + fmt(w.end, { day: 'numeric', month: 'short', year: 'numeric' })).toUpperCase();
    return (fmt(w.date, { day: 'numeric', month: 'short' }) + ' – ' + fmt(w.end, { day: 'numeric', month: 'short', year: 'numeric' })).toUpperCase();
  }
  return w.date ? fmtRibbon(w.date) : 'A MEMORY';
}
function memIcon(m) {
  if (m.icon) return m.icon;
  const c = (m.cats || []).map(catById).find(Boolean);
  return c ? c.icon : 'heart';
}
function assetUrl(id) {
  if (!id) return '';
  if (/^img\//.test(id)) return id;
  return (window.__mockAsset && window.__mockAsset(id)) || ('/_blob/' + id);
}
function photoSrc(p, full) { return p ? assetUrl(full ? p.asset : (p.thumb || p.asset)) : ''; }
function getPhoto(pid) { const p = S.photos.get(pid); return p ? Object.assign({ id: pid }, p) : null; }
function memPhotos(m) { return (m.photos || []).map(r => { const p = getPhoto(r.pid); return p ? Object.assign({}, p, { caption: r.caption != null ? r.caption : (p.caption || ''), ref: r }) : null; }).filter(Boolean); }
function coverPhoto(m) { const ps = memPhotos(m); return ps.find(p => p.id === m.cover) || ps[0] || null; }
function photoUses(pid) { return memList().concat(memList({ suggestions: true })).filter(m => (m.photos || []).some(r => r.pid === pid)); }

async function fileToBitmap(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) {
    return await new Promise((res, rej) => { const im = new Image(); const u = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('unreadable')); }; im.src = u; });
  }
}
function bitmapToBlob(bm, max, q, type) {
  const w0 = bm.width, h0 = bm.height; const k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
  c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(b => res(b), type || 'image/jpeg', q || 0.85));
}
const UPLOAD_COPY = {
  too_large: 'That picture is too large to keep (the limit is 20 MB). Try a smaller copy.',
  unsupported_type: "That kind of picture file can't be kept. Try saving it as a JPG or PNG first.",
  quota_or_state: 'This device has run out of room for photos. Remove some photos you no longer want, then try again.',
  rate_limited: 'Too many photos at once. Wait a moment, then add the rest.',
  upstream_auth: 'Please reload the page and sign in again, then add your photo.',
  not_granted: "Photos can't be added in this view.", capability_disabled: "Photos can't be added in this view."
};
async function uploadBlob(blob, type) {
  const assets = S.caps.assets;
  if (!assets) throw { code: 'not_granted' };
  try { return await assets.upload(blob, type ? { type } : undefined); }
  catch (e) { if (e && e.code === 'store_unavailable') { await sleep(900); return await assets.upload(blob, type ? { type } : undefined); } throw e; }
}
/* Keeps the original picture exactly as uploaded, plus a small copy for fast loading. */
async function storePhotoFile(file, extra) {
  let bm;
  try { bm = await fileToBitmap(file); } catch (e) { throw { code: 'unsupported_type' }; }
  const okType = /^image\/(png|jpeg|gif|webp)$/.test(file.type);
  let original = file, otype = file.type;
  if (!okType) { original = await bitmapToBlob(bm, 4096, 0.92); otype = 'image/jpeg'; }
  if (original.size > 20 * 1024 * 1024) throw { code: 'too_large' };
  const up = await uploadBlob(original, otype);
  let thumbId = null;
  if (Math.max(bm.width, bm.height) > 1000 || original.size > 350000) {
    try { const tb = await bitmapToBlob(bm, 900, 0.82); const t = await uploadBlob(tb, 'image/jpeg'); thumbId = t.id; } catch (e) { /* the original still shows */ }
  }
  const pid = newId();
  const doc = Object.assign({ asset: up.id, w: bm.width, h: bm.height, caption: '', date: todayISO(), kind: 'photo', fav: false, createdAt: new Date().toISOString() }, extra || {});
  if (thumbId) doc.thumb = thumbId;
  Store.put('photos', pid, doc);
  return pid;
}
function pickFiles(multiple) {
  return new Promise(res => {
    const inp = multiple ? $('#file-photos') : $('#file-one');
    try { inp.value = ''; } catch (e) { /* some pickers do not allow this */ }
    inp.onchange = () => res(Array.from(inp.files || []));
    inp.oncancel = () => res([]);
    inp.click();
  });
}
async function addPhotosFlow(extra, onEach) {
  if (!S.caps.assets) { toast(S.local ? "Photos can't be kept in this browser. Try opening your scrapbook in Chrome." : "Photos can't be added in this view. Open your scrapbook from its normal link while signed in to Claude.", 'warn'); return []; }
  const files = await pickFiles(true);
  if (!files.length) return [];
  const out = []; let n = 0;
  const prog = toast('Taping in ' + (files.length > 1 ? files.length + ' photos' : 'your photo') + '…', 'busy', 0);
  for (const f of files) {
    try { const pid = await storePhotoFile(f, extra); out.push(pid); if (onEach) onEach(pid); n++; prog.textContent = 'Taped in ' + n + ' of ' + files.length + '…'; }
    catch (e) { toast(UPLOAD_COPY[e && e.code] || "One photo couldn't be added. Please try that one again.", 'warn'); }
  }
  prog.remove();
  if (n) toast(n > 1 ? n + ' photos added' : 'Photo added', 'ok');
  return out;
}

/* ---------- look (theme + fonts) ---------- */
const FONT_LINKS = {
  'Playfair Display': 'Playfair+Display:ital,wght@0,500;0,600;0,700;1,500', 'Marcellus': 'Marcellus', 'Lora': 'Lora:ital,wght@0,500;0,600;1,500',
  'Kalam': 'Kalam:wght@400;700', 'Patrick Hand': 'Patrick+Hand', 'Dancing Script': 'Dancing+Script:wght@500;700', 'Shadows Into Light': 'Shadows+Into+Light', 'Handlee': 'Handlee'
};
const loadedFonts = new Set();
function ensureFont(name) {
  if (!FONT_LINKS[name] || loadedFonts.has(name)) return;
  loadedFonts.add(name);
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + FONT_LINKS[name] + '&display=swap';
  document.head.appendChild(l);
}
function applyLook(preview) {
  const s = Object.assign({}, S.settings, preview || {});
  document.body.dataset.theme = s.theme || 'coastal';
  ensureFont(s.headFont); ensureFont(s.handFont);
  const r = document.documentElement.style;
  r.setProperty('--head', "'" + s.headFont + "', 'Cormorant Garamond', Georgia, serif");
  r.setProperty('--hand', "'" + s.handFont + "', 'Caveat', cursive");
  const HAND_SCALE = { 'Caveat': 1, 'Kalam': 0.82, 'Patrick Hand': 0.86, 'Dancing Script': 0.9, 'Shadows Into Light': 0.84, 'Handlee': 0.84 };
  r.setProperty('--hand-scale', HAND_SCALE[s.handFont] || 1);
  const art = s.art || {};
  const abs = u => { try { return new URL(u, document.baseURI).href; } catch (e) { return u; } };
  r.setProperty('--art-hero', 'url("' + abs(art.hero ? assetUrl(art.hero) : 'img/hero.webp') + '")');
  r.setProperty('--art-foot', 'url("' + abs(art.foot ? assetUrl(art.foot) : 'img/foot.webp') + '")');
  document.body.classList.toggle('custom-hero', !!art.hero);
}

/* ---------- navigation ---------- */
function parseHash(h) {
  h = String(h || '').replace(/^#/, '');
  if (!h || h === 'home') return { name: 'home' };
  if (h.indexOf('page-') === 0) return { name: 'page', id: h.slice(5) };
  return { name: h };
}
let navLock = false;
function go(h) {
  S.route = parseHash(h); S.edit = false;
  try { if (location.hash !== '#' + h) { navLock = true; location.hash = h; setTimeout(() => { navLock = false; }, 80); } } catch (e) { navLock = false; }
  render(); window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => {
  if (navLock) { navLock = false; return; }
  S.route = parseHash(location.hash); S.edit = false; closeAllOverlays(); render(); window.scrollTo(0, 0);
});

const VIEWS = {}; const ACT = {}; const ONINPUT = {}; const ONCHANGE = {};
let renderQueued = false;
function isTyping() {
  const a = document.activeElement;
  return !!(a && $('#view').contains(a) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable));
}
function requestRender() {
  if (!S.ready) return;
  if (isTyping() || S.dragging) { renderQueued = true; return; }
  if (requestRender.t) return;
  requestRender.t = setTimeout(() => { requestRender.t = null; render(); }, 60);
}
document.addEventListener('focusout', () => { if (renderQueued) setTimeout(() => { if (!isTyping()) { renderQueued = false; render(); } }, 120); });
function render() {
  if (!S.ready) { renderLoading(); return; }
  const v = VIEWS[S.route.name] || VIEWS.home;
  const root = $('#view');
  const html = v.render(S.route);
  root.className = 'view view-' + (VIEWS[S.route.name] ? S.route.name : 'home');
  root.innerHTML = html;
  if (v.after) v.after(root, S.route);
  setSyncBadge();
}
function renderLoading() {
  const root = $('#view');
  root.innerHTML = '<div class="loading"><div class="loading-shell"></div><p class="script">Opening your scrapbook…</p>' + (S.loadNote ? '<p class="loading-note">' + esc(S.loadNote) + '</p>' : '') + '</div>';
}
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const fn = ACT[el.dataset.act];
  if (fn) { ev.preventDefault(); fn(el, ev); }
});
document.addEventListener('input', ev => { const el = ev.target.closest('[data-input]'); if (el && ONINPUT[el.dataset.input]) ONINPUT[el.dataset.input](el, ev); });
document.addEventListener('change', ev => { const el = ev.target.closest('[data-change]'); if (el && ONCHANGE[el.dataset.change]) ONCHANGE[el.dataset.change](el, ev); });
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') { if ($('#modal-root').children.length || $('#drawer-root').children.length) { closeTop(); } }
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('[data-act][role="button"]')) { ev.preventDefault(); ev.target.click(); }
});

/* ---------- header & footer ---------- */
function header(opts) {
  opts = opts || {};
  const left = opts.home ? '<button class="rbtn" data-act="toggle-search" aria-label="Search your memories">' + icon('search') + '</button>'
    : '<button class="rbtn" data-act="back" aria-label="Back">' + icon('back') + '</button>';
  const n = memList({ suggestions: true }).length;
  return '<header class="top">' + left +
    '<div class="top-title"><h1 data-act="go" data-to="home" role="button" tabindex="0">' + esc(bookTitle()) + '</h1>' +
    '<div class="top-rule"><span></span>' + icon('shell') + '<span></span></div></div>' +
    '<button class="rbtn" data-act="menu" aria-label="Menu">' + icon('menu') + (n ? '<i class="dot">' + n + '</i>' : '') + '</button></header>';
}
function footArt(text) {
  return '<footer class="foot art">' + (text ? '<p class="script foot-line">' + esc(text) + '</p>' : '') + '<div class="foot-img"></div></footer>';
}
ACT.back = () => { if (S.route.name === 'page' && S.edit) { S.edit = false; } go(S.route.name === 'past' ? 'affirm' : 'home'); };
ACT.go = el => { closeAllOverlays(); go(el.dataset.to); };
ACT.menu = () => {
  const n = memList({ suggestions: true }).length;
  const item = (to, ic, label, extra) => '<button class="menu-item" data-act="go" data-to="' + to + '">' + icon(ic) + '<span>' + label + '</span>' + (extra || '') + icon('right', 'chev') + '</button>';
  openSheet('<div class="menu"><h2 class="sheet-title">Where to' + (S.settings.name ? ', ' + esc(S.settings.name) : '') + '?</h2>' +
    item('home', 'book', 'Contents') +
    item('affirm', 'heart', "Today's affirmation") +
    item('review', 'sparkle', 'Tell me about a moment', n ? '<i class="pill-n">' + n + ' waiting</i>' : '') +
    item('inbox', 'download', 'My daily inbox', (typeof IB !== 'undefined' && IB.items.length) ? '<i class="pill-n">' + IB.items.length + ' new</i>' : '') +
    item('gallery', 'image', 'Photo collection') +
    item('calendar', 'calendar', 'Calendar') +
    item('people', 'users', 'My people and pets') +
    item('studio', 'palette', 'Personalise my scrapbook') +
    item('routine', 'clock', 'My name and daily routine') +
    item('backup', 'cloud', 'Backup, export and trash') +
    '<p class="menu-sync">' + (S.local ? 'Everything is kept on this device. Save a backup file now and then.' : S.sync === 'error' ? 'Some changes are not saved yet.' : 'Everything is saved to your private scrapbook.') + '</p></div>');
};

/* ---------- overlays ---------- */
function openModal(html, cls) {
  const w = document.createElement('div'); w.className = 'modal-wrap ' + (cls || '');
  w.innerHTML = '<div class="modal-back" data-act="close-top"></div><div class="modal" role="dialog" aria-modal="true">' + html + '</div>';
  $('#modal-root').appendChild(w); document.body.classList.add('no-scroll');
  const f = w.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 50);
  return w;
}
function openSheet(html, cls) {
  const w = document.createElement('div'); w.className = 'sheet-wrap ' + (cls || '');
  w.innerHTML = '<div class="modal-back" data-act="close-top"></div><div class="bsheet" role="dialog" aria-modal="true"><button class="sheet-x" data-act="close-top" aria-label="Close">' + icon('close') + '</button><div class="bsheet-in">' + html + '</div></div>';
  $('#drawer-root').appendChild(w); document.body.classList.add('no-scroll');
  return w;
}
function closeTop() {
  const m = $('#modal-root').lastElementChild || $('#drawer-root').lastElementChild;
  if (m) { if (m._onclose) m._onclose(); m.remove(); }
  if (!$('#modal-root').children.length && !$('#drawer-root').children.length) document.body.classList.remove('no-scroll');
}
function closeAllOverlays() { $$('#modal-root > *, #drawer-root > *').forEach(m => { if (m._onclose) m._onclose(); m.remove(); }); document.body.classList.remove('no-scroll'); }
ACT['close-top'] = closeTop;
function toast(msg, kind, ms) {
  const t = document.createElement('div'); t.className = 'toast ' + (kind || '');
  t.textContent = msg; $('#toast-root').appendChild(t);
  if (ms !== 0) setTimeout(() => t.remove(), ms || (kind === 'warn' ? 6000 : 2600));
  return t;
}
function confirmBox(title, text, okLabel, danger) {
  return new Promise(res => {
    const w = openModal('<h2 class="modal-title">' + esc(title) + '</h2>' + (text ? '<p class="modal-text">' + esc(text) + '</p>' : '') +
      '<div class="modal-btns"><button class="btn ghost" data-k="no">Not now</button><button class="btn ' + (danger ? 'danger' : '') + '" data-k="yes">' + esc(okLabel || 'Yes') + '</button></div>', 'small');
    let done = false; const fin = v => { if (done) return; done = true; res(v); };
    w._onclose = () => fin(false);
    w.querySelector('[data-k="yes"]').onclick = () => { fin(true); closeTop(); };
    w.querySelector('[data-k="no"]').onclick = () => { fin(false); closeTop(); };
  });
}
function askText(title, value, opt) {
  opt = opt || {};
  return new Promise(res => {
    const field = opt.multiline ? '<textarea class="field hand" rows="' + (opt.rows || 5) + '" autofocus placeholder="' + esc(opt.placeholder || '') + '">' + esc(value || '') + '</textarea>'
      : '<input class="field" type="text" autofocus maxlength="' + (opt.max || 120) + '" placeholder="' + esc(opt.placeholder || '') + '" value="' + esc(value || '') + '">';
    const w = openModal('<h2 class="modal-title">' + esc(title) + '</h2>' + (opt.hint ? '<p class="modal-text">' + esc(opt.hint) + '</p>' : '') + field +
      '<div class="modal-btns"><button class="btn ghost" data-k="no">Cancel</button><button class="btn" data-k="yes">' + esc(opt.ok || 'Save') + '</button></div>', 'small');
    let done = false; const fin = v => { if (done) return; done = true; res(v); };
    const f = w.querySelector('.field');
    w._onclose = () => fin(null);
    w.querySelector('[data-k="yes"]').onclick = () => { fin(f.value.trim()); closeTop(); };
    w.querySelector('[data-k="no"]').onclick = () => { fin(null); closeTop(); };
    if (!opt.multiline) f.addEventListener('keydown', e => { if (e.key === 'Enter') { fin(f.value.trim()); closeTop(); } });
  });
}

/* ---------- asking Claude ---------- */
const CLAUDE_COPY = {
  not_granted: 'Claude is switched off for your scrapbook in this view, so this was not written.',
  sampling_disabled: "Claude isn't available on this account right now.",
  rate_limited: "Claude is busy or you've reached your usage limit for now. Please try again later.",
  session_expired: 'Please reload the page and sign in again.',
  refused: "Claude couldn't help with that one. Try wording it differently.",
  invalid_json: "The answer didn't come back properly. Please try again.",
  off: "Claude's writing help is switched off in Daily routine and connections."
};
async function askClaude(prompt, opts) {
  opts = opts || {};
  if (!S.settings.connect.claude) return { ok: false, code: 'off', msg: CLAUDE_COPY.off };
  const sample = S.caps.sample;
  if (!sample) return { ok: false, code: 'unavailable', msg: "Claude's writing help isn't available in this view." };
  try {
    const o = { modelTier: opts.tier || 'default', cache: false };
    const value = opts.text ? (await sample(prompt, o)).text : await sample.json(prompt, o);
    return { ok: true, value };
  } catch (e) {
    const code = (e && e.code) || 'upstream_error';
    return { ok: false, code, msg: CLAUDE_COPY[code] || 'Something interrupted Claude just now. Please try again.' };
  }
}
async function saveFile(filename, data) {
  const d = S.caps.downloads;
  if (!d) { try { const blob = data instanceof Blob ? data : new Blob([data]); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return true; } catch (e) { toast("That couldn't be saved here.", 'warn'); return false; } }
  try { await d.save({ filename, data }); return true; }
  catch (e) {
    const c = e && e.code;
    if (c === 'declined') return false;
    toast(c === 'host_unavailable' ? 'This app can\'t save files. Open your scrapbook in a browser or on a computer to save it.' : c === 'rate_limited' ? 'One moment — finish the save already open, then try again.' : "That couldn't be saved here. Please try again.", 'warn');
    return false;
  }
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied', 'ok'); return true; }
  catch (e) {
    openModal('<h2 class="modal-title">Copy these words</h2><textarea class="field" rows="8" readonly>' + esc(text) + '</textarea><div class="modal-btns"><button class="btn" data-act="close-top">Done</button></div>', 'small');
    return false;
  }
}
function loadScript(src) {
  return new Promise((res, rej) => { if ($('script[data-src="' + src + '"]')) return res(); const s = document.createElement('script'); s.src = src; s.dataset.src = src; s.onload = res; s.onerror = () => rej(new Error('load')); document.head.appendChild(s); });
}
function loadImg(src) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('img')); im.src = src; }); }
