/* Personalisation studio + daily routine & connections */
'use strict';
const THEMES = {
  coastal: { name: 'Coastal Magic', desc: 'Ocean waves, seashells, turquoise, ivory and gold', sw: ['#78bbc5', '#e9bec7', '#fff5e9', '#c9a15b'], motif: [] },
  garden: { name: 'Enchanted Garden', desc: 'Lavender, flowers, butterflies and botanical greens', sw: ['#9cc5a1', '#b5a0d2', '#fbf4e6', '#c9a15b'], motif: ['butterfly', 'flower', 'leaf', 'butterfly'] },
  blush: { name: 'Blush Romance', desc: 'Pink roses, ribbons and champagne gold', sw: ['#e8a9b8', '#f4d3d8', '#fff3ee', '#d4b078'], motif: ['rose', 'heart', 'rose', 'heart'] },
  celestial: { name: 'Celestial Dreams', desc: 'Stars, moons, dreamy skies and sparkles', sw: ['#39457a', '#8f86c9', '#f3ecff', '#e2c684'], motif: ['moon', 'sparkle', 'star', 'sparkle'] },
  christmas: { name: 'Christmas Wonderland', desc: 'Festive greenery, snow, fairy lights and gold', sw: ['#3f7d5c', '#b8414c', '#fff6ea', '#d4af5f'], motif: ['holly', 'snow', 'gift', 'star'] },
  cottage: { name: 'Cosy Cottage', desc: 'Warm paper, delicate florals and handwritten details', sw: ['#c9a27e', '#e6c9b4', '#fbf0de', '#b98a4e'], motif: ['cup', 'flower', 'leaf', 'heart'] }
};
const HEAD_FONTS = ['Cormorant Garamond', 'Playfair Display', 'Marcellus', 'Lora'];
const HAND_FONTS = ['Caveat', 'Kalam', 'Patrick Hand', 'Dancing Script', 'Shadows Into Light', 'Handlee'];
function themeMotifs() {
  const t = THEMES[document.body.dataset.theme] || THEMES.coastal; if (!t.motif.length) return '';
  const pos = [[8, 14], [88, 12], [80, 78], [14, 80]];
  return '<div class="motifs" aria-hidden="true">' + t.motif.map((m, i) => '<span style="left:' + pos[i][0] + '%;top:' + pos[i][1] + '%;--r:' + (i % 2 ? 14 : -12) + 'deg">' + icon(m) + '</span>').join('') + '</div>';
}
function previewing() { return S.ui.preview && Object.keys(S.ui.preview).length ? S.ui.preview : null; }
function look() { return Object.assign({}, S.settings, S.ui.preview || {}); }
VIEWS.studio = {
  render() {
    const s = look(); const pv = previewing();
    Object.values(HEAD_FONTS).forEach(ensureFont); Object.values(HAND_FONTS).forEach(ensureFont);
    const themeCards = Object.keys(THEMES).map(k => { const t = THEMES[k]; return '<button class="theme-card' + (s.theme === k ? ' on' : '') + '" data-act="st-set" data-k="theme" data-v="' + k + '"><span class="theme-art" data-th="' + k + '"><i></i></span><b>' + t.name + '</b><small>' + t.desc + '</small><span class="sws">' + t.sw.map(c => '<i style="background:' + c + '"></i>').join('') + '</span></button>'; }).join('');
    const opt = (k, v, label, extra, style) => '<button class="sw' + (s[k] === v ? ' on' : '') + '" data-act="st-set" data-k="' + k + '" data-v="' + v + '">' + (extra || '') + '<span' + (style ? ' style="' + style + '"' : '') + '>' + esc(label) + '</span></button>';
    const sample = memList()[0];
    const artRow = (slot, label, hint) => { const has = (s.art || {})[slot]; return '<div class="artslot"><i class="artprev art-' + slot + '"' + (has ? ' style="background-image:url(&quot;' + esc(assetUrl(has)) + '&quot;)"' : '') + '></i><div><b>' + label + '</b><small>' + hint + '</small><div class="row"><button class="btn sm ghost" data-act="art-up" data-slot="' + slot + '">' + icon('plus') + 'Use my own</button>' + (has ? '<button class="btn sm ghost" data-act="art-reset" data-slot="' + slot + '">' + icon('undo') + 'Back to original</button>' : '') + '</div></div></div>'; };
    return '<section class="plain-top art">' + header() + '</section><section class="pad studio">' +
      '<div class="contents-head">' + flourish('fl-l') + '<h2>Personalise</h2>' + flourish('fl-r') + '</div><p class="lead script">make it feel just like you</p>' +
      '<div class="prev paper-card"><small class="prev-label">' + (pv ? 'Preview — not applied yet' : 'How your scrapbook looks now') + '</small><div class="prev-hero art"><div class="hero-img"></div>' + themeMotifs() + '<span class="prev-title">' + esc(bookTitle()) + "</span><span class=\"prev-tag script\">little moments, beautifully remembered</span></div>" +
      '<div class="prev-body"><div class="prev-page" style="--tint:' + PAPERS[s.paper].tint + '"><h4>Breakfast with the Birds</h4><p class="hand">Each morning I head out to the garden with a little breakfast for my feathered friends…</p><span class="pol frame-' + s.frame + ' tr">' + (s.tape !== 'none' ? '<i class="tape t-' + s.tape + '"></i>' : '') + (sample && coverPhoto(sample) ? '<img src="' + esc(photoSrc(coverPhoto(sample))) + '" alt="">' : '<span class="prev-ph">' + icon('image') + '</span>') + '</span></div></div></div>' +
      '<h3 class="sub-h">Theme collections</h3><div class="theme-grid">' + themeCards + '</div>' +
      '<h3 class="sub-h">Heading lettering</h3><div class="swrow wrap">' + HEAD_FONTS.map(f => opt('headFont', f, f, '', "font-family:'" + f + "',serif;font-size:1.25rem;font-weight:600")).join('') + '</div>' +
      '<h3 class="sub-h">Handwriting</h3><div class="swrow wrap">' + HAND_FONTS.map(f => opt('handFont', f, 'Little moments', '', "font-family:'" + f + "',cursive;font-size:1.3rem")).join('') + '</div>' +
      '<h3 class="sub-h">Paper colour for new pages</h3><div class="swrow">' + Object.keys(PAPERS).map(k => opt('paper', k, PAPERS[k].name, '<i class="sw-box" style="background:' + PAPERS[k].sw + '"></i>')).join('') + '</div>' +
      '<h3 class="sub-h">Paper texture</h3><div class="swrow">' + Object.keys(TEXTURES).map(k => opt('texture', k, TEXTURES[k], '<i class="sw-box sw-texture-' + k + '"></i>')).join('') + '</div>' +
      '<h3 class="sub-h">Washi tape</h3><div class="swrow">' + Object.keys(TAPES).map(k => opt('tape', k, TAPES[k], '<i class="sw-box sw-tape-' + k + '"></i>')).join('') + '</div>' +
      '<h3 class="sub-h">Photo frames</h3><div class="swrow">' + Object.keys(FRAMES).map(k => opt('frame', k, FRAMES[k], '<i class="sw-box sw-frame-' + k + '"></i>')).join('') + '</div>' +
      '<h3 class="sub-h">Ribbons</h3><div class="swrow">' + [['mixed', 'A mix'], ['lav', 'Lavender'], ['rose', 'Rose'], ['gold', 'Gold'], ['sea', 'Sea glass']].map(r => opt('ribbon', r[0], r[1], '<i class="sw-box sw-ribbon-' + r[0] + '"></i>')).join('') + '</div>' +
      '<h3 class="sub-h">Contents arrangement</h3><div class="swrow">' + [['feature', 'Pairs with a feature page'], ['grid', 'Pairs only'], ['list', 'One per row']].map(r => opt('arrange', r[0], r[1])).join('') + '</div>' +
      '<h3 class="sub-h">My own artwork</h3><p class="note-box">Love a picture made in ChatGPT or elsewhere? Use it here in place of the built-in art. Your originals are kept, and you can switch back any time. Individual pages have their own paper, border and sticker choices under “Paper &amp; style”.</p>' +
      artRow('hero', 'Top banner', 'A wide picture, about twice as wide as it is tall. Your title and button sit on top.') + artRow('foot', 'Bottom decoration', 'A wide, short strip such as waves or flowers.') +
      '</section>' + (pv ? '<div class="applybar"><span>Previewing your changes</span><button class="btn sm ghost" data-act="st-cancel">Cancel</button><button class="btn sm" data-act="st-apply">' + icon('check') + 'Apply</button></div>' : '') + footArt('');
  }
};
ACT['st-set'] = el => { S.ui.preview = Object.assign({}, S.ui.preview || {}, { [el.dataset.k]: el.dataset.v }); if (S.settings[el.dataset.k] === el.dataset.v) delete S.ui.preview[el.dataset.k]; applyLook(S.ui.preview); const y = window.scrollY; render(); window.scrollTo(0, y); };
ACT['st-cancel'] = () => { S.ui.preview = null; applyLook(); render(); toast('Left as it was', 'ok'); };
ACT['st-apply'] = () => { const p = S.ui.preview || {}; S.ui.preview = null; Store.saveSettings(p); render(); toast('Your new look is saved', 'ok'); };
ACT['art-up'] = async el => {
  const slot = el.dataset.slot; if (!S.caps.assets) { toast("Artwork can't be added in this view.", 'warn'); return; }
  const files = await pickFiles(false); if (!files.length) return; const t = toast('Adding your artwork…', 'busy', 0);
  try { const pid = await storePhotoFile(files[0], { kind: 'art', slot }); const p = S.photos.get(pid); Store.saveSettings({ art: Object.assign({}, S.settings.art, { [slot]: p.asset }) }); toast('Your artwork is in place', 'ok'); }
  catch (e) { toast(UPLOAD_COPY[e && e.code] || "That picture couldn't be added.", 'warn'); }
  t.remove(); render();
};
ACT['art-reset'] = el => { const a = Object.assign({}, S.settings.art); delete a[el.dataset.slot]; Store.saveSettings({ art: a }); render(); toast('Back to the original artwork', 'ok'); };

