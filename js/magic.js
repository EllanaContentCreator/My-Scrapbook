/* Daily Memory Magic: read-only, authenticated, encrypted deliveries.
   Original pages and backups are never replaced. Only an explicit Add saves a page. */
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
function magicReceipt(it) {
  if (!it || !it.magicId) return;
  const seen=magicGet(MAGIC_RECEIPTS,{}); seen[it.magicId]=true;
  if(!magicSet(MAGIC_RECEIPTS,seen)) return;
  magicCheckDone(it.magicPacket,seen);
}
function magicCheckDone(id,seen) {
  if(!id || !magic.counts.has(id)) return;
  const n=magic.counts.get(id);
  if(Array.from({length:n},(_,i)=>!!seen[id+'.'+i]).every(Boolean)){
    const done=magicGet(MAGIC_DONE,{});done[id]=true;magicSet(MAGIC_DONE,done);
  }
}
function magicCollect(id,value) {
  if(!Array.isArray(value)||!value.length||value.length>30) throw Error('Incomplete daily memories.');
  const items=ibFromJSON(value,'magic');
  if(!items.length) throw Error('Nothing to bring in.');
  magic.counts.set(id,items.length);
  let seen=magicGet(MAGIC_RECEIPTS,{}), n=0;
  const destinations=new Map();
  for(let i=0;i<items.length;i++){
    const it=items[i]; it.magicId=id+'.'+i; it.magicPacket=id;
    if(it.kind==='story'){
      const existing=Array.from(S.memories.values()).find(m=>!m.deleted&&ibNorm(m.title)===ibNorm(it.title)&&ibNorm(m.story)===ibNorm(it.story));
      const waiting=IB.items.find(x=>x.kind==='story'&&ibNorm(x.title)===ibNorm(it.title)&&ibNorm(x.story)===ibNorm(it.story));
      if(existing) destinations.set(it.key,'mem:'+existing.id);
      else if(waiting) destinations.set(it.key,waiting.key);
      else destinations.set(it.key,it.key);
    }
    if(seen[it.magicId]) continue;
    if(IB.items.some(x=>x.magicId===it.magicId)) continue;
    if(it.kind==='pic'&&destinations.has(it.goes)){
      it.goes=destinations.get(it.goes);it.chosen=true;
      if(it.goes.startsWith('mem:')){
        const m=S.memories.get(it.goes.slice(4));
        if(m&&(m.photos||[]).some(p=>ibNorm(p.caption)===ibNorm(it.caption)&&!!it.caption)){
          seen[it.magicId]=true; continue;
        }
      }
    }
    const result=ibAdd([it]);
    if(result.dups){seen[it.magicId]=true;}else n+=result.added;
  }
  magicSet(MAGIC_RECEIPTS,seen);magicCheckDone(id,seen);
  return n;
}
function magicPanel() {
  if(!magicSecret()) return '<div class="note-box"><b>Daily Memory Magic</b><p>Connect your private delivery once using the link Bluey sends you. Then your stories and pictures arrive here, ready to add.</p></div>';
  return '<div class="paper-card form"><h3>Little moments, delivered with love</h3><p class="comp-note">'+esc(magic.status||'Your private scrapbook inbox is connected. New memories appear here when you open your scrapbook.')+'</p><button class="btn wide ghost" data-act="magic-refresh">'+icon('heart')+' Check for new memories</button><button class="linkbtn" data-act="magic-disconnect">Disconnect private delivery</button></div>';
}
async function magicSync(force) {
  if(!magicSecret()||!S.ready||magic.busy||document.hidden||!window.crypto||!crypto.subtle)return;
  if(!force && Date.now()-magic.last<120000)return;
  magic.busy=true; magic.last=Date.now(); let n=0,fail=0;
  try{
    const secret=magicSecret();
    const manifest=await magicOpen(secret,'scrapbook-index-v1','scrapbook-index-key-v1');
    if(!manifest.value||!Array.isArray(manifest.value.dates)||manifest.value.dates.length>5000)throw Error('Invalid delivery list.');
    const dates=Array.from(new Set(manifest.value.dates.filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)))).sort();
    const done=magicGet(MAGIC_DONE,{});
    for(const date of dates){
      if(magicSecret()!==secret)break;
      const label='scrapbook-day-v1:'+date;
      const id=await magicID(secret,label);
      if(done[id]||magic.loaded.has(id))continue;
      try{const packet=await magicOpen(secret,label,'scrapbook-key-v1:'+date); if(magicSecret()!==secret)break;n+=magicCollect(packet.id,packet.value);magic.loaded.add(id);}
      catch(_){fail++;}
    }
    const waiting=IB.items.filter(x=>x.src==='magic').length;
    magic.status=fail?'Some memories are still on their way. Your existing pages are safe; please check again later.':waiting?'A little happiness is waiting for you — '+waiting+' '+(waiting===1?'item':'items')+' ready to add.':'You’re all caught up. Enjoy your lovely memories!';
    if(n)toast('New memories from Bluey are waiting in your inbox ♥','ok',4500);
  }catch(_){magic.status='Your private delivery is unavailable at the moment. Your existing memories are safe. Please check again later.';}
  finally{magic.busy=false;if((S.route.name==='home'||S.route.name==='inbox')&&!isTyping()&&!document.querySelector('#modal-root > *, #drawer-root > *'))render();}
}
ACT['magic-refresh']=()=>magicSync(true);
ACT['magic-disconnect']=async()=>{if(await confirmBox('Disconnect daily delivery?','Your existing scrapbook and saved pages stay exactly as they are. You can reconnect with your private link.','Disconnect')){try{localStorage.removeItem(MAGIC_KEY);}catch(_){} magic.loaded.clear();magic.status='';render();}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.ready)magicSync(false);});
