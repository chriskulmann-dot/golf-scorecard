importScripts('opengc-core.js');
const core=GolfbagOpenGC;
let current, queue=Promise.resolve();
async function unpack(file){
 if(!(file instanceof Blob)||file.size>100e6)throw Error('size');
 let stream=file.stream();const sig=new Uint8Array(await file.slice(0,2).arrayBuffer());
 if(sig[0]===31&&sig[1]===139){if(typeof DecompressionStream!=='function')throw Error('gzip');stream=stream.pipeThrough(new DecompressionStream('gzip'));}
 let size=0;const limited=stream.pipeThrough(new TransformStream({transform(chunk,controller){size+=chunk.byteLength;if(size>180e6)throw Error('size');controller.enqueue(chunk);}}));
 const raw=JSON.parse(await new Response(limited).text());
 const db=raw.schema===core.schema?raw:core.build(raw);
 if(!core.validate(db))throw Error('invalid');
 // Ignore cached eligibility and duplicate flags supplied by a processed file.
 const groups=new Map(),key=c=>core.norm(c.country)+'|'+core.norm(c.name);
 for(const c of db.courses){
  delete c.attribution;
  c.coords=core.validPoint(c.coords)?c.coords:null;
  groups.set(key(c),(groups.get(key(c))||0)+1);
  for(const t of c.tees)for(const v of t.variants)v.eligible=!!core.validateShape(c,t,v);
 }
 for(const c of db.courses)c.sameName=groups.get(key(c))>1;
 return db;
}
function access(mode,value){return new Promise((resolve,reject)=>{
 const open=indexedDB.open(new URL(self.location.href).searchParams.has('demo')?'golfbag-rheini-demo-opengc':'golfbag-opengc-catalog-v1',1);
 open.onupgradeneeded=()=>open.result.createObjectStore('catalog');
 open.onerror=()=>reject(open.error);
 open.onsuccess=()=>{
  const db=open.result;
  try{
   const tx=db.transaction('catalog',mode), store=tx.objectStore('catalog'), req=mode==='readwrite'?store.put(value,'current'):store.get('current');
   tx.oncomplete=()=>{db.close();resolve(req.result);};
   tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error('storage'));};
  }catch(e){db.close();reject(e);}
 };
});}
function state(db){
 const countries=[...new Set(db.courses.map(c=>c.country))];
 return {db,meta:{count:db.courses.length,exportedAt:db.exportedAt,countries},index:null,aliases:null};
}
async function load(){
 if(current!==undefined)return current;
 const v=await access('readonly');
 current=v?state(await unpack(v instanceof Blob?v:new Blob([JSON.stringify(v)]))):null;
 return current;
}
async function ingest(file,allowOlder){
 const db=await unpack(file), old=current??await load();
 if(old&&Date.parse(db.exportedAt)<Date.parse(old.db.exportedAt)&&!allowOlder)return {older:true,exportedAt:db.exportedAt};
 const fresh=state(db), compact=new Blob([JSON.stringify(db)],{type:'application/json'});
 const stored=typeof CompressionStream==='function'?await new Response(compact.stream().pipeThrough(new CompressionStream('gzip'))).blob():compact;
 await access('readwrite',stored);
 current=fresh;
 return {meta:fresh.meta,bytes:stored.size};
}
function query(s,filter,aliases){
 if(!s)return {total:0,rows:[]};
 const key=JSON.stringify(aliases||{});
 if(!s.index||s.aliases!==key){s.index=core.prepare(s.db,aliases);s.aliases=key;}
 const found=core.search(s.index,filter);
 return {...found,rows:found.rows.map(c=>({...c,attribution:s.db.credits[c.credit]}))};
}
self.onmessage=e=>{
 const {id,type,file,filter,aliases,allowOlder}=e.data;
 queue=queue.then(async()=>{
  try{
   let result;
   if(type==='import')result=await ingest(file,allowOlder);
   else{
    const s=await load();
    if(type==='meta')result=s?.meta??null;
    else if(type==='search')result=query(s,filter,aliases);
    else if(type==='points')result=s?s.db.courses.filter(c=>c.coords).map(({id,name,country,city,coords})=>({id,name,country,city,coords})):[];
    else if(type==='export'&&s)result=new Blob([JSON.stringify({...s.db,courses:s.db.courses.map(c=>({...c,attribution:s.db.credits[c.credit]}))})],{type:'application/json'});
    else throw Error('invalid');
   }
   self.postMessage({id,result});
  }catch(err){self.postMessage({id,error:String(err.message||err)});}
 });
};
