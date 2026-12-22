/* Daily Memory Magic: read-only, authenticated, encrypted deliveries.
   Original pages and backups are never replaced. Add confirmation is the default;
   automatic saving requires explicit opt-in on this paired device.
   Pending packets persist on-device; completed means saved, not dismissed. */
'use strict';
const MAGIC_KEY = 'scrapbook-magic-key-v1';
const MAGIC_RECEIPTS = 'scrapbook-magic-receipts-v1';
const MAGIC_DONE = 'scrapbook-magic-completed-v1';
const magic = { busy: false, status: '', counts: new Map(), loaded: new Set(), last: 0 };
function magicGet(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) || fallback; } catch (_) { return fallback; } }
function magicSet(k,v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } }
function magicSecret() { try { const k=localStorage.getItem(MAGIC_KEY)||''; return /^[A-Za-z0-9_-]{43}$/.test(k)?k:''; } catch (_) { return ''; } }
function magicDecode(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]+$/.test(s)) throw Error('Invalid encrypted delivery.');
  const p=s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4);
  return Uint8Array.from(atob(p),c=>c.charCodeAt(0));
}
const magicText = new TextEncoder();
async function magicDerive(secret, label) {
  const k=await crypto.subtle.importKey('raw',magicDecode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC',k,magicText.encode(label)));
}
async function magicID(secret,label) { return Array.from(await magicDerive(secret,label), x=>x.toString(16).padStart(2,'0')).join('').slice(0,32); }
async function magicOpen(secret,label,keyLabel) {
  const id=await magicID(secret,label);
  const res=await fetch('./transfers/'+id+'.json',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
  if (!res.ok) throw Error('Delivery not available yet.');
  const raw=await res.text(); if(raw.length>12000000) throw Error('Delivery too large.');
  const env=JSON.parse(raw); if(env.v!==1) throw Error('Unknown delivery format.');
  const iv=magicDecode(env.iv); if(iv.length!==12) throw Error('Invalid delivery.');
  const key=await crypto.subtle.importKey('raw',await magicDerive(secret,keyLabel),{name:'AES-GCM'},false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:magicText.encode(label)},key,magicDecode(env.ciphertext));
  return { id, value:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain)) };
}
/* v1 completion flags also meant "dismissed" and were written before durable saves.
   Reconcile against saved objects instead of trusting those ambiguous flags. */
