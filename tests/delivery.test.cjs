/* Node regression harness. Storage and DOM APIs are simulated; app logic is real.
   Run: node --test tests/delivery.test.cjs. Never uses a real pairing key. */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const {webcrypto} = require('node:crypto');

function disk() { return {local:new Map(), db:new Map(), quota:false, inboxFail:false, photoFail:false}; }
function fakeIDB(d) {
  return {open(name) {
    const req = {};
    queueMicrotask(() => {
      const fresh = !d.db.has(name); if (fresh) d.db.set(name,new Map());
      const stores = d.db.get(name);
      req.result = {
        createObjectStore(n) { stores.set(n,new Map()); }, close() {},
        transaction(n) {
          const tx = {error:null};
          let completed = false;
          const finish = () => { if (completed) return; completed=true; queueMicrotask(() => {
            if (d.inboxFail && name === 'my-scrapbook-inbox') { tx.error=Error('disk full'); tx.onabort?.(); }
            else tx.oncomplete?.();
          }); };
          tx.objectStore = () => ({
            get(k) { const r = {result:structuredClone(stores.get(n).get(k))}; finish(); return r; },
            put(v,k) { if (!(d.inboxFail && name === 'my-scrapbook-inbox')) stores.get(n).set(k,structuredClone(v)); finish(); }
          });
          return tx;
        }
      };
      if (fresh) req.onupgradeneeded?.(); req.onsuccess?.();
    });
    return req;
  }};
}
async function app(d=disk()) {
  const messages=[];
  const body = {appendChild(){},dataset:{},classList:{toggle(){}},style:{setProperty(){}}};
  const document={hidden:false,body,documentElement:body,addEventListener(){},querySelector(){return null;},querySelectorAll(){return [];},createElement(){return {style:{},appendChild(){},remove(){}};}};
  const c = vm.createContext({console,Blob,URL,TextEncoder,TextDecoder,Uint8Array,atob,btoa,crypto:webcrypto,structuredClone,
    setTimeout,clearTimeout,setInterval:()=>0,queueMicrotask,document,navigator:{},location:{hash:'',protocol:'https:',hostname:'test'},
    localStorage:{getItem:k=>d.local.get(k)??null,setItem(k,v){if(d.quota)throw Error('quota');d.local.set(k,v);},removeItem:k=>d.local.delete(k)},
    indexedDB:fakeIDB(d),fetch:async()=>{throw Error('offline');},pickArt:()=> 'coastal',window:{addEventListener(){},scrollTo(){},crypto:webcrypto}});
  for(const f of ['core','inbox','magic']) vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/'+f+'.js'),'utf8'),c,{filename:f+'.js'});
  c.record = m => messages.push(m);
  vm.runInContext(`toast=(m)=>{record(m);return {remove(){},textContent:''};}; render=()=>{}; go=()=>{}; setSyncBadge=()=>{}; S.ready=true; S.local=true; S.caps.assets={upload:async()=>({id:'unused'})};`,c);
  await vm.runInContext('InboxDisk.init()',c);
  const raw = d.local.get('my-scrapbook-v1');
  if(raw) { c.saved=JSON.parse(raw);vm.runInContext("COLLS.forEach(k=>{S[k]=new Map(Object.entries(saved[k]||{}));});",c); }
  c.photoUpload = async(blob,extra) => {
    if(d.photoFail)throw {code:'quota_or_state'};
    c.nextPhoto={blob,extra};
    return vm.runInContext(`(()=>{const pid=newId(); Store.put('photos',pid,{...nextPhoto.extra,asset:pid});return pid;})()`,c);
  };
  vm.runInContext('storePhotoFile=photoUpload;',c);
  return {c,d,messages,run:s=>vm.runInContext(s,c),eval:s=>JSON.parse(vm.runInContext('JSON.stringify('+s+')',c))};
}
const data = suffix => 'data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71]),Buffer.alloc(250,suffix)]).toString('base64');
const packet = (day='2026-12-14') => [{title:'A memory',date:day,story:'My original story.',images:[{image:data(1),caption:'Picture'}]},{type:'affirmation',date:day,text:'I make space for joy.'}];
async function collect(a,p=packet(),id='packet') { a.c.packet=p;return a.run(`magicCollect('${id}',packet)`); }

