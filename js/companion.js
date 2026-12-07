/* Memory companion: finds little moments (with permission), keeps them honest, and waits for approval */
'use strict';
const SENSITIVE = /(password|passcode|verification|verify|security|log.?in|sign.?in|two.?factor|one.?time|otp|\bcode\b|invoice|receipt|payment|paid|refund|statement|bank|card|tax|\bato\b|medicare|centrelink|pathology|medical|doctor|clinic|prescription|result|loan|overdue|\bbill\b|superannuation|insurance|payslip|salary|legal|court|fine\b)/i;
const MCP_COPY = {
  needs_reauth: n => n + ' needs reconnecting. In Claude, open Settings, then Connectors, and reconnect ' + n + '.',
  server_not_connected: n => n + " isn't connected to your Claude account. In Claude, open Settings, then Connectors, and add " + n + '.',
  selection_required: n => 'You have more than one ' + n + ' connection. Claude will ask you to choose one.',
  not_in_manifest: n => 'You have not allowed your scrapbook to look at ' + n + '.',
  approval_required: n => n + ' needs your approval. Tap “Find today\'s little moments” and choose Allow when Claude asks.',
  blocked_by_policy: n => n + ' is blocked for this account.',
  consent_required: n => 'You have not allowed your scrapbook to look at ' + n + ' yet.'
};
function mcpMsg(e, name) { const c = e && e.code; return (MCP_COPY[c] ? MCP_COPY[c](name) : name + " couldn't be reached just now. Please try again later."); }
let scanBusy = false; const scanStatus = { gmail: null, calendar: null, last: null };
function payloadOf(r) { let p = r && r.payload; if (typeof p === 'string') { try { p = JSON.parse(p); } catch (e) { p = null; } } return p || {}; }
function senderLabel(s) { s = String(s || ''); const m = /@([^>\s]+)/.exec(s); if (!m) return s.slice(0, 40); return m[1].replace(/^(mail|email|e|info|news|account|notify|notifications?|transaction|orders?)\./, ''); }
async function gatherItems() {
  const mcp = S.caps.mcp, today = todayISO(), y = addDays(today, -1); const items = []; const keys = [];
  scanStatus.gmail = scanStatus.calendar = null;
  if (!mcp) { scanStatus.gmail = scanStatus.calendar = "Your email and calendar can't be reached from this view."; return { items, keys }; }
  if (S.settings.connect.calendar) {
    try {
      const r = await mcp.callTool('Google Calendar', 'list_events', { startTime: y + 'T00:00:00', endTime: addDays(today, 1) + 'T00:00:00', pageSize: 30, orderBy: 'startTime' });
      (payloadOf(r).events || []).forEach(ev => {
        if (!ev || ev.status === 'cancelled') return; const key = 'cal_' + String(ev.id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 60); if (!key || S.seen[key]) return;
        const title = String(ev.summary || '').slice(0, 140); if (!title || SENSITIVE.test(title)) { keys.push(key); return; }
        const start = (ev.start && (ev.start.dateTime || ev.start.date)) || '', end = (ev.end && (ev.end.dateTime || ev.end.date)) || '';
        items.push({ key, source: 'calendar', title, start, end, repeats: !!ev.recurringEventId, place: ev.location ? String(ev.location).slice(0, 80) : undefined }); keys.push(key);
      });
      scanStatus.calendar = 'ok';
    } catch (e) { scanStatus.calendar = mcpMsg(e, 'Google Calendar'); }
  } else scanStatus.calendar = 'off';
  if (S.settings.connect.gmail) {
    try {
      const r = await mcp.callTool('Gmail', 'search_threads', { query: 'newer_than:2d -category:promotions -category:social -category:forums -in:spam', pageSize: 40, view: 'THREAD_VIEW_SUMMARY' });
      (payloadOf(r).threads || []).forEach(th => {
        const msg = (th.messages || [])[0] || {}; const key = 'gm_' + String(th.id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 60); if (!key || S.seen[key]) return;
        const subject = String(msg.subject || '').slice(0, 160); keys.push(key);
        if (!subject || SENSITIVE.test(subject)) return;
        items.push({ key, source: 'email', from: senderLabel(msg.sender), subject: subject.replace(/(AU)?\$\s?[\d.,]+/g, '').replace(/\(?\b\d{6,}\b\)?/g, '').trim(), date: msg.date || undefined });
      });
      scanStatus.gmail = 'ok';
    } catch (e) { scanStatus.gmail = mcpMsg(e, 'Gmail'); }
  } else scanStatus.gmail = 'off';
  return { items, keys };
}
function existingForPrompt() { const from = addDays(todayISO(), -14); return memList().concat(memList({ suggestions: true })).filter(m => !m.when || !m.when.date || m.when.date >= from).slice(0, 40).map(m => ({ title: m.title, when: whenLabel(m) })); }
const ACCURACY_RULES = 'Accuracy rules (these matter more than anything else):\n' +
  '- Never invent an experience, a detail, a person, or a feeling.\n' +
  '- An order confirmation means something was ORDERED, not delivered. A dispatch notice means it is on its way. Only a delivery notice means it arrived.\n' +
  '- A calendar event means something was PLANNED. If it ends in the future it has not happened yet: do not suggest it. If it is in the past you still cannot be sure she went.\n' +
  '- A repeating event or usual routine is not proof it happened today.\n' +
  '- "confidence" is "confirmed" only when the item itself proves the thing happened (for example a delivery notice or a sale notification). Otherwise use "check" and write a short, friendly yes/no "question" asking her to confirm it.\n' +
  '- Write "story" in warm, natural first person, one to three short sentences, as a draft she can edit. State only what the item shows. No feelings she has not expressed. No prices, order numbers, addresses, email addresses or account details.\n';
