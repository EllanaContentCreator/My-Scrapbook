/* Backup, export, trash, and saving a page as a picture */
'use strict';
function trashList() { return Array.from(S.memories.entries()).map(([id, m]) => Object.assign({ id }, m)).filter(m => m.deleted).sort((a, b) => String(b.deleted).localeCompare(String(a.deleted))); }
function backupData() {
  const out = { app: "My Scrapbook", version: 1, savedAt: new Date().toISOString(), settings: clone(S.settings) };
  COLLS.forEach(c => { if (c !== 'runs') out[c] = Object.fromEntries(S[c]); });
  return out;
}
function storiesText() {
  const lines = [bookTitle(), 'Saved ' + fmtLong(todayISO()), ''];
  memList().slice().reverse().forEach(m => {
    lines.push('────────────────────────', m.title || 'Untitled memory', whenLabel(m), '');
    if (m.story) lines.push(m.story, '');
    memPhotos(m).forEach(p => { if (p.caption) lines.push('Photo: ' + p.caption); });
    (m.notes || []).forEach(n => lines.push('Note: ' + n));
    lines.push('');
  });
  const affs = Array.from(S.affirmations.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  if (affs.length) { lines.push('────────────────────────', 'My affirmations', ''); affs.forEach(([id, a]) => lines.push(fmtShort(a.date) + (a.slot === 'pm' ? ' (evening)' : '') + ': ' + String(a.text).replace(/\*/g, '') + (a.fav ? '  ♥' : ''))); }
  return lines.join('\n');
}
VIEWS.backup = {
  render() {
    const tr = trashList(); const nP = Array.from(S.photos.values()).filter(p => p.kind !== 'art').length;
    const last = S.settings.lastBackup;
    return '<section class="plain-top art">' + header() + '</section><section class="pad">' +
      '<div class="contents-head">' + flourish('fl-l') + '<h2>Keeping it safe</h2>' + flourish('fl-r') + '</div><p class="lead script">your memories, always yours</p>' +
      '<div class="paper-card form"><p class="status ' + 'ok' + '">' + icon('check') + '<span>' + (S.local ? '<b>Kept on this device.</b> ' + memList().length + ' pages, ' + nP + ' pictures and ' + S.affirmations.size + ' affirmations live in this browser on this device only. They are not sent anywhere. Clearing your browser data would remove them, so save a backup file and your photos now and then.' : '<b>Saved privately to your Claude account.</b> ' + memList().length + ' pages, ' + nP + ' pictures and ' + S.affirmations.size + ' affirmations, the same on your phone, tablet and computer. Changes save by themselves.') + '</span></p></div>' +
      '<h3 class="sub-h">Keep a spare copy</h3><div class="paper-card form">' +
      '<button class="btn wide" data-act="bk-save">' + icon('download') + '<span>Save a backup file</span></button><p class="comp-note">Every page, story, caption, affirmation and setting in one small file.' + (last ? ' Last saved ' + esc(fmtShort(last)) + '.' : ' You have not saved one yet.') + '</p>' +
      '<button class="btn wide ghost" data-act="bk-full">' + icon('cloud') + '<span>Save a complete copy, photos included</span></button><p class="comp-note">One larger file with every page and every picture inside it. Use this to move your whole scrapbook to another device or app, then choose it under “Bring a backup back” there.</p>' +
      '<button class="btn wide ghost" data-act="bk-photos">' + icon('image') + '<span>Save all my photos</span></button><p class="comp-note">Your original pictures, exactly as you added them, in one folder file (a “zip”).</p>' +
      '<button class="btn wide ghost" data-act="bk-stories">' + icon('book') + '<span>Save my stories as words</span></button>' +
      '<button class="btn wide ghost" data-act="bk-pdf">' + icon('stack') + '<span>Save a printable scrapbook</span></button><p class="comp-note">One page per memory, ready to print. To save a single page, open it and tap “Save page”.</p></div>' +
      '<h3 class="sub-h">Bring a backup back</h3><div class="paper-card form"><button class="btn wide ghost" data-act="bk-restore">' + icon('undo') + '<span>Choose a backup file</span></button><p class="comp-note">Only brings back what is missing. Nothing you have now is replaced or removed. If the file holds new stories or pictures instead of a backup, they go to your daily inbox for you to check first.</p><button class="btn wide ghost" data-act="go" data-to="inbox">' + icon('download') + '<span>Open my daily inbox</span></button></div>' +
      '<h3 class="sub-h">Trash' + (tr.length ? ' (' + tr.length + ')' : '') + '</h3>' +
      (tr.length ? '<div class="timeline">' + tr.map(m => { const c = coverPhoto(m); return '<div class="tl-row trash-row">' + (c ? '<img src="' + esc(photoSrc(c)) + '" alt="">' : '<span class="tl-blank">' + icon(memIcon(m)) + '</span>') + '<span><b>' + esc(m.title || 'Untitled memory') + '</b><small>Put away ' + esc(fmtShort(String(m.deleted).slice(0, 10))) + '</small></span><button class="btn sm" data-act="tr-back" data-id="' + m.id + '">Bring back</button><button class="mini" data-act="tr-del" data-id="' + m.id + '" aria-label="Remove for good">' + icon('trash') + '</button></div>'; }).join('') + '</div>' : '<div class="empty small"><p>The trash is empty. Pages you put away wait here until you decide.</p></div>') +
      '</section>' + footArt('');
  }
};
ACT['bk-save'] = async () => {
  const ok = await saveFile('my-scrapbook-backup-' + todayISO() + '.json', new Blob([JSON.stringify(backupData())], { type: 'application/json' }));
  if (ok) { Store.saveSettings({ lastBackup: todayISO() }); toast('Backup saved', 'ok'); render(); }
};
const blobToData = b => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = rej; f.readAsDataURL(b); });
ACT['bk-full'] = async () => {
  const t = toast('Gathering every page and picture…', 'busy', 0); const data = backupData(); data.blobs = {}; let n = 0, missed = 0;
  const ids = new Set(); Object.values(data.photos || {}).forEach(p => { if (p.asset) ids.add(p.asset); if (p.thumb) ids.add(p.thumb); });
  for (const id of ids) { try { const r = await fetch(assetUrl(id)); if (!r.ok) throw 0; data.blobs[id] = await blobToData(await r.blob()); n++; t.textContent = 'Gathered ' + n + ' of ' + ids.size + ' pictures…'; } catch (e) { missed++; } }
  t.remove();
  if (await saveFile((typeof bookTitle === 'function' ? 'my-scrapbook' : 'ellanas-scrapbook') + '-complete-' + todayISO() + '.json', new Blob([JSON.stringify(data)], { type: 'application/json' }))) toast('Complete copy saved' + (missed ? ' (' + missed + " pictures couldn't be reached)" : ''), missed ? 'warn' : 'ok', 4000);
};
ACT['bk-stories'] = async () => { if (await saveFile('my-scrapbook-stories-' + todayISO() + '.txt', new Blob([storiesText()], { type: 'text/plain' }))) toast('Stories saved', 'ok'); };
ACT['bk-photos'] = async () => {
  const list = Array.from(S.photos.entries()).filter(([id, p]) => p.asset && !/^img\//.test(p.asset));
  const seeds = Array.from(S.photos.entries()).filter(([id, p]) => p.asset && /^img\//.test(p.asset));
  const all = list.concat(seeds);
  if (!all.length) { toast('There are no photos to save yet.', 'warn'); return; }
  const t = toast('Gathering your photos…', 'busy', 0);
  try {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    const zip = new JSZip(); let n = 0, missed = 0; const used = {};
    for (const [id, p] of all) {
      try {
        const r = await fetch(assetUrl(p.asset)); if (!r.ok) throw 0; const b = await r.blob();
        const ext = (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
        let base = ((p.date || '') + ' ' + (p.caption || photoUses(id).map(m => m.title).filter(Boolean)[0] || 'photo')).replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'photo';
        used[base] = (used[base] || 0) + 1; if (used[base] > 1) base += ' ' + used[base];
        zip.file(base + '.' + ext, b); n++; t.textContent = 'Gathered ' + n + ' of ' + all.length + '…';
      } catch (e) { missed++; }
    }
    const blob = await zip.generateAsync({ type: 'blob' }); t.remove();
    if (await saveFile('my-scrapbook-photos-' + todayISO() + '.zip', blob)) toast(n + ' photos saved' + (missed ? ' (' + missed + " couldn't be reached)" : ''), missed ? 'warn' : 'ok');
  } catch (e) { t.remove(); toast("Your photos couldn't be gathered just now. Please try again.", 'warn'); }
};
/* Brings back only what is missing. Nothing already in the scrapbook is replaced or removed. */
async function restoreBackup(data) {
  try {
    if (!data || !data.memories || typeof data.memories !== 'object') { toast("That doesn't look like a scrapbook backup file.", 'warn'); return; }
    const plan = {}; let total = 0;
    ['memories', 'photos', 'affirmations', 'people'].forEach(c => { plan[c] = Object.keys(data[c] || {}).filter(id => !S[c].has(id) && /^[A-Za-z0-9_-]{1,80}$/.test(id) && data[c][id] && typeof data[c][id] === 'object'); total += plan[c].length; });
    if (!total) { toast('Everything in that backup is already in your scrapbook.', 'ok', 4500); return; }
    const ok = await confirmBox('Bring back ' + total + (total === 1 ? ' item?' : ' items?'), plan.memories.length + ' pages, ' + plan.photos.length + ' pictures, ' + plan.affirmations.length + ' affirmations and ' + plan.people.length + ' people or pets are in this backup but not in your scrapbook. Nothing you have now will be changed.', 'Bring them back');
    if (!ok) return;
    const blobs = data.blobs || {}; const moved = {}; let lost = 0;
    if (Object.keys(blobs).length && S.caps.assets) {
      const t = toast('Bringing your pictures across…', 'busy', 0); let k = 0;
      const bring = async id => { if (!id || !blobs[id]) return id; if (moved[id]) return moved[id]; try { const b = await (await fetch(blobs[id])).blob(); moved[id] = (await uploadBlob(b, b.type)).id; return moved[id]; } catch (e) { lost++; return id; } };
      for (const id of plan.photos) { const p = data.photos[id]; p.asset = await bring(p.asset); if (p.thumb) p.thumb = await bring(p.thumb); k++; t.textContent = 'Brought across ' + k + ' of ' + plan.photos.length + ' pictures…'; }
      t.remove();
    }
    Object.keys(plan).forEach(c => plan[c].forEach(id => Store.put(c, id, data[c][id])));
    if (data.settings && typeof data.settings === 'object') { const st = data.settings, patch = {};
      const loved = Array.from(new Set((S.settings.loved || []).concat(Array.isArray(st.loved) ? st.loved.map(String) : []))).slice(-40); if (loved.length) patch.loved = loved;
      if (Array.isArray(st.cats)) { const have = new Set(cats().map(c => c.id)); const extra = st.cats.filter(c => c && c.id && c.name && !have.has(c.id)); if (extra.length) patch.cats = cats().concat(extra); }
      if (!S.settings.name && st.name) patch.name = String(st.name).slice(0, 30);
      if (Object.keys(patch).length) Store.saveSettings(patch); }
    if (lost) toast(lost + " pictures couldn't be brought across.", 'warn');
    toast('Brought back ' + total + (total === 1 ? ' item' : ' items'), 'ok'); render();
  } catch (e) { toast("That backup couldn't be brought back just now. Nothing you have was changed. Please try again.", 'warn'); render(); }
}
/* Any file can be chosen (Android often hides .json files when a picker asks for them by type); what it is gets worked out from its contents. */
ACT['bk-restore'] = () => ibChoose('file-backup');
ACT['tr-back'] = el => { const m = S.memories.get(el.dataset.id); if (!m) return; const c = Object.assign({}, m); delete c.deleted; c.updatedAt = new Date().toISOString(); Store.put('memories', el.dataset.id, c); toast('Back in your scrapbook', 'ok'); render(); };
ACT['tr-del'] = async el => {
  const m = getMem(el.dataset.id); if (!m) return;
  const ok = await confirmBox('Remove “' + (m.title || 'Untitled memory') + '” for good?', 'This cannot be undone. Its photos stay in your photo collection.', 'Remove for good', true);
  if (ok) { Store.remove('memories', m.id); toast('Removed', 'ok'); render(); }
};

/* ----- a page as a picture (A4 shape, ready to print) ----- */
function wrapLines(ctx, text, maxW) {
  const out = [];
  String(text || '').split('\n').forEach(par => {
    let line = '';
    par.split(/\s+/).forEach(w => { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; });
    out.push(line);
  });
  return out;
}
async function drawPage(m) {
  const W = 1240, H = 1754, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const st = pageStyle(m), cs = getComputedStyle(document.documentElement);
  const head = (cs.getPropertyValue('--head') || 'Georgia, serif').trim(), hand = (cs.getPropertyValue('--hand') || 'cursive').trim();
  try { await document.fonts.ready; } catch (e) { /* use what is there */ }
  x.fillStyle = PAPERS[st.paper].sw; x.fillRect(0, 0, W, H);
  try { const f = await loadImg('img/foot.webp'); const fh = W * f.height / f.width; x.globalAlpha = 0.9; x.drawImage(f, 0, H - fh, W, fh); x.globalAlpha = 1; } catch (e) { /* plain paper */ }
  x.strokeStyle = '#c9a15b'; x.lineWidth = 3; x.strokeRect(38, 38, W - 76, H - 76); x.lineWidth = 1; x.strokeRect(50, 50, W - 100, H - 100);
  const M = 110; let y = 150;
  x.font = '700 26px Nunito, sans-serif'; const lab = whenLabel(m); const lw = x.measureText(lab).width + 70;
  x.fillStyle = '#ae9bbd'; x.beginPath(); x.moveTo(M - 30, y - 34); x.lineTo(M - 30 + lw, y - 34); x.lineTo(M - 48 + lw, y - 8); x.lineTo(M - 30 + lw, y + 18); x.lineTo(M - 30, y + 18); x.closePath(); x.fill();
  x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(lab, M - 4, y - 7); x.textBaseline = 'alphabetic';
  y += 110; x.fillStyle = '#512d43'; let ts = 78; x.font = '600 ' + ts + 'px ' + head; let tl = wrapLines(x, m.title || 'Untitled memory', W - 2 * M);
  while (tl.length > 2 && ts > 46) { ts -= 6; x.font = '600 ' + ts + 'px ' + head; tl = wrapLines(x, m.title || '', W - 2 * M); }
  tl.forEach(l => { x.fillText(l, M, y); y += ts * 1.1; });
  x.strokeStyle = '#c9a15b'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(M, y - 30); x.quadraticCurveTo(M + 150, y - 44, M + 330, y - 28); x.stroke(); y += 20;
  const ps = memPhotos(m); const imgs = [];
  for (const p of ps.slice(0, 5)) { try { imgs.push({ im: await loadImg(photoSrc(p, true)), cap: p.caption || '' }); } catch (e) { /* skip */ } }
  const pol = (o, px, py, pw, rot) => {
    const ph = pw * o.im.height / o.im.width, pad = pw * 0.05, capH = o.cap ? pw * 0.16 : pad;
    x.save(); x.translate(px + pw / 2, py + ph / 2); x.rotate(rot); x.shadowColor = 'rgba(81,45,67,.25)'; x.shadowBlur = 24; x.shadowOffsetY = 8;
    x.fillStyle = '#fffdf9'; x.fillRect(-pw / 2 - pad, -ph / 2 - pad, pw + pad * 2, ph + pad + capH); x.shadowColor = 'transparent';
    x.drawImage(o.im, -pw / 2, -ph / 2, pw, ph);
    if (o.cap) { x.fillStyle = '#512d43'; let s = pw * 0.075; x.font = '600 ' + s + 'px ' + hand; while (x.measureText(o.cap).width > pw && s > 14) { s -= 2; x.font = '600 ' + s + 'px ' + hand; } x.textAlign = 'center'; x.fillText(o.cap, 0, ph / 2 + capH * 0.68); x.textAlign = 'left'; }
    x.fillStyle = 'rgba(174,155,189,.75)'; x.fillRect(-pw * 0.16, -ph / 2 - pad - 16, pw * 0.32, 34); x.restore();
    return ph + pad + capH;
  };
  let colW = W - 2 * M, storyTop = y;
  if (imgs.length) {
    const o = imgs[0]; let pw = 470; if (o.im.height > o.im.width) pw = 400;
    const used = pol(o, W - M - pw, y + 30, pw, 0.03); colW = W - 2 * M - pw - 70; storyTop = y; var coverBottom = y + 30 + used + 40;
  }
  const rest = imgs.slice(1); const restH = rest.length ? 330 : 0; const maxY = H - 250 - restH;
  let fs = 44, lines, lh;
  for (;;) {
    x.font = '500 ' + fs + 'px ' + hand; lh = fs * 1.28; lines = []; let yy = storyTop + 30;
    String(m.story || '').split('\n').forEach(par => { const words = par.split(/\s+/); let line = ''; words.forEach(w => { const mw = (imgs.length && yy < coverBottom) ? colW : W - 2 * M; const t = line ? line + ' ' + w : w; if (x.measureText(t).width > mw && line) { lines.push([line, yy]); yy += lh; line = w; } else line = t; }); lines.push([line, yy]); yy += lh; });
    if (yy <= maxY || fs <= 22) { y = Math.max(yy, imgs.length ? coverBottom : yy); break; } fs -= 2;
  }
  x.fillStyle = '#5a3a4c'; lines.forEach(l => { if (l[1] <= maxY + lh) x.fillText(l[0], M, l[1]); });
  if (rest.length) { const n = rest.length, gap = 40, pw = Math.min(260, (W - 2 * M - gap * (n - 1)) / n); let px = (W - (pw * n + gap * (n - 1))) / 2; const py = Math.min(Math.max(y + 20, 0), H - 230 - restH); rest.forEach((o, i) => { const w2 = o.im.height > o.im.width ? pw * 0.8 : pw; pol(o, px + (pw - w2) / 2, py, w2, i % 2 ? 0.035 : -0.03); px += pw + gap; }); }
  x.fillStyle = '#ac6482'; x.font = '400 40px Allura, cursive'; x.textAlign = 'center'; x.fillText(bookTitle(), W / 2, H - 78); x.textAlign = 'left';
  return c;
}
const canvasBlob = (c, type, q) => new Promise(res => c.toBlob(res, type || 'image/png', q));
ACT['export-page'] = async () => {
  const m = getMem(S.route.id); if (!m) return; $$('[data-input="field"]').forEach(commitField);
  const t = toast('Preparing your page…', 'busy', 0);
  try { const c = await drawPage(getMem(m.id)); const b = await canvasBlob(c, 'image/jpeg', 0.92); t.remove(); const name = (m.title || 'scrapbook page').replace(/[^\w\- ]+/g, '').trim().slice(0, 50) || 'scrapbook page'; if (await saveFile(name + '.jpg', b)) toast('Page saved as a picture, ready to print or share', 'ok', 4000); }
  catch (e) { t.remove(); toast("That page couldn't be prepared. Please try again.", 'warn'); }
};
ACT['bk-pdf'] = async () => {
  const list = memList().slice().reverse(); if (!list.length) { toast('There are no pages to save yet.', 'warn'); return; }
  const t = toast('Preparing your printable scrapbook…', 'busy', 0);
  try {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (let i = 0; i < list.length; i++) { const c = await drawPage(list[i]); if (i) pdf.addPage(); pdf.addImage(c.toDataURL('image/jpeg', 0.86), 'JPEG', 0, 0, 210, 297); t.textContent = 'Prepared page ' + (i + 1) + ' of ' + list.length + '…'; await sleep(10); }
    const blob = pdf.output('blob'); t.remove();
    if (await saveFile('my-scrapbook-' + todayISO() + '.pdf', blob)) toast('Printable scrapbook saved', 'ok');
  } catch (e) { t.remove(); toast("The printable scrapbook couldn't be prepared just now. Please try again.", 'warn'); }
};