/* ----- daily routine & connections ----- */
const connState = { servers: null, checked: false };
async function checkConnections() {
  const mcp = S.caps.mcp; connState.checked = true;
  if (!mcp) { connState.servers = null; return; }
  try { const r = await mcp.listTools(); connState.servers = {}; (r.servers || []).forEach(s => { connState.servers[s.server] = s; }); } catch (e) { connState.servers = null; }
}
function connText(name, on) {
  if (!on) return ['off', 'Switched off. Your scrapbook will not look at ' + name + '.'];
  if (!S.caps.mcp) return ['bad', "Can't be reached from this view."];
  if (!connState.checked) return ['idle', 'Checking…'];
  const s = connState.servers && connState.servers[name];
  if (!s) return ['bad', 'Not connected to your Claude account. In Claude, open Settings, then Connectors, and add ' + name + '.'];
  if (s.authStatus === 'needs_reauth') return ['bad', 'Needs reconnecting. In Claude, open Settings, then Connectors.'];
  if (!s.tools || !s.tools.length) return ['bad', 'Connected, but waiting for you to choose which account to use.'];
  return ['ok', s.authStatus === 'connected' ? 'Connected. Used only when you ask, or during your daily routine.' : 'Ready. Claude will ask your permission the first time.'];
}
VIEWS.routine = {
  render() {
    const s = S.settings, r = s.routine, au = s.automation || null;
    const runs = Array.from(S.runs.entries()).map(([id, x]) => Object.assign({ id }, x)).sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, 5);
    const tog = (k, on, label, sub) => '<label class="tog"><input type="checkbox" data-change="rt-tog" data-k="' + k + '"' + (on ? ' checked' : '') + '><i></i><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></label>';
    const conn = (name, k, on, ic) => { const c = connText(name, on); return '<div class="connrow ' + c[0] + '">' + tog('c:' + k, on, icon(ic) + name, c[1]) + '</div>'; };
    const sampleOn = s.connect.claude;
    return '<section class="plain-top art">' + header() + '</section><section class="pad">' +
      '<div class="contents-head">' + flourish('fl-l') + '<h2>My daily routine</h2>' + flourish('fl-r') + '</div>' +
      '<div class="paper-card form"><label class="lab">What should I call you?<input class="field" data-change="rt-name" value="' + esc(s.name) + '" maxlength="30"></label></div>' +
      '<div class="paper-card form">' + tog('affirmOn', r.affirmOn, icon('sun') + 'Morning affirmation', 'A fresh one each morning') + '<label class="lab inline">Ready from<input class="field time" type="time" data-change="rt-time" data-k="morning" value="' + esc(r.morning) + '"></label>' +
      tog('eveningOn', r.eveningOn, icon('moon') + 'Evening look-back', 'A gentle review of the day and an evening reflection') + '<label class="lab inline">Ready from<input class="field time" type="time" data-change="rt-time" data-k="evening" value="' + esc(r.evening) + '"></label>' +
      tog('weeklyOn', r.weeklyOn, icon('star') + 'Weekly reflection', "The week's favourite memories gathered on one page") + '<label class="lab inline">Each<select class="field" data-change="rt-day">' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => '<option value="' + i + '"' + (r.weeklyDay === i ? ' selected' : '') + '>' + d + ' evening</option>').join('') + '</select></label></div>' +
      '<div class="noshop"><h3 class="sub-h">New memories I find</h3><div class="paper-card form"><div class="picks col"><label class="pick"><input type="radio" name="auto" value="0" data-change="rt-auto"' + (!r.autoAdd ? ' checked' : '') + '><span>Wait in my review collection until I approve them</span></label><label class="pick"><input type="radio" name="auto" value="1" data-change="rt-auto"' + (r.autoAdd ? ' checked' : '') + '><span>Add them straight in when they are confirmed (anything uncertain still waits for me)</span></label></div></div>' +
      '<h3 class="sub-h">What my scrapbook may look at</h3><div class="paper-card form">' + conn('Gmail', 'gmail', s.connect.gmail, 'chat') + conn('Google Calendar', 'calendar', s.connect.calendar, 'calendar') +
      '<div class="connrow ' + (sampleOn ? (S.caps.sample ? 'ok' : 'bad') : 'off') + '">' + tog('c:claude', sampleOn, icon('wand') + "Claude's writing help", sampleOn ? (S.caps.sample ? 'Writes affirmations and tidies stories, using your own Claude plan. No extra charge.' : "Can't be reached from this view. Built-in affirmations are used instead.") : 'Switched off. Built-in affirmations are used and nothing is sent to Claude.') + '</div>' +
      '<button class="btn sm ghost" data-act="rt-check">' + icon('refresh') + 'Check connections</button>' +
      '<p class="comp-note">Only email subject lines and calendar titles from the last two days are read. Private-looking items (banking, health, passwords, bills) are skipped and never stored. Switch anything off here at any time. To remove a connection completely, open Claude, then Settings, then Connectors.</p></div>' +
      '<h3 class="sub-h">Automatic daily visits</h3><div class="paper-card form">' +
      (au && au.enabled ? '<p class="status ok">' + icon('check') + '<span><b>Switched on.</b> ' + esc(au.summary || '') + '</span></p>' : '<p class="status idle">' + icon('info') + '<span><b>Not switched on.</b> Your scrapbook prepares your affirmation, evening look-back and weekly reflection each time you open it. It cannot work while it is closed unless automatic visits are set up from Claude.</span></p>') +
      (au && au.note ? '<p class="comp-note">' + esc(au.note) + '</p>' : '') +
      (runs.length ? '<ul class="runs">' + runs.map(x => '<li class="' + (x.ok === false ? 'bad' : 'ok') + '">' + icon(x.ok === false ? 'info' : 'check') + '<span>' + esc(new Intl.DateTimeFormat('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(x.at || Date.now()))) + ' — ' + esc(x.note || x.kind || '') + '</span></li>').join('') + '</ul>' : '<p class="comp-note">No automatic visits have been recorded yet.</p>') + '</div>' +
      '<h3 class="sub-h">Illustrations</h3><div class="paper-card form"><p class="status idle">' + icon('info') + '<span><b>Made outside your scrapbook for now.</b> No picture-making service is connected, so nothing is drawn automatically and there are no picture costs. Every page has a “Picture idea” that combines the story with your approved people and pet notes, ready to paste into ChatGPT. Tape the finished picture into the page.</span></p></div></div>' +
      '</section>' + footArt('');
  },
  after() { if (!connState.checked) checkConnections().then(() => { if (S.route.name === 'routine') requestRender(); }); }
};
ONCHANGE['rt-name'] = el => { const v = el.value.trim(); if (v) { Store.saveSettings({ name: v }); toast('Saved', 'ok'); } };
ONCHANGE['rt-time'] = el => { if (!/^\d{2}:\d{2}$/.test(el.value)) return; Store.saveSettings({ routine: Object.assign({}, S.settings.routine, { [el.dataset.k]: el.value }) }); toast('Saved', 'ok'); };
ONCHANGE['rt-day'] = el => { Store.saveSettings({ routine: Object.assign({}, S.settings.routine, { weeklyDay: +el.value }) }); toast('Saved', 'ok'); };
ONCHANGE['rt-auto'] = el => { Store.saveSettings({ routine: Object.assign({}, S.settings.routine, { autoAdd: el.value === '1' }) }); toast('Saved', 'ok'); };
ONCHANGE['rt-tog'] = el => {
  const k = el.dataset.k;
  if (k.indexOf('c:') === 0) Store.saveSettings({ connect: Object.assign({}, S.settings.connect, { [k.slice(2)]: el.checked }) });
  else Store.saveSettings({ routine: Object.assign({}, S.settings.routine, { [k]: el.checked }) });
  toast(el.checked ? 'Switched on' : 'Switched off', 'ok'); render();
};
ACT['rt-check'] = async () => { connState.checked = false; render(); await checkConnections(); render(); toast('Connections checked', 'ok'); };
