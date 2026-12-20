(()=>{
  'use strict';
  const G=window.GolfbagGPS, name='golfbag-gps-v1', unitKey='golfbag-gps-unit-v1';
  let db, state={}, pending=Promise.resolve();
  const readLegacy=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f;}catch{return f;}};
  const readUnit=()=>readLegacy(unitKey,'m')==='yd'?'yd':'m';
  function tx(change){
    return new Promise((resolve,reject)=>{
      const t=db.transaction('app',change?'readwrite':'readonly'), s=t.objectStore('app');
      const r=s.get('gps');let next;
      r.onsuccess=()=>{
        const current=r.result??{version:1,records:readLegacy(name,{}),unit:readUnit()};
        try{next=change?change(current,r.result===undefined):current;if(change)s.put(next,'gps');}
        catch(e){t.abort();}
      };
      t.oncomplete=()=>resolve(next);
      t.onerror=()=>reject(t.error||Error('GPS storage'));
      t.onabort=()=>reject(t.error||Error('GPS storage'));
    });
  }
  const ready=new Promise((resolve,reject)=>{
    try{
      const r=indexedDB.open(globalThis.GolfDemo?.active?'golfbag-rheini-demo-gps':'golfbag-offline-gps',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('app');
      r.onsuccess=()=>{db=r.result;db.onversionchange=()=>db.close();resolve();};
      r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('GPS storage blocked'));
    }catch(e){reject(e);}
  }).then(async()=>{
    const x=await tx((current,initial)=>initial?G.validateBackup(current):current);
    state=x.records;
    // Keep the migrated source as a recovery copy for older builds.
    return true;
  }).catch(()=>{state=readLegacy(name,{});return false;});
  function serialize(fn){
    const op=pending.then(fn);pending=op.catch(()=>{});return op;
  }
  function save(change){
    return serialize(async()=>{
      if(!await ready){
        const next=change(readLegacy(name,state));
        localStorage.setItem(name,JSON.stringify(next));
        state=next;
        return true;
      }
      let x=await tx(current=>({...current,records:change(current.records)}));
      state=x.records;
      return true;
    });
  }
  async function exportBackup(){
    const available=await ready;
    return G.validateBackup({version:1,records:available?(await tx()).records:state,unit:readUnit()});
  }
  async function restore(x){
    if(x===undefined)return; // Old backups have no authority to clear current GPS records.
    const verified=G.validateBackup(x);
    await save(()=>verified.records);
    try{localStorage.setItem(unitKey,JSON.stringify(verified.unit));}catch{} // Optional preference only.
  }
  window.GolfbagGPSStore={ready,records:()=>state,save,exportBackup,restore};
})();