async function scanToday(manual) {
  if (scanBusy) return; scanBusy = true; render();
  let added = 0, note = '';
  try {
    const { items, keys } = await gatherItems();
    scanStatus.last = new Date().toISOString();
    if (!items.length) { note = (scanStatus.gmail === 'ok' || scanStatus.calendar === 'ok') ? 'Nothing new to look at since last time.' : ''; if (keys.length) Store.markSeen(keys); return; }
    const catIds = cats().map(c => c.id);
    const prompt = 'You help ' + (S.settings.name || 'her') + ' keep a private scrapbook of real moments from her own life. Today is ' + fmtLong(todayISO()) + ' (Brisbane time, now ' + String(bneNow().hour).padStart(2, '0') + ':00).\n' +
      'Below are items from her calendar and email subject lines from the last two days. Suggest AT MOST three scrapbook memories: only things that are meaningful, cute, funny, exciting or memorable (a parcel arriving, time with family or pets, an outing, a concert, a personal or business win such as a shop sale).\n' +
      'Most items are NOT memories: reminders, to-do prompts, social media posting reminders, newsletters, marketing, account notices, bills. Skip them. Returning no memories is a perfectly good answer.\n' + ACCURACY_RULES +
      '- Skip anything already covered by an existing memory.\n- "category" must be one of: ' + catIds.join(', ') + '.\n- "evidence" is a short phrase such as "From an email on 6 Dec" or "From your calendar". Never quote private details.\n' +
      'Reply with only JSON: {"memories":[{"title":"","story":"","date":"YYYY-MM-DD","category":"","confidence":"confirmed","question":"","evidence":"","sourceKey":""}]}\n\n' +
      'ITEMS:\n' + JSON.stringify(items).slice(0, 14000) + '\n\nEXISTING MEMORIES:\n' + JSON.stringify(existingForPrompt());
    const r = await askClaude(prompt, { tier: 'default' });
    if (!r.ok) { note = r.msg; return; }
    const out = (r.value && Array.isArray(r.value.memories)) ? r.value.memories.slice(0, 3) : [];
    const itemKeys = new Set(items.map(i => i.key));
    out.forEach(s => {
      if (!s || typeof s.title !== 'string' || !s.title.trim()) return;
      const confirmed = s.confidence === 'confirmed'; const src = itemKeys.has(s.sourceKey) ? (String(s.sourceKey).indexOf('cal_') === 0 ? 'calendar' : 'gmail') : 'gmail';
      const date = /^\d{4}-\d{2}-\d{2}$/.test(s.date || '') && s.date <= todayISO() ? s.date : todayISO();
      createMem({ title: s.title.trim().slice(0, 90), story: String(s.story || '').trim().slice(0, 600), type: 'daily', when: { kind: 'date', date }, cats: catIds.indexOf(s.category) >= 0 ? [s.category] : [], status: (S.settings.routine.autoAdd && confirmed) ? 'published' : 'suggestion', sug: { confidence: confirmed ? 'confirmed' : 'check', question: String(s.question || '').slice(0, 200), evidence: String(s.evidence || '').slice(0, 120), source: src, foundAt: new Date().toISOString() } });
      added++;
    });
    Store.markSeen(keys);
    note = added ? '' : 'I looked, and nothing stood out as a memory this time.';
  } catch (e) { note = "Something went wrong while looking. Nothing was added."; }
  finally {
    scanBusy = false; Store.saveSettings({ lastScan: new Date().toISOString() }); render();
    if (added) toast(added === 1 ? 'I found one little moment for you' : 'I found ' + added + ' little moments for you', 'ok', 3500); else if (note && manual) toast(note, note.indexOf('Nothing') === 0 || note.indexOf('I looked') === 0 ? 'ok' : 'warn', 4500);
  }
}
ACT['scan-now'] = () => scanToday(true);
ACT['tell-moment'] = async () => {
  const words = await askText('Tell me about a moment', '', { multiline: true, rows: 6, placeholder: 'Ruby and Chops came to stay today and stole my spot on the lounge…', hint: 'Write it however it comes out and it becomes a new page, ready for a photo.', ok: 'Make my page' });
  if (!words) return;
  const t = toast('Making your page…', 'busy', 600); const catIds = cats().map(c => c.id);
  const r = await askClaude('Turn the note below into a scrapbook page for ' + (S.settings.name || 'her') + ". Keep her meaning and her own turns of phrase. Fix spelling and flow only. First person, warm and natural. Do NOT add events, details, people or feelings she did not write. Today is " + todayISO() + ' (use it unless she clearly names another day; never a future date).\n"category" must be one of: ' + catIds.join(', ') + ' (or empty).\nReply with only JSON: {"title":"short title, at most 6 words","story":"...","date":"YYYY-MM-DD","category":""}\n\nHER NOTE:\n' + words.slice(0, 4000), { tier: 'default' });
  t.remove();
  let title = '', story = words, date = todayISO(), cat = [];
  if (r.ok && r.value && typeof r.value.story === 'string') { title = String(r.value.title || '').slice(0, 90); story = r.value.story.trim() || words; if (/^\d{4}-\d{2}-\d{2}$/.test(r.value.date || '') && r.value.date <= todayISO()) date = r.value.date; if (catIds.indexOf(r.value.category) >= 0) cat = [r.value.category]; }
  
  const id = createMem({ title, story, type: 'daily', when: { kind: 'date', date }, cats: cat, sug: { source: 'told' } });
  go('page-' + id); S.edit = true; S.ui.focusField = title ? 'story' : 'title'; render();
};
ACT['sug-approve'] = el => { const m = getMem(el.dataset.id); if (!m) return; const sug = Object.assign({}, m.sug || {}, { approvedAt: new Date().toISOString() }); saveMem(m.id, { status: 'published', sug }); render(); toast('Added to your scrapbook', 'ok'); };
ACT['sug-dismiss'] = async el => { const m = getMem(el.dataset.id); if (!m) return; saveMem(m.id, { deleted: new Date().toISOString(), dismissed: true }); if (S.route.name === 'page') go('review'); else render(); toast('Set aside. Nothing was added.', 'ok'); };
ACT['sug-open'] = el => go('page-' + el.dataset.id);
/* A ready-to-paste picture brief using the approved people & pets notes */
function picturePrompt(m) {
  const text = (m.title + ' ' + m.story).toLowerCase(); const lines = [];
  Array.from(S.people.entries()).forEach(([id, p]) => {
    const names = [p.name].concat(p.aka || []).filter(Boolean);
    if (p.always || names.some(n => text.indexOf(String(n).toLowerCase()) >= 0)) {
      const refs = (p.refs || []).filter(r => r.approved).length;
      lines.push('- ' + p.name + (p.role ? ' (' + p.role + ')' : '') + ': ' + (p.look || 'use my reference photo') + ((p.fixes || []).length ? ' Corrections to remember: ' + p.fixes.join('; ') + '.' : '') + (refs ? ' [Attach the approved reference photo' + (refs > 1 ? 's' : '') + '.]' : ''));
    }
  });
  return 'Create a premium, heartwarming, cinematic 3D animated storybook illustration with expressive characters, realistic textures and beautiful warm lighting.\n\n' +
    'Scene: ' + (m.title || 'A little moment') + (m.story ? ' — ' + m.story : '') + '\n\n' +
    (lines.length ? 'Who is in it (keep each one looking exactly the same as in earlier pictures):\n' + lines.join('\n') + '\n\n' : '') +
    'Important: show only what the scene describes; do not add people or events. Keep everyone their real age and proportions. Landscape picture, no words or text in the image.';
}
ACT['pic-prompt'] = el => {
  const m = getMem(el.dataset.id || S.route.id); if (!m) return; const p = picturePrompt(m);
  const w = openSheet('<h2 class="sheet-title">A picture idea for this page</h2><p class="sheet-sub">Copy this, paste it into ChatGPT (or wherever you make your pictures) along with your reference photos, then come back and tape the finished picture into the page.</p><textarea class="field" rows="10" readonly>' + esc(p) + '</textarea><button class="btn wide" data-k="copy">' + icon('copy') + 'Copy the picture idea</button>');
  w.querySelector('[data-k="copy"]').onclick = () => copyText(p);
};
function sugCard(m) {
  const conf = m.sug && m.sug.confidence === 'confirmed';
  return '<article class="sug paper-card"><span class="conf ' + (conf ? 'yes' : 'ask') + '">' + icon(conf ? 'check' : 'info') + (conf ? 'Looks confirmed' : 'Please check') + '</span>' +
    '<h3>' + esc(m.title) + '</h3><p class="hand sug-story">' + esc(m.story) + '</p>' +
    (m.sug && m.sug.question && !conf ? '<p class="sug-q">' + esc(m.sug.question) + '</p>' : '') +
    '<p class="sug-ev">' + esc(whenLabel(m)) + (m.sug && m.sug.evidence ? ' · ' + esc(m.sug.evidence) : '') + '</p>' +
    '<div class="sug-btns"><button class="btn sm" data-act="sug-approve" data-id="' + m.id + '">' + icon('check') + (conf ? 'Add to my scrapbook' : 'Yes, add it') + '</button><button class="btn sm ghost" data-act="sug-open" data-id="' + m.id + '">' + icon('pencil') + 'Open and edit</button><button class="btn sm ghost" data-act="pic-prompt" data-id="' + m.id + '">' + icon('palette') + 'Picture idea</button><button class="btn sm ghost danger-t" data-act="sug-dismiss" data-id="' + m.id + '">' + (conf ? 'Not this one' : "No, that didn't happen") + '</button></div></article>';
}
function connLine(label, st) { const ok = st === 'ok'; return '<li class="' + (ok ? 'ok' : st === 'off' ? 'off' : st ? 'bad' : 'idle') + '">' + icon(ok ? 'check' : st === 'off' ? 'close' : st ? 'info' : 'clock') + '<span><b>' + label + '</b> ' + (ok ? 'Connected and checked just now.' : st === 'off' ? 'Switched off by you.' : st ? esc(st) : 'Not checked yet in this visit.') + '</span></li>'; }
VIEWS.review = {
  render() {
    const list = memList({ suggestions: true }); const last = S.settings.lastScan;
    const runs = Array.from(S.runs.values()).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    return '<section class="plain-top art">' + header() + '</section><section class="pad">' +
      '<div class="contents-head">' + flourish('fl-l') + '<h2>Tell me about a moment</h2>' + flourish('fl-r') + '</div>' +
      '<p class="lead script">tell me, and I will make the page</p>' +
      '<div class="paper-card comp"><button class="btn wide noshop" data-act="scan-now"' + (scanBusy ? ' disabled' : '') + '>' + icon('sparkle') + '<span>' + (scanBusy ? 'Looking through today…' : "Find today's little moments") + '</span></button>' +
      '<button class="btn wide ghost" data-act="tell-moment">' + icon('chat') + '<span>Tell me about a moment</span></button>' +
      '<p class="comp-note noshop">' + (last ? 'Last looked: ' + esc(new Intl.DateTimeFormat('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(last))) + '.' : 'I have not looked yet.') + ' I read email subject lines and calendar titles only, skip anything that looks private (banking, health, passwords), and never add a memory without ' + (S.settings.routine.autoAdd ? 'evidence that it really happened.' : 'your say-so.') + '</p>' +
      '<ul class="conn noshop">' + connLine('Google Calendar:', scanStatus.calendar) + connLine('Gmail:', scanStatus.gmail) + '</ul>' +
      (runs.length ? '<p class="comp-note">Last automatic visit: ' + esc(runs[0].note || '') + ' (' + esc(fmtShort((runs[0].at || '').slice(0, 10))) + ').</p>' : '') + '</div>' +
      '<h3 class="sub-h">Waiting for you' + (list.length ? ' (' + list.length + ')' : '') + '</h3>' +
      (list.length ? list.map(sugCard).join('') : '<div class="empty small"><p class="script big">All caught up</p><p>New little moments will wait here for your approval.</p></div>') +
      '</section>' + footArt('');
  }
};

/* ----- weekly reflection (Sunday evening) ----- */
async function ensureWeekly() {
  const r = S.settings.routine; if (!r.weeklyOn) return; const now = bneNow();
  let end = now.iso; const back = (now.weekday - r.weeklyDay + 7) % 7; end = addDays(now.iso, -back);
  if (back === 0 && now.mins < hmToMins(r.evening)) end = addDays(end, -7);
  const key = 'week_' + end.replace(/-/g, ''); if (S.seen[key]) return;
  const start = addDays(end, -6);
  const ms = memList().filter(m => m.when && m.when.date && m.when.date >= start && m.when.date <= end && m.type !== 'weekly');
  Store.markSeen([key]); if (!ms.length) return;
  const favFirst = ms.slice().sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0));
  const photos = []; favFirst.forEach(m => { const c = coverPhoto(m); if (c && photos.length < 6) photos.push({ pid: c.id, caption: m.title }); });
  let story = 'This week in my scrapbook: ' + ms.map(m => m.title).filter(Boolean).join(', ') + '.';
  const rr = await askClaude('Write a short weekly reflection (two to four sentences, first person, warm and natural) for a private scrapbook, using ONLY the pages below from this week. Do not add events, people or feelings that are not written there. Reply with only JSON: {"story":"..."}\n\nPAGES:\n' + JSON.stringify(favFirst.map(m => ({ title: m.title, story: (m.story || '').slice(0, 400), favourite: !!m.fav }))).slice(0, 9000), { tier: 'default' });
  if (rr.ok && rr.value && typeof rr.value.story === 'string' && rr.value.story.trim()) story = rr.value.story.trim();
  createMem({ title: 'My week: ' + fmt(start, { day: 'numeric', month: 'short' }) + ' to ' + fmt(end, { day: 'numeric', month: 'short' }), story, type: 'weekly', when: { kind: 'range', date: start, end }, cats: [], photos, cover: photos[0] ? photos[0].pid : null, icon: 'star', style: { layout: 'gallery' }, status: S.settings.routine.autoAdd ? 'published' : 'suggestion', sug: { confidence: 'confirmed', evidence: 'Gathered from your own pages this week', source: 'weekly' } });
  requestRender();
}

/* ----- people & pets (the look of each character) ----- */
VIEWS.people = {
  render() {
    const list = Array.from(S.people.entries()).map(([id, p]) => Object.assign({ id }, p)).sort((a, b) => (a.order || 99) - (b.order || 99) || String(a.name).localeCompare(String(b.name)));
    return '<section class="plain-top art">' + header() + '</section><section class="pad">' +
      '<div class="contents-head">' + flourish('fl-l') + '<h2>My people and pets</h2>' + flourish('fl-r') + '</div>' +
      '<p class="lead script">so every picture looks like us</p>' +
      '<p class="note-box">Add a reference photo and a few words for each person and pet. Your approved photos and notes are built into every “Picture idea”, so illustrations stay true to life. Corrections you add are remembered for next time.</p>' +
      (list.length ? list.map(p => {
        const refs = (p.refs || []).map(r => { const ph = getPhoto(r.pid); return ph ? '<button class="ref' + (r.approved ? ' ok' : '') + '" data-act="ref-open" data-id="' + p.id + '" data-pid="' + r.pid + '"><img src="' + esc(photoSrc(ph)) + '" alt="Reference photo of ' + esc(p.name) + '" loading="lazy">' + (r.approved ? '<i>' + icon('check') + '</i>' : '<i class="wait">?</i>') + '</button>' : ''; }).join('');
        return '<article class="person paper-card"><div class="person-head"><span class="person-ic">' + icon(p.icon || 'heart') + '</span><div><h3>' + esc(p.name) + '</h3><small>' + esc(p.role || '') + '</small></div><button class="mini" data-act="person-edit" data-id="' + p.id + '" aria-label="Edit ' + esc(p.name) + '">' + icon('pencil') + '</button></div>' +
          '<p class="person-look">' + (p.look ? esc(p.look) : '<i>No description yet. Tap the pencil to add how ' + esc(p.name) + ' looks.</i>') + '</p>' +
          '<div class="refs">' + refs + '<button class="ref add" data-act="ref-add" data-id="' + p.id + '">' + icon('camera') + '<span>Add photo</span></button></div>' +
          ((p.fixes || []).length ? '<ul class="fixes">' + p.fixes.map((f, i) => '<li>' + esc(f) + '<button class="mini" data-act="fix-del" data-id="' + p.id + '" data-i="' + i + '" aria-label="Remove correction">' + icon('close') + '</button></li>').join('') + '</ul>' : '') +
          '<button class="linkbtn" data-act="fix-add" data-id="' + p.id + '">' + icon('plus') + 'Add a correction to remember</button></article>';
      }).join('') : '<div class="empty small"><p class="script big">No one here yet</p></div>') +
      '<button class="btn center" data-act="person-add">' + icon('plus') + 'Add a person or pet</button></section>' + footArt('');
  }
};
function patchPerson(id, patch) { const p = S.people.get(id) || {}; Store.put('people', id, Object.assign({}, p, patch)); }
ACT['person-add'] = async () => { const name = await askText('Who would you like to add?', '', { placeholder: 'Name', ok: 'Add' }); if (!name) return; const id = newId(); Store.put('people', id, { name, role: '', look: '', icon: 'heart', refs: [], fixes: [], order: 50 }); render(); personEdit(id); };
ACT['person-edit'] = el => personEdit(el.dataset.id);
function personEdit(id) {
  const p = S.people.get(id); if (!p) return;
  const w = openSheet('<form id="pform"><h2 class="sheet-title">' + esc(p.name) + '</h2><label class="lab">Name<input class="field" name="name" value="' + esc(p.name) + '" maxlength="40"></label><label class="lab">Who are they to you?<input class="field" name="role" value="' + esc(p.role || '') + '" maxlength="60" placeholder="My daughter, my cat…"></label><label class="lab">How do they look? (hair, glasses, colouring, markings, size)<textarea class="field" name="look" rows="4" maxlength="500">' + esc(p.look || '') + '</textarea></label><label class="pick small"><input type="checkbox" name="always"' + (p.always ? ' checked' : '') + '><span>Include in every picture idea</span></label><button class="btn wide" type="submit">Save</button><button class="linkbtn danger-t" type="button" data-k="del">Remove ' + esc(p.name) + '</button></form>');
  const f = $('#pform', w);
  f.addEventListener('submit', ev => { ev.preventDefault(); patchPerson(id, { name: f.name.value.trim() || p.name, role: f.role.value.trim(), look: f.look.value.trim(), always: f.always.checked }); closeAllOverlays(); render(); toast('Saved', 'ok'); });
  f.querySelector('[data-k="del"]').onclick = async () => { closeAllOverlays(); if (await confirmBox('Remove ' + p.name + '?', 'Their description and corrections will be removed. Their photos stay in your photo storage.', 'Remove', true)) { Store.remove('people', id); render(); } };
}
ACT['ref-add'] = async el => { const id = el.dataset.id; const ids = await addPhotosFlow({ kind: 'reference' }); if (!ids.length) return; const p = S.people.get(id); patchPerson(id, { refs: (p.refs || []).concat(ids.map(pid => ({ pid, approved: false }))) }); render(); toast('Tap the photo to approve it as a reference', 'ok', 3500); };
ACT['ref-open'] = el => {
  const id = el.dataset.id, pid = el.dataset.pid; const p = S.people.get(id); const ph = getPhoto(pid); const r = (p.refs || []).find(x => x.pid === pid); if (!ph || !r) return;
  const w = openModal('<h2 class="modal-title">Reference photo</h2><img class="ref-big" src="' + esc(photoSrc(ph, true)) + '" alt=""><p class="modal-text">' + (r.approved ? 'Approved. This photo guides how ' + esc(p.name) + ' is drawn.' : 'Approve this photo to use it as a guide for how ' + esc(p.name) + ' is drawn.') + '</p><div class="modal-btns col"><button class="btn" data-k="ok">' + (r.approved ? 'Stop using this photo' : icon('check') + 'Approve as a reference') + '</button><button class="btn ghost danger-t" data-k="del">Remove this photo</button><button class="btn ghost" data-act="close-top">Close</button></div>', 'small');
  w.addEventListener('click', ev => { const b = ev.target.closest('[data-k]'); if (!b) return; const pp = S.people.get(id); if (b.dataset.k === 'ok') patchPerson(id, { refs: (pp.refs || []).map(x => x.pid === pid ? { pid, approved: !x.approved } : x) }); else { patchPerson(id, { refs: (pp.refs || []).filter(x => x.pid !== pid) }); Store.remove('photos', pid); if (S.caps.assets) [ph.asset, ph.thumb].filter(Boolean).forEach(a => S.caps.assets.delete(a).catch(() => { })); } closeTop(); render(); });
};
ACT['fix-add'] = async el => { const id = el.dataset.id; const p = S.people.get(id); const v = await askText('A correction to remember', '', { multiline: true, rows: 3, placeholder: 'Her glasses are pink, not black…', ok: 'Remember this' }); if (!v) return; patchPerson(id, { fixes: (p.fixes || []).concat([v]) }); render(); toast('I will remember that', 'ok'); };
ACT['fix-del'] = el => { const p = S.people.get(el.dataset.id); const f = (p.fixes || []).slice(); f.splice(+el.dataset.i, 1); patchPerson(el.dataset.id, { fixes: f }); render(); };