test('pending text, image bytes, destination and item IDs survive a fresh app session',async()=>{
  const a=await app();await collect(a);await a.run('InboxDisk.save()');const before=a.eval('IB.items.map(x=>[x.key,x.kind,x.goes])');
  const b=await app(a.d);assert.deepEqual(b.eval('IB.items.map(x=>[x.key,x.kind,x.goes])'),before);assert.equal(b.run('IB.items.find(x=>x.kind==="pic").blob.size'),254);
});
test('legacy completed/dismissed v1 flags do not hide unsaved originals',async()=>{
  const a=await app();a.d.local.set('scrapbook-magic-completed-v1',JSON.stringify({packet:true}));a.d.local.set('scrapbook-magic-receipts-v1',JSON.stringify({'packet.0':true}));
  await collect(a);assert.equal(a.run('IB.items.length'),3);assert.equal(a.d.local.get('scrapbook-magic-completed-v1'),'{"packet":true}');
});
test('legacy existing page uses its real map key when attaching a recovered picture',async()=>{
  const a=await app();a.run("S.memories.set('actual-id',{title:'A memory',story:'My original story.',when:{date:'2026-12-14'},photos:[]});");await collect(a);
  assert.equal(a.run('IB.items.find(x=>x.kind==="pic").goes'),'mem:actual-id');assert.equal(a.run('IB.items.filter(x=>x.kind==="story").length'),0);
});
test('dismissal is separate from a save and can be recovered without clearing storage',async()=>{
  const a=await app();await collect(a);a.run('ibDrop(IB.items[0],false)');await a.run('InboxDisk.save()');
  assert.equal(JSON.parse(a.d.local.get('scrapbook-magic-receipts-v2'))['packet.0'],'dismissed');assert.equal(a.run('S.memories.size'),0);
  a.run("magicSet(MAGIC_RECEIPTS_V2,{'packet.0':'retry'});");await collect(a);assert.equal(a.run('IB.items.filter(x=>x.kind==="story").length'),1);
});
test('full localStorage never reports a page saved or drops its queued story',async()=>{
  const a=await app();await collect(a);a.d.quota=true;await a.run('inboxCommit()');assert.equal(a.run('S.memories.size'),0);assert.equal(a.run('IB.items.length'),3);
  assert.ok(!a.messages.some(x=>x.startsWith('Added ')));assert.equal(a.d.local.has('scrapbook-magic-receipts-v2'),false);
});
test('picture failure and reload preserve the saved story destination; retry creates no duplicate',async()=>{
  const a=await app();await collect(a);a.d.photoFail=true;await a.run('inboxCommit()');
  assert.equal(a.run('S.memories.size'),1);assert.equal(a.run('IB.items.length'),1);assert.ok(a.run('IB.items[0].goes').startsWith('mem:'));
  a.d.photoFail=false;const b=await app(a.d);await b.run('inboxCommit()');assert.equal(b.run('S.memories.size'),1);assert.equal(b.run('S.photos.size'),1);assert.equal(b.run('Array.from(S.memories.values())[0].photos.length'),1);
  await collect(b);assert.equal(b.run('IB.items.length'),0);
});
test('a picture selected without its pending story stays waiting instead of becoming orphaned',async()=>{
  const a=await app();await collect(a);a.run('IB.items.filter(x=>x.kind!=="pic").forEach(x=>x.on=false)');await a.run('inboxCommit()');assert.equal(a.run('S.photos.size'),0);assert.equal(a.run('IB.items.length'),3);
});
test('a crash after photo metadata saved but before attachment retries the existing photo',async()=>{
  const a=await app();await collect(a);a.run('const originalSaveMem=saveMem;saveMem=()=>{throw Error("interrupted")};');await a.run('inboxCommit()');
  assert.equal(a.run('S.photos.size'),1);assert.equal(a.run('IB.items.length'),1);
  const b=await app(a.d);await b.run('inboxCommit()');assert.equal(b.run('S.photos.size'),1);assert.equal(b.run('Array.from(S.memories.values())[0].photos.length'),1);
});
test('replay deduplicates saved pages, pictures and affirmations and preserves an unrelated page',async()=>{
  const a=await app();a.run("Store.put('memories','precious',{title:'Original',story:'Unchanged',photos:[],style:{frame:'original'}})");const before=a.eval("S.memories.get('precious')");
  await collect(a);await a.run('inboxCommit()');const b=await app(a.d);await collect(b);assert.equal(b.run('IB.items.length'),0);assert.equal(b.run('S.memories.size'),2);assert.equal(b.run('S.photos.size'),1);assert.deepEqual(b.eval("S.memories.get('precious')"),before);
});
test('same words on different dates are retained as distinct daily entries',async()=>{
  const a=await app();await collect(a);await a.run('inboxCommit()');await collect(a,packet('2026-12-15'),'day2');assert.equal(a.run('IB.items.length'),3);
});
test('a deleted delivered page is respected during replay',async()=>{
  const a=await app();await collect(a);await a.run('inboxCommit()');a.run('Array.from(S.memories.values())[0].deleted=true');await collect(a);assert.equal(a.run('IB.items.length'),0);
});
test('same caption cannot suppress a different picture',async()=>{
  const a=await app();await collect(a);await a.run('inboxCommit()');const p=packet();p[0].images[0].image=data(2);await collect(a,p,'changed-picture');assert.equal(a.run('IB.items.filter(x=>x.kind==="pic").length'),1);
});
test('same original bytes already attached to a legacy page are not added twice',async()=>{
  const a=await app();a.c.bytes=new Blob([Buffer.concat([Buffer.from([137,80,78,71]),Buffer.alloc(250,1)])]);
  const digest=await a.run('magicDigest(bytes)');a.c.digest=digest;
  a.run("S.memories.set('legacy',{title:'A memory',story:'My original story.',when:{date:'2026-12-14'},photos:[{pid:'old'}]});S.photos.set('old',{sourceDigest:digest,caption:'Different caption'});");
  await collect(a);assert.equal(a.run('IB.items.filter(x=>x.kind==="pic").length'),0);
});
test('incomplete picture bytes are rejected rather than silently marking a packet received',async()=>{
  const a=await app();const p=packet();p[0].images[0].image='missing.jpg';await assert.rejects(collect(a,p));assert.equal(a.run('IB.items.length'),0);
});
test('failed durable inbox write does not mark a packet loaded',async()=>{
  const a=await app();a.d.inboxFail=true;await assert.rejects(collect(a));assert.equal(a.run('magic.loaded.size'),0);a.d.inboxFail=false;await collect(a);assert.equal(a.run('IB.items.length'),3);
});
test('automatic saving is off by default and only saves selected paired delivery items',async()=>{
  const a=await app();assert.equal(a.run('magicAuto()'),false);await collect(a);
  a.run("ibAdd([ibNew('story',{title:'Shared manually',story:'Keep waiting',src:'share'})]);");
  await a.run('inboxCommit({magicOnly:true})');assert.equal(a.run('S.memories.size'),1);assert.equal(a.run('IB.items.length'),1);assert.equal(a.run('IB.items[0].title'),'Shared manually');
});
test('turning on automatic saving needs explicit confirmation and can be turned off',async()=>{
  const a=await app();a.c.confirmBox=async()=>false;await a.run("ACT['magic-auto']()");assert.equal(a.run('magicAuto()'),false);
  a.c.confirmBox=async()=>true;await a.run("ACT['magic-auto']()");assert.equal(a.run('magicAuto()'),true);await a.run("ACT['magic-auto']()");assert.equal(a.run('magicAuto()'),false);
});
test('existing encrypted protocol round trip and staged queue work with an ephemeral test key',async()=>{
  const a=await app();a.d.local.set('scrapbook-magic-key-v1',Buffer.alloc(32,7).toString('base64url'));const files=new Map();
  for(const [label,klabel,value] of [['scrapbook-index-v1','scrapbook-index-key-v1',{dates:['2026-12-14']}],['scrapbook-day-v1:2026-12-14','scrapbook-key-v1:2026-12-14',packet()]]) {
    a.c.label=label;a.c.klabel=klabel;const name=await a.run('magicID(magicSecret(),label)');const raw=await a.run('magicDerive(magicSecret(),klabel)');
    const k=await webcrypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt']);const iv=webcrypto.getRandomValues(new Uint8Array(12));
    const ciphertext=await webcrypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(label)},k,new TextEncoder().encode(JSON.stringify(value)));
    files.set('./transfers/'+name+'.json',JSON.stringify({v:1,iv:Buffer.from(iv).toString('base64url'),ciphertext:Buffer.from(ciphertext).toString('base64url')}));
  }
  a.c.fetch=async(url,opts)=>{assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'omit');return {ok:files.has(url),text:async()=>files.get(url)};};
  await a.run('magicSync(true)');assert.equal(a.run('magic.loaded.size'),1);assert.equal(a.run('IB.items.length'),3);assert.equal(a.run('S.memories.size'),0);
  const b=await app(a.d);assert.equal(b.run('IB.items.length'),3);
  a.run('magicSet(MAGIC_AUTO,true)');await a.run('magicSync(true)');assert.equal(a.run('S.memories.size'),1);assert.equal(a.run('IB.items.length'),0);assert.equal(a.run('magic.status'),'Your daily memories are saved on this device.');
});
if(process.env.SCRAPBOOK_RECOVERY_DIR) test('all recovered real packets parse, save, reload and replay without duplicates',async()=>{
  const a=await app();const dir=process.env.SCRAPBOOK_RECOVERY_DIR;const files=fs.readdirSync(dir).filter(x=>/^scrapbook-day-.*\.json$/.test(x)).sort();
  for (const f of files) await collect(a,JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')),f);
  assert.equal(a.run('IB.items.filter(x=>x.kind==="pic").length'),9);await a.run('inboxCommit()');assert.equal(a.run('S.photos.size'),9);assert.equal(a.run('S.memories.size'),21);assert.equal(a.run('S.affirmations.size'),8);
  const b=await app(a.d);for(const f of files) await collect(b,JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')),f);assert.equal(b.run('IB.items.length'),0);assert.equal(b.run('S.photos.size'),9);
});
