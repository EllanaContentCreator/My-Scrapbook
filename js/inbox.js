/* My daily inbox: bring pictures, stories and affirmations made elsewhere (ChatGPT) into the scrapbook.
   Ways in: share straight from another app, paste, or choose from the phone or Google Drive. Nothing is saved until she says so,
   and nothing already in the scrapbook is ever changed or replaced. */
'use strict';
const INBOX_FOLDER_NAME = 'Scrapbook Inbox';
const IB = { items: [], n: 0, busy: false, paste: '' };
/* IndexedDB keeps pending words and actual image bytes across app closes.
   This database is separate from all existing scrapbook pages and photos. */
const InboxDisk = {
  db: null, ready: false, tail: Promise.resolve(),
  async init() {
    this.db = await new Promise((resolve, reject) => {
      const r = indexedDB.open('my-scrapbook-inbox', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('state');
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
    const saved = await new Promise((resolve, reject) => {
      const tx = this.db.transaction('state'), r = tx.objectStore('state').get('pending');
      tx.oncomplete = () => resolve(r.result); tx.onerror = tx.onabort = () => reject(tx.error);
    });
    if (saved && Array.isArray(saved.items)) {
      IB.n = Math.max(IB.n, saved.n || 0);
      IB.items = saved.items.map(it => Object.assign({}, it, { url: it.blob ? URL.createObjectURL(it.blob) : '' }));
    }
    this.ready = true;
  },
  save() {
    if (!this.ready) return Promise.reject(new Error('Inbox storage is unavailable.'));
    const value = { n: IB.n, items: IB.items.map(it => { const copy = Object.assign({}, it); delete copy.url; return copy; }) };
    const write = () => new Promise((resolve, reject) => {
      const tx = this.db.transaction('state', 'readwrite'); tx.objectStore('state').put(value, 'pending');
      tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error);
    });
    const result = this.tail.catch(() => {}).then(write); this.tail = result; return result;
  }
};
function inboxKeep() { return InboxDisk.save().catch(() => { toast('Your waiting inbox could not be saved. Keep this page open and try again.', 'warn'); }); }
const pad2 = n => String(n).padStart(2, '0');
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/* ---------- reading what arrives ---------- */
function ibDate(v) {
  const s = String(v == null ? '' : v).trim(); let m, y, mo, d;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(s))) { d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
  else if ((m = /(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})/.exec(s))) { d = +m[1]; mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1; y = +m[3]; }
  else if ((m = /([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(s))) { d = +m[2]; mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1; y = +m[3]; }
  else if (/^yesterday$/i.test(s)) return addDays(todayISO(), -1);
  if (!y || mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return '';
  return y + '-' + pad2(mo) + '-' + pad2(d);
}
function ibCats(v) {
  const want = (Array.isArray(v) ? v : String(v || '').split(/[,;|\/]+/)).map(x => String(x || '').toLowerCase().replace(/[^a-z ]/g, '').trim()).filter(Boolean);
  const out = [];
  want.forEach(w => { const c = cats().find(c => c.id !== 'affirm' && [c.id, c.name, c.short].some(n => { n = String(n || '').toLowerCase(); return n && (n === w || n.indexOf(w) === 0 || w.indexOf(n) === 0); })); if (c && out.indexOf(c.id) < 0) out.push(c.id); });
  return out.slice(0, 3);
}
const ibPlain = s => String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/\*\*|__|^#{1,6}\s+/gm, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const ibAffText = s => String(s == null ? '' : s).replace(/\s+/g, ' ').replace(/\*\*([^*]+)\*\*/g, '*$1*').replace(/^[\s"“”'‘’>\-–—]+|[\s"“”'‘’]+$/g, '').trim().slice(0, 400);
const ibNorm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function ibSniff(bytes) {
  const b = bytes; if (!b || b.length < 12) return '';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return '';
}
function ibBytes(b64) { const bin = atob(String(b64).replace(/[^A-Za-z0-9+/=_-]/g, '').replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
/* A picture written into text: a data: address or bare base64. Anything else (a web link, a file name) is not a picture we can read. */
function ibImageFrom(v) {
  if (typeof v !== 'string' || v.length < 200) return null;
  try {
    const m = /^data:(image\/[a-z0-9.+-]+);base64,/i.exec(v); const raw = m ? v.slice(m[0].length) : v;
    if (!m && !/^[A-Za-z0-9+/=\s_-]+$/.test(raw.slice(0, 400))) return null;
    const bytes = ibBytes(raw); const type = ibSniff(bytes) || (m && m[1].toLowerCase()); if (!type) return null;
    return new Blob([bytes], { type });
  } catch (e) { return null; }
}
function ibTryJSON(text) {
  let t = String(text || '').replace(/^﻿/, '').trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(t); if (fence && /^[\[{]/.test(fence[1].trim())) t = fence[1].trim();
  if (!/^[\[{]/.test(t)) return undefined;
  const tries = [t, t.replace(/,\s*([}\]])/g, '$1'), t.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1')];
  for (const x of tries) { try { return JSON.parse(x); } catch (e) { /* try the next way */ } }
  return undefined;
}
function ibNew(kind, o) { return Object.assign({ key: 'i' + (++IB.n), kind, on: true, title: '', story: '', text: '', date: todayISO(), cats: [], caption: '', goes: 'collection', src: 'paste' }, o); }
const STR = (o, keys) => { for (const k of keys) { const v = o[k]; if (typeof v === 'string' && v.trim()) return v; if (typeof v === 'number') return String(v); } return ''; };
function ibFromJSON(data, src) {
  const out = [];
  const list = v => Array.isArray(v) ? v : (v && typeof v === 'object') ? Object.keys(v).map(k => v[k]) : [];
  const aff = (v, date) => { const o = (v && typeof v === 'object') ? v : { text: v }; const text = ibAffText(STR(o, ['text', 'affirmation', 'words', 'quote', 'content'])); if (text) out.push(ibNew('aff', { text, date: ibDate(STR(o, ['date', 'day'])) || date || todayISO(), src })); };
  const pic = (v, goes, date) => {
    const o = (v && typeof v === 'object') ? v : { image: v };
    const blob = ibImageFrom(STR(o, ['image', 'data', 'dataUrl', 'dataURL', 'base64', 'b64', 'b64_json', 'src', 'illustration', 'picture', 'photo', 'img', 'imageData', 'image_base64']));
    if (blob) out.push(ibNew('pic', { blob, caption: ibPlain(STR(o, ['caption', 'title', 'alt'])).slice(0, 140), goes: goes || 'collection', date: date || todayISO(), src }));
    return !!blob;
  };
  const one = v => {
    if (typeof v === 'string') { ibFromText(v, src).forEach(x => out.push(x)); return; }
    if (!v || typeof v !== 'object') return;
    const kind = String(v.type || v.kind || '').toLowerCase();
    const title = ibPlain(STR(v, ['title', 'name', 'heading'])).slice(0, 90);
    const story = ibPlain(STR(v, ['story', 'text', 'body', 'content', 'description', 'entry', 'memory', 'journal']));
    const when = (v.when && typeof v.when === 'object') ? STR(v.when, ['date']) : STR(v, ['when']);
    const date = ibDate(STR(v, ['date', 'day'])) || ibDate(when) || todayISO();
    if (kind.indexOf('affirm') === 0 && story && !STR(v, ['affirmation'])) { aff(story, date); return; }
    let key = '';
    if (title || story) { const it = ibNew('story', { title, story, date, cats: ibCats(v.cats || v.collection || v.collections || v.category || v.categories || v.tags), src }); key = it.key; out.push(it); }
    if (v.affirmation) (Array.isArray(v.affirmation) ? v.affirmation : [v.affirmation]).forEach(a => aff(a, date));
    ['image', 'illustration', 'picture', 'photo', 'img', 'imageData', 'image_base64', 'dataUrl', 'base64'].some(k => v[k] && pic(typeof v[k] === 'object' ? v[k] : { image: v[k], caption: v.caption }, key, date));
    list(v.images || v.illustrations || v.pictures).forEach(p => pic(p, key, date));
  };
  const walk = d => {
    if (Array.isArray(d)) { d.forEach(one); return; }
    if (!d || typeof d !== 'object') return;
    let hit = false;
    ['memories', 'pages', 'entries', 'stories', 'items', 'scrapbook', 'memory', 'page', 'entry'].forEach(k => { if (d[k] && typeof d[k] === 'object') { hit = true; if (Array.isArray(d[k]) || !(d[k].title || d[k].story || d[k].text)) list(d[k]).forEach(one); else one(d[k]); } });
    ['affirmations'].forEach(k => { if (d[k]) { hit = true; (typeof d[k] === 'string' ? [d[k]] : list(d[k])).forEach(a => aff(a)); } });
    if (hit) { if (d.affirmation) (Array.isArray(d.affirmation) ? d.affirmation : [d.affirmation]).forEach(a => aff(a)); list(d.illustrations || d.images || d.pictures).forEach(p => pic(p)); }
    else one(d);
  };
  walk(data);
  return out;
}
const IB_LABELS = { title: 'title', name: 'title', heading: 'title', 'page title': 'title', date: 'date', when: 'date', story: 'story', memory: 'story', 'journal entry': 'story', journal: 'story', entry: 'story', 'my story': 'story', caption: 'caption', affirmation: 'aff', "today's affirmation": 'aff', 'todays affirmation': 'aff', 'daily affirmation': 'aff', collection: 'cats', collections: 'cats', category: 'cats', categories: 'cats', tags: 'cats' };
function ibFromText(text, src) {
  const j = ibTryJSON(text); if (j !== undefined) { const got = ibFromJSON(j, src); if (got.length) return got; }
  const lines = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/```[a-z]*\n?/gi, '').split('\n');
  const entries = []; let cur = null, field = null, labelled = false; const loose = [];
  const start = () => { cur = { title: '', date: '', story: '', caption: '', aff: [], cats: '' }; entries.push(cur); field = null; };
  lines.forEach(line => {
    if (/^\s*(-{3,}|={3,}|\*{3,}|_{3,})\s*$/.test(line)) { cur = null; field = null; return; }
    if (/^\s*[#*_\s]*scrapbook[\s\w]{0,20}[*_:\s]*$/i.test(line) && !cur) return;
    const m = /^\s*[#>*\-•\s]*\**\s*([A-Za-z][A-Za-z' ]{2,21}?)\s*\**\s*[:：]\s*\**\s*(.*)$/.exec(line);
    const lab = m && IB_LABELS[m[1].toLowerCase().replace(/’/g, "'")];
    if (lab) {
      labelled = true; const val = lab === 'aff' ? m[2].trim() : m[2].replace(/\*\*/g, '').trim();
      if (!cur || (lab === 'title' && (cur.title || cur.story))) start();
      if (lab === 'aff') { cur.aff.push(val); field = 'aff'; } else { cur[lab] = cur[lab] ? cur[lab] + '\n' + val : val; field = lab; }
    } else if (!line.trim() && field && field !== 'story') { field = null;
    } else if (cur && field && (field === 'story' || line.trim())) {
      if (field === 'aff') cur.aff[cur.aff.length - 1] += ' ' + line.trim(); else if (field === 'story') cur.story += '\n' + line; else cur[field] += ' ' + line.trim();
    } else if (line.trim()) loose.push(line);
  });
  const out = [];
  if (labelled) {
    entries.forEach(e => {
      const date = ibDate(e.date) || todayISO(); const story = ibPlain(e.story), title = ibPlain(e.title).replace(/\n/g, ' ').slice(0, 90);
      if (title || story) out.push(ibNew('story', { title, story, date, cats: ibCats(e.cats), caption: ibPlain(e.caption).slice(0, 140), src }));
      e.aff.forEach(a => { const t = ibAffText(a); if (t) out.push(ibNew('aff', { text: t, date, src })); });
    });
    return out;
  }
  const all = ibPlain(loose.join('\n')); if (!all) return out;
  if (all.length <= 200 && all.indexOf('\n\n') < 0) { out.push(ibNew('aff', { text: ibAffText(all), src })); return out; }
  const first = all.split('\n')[0].trim(); const rest = all.slice(all.indexOf('\n') + 1).trim();
  if (first.length <= 70 && rest && all.indexOf('\n') > 0 && !/[.!?]$/.test(first)) out.push(ibNew('story', { title: first, story: rest, src }));
  else out.push(ibNew('story', { title: '', story: all, src }));
  return out;
}

/* ---------- the waiting list ---------- */
function ibDup(it) {
  if (it.kind === 'story') { const t = ibNorm(it.title), s = ibNorm(it.story); return Array.from(S.memories.values()).some(m => !m.deleted && m.when && m.when.date === it.date && ibNorm(m.title) === t && ibNorm(m.story) === s); }
  if (it.kind === 'aff') { const t = ibNorm(it.text); return Array.from(S.affirmations.values()).some(a => a.date === it.date && ibNorm(a.text) === t); }
  return false;
}
function ibAdd(items, opts) {
  opts = opts || {}; let dups = 0; const fresh = [];
  items.forEach(it => {
    if (opts.fid) it.fid = opts.fid; if (opts.name && !it.name) it.name = opts.name;
    if (it.kind === 'pic') { try { it.url = URL.createObjectURL(it.blob); } catch (e) { it.url = ''; } }
    if (ibDup(it) || IB.items.some(x => x.kind === it.kind && x.kind !== 'pic' && x.date === it.date && ibNorm(x.title + x.story + x.text) === ibNorm(it.title + it.story + it.text))) { dups++; return; }
    fresh.push(it); IB.items.push(it);
  });
  /* a picture is taped to the story it arrived with: the one with the same file name, or the only story waiting. Her own choice is never overridden. */
  const stories = IB.items.filter(x => x.kind === 'story'); const base = x => String(x.name || '').replace(/\.[a-z0-9]+$/i, '').toLowerCase();
  if (fresh.length) IB.items.filter(x => x.kind === 'pic' && x.goes === 'collection' && !x.chosen).forEach(p => {
    const byName = base(p) && stories.find(s => base(s) === base(p));
    if (byName) p.goes = byName.key; else if (stories.length === 1) p.goes = stories[0].key;
  });
  if (fresh.length && InboxDisk.ready) inboxKeep();
  return { added: fresh.length, dups };
}
function ibItem(key) { return IB.items.find(x => x.key === key); }
function ibDrop(it, saved) {
  if (typeof magicReceipt === 'function') magicReceipt(it, saved === true ? 'saved' : 'dismissed');
  if (it.url) { try { URL.revokeObjectURL(it.url); } catch (e) { /* gone already */ } }
  IB.items = IB.items.filter(x => x !== it);
  if (!saved) IB.items.forEach(x => { if (x.goes === it.key) x.goes = 'collection'; });
  inboxKeep();
}
function ibSay(r, what) {
  if (r.added) toast(r.added + (r.added === 1 ? ' thing is' : ' things are') + ' waiting below' + (r.dups ? ' (' + r.dups + ' already in your scrapbook)' : ''), 'ok', 3200);
  else if (r.dups) toast('That is already in your scrapbook, so nothing was added twice.', 'ok', 4200);
  else toast(what || "Nothing to bring in was found there.", 'warn');
}

/* ---------- choosing from the phone ---------- */
function ibPick(id) {
  return new Promise(res => {
    const inp = $('#' + id); let done = false; const fin = v => { if (done) return; done = true; res(v); };
    try { inp.value = ''; } catch (e) { /* some pickers do not allow this */ }
    inp.onchange = () => fin(Array.from(inp.files || [])); inp.oncancel = () => fin([]);
    inp.click();
  });
}
function isScrapbookBackup(d) { return !!(d && typeof d === 'object' && !Array.isArray(d) && d.memories && typeof d.memories === 'object' && !Array.isArray(d.memories) && ((typeof d.app === 'string' && /scrapbook/i.test(d.app)) || (d.version && d.settings && typeof d.settings === 'object'))); }
async function ibReadFiles(files, src) {
  src = src || 'file';
  const got = { added: 0, dups: 0, bad: [], backup: null };
  for (const f of files) {
    try {
      const head = new Uint8Array(await f.slice(0, 16).arrayBuffer()); const sniff = ibSniff(head);
      if (sniff || /^image\//.test(f.type)) { const r = ibAdd([ibNew('pic', { blob: sniff && f.type !== sniff ? new Blob([f], { type: sniff }) : f, name: f.name, src })]); got.added += r.added; continue; }
      if (head[0] === 0x50 && head[1] === 0x4b) { got.bad.push(f.name + ' is a zip folder. Open it in My Files first, then choose the pictures inside.'); continue; }
      if (f.size > 60 * 1024 * 1024) { got.bad.push(f.name + ' is too large to read here.'); continue; }
      const text = await f.text(); const j = ibTryJSON(text);
      if (isScrapbookBackup(j)) { got.backup = j; continue; }
      const r = ibAdd(ibFromText(text, src), { name: f.name }); got.added += r.added; got.dups += r.dups;
      if (!r.added && !r.dups) got.bad.push('Nothing to bring in was found in ' + f.name + '.');
    } catch (e) { got.bad.push((f.name || 'That file') + " couldn't be read."); }
  }
  return got;
}
async function ibChoose(id) {
  const files = await ibPick(id); if (!files.length) return;
  const t = toast('Reading…', 'busy', 0); const got = await ibReadFiles(files); t.remove();
  got.bad.forEach(m => toast(m, 'warn'));
  if (got.backup) { if (S.route.name !== 'backup') go('backup'); await restoreBackup(got.backup); return; }
  if (got.added || got.dups) ibSay(got);
  if (S.route.name !== 'inbox') go('inbox'); else render();
}
ACT['ib-pics'] = () => ibChoose('file-photos');
ACT['ib-file'] = () => ibChoose('file-any');
ACT['ib-paste-add'] = () => {
  const ta = $('#ib-paste'); const text = ta ? ta.value : IB.paste; if (!String(text).trim()) { toast('Paste the words from ChatGPT into the box first.', 'warn'); return; }
  const r = ibAdd(ibFromText(text, 'paste')); if (r.added || r.dups) { IB.paste = ''; if (ta) ta.value = ''; }
  ibSay(r, "Those words couldn't be read. Try copying the story again."); render();
};
ONINPUT['ib-paste'] = el => { IB.paste = el.value; };
document.addEventListener('paste', ev => {
  if (!ev.target || ev.target.id !== 'ib-paste') return;
  const files = Array.from((ev.clipboardData && ev.clipboardData.files) || []).filter(f => /^image\//.test(f.type)); if (!files.length) return;
  ev.preventDefault(); const r = ibAdd(files.map(f => ibNew('pic', { blob: f, name: f.name, src: 'paste' }))); ibSay(r); ev.target.blur(); render();
});

/* ---------- shared straight from another app (ChatGPT, Gallery, Drive) ----------
   When the scrapbook is installed as an app, Android lists it in the Share menu. The service worker keeps what was
   shared in a small waiting room on this device; it is collected here the next moment the scrapbook opens. */
function shareDB() { return new Promise((res, rej) => { const r = indexedDB.open('my-scrapbook-share', 1); r.onupgradeneeded = () => r.result.createObjectStore('items', { autoIncrement: true }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
let intakeBusy = false;
async function inboxIntake() {
  if (intakeBusy) return; intakeBusy = true; let rows = [];
  try {
    const d = await shareDB();
    rows = await new Promise((res, rej) => { const tx = d.transaction('items', 'readwrite'); const st = tx.objectStore('items'); const q = st.getAll(); q.onsuccess = () => { st.clear(); }; tx.oncomplete = () => res(q.result || []); tx.onerror = tx.onabort = () => rej(tx.error); });
    d.close();
  } catch (e) { intakeBusy = false; return; }
  if (!rows.length) { intakeBusy = false; return; }
  const got = { added: 0, dups: 0 };
  try {
    for (const row of rows) {
      const files = (row.files || []).filter(f => f && typeof f.slice === 'function');
      if (files.length) { const r = await ibReadFiles(files, 'share'); got.added += r.added; got.dups += r.dups; r.bad.forEach(m => toast(m, 'warn')); }
      const text = [row.text, files.length ? '' : row.url].filter(x => x && String(x).trim()).join('\n');
      if (String(text).trim()) { const items = ibFromText(text, 'share'); if (items.length === 1 && items[0].kind === 'story' && !items[0].title && row.title && !/chatgpt/i.test(row.title)) items[0].title = String(row.title).slice(0, 90); const r = ibAdd(items); got.added += r.added; got.dups += r.dups; }
    }
  } catch (e) { /* whatever was read is kept */ }
  intakeBusy = false;
  if (got.added || got.dups) ibSay(got);
  if (S.route.name !== 'inbox') go('inbox'); else render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.ready) inboxIntake(); });
function inboxNote() {
  const n = IB.items.length; if (!n) return '';
  return '<button class="sugnote ib-note" data-act="go" data-to="inbox">' + icon('download') + '<span>' + n + (n === 1 ? ' thing is' : ' things are') + ' waiting in your inbox' + '</span>' + icon('right') + '</button>';
}

/* ---------- putting it all into the scrapbook ---------- */
async function inboxCommit(opts) {
  opts = opts || {};
  if (IB.busy) return; if (!opts.magicOnly) $$('[data-change="ib-f"]').forEach(el => ibField(el));
  if (typeof magic !== 'undefined' && magic.busy) { toast('Your memories are arriving. Please try Add again in a moment.', 'warn'); return; }
  if (!InboxDisk.ready) { toast('Your waiting inbox could not be opened. Your saved pages are safe.', 'warn'); return; }
  const todo = IB.items.filter(x => x.on && (!opts.magicOnly || (x.src === 'magic' && x.magicId))); if (!todo.length) { if (!opts.magicOnly) toast('Tick at least one thing to add.', 'warn'); return; }
  const pics = todo.filter(x => x.kind === 'pic');
  if (pics.length && !S.caps.assets) { toast("Pictures can't be kept in this browser. Try opening your scrapbook in Chrome.", 'warn'); if (pics.length === todo.length) return; }
  IB.busy = true; const t = toast('Adding to your scrapbook…', 'busy', 0);
  const memOf = {}; const done = []; let pages = 0, affs = 0, pix = 0, failed = 0, firstPage = '';
  try {
    await InboxDisk.save();
    for (const it of todo.filter(x => x.kind === 'story')) {
      const old = it.magicId && Array.from(S.memories.entries()).find(([id,m]) => m.magicId === it.magicId);
      const id = old ? old[0] : createMem({ title: it.title.trim().slice(0, 90), story: it.story.trim(), type: 'daily', when: { kind: 'date', date: ibDate(it.date) || todayISO() }, cats: it.cats || [], from: 'inbox', ...(it.magicId ? { magicId: it.magicId } : {}) });
      IB.items.filter(p => p.kind === 'pic' && p.goes === it.key).forEach(p => { p.goes = 'mem:' + id; p.chosen = true; });
      memOf[it.key] = id; if (!old) pages++; firstPage = firstPage || id; done.push(it);
      await InboxDisk.save();
    }
    for (const it of todo.filter(x => x.kind === 'aff')) {
      if (it.magicId && Array.from(S.affirmations.values()).some(a => a.magicId === it.magicId)) { done.push(it); continue; }
      const date = ibDate(it.date) || todayISO(); const id = date + '-x' + newId();
      Store.put('affirmations', id, { text: ibAffText(it.text), intro: 'A little note for you', date, slot: 'am', art: pickArt(id), fav: false, source: 'chatgpt', createdAt: new Date().toISOString(), ...(it.magicId ? { magicId: it.magicId } : {}) });
      affs++; done.push(it);
    }
    if (S.caps.assets) for (const it of pics) {
      try {
        t.textContent = 'Taping in picture ' + (pix + failed + 1) + ' of ' + pics.length + '…';
        const date = ibDate(it.date) || todayISO(); const caption = String(it.caption || '').trim().slice(0, 140);
        let mid = it.goes && it.goes.indexOf('mem:') === 0 ? it.goes.slice(4) : memOf[it.goes];
        if (it.goes && /^i\d+$/.test(it.goes) && !mid) throw Error('Its story is still waiting.');
        if (it.goes === 'new') { mid = createMem({ title: caption || 'A new picture', type: 'daily', when: { kind: 'date', date }, from: 'inbox' }); pages++; firstPage = firstPage || mid; }
        const old = it.magicId && Array.from(S.photos.entries()).find(([id,p]) => p.magicId === it.magicId);
        const pid = old ? old[0] : await storePhotoFile(it.blob, { kind: 'illustration', date, caption, from: 'inbox', ...(it.magicId ? { magicId: it.magicId, sourceDigest: it.sourceDigest } : {}) });
        const m = mid && S.memories.get(mid);
        if (mid && (!m || m.deleted)) throw Error('Its story could not be found.');
        if (m && !m.deleted && !(m.photos || []).some(p => p.pid === pid)) saveMem(mid, { photos: (m.photos || []).concat([{ pid, caption }]), cover: m.cover || pid });
        pix++; done.push(it);
      } catch (e) { failed++; it.err = UPLOAD_COPY[e && e.code] || "This picture couldn't be added. Please try it again."; }
    }
  } catch (e) { toast("Something interrupted that. What was added is safe; the rest is still waiting below.", 'warn'); }
  done.forEach(it => ibDrop(it, true));
  try { await InboxDisk.save(); } catch (e) { toast('Some waiting-list changes could not be saved. Saved pages will be checked before retrying.', 'warn'); }
  t.remove(); IB.busy = false;
  const bits = []; if (pages) bits.push(pages + (pages === 1 ? ' page' : ' pages')); if (pix) bits.push(pix + (pix === 1 ? ' picture' : ' pictures')); if (affs) bits.push(affs + (affs === 1 ? ' affirmation' : ' affirmations'));
  if (bits.length) toast('Added ' + bits.join(', ').replace(/, ([^,]*)$/, ' and $1') + ' to your scrapbook', 'ok', 3600);
  if (failed) toast(failed + (failed === 1 ? " picture couldn't" : " pictures couldn't") + ' be added and ' + (failed === 1 ? 'is' : 'are') + ' still waiting below.', 'warn');
  if (!opts.magicOnly && pages === 1 && !IB.items.length && firstPage) go('page-' + firstPage); else render();
  return { pages, pix, affs, failed };
}
ACT['ib-commit'] = () => { inboxCommit(); };
ACT['ib-clear'] = async () => {
  const ok = await confirmBox('Clear the waiting list?', 'Nothing here has been added to your scrapbook yet. Your scrapbook itself is not touched.', 'Clear the list'); if (!ok) return;
  IB.items.slice().forEach(it => ibDrop(it, false)); render();
};
ACT['ib-x'] = el => { const it = ibItem(el.dataset.k); if (!it) return; ibDrop(it); render(); };
ACT['ib-flip'] = el => {
  const it = ibItem(el.dataset.k); if (!it) return; $$('[data-change="ib-f"]').forEach(x => ibField(x));
  if (it.kind === 'story') { it.kind = 'aff'; it.text = ibAffText((it.story || it.title)); } else if (it.kind === 'aff') { it.kind = 'story'; it.story = String(it.text).replace(/\*/g, ''); it.title = it.title || ''; }
  inboxKeep(); render();
};
function ibField(el) {
  const it = ibItem(el.dataset.k); if (!it) return; const f = el.dataset.f;
  if (f === 'on') it.on = el.checked; else if (f === 'date') it.date = ibDate(el.value) || it.date; else it[f] = el.value;
  if (f === 'goes') it.chosen = true;
  inboxKeep();
}
ONCHANGE['ib-f'] = el => { ibField(el); if (el.dataset.f === 'on') { const b = $('#ib-commit span'); const n = IB.items.filter(x => x.on).length; if (b) b.textContent = n ? 'Add ' + n + (n === 1 ? ' thing' : ' things') + ' to my scrapbook' : 'Nothing ticked yet'; } };

const IB_PROMPT = () => 'From now on, whenever I say "scrapbook this", finish your reply with one plain block that I can copy, in exactly this shape. No JSON, no file to download and no link.\n\n' +
  'TITLE: a short page title\nDATE: the date it happened, as YYYY-MM-DD (I am in Brisbane, Australia)\nCOLLECTION: one of ' + cats().filter(c => c.id !== 'affirm').map(c => c.name).join(', ') + '\n' +
  'STORY: my story in first person, in my own voice. Tidy my words but never add details, people or feelings I did not give you.\nAFFIRMATION: one short, warm affirmation for the day\n\n' +
  'Use Australian spelling. If I ask for an illustration to go with it, make it as a normal picture in the chat (landscape, no words in the picture) so I can save or share it.';
ACT['ib-prompt'] = () => { copyText(IB_PROMPT()); };

VIEWS.inbox = {
  render() {
    const on = IB.items.filter(x => x.on).length; const installed = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    const stories = IB.items.filter(x => x.kind === 'story'); const recent = memList().slice(0, 12);
    const tick = it => '<label class="ib-tick"><input type="checkbox" data-change="ib-f" data-k="' + it.key + '" data-f="on"' + (it.on ? ' checked' : '') + ' aria-label="Add this one"><i></i></label>';
    const from = it => it.src === 'magic' ? 'From Bluey, with love' : it.src === 'share' ? 'Shared in' : it.src === 'file' ? 'From your phone or Drive' : 'Pasted in';
    const head = (it, label, ic) => '<div class="ib-head">' + tick(it) + '<b>' + icon(ic) + label + '</b><small>' + from(it) + '</small><button class="mini" data-act="ib-x" data-k="' + it.key + '" aria-label="Not this one">' + icon('close') + '</button></div>';
    const date = it => '<label class="lab">When<input class="field" type="date" data-change="ib-f" data-k="' + it.key + '" data-f="date" value="' + esc(ibDate(it.date) || todayISO()) + '"></label>';
    const card = it => {
      if (it.kind === 'story') return '<div class="paper-card ib-card">' + head(it, 'A new page', 'book') +
        '<label class="lab">Title<input class="field title-field" data-change="ib-f" data-k="' + it.key + '" data-f="title" maxlength="90" value="' + esc(it.title) + '" placeholder="Give this page a name"></label>' +
        '<label class="lab">Story<textarea class="field hand" rows="5" data-change="ib-f" data-k="' + it.key + '" data-f="story">' + esc(it.story) + '</textarea></label>' + date(it) +
        (it.cats && it.cats.length ? '<p class="comp-note">Collection: ' + esc(it.cats.map(c => (catById(c) || {}).name).filter(Boolean).join(', ')) + '</p>' : '') +
        '<button class="linkbtn ib-link" data-act="ib-flip" data-k="' + it.key + '">Make this an affirmation instead</button></div>';
      if (it.kind === 'aff') return '<div class="paper-card ib-card">' + head(it, 'An affirmation', 'heart') +
        '<label class="lab">Words<textarea class="field hand" rows="3" maxlength="400" data-change="ib-f" data-k="' + it.key + '" data-f="text">' + esc(it.text) + '</textarea></label>' + date(it) +
        '<button class="linkbtn ib-link" data-act="ib-flip" data-k="' + it.key + '">Make this a page instead</button></div>';
      const opts = stories.map(s => '<option value="' + s.key + '"' + (it.goes === s.key ? ' selected' : '') + '>New page: ' + esc(s.title || 'Untitled') + '</option>').join('') +
        '<option value="new"' + (it.goes === 'new' ? ' selected' : '') + '>A new page of its own</option>' +
        '<option value="collection"' + (it.goes === 'collection' ? ' selected' : '') + '>Just my photo collection</option>' +
        (recent.length ? '<optgroup label="A page I already have">' + recent.map(m => '<option value="mem:' + m.id + '"' + (it.goes === 'mem:' + m.id ? ' selected' : '') + '>' + esc(m.title || 'Untitled memory') + '</option>').join('') + '</optgroup>' : '');
      return '<div class="paper-card ib-card">' + head(it, 'A picture', 'image') +
        '<div class="ib-pic">' + (it.url ? '<img src="' + esc(it.url) + '" alt="">' : '<span class="tl-blank">' + icon('image') + '</span>') +
        '<div><label class="lab">Caption (optional)<input class="field" data-change="ib-f" data-k="' + it.key + '" data-f="caption" maxlength="140" value="' + esc(it.caption) + '"></label>' +
        '<label class="lab">Tape it into<select class="field" data-change="ib-f" data-k="' + it.key + '" data-f="goes">' + opts + '</select></label></div></div>' +
        (it.err ? '<p class="status bad">' + icon('info') + '<span>' + esc(it.err) + '</span></p>' : '') + '</div>';
    };
    return '<section class="plain-top art">' + header() + '</section><section class="pad inbox">' +
      '<div class="contents-head">' + flourish('fl-l') + '<h2>My daily inbox</h2>' + flourish('fl-r') + '</div><p class="lead script">from ChatGPT, straight onto your pages</p>' +
      (IB.items.length ? '<h3 class="sub-h">Waiting to go in (' + IB.items.length + ')</h3>' + IB.items.map(card).join('') +
        '<button class="btn wide" id="ib-commit" data-act="ib-commit">' + icon('check') + '<span>' + (on ? 'Add ' + on + (on === 1 ? ' thing' : ' things') + ' to my scrapbook' : 'Nothing ticked yet') + '</span></button>' +
        '<button class="linkbtn" data-act="ib-clear">Clear the waiting list</button>' : '') +
      (typeof magicPanel === 'function' ? magicPanel() : '') + '<h3 class="sub-h">Bring something in</h3><div class="paper-card form">' +
      '<label class="lab">Paste words from ChatGPT<textarea class="field" id="ib-paste" rows="4" data-input="ib-paste" placeholder="Press and hold here, then tap Paste">' + esc(IB.paste) + '</textarea></label>' +
      '<button class="btn wide" data-act="ib-paste-add">' + icon('plus') + '<span>Add what I pasted</span></button>' +
      '<button class="btn wide ghost" data-act="ib-pics">' + icon('image') + '<span>Choose pictures from my phone</span></button><p class="comp-note">Opens your Gallery. Pictures saved from ChatGPT are in there, usually at the top.</p>' +
      '<button class="btn wide ghost" data-act="ib-file">' + icon('cloud') + '<span>Open my Google Drive folder</span></button><p class="comp-note">Opens your phone’s file chooser. Tap the three lines at the top left, choose Drive, then “' + INBOX_FOLDER_NAME + '”. Pictures, text files and the older JSON files all work, and you can tick several at once.</p></div>' +
      '<h3 class="sub-h">The easy daily way</h3><div class="note-box"><ol class="ib-steps">' +
      '<li><b>Straight from ChatGPT:</b> press and hold the picture or reply, tap Share, then choose <b>Scrapbook</b>. It opens here, waiting for you. ' + (installed ? '' : 'This needs your scrapbook installed as an app from Chrome. ') + 'If Scrapbook is not in the Share list yet, it appears after the app updates itself, usually within a day or two. Please don’t uninstall the app to hurry it, because that can remove your memories.</li>' +
      '<li><b>Or copy and paste:</b> press and hold ChatGPT’s reply, tap Copy, then paste it in the box above.</li>' +
      '<li><b>Or by Drive:</b> save things into “' + INBOX_FOLDER_NAME + '” whenever you like, then use “Open my Google Drive folder”.</li>' +
      '<li>Check the list, then tap “Add to my scrapbook”.</li></ol></div>' +
      '<div class="paper-card form"><button class="btn wide ghost" data-act="ib-prompt">' + icon('copy') + '<span>Copy my ChatGPT instructions</span></button><p class="comp-note">Paste these into ChatGPT once. After that, say “scrapbook this” and it replies with a title, date, story and affirmation that your inbox sorts by itself. No files to download.</p></div>' +
      '<p class="comp-note center">' + icon('lock') + ' Private to you. Everything you bring in is kept on this device only and is not sent anywhere.</p>' +
      '</section>' + footArt('');
  },
};