const MAGIC_RECEIPTS_V2 = 'scrapbook-magic-receipts-v2';
const MAGIC_AUTO = 'scrapbook-magic-auto-save-v1';
function magicAuto() { return magicGet(MAGIC_AUTO, false) === true; }
function magicReceipt(it, outcome) {
  if (!it || !it.magicId) return;
  const seen = magicGet(MAGIC_RECEIPTS_V2, {});
  seen[it.magicId] = outcome;
  if (!magicSet(MAGIC_RECEIPTS_V2, seen)) magic.status = 'Delivery receipts could not be saved. Your pages will be checked again on the next visit.';
}
const magicSameStory = (m,it) => m.when && m.when.date === it.date && String(m.title).trim() === it.title.trim() && String(m.story).trim() === it.story.trim();
async function magicDigest(blob) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), x => x.toString(16).padStart(2,'0')).join('');
}
async function magicPhotoDigest(photo) {
  if (photo.sourceDigest) return photo.sourceDigest;
  if (!LocalPhotos.dbp || !photo.asset) return '';
  const blob = await new Promise((resolve,reject) => {
    const tx = LocalPhotos.dbp.transaction('blobs'), r = tx.objectStore('blobs').get(photo.asset);
    tx.oncomplete = () => resolve(r.result); tx.onerror = tx.onabort = () => reject(tx.error);
  });
  return blob ? magicDigest(blob) : '';
}
async function magicCollect(id,value) {
  if (!Array.isArray(value) || !value.length || value.length > 30) throw Error('Incomplete daily memories.');
  const items = ibFromJSON(value,'magic');
  const expectedPictures = value.reduce((n,v) => n + (Array.isArray(v.images) ? v.images.length : 0) + (typeof v.image === 'string' ? 1 : 0), 0);
  if (!items.length || items.filter(x => x.kind === 'pic').length !== expectedPictures) throw Error('A picture could not be read.');
  const seen = magicGet(MAGIC_RECEIPTS_V2, {}), destinations = new Map(); let n = 0;
  for (let i=0; i<items.length; i++) {
    const it = items[i]; it.magicId = id+'.'+i; it.magicPacket = id;
    if (it.kind === 'story') {
      const existing = Array.from(S.memories.entries()).find(([mid,m]) => m.magicId === it.magicId || magicSameStory(m,it));
      const waiting = IB.items.find(x => x.kind === 'story' && (x.magicId === it.magicId || (x.date === it.date && x.title === it.title && x.story === it.story)));
      destinations.set(it.key, existing ? 'mem:'+existing[0] : waiting ? waiting.key : seen[it.magicId] === 'dismissed' ? 'collection' : it.key);
      if (existing) continue; // Includes trash: never recreate a page Lana deleted.
    }
    if (IB.items.some(x => x.magicId === it.magicId)) continue;
    if (seen[it.magicId] === 'dismissed') continue;
    if (it.kind === 'aff' && Array.from(S.affirmations.values()).some(a => a.magicId === it.magicId || (a.date === it.date && ibNorm(a.text) === ibNorm(it.text)))) continue;
    if (it.kind === 'pic') {
      it.goes = destinations.get(it.goes) || it.goes; it.chosen = true;
      it.sourceDigest = await magicDigest(it.blob);
      if (it.goes.startsWith('mem:')) {
        const m = S.memories.get(it.goes.slice(4));
        if (m && m.deleted) continue;
        let duplicate = false;
        for (const ref of (m && m.photos) || []) {
          const p = S.photos.get(ref.pid);
          if (p && (p.magicId === it.magicId || await magicPhotoDigest(p) === it.sourceDigest)) { duplicate = true; break; }
        }
        if (duplicate) continue;
      } else if (it.goes === 'collection' && Array.from(S.photos.values()).some(p => p.magicId === it.magicId)) continue;
    }
    const result = ibAdd([it]); n += result.added;
  }
  await InboxDisk.save(); // Never call this packet received until the queue is durable.
  return n;
}
function magicPanel() {
  if(!magicSecret()) return '<div class="note-box"><b>Daily Memory Magic</b><p>Connect your private delivery once using the link Bluey sends you. Then your stories and pictures arrive here, ready to add.</p></div>';
  return '<div class="paper-card form"><h3>Little moments, delivered with love</h3><p class="comp-note">'+esc(magic.status||'Your private scrapbook inbox is connected. New memories appear here when you open your scrapbook.')+'</p><button class="btn wide ghost" data-act="magic-refresh">'+icon('heart')+' Check for new memories</button><p class="comp-note">Daily saving: '+(magicAuto()?'automatic on this device':'waiting for your Add confirmation')+'</p><button class="linkbtn" data-act="magic-auto">'+(magicAuto()?'Turn off automatic daily saving':'Turn on automatic daily saving')+'</button><button class="linkbtn" data-act="magic-retry">Recover items set aside</button><button class="linkbtn" data-act="magic-disconnect">Disconnect private delivery</button></div>';
}
async function magicSync(force) {
  if(!magicSecret()||!S.ready||!InboxDisk.ready||IB.busy||magic.busy||document.hidden||!window.crypto||!crypto.subtle)return;
  if(!force && Date.now()-magic.last<120000)return;
  magic.busy=true; magic.last=Date.now(); let n=0,fail=0;
  try{
    const secret=magicSecret();
    const manifest=await magicOpen(secret,'scrapbook-index-v1','scrapbook-index-key-v1');
    if(!manifest.value||!Array.isArray(manifest.value.dates)||manifest.value.dates.length>5000)throw Error('Invalid delivery list.');
    const dates=Array.from(new Set(manifest.value.dates.filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)))).sort();
    for(const date of dates){
      if(magicSecret()!==secret)break;
      const label='scrapbook-day-v1:'+date;
      const id=await magicID(secret,label);
      if(magic.loaded.has(id))continue;
      try{const packet=await magicOpen(secret,label,'scrapbook-key-v1:'+date); if(magicSecret()!==secret)break;n+=await magicCollect(packet.id,packet.value);magic.loaded.add(id);}
      catch(_){fail++;}
    }
    const waiting=IB.items.filter(x=>x.src==='magic').length;
    magic.status=fail?'Some memories are still on their way. Your existing pages are safe; please check again later.':waiting?'A little happiness is waiting for you — '+waiting+' '+(waiting===1?'item':'items')+' ready to add.':'No new items are waiting. Saved pages and items you set aside stay on this device.';
    if(n)toast('New memories and pictures are safely waiting in your inbox ♥','ok',4500);
  }catch(_){fail++;magic.status='Your private delivery is unavailable at the moment. Your existing memories are safe. Please check again later.';}
  finally{magic.busy=false;if((S.route.name==='home'||S.route.name==='inbox')&&!isTyping()&&!document.querySelector('#modal-root > *, #drawer-root > *'))render();}
  if (magicAuto() && !document.hidden && !isTyping() && !S.edit && !document.querySelector('#modal-root > *, #drawer-root > *')) {
    const result = await inboxCommit({magicOnly:true});
    if (result && !IB.items.some(x=>x.src==='magic') && !fail) { magic.status = 'Your daily memories are saved on this device.'; if (S.route.name === 'home' || S.route.name === 'inbox') render(); }
  }
}
ACT['magic-refresh']=()=>magicSync(true);
ACT['magic-auto']=async()=>{
  if (magic.busy || IB.busy) return;
  const enable = !magicAuto();
  if (enable && !await confirmBox('Save daily memories automatically?', 'Selected private daily deliveries will be added when this paired scrapbook is open. Other things you share still wait for your Add confirmation. You can turn this off any time.', 'Turn on')) return;
  if (!magicSet(MAGIC_AUTO, enable)) { toast('This preference could not be saved.', 'warn'); return; }
  render(); if (enable) await magicSync(true);
};
ACT['magic-retry']=async()=>{
  if (IB.busy || magic.busy) return;
  const seen = magicGet(MAGIC_RECEIPTS_V2, {});
  for (const key of Object.keys(seen)) if (seen[key] === 'dismissed') seen[key] = 'retry';
  if (!magicSet(MAGIC_RECEIPTS_V2, seen)) { toast('Recovery could not be saved. Please try again.', 'warn'); return; }
  magic.loaded.clear(); await magicSync(true);
};
ACT['magic-disconnect']=async()=>{if(await confirmBox('Disconnect daily delivery?','Your existing scrapbook and saved pages stay exactly as they are. You can reconnect with your private link.','Disconnect')){try{localStorage.removeItem(MAGIC_KEY);}catch(_){} magic.loaded.clear();magic.status='';render();}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.ready)magicSync(false);});
