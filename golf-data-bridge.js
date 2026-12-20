/* Shared bridge for explicit user-triggered management of local app data. */
(() => {
  const key='golfExperience1',gps=()=>globalThis.GolfbagGPSStore;
  const clone=x=>JSON.parse(JSON.stringify(x));
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const validList=(x,n)=>Array.isArray(x)&&x.length<=n&&x.every(plain);
  const safePhoto=v=>v==null||v===''||typeof v==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(v);
  function validateImport(x){
    if(!plain(x)||x.demoFixture||x.profile?.demoFixture)return false;
    if(!validList(x.courses,35000)||!validList(x.archive,30000))return false;
    if(x.courses.some(c=>typeof c.name!=='string'||c.name.length>250) ||
       x.archive.some(r=>!plain(r.c)||typeof r.c.name!=='string'))return false;
    if(own(x,'profile')&&x.profile!=null&&(!plain(x.profile)||typeof x.profile.id!=='string'||!x.profile.id.length||x.profile.id.length>180))return false;
    if(x.life!==undefined&&!validList(x.life,30000))return false;
    if(![x.avatarPhoto,x.heroPhoto,x.profile?.photo].every(safePhoto))return false;
    if(own(x,'golfPersonalV1')&&globalThis.GolfPersonal.validate(x.golfPersonalV1)!==true)return false;
    if(globalThis.GolfShotStats.validateBackup(x)!==true)return false;
    try{if(own(x,'gpsBackup'))globalThis.GolfbagGPS.validateBackup(x.gpsBackup)}catch{return false}
    return true;
  }
  async function snapshot({gps:include=true}={}){
    const frozen=clone(data);
    if(include)frozen.gpsBackup=await gps().exportBackup();
    return frozen;
  }
  let locked=false;
  async function applyMerge(next,expected){
    const logic=globalThis.GolfSafeBackup;
    if(locked||globalThis.GolfDemo.active||!validateImport(next))return false;
    locked=true;
    try{
      const stored=localStorage.getItem(key), previous=await snapshot();
      if(!logic.same(previous,expected)||localStorage.getItem(key)!==stored)return false;
      const record=clone(next);delete record.gpsBackup;
      const gpsChanged=own(next,'gpsBackup')&&!logic.same(next.gpsBackup,previous.gpsBackup);
      if(gpsChanged)await gps().restore(next.gpsBackup);
      try{
        if(localStorage.getItem(key)!==stored||!logic.same({...data,gpsBackup:previous.gpsBackup},previous))throw Error('Concurrent change');
        localStorage.setItem(key,JSON.stringify(record));
      }catch(error){
        if(gpsChanged)await gps().restore(previous.gpsBackup);
        throw error;
      }
      data=record;
      try{options();loadCourse();profileUI();renderArchive();golfBackupUI()}catch{}
      return true;
    }finally{locked=false}
  }
  async function clearPersonal(){
    if(locked||globalThis.GolfDemo.active)return false;
    locked=true;
    try {
      const stored=localStorage.getItem(key), previous=await gps().exportBackup();
      await gps().restore({version:1,unit:'m',records:{}});
      try{
        if(localStorage.getItem(key)!==stored)throw Error('Concurrent change');
        const keys=['golfbag-gps-v1','golfbag-gps-unit-v1','golfbag-survey-resume','golfBackupMeta1'];
        for(let i=0;i<window.localStorage.length;i++){
          const k=window.localStorage.key(i);
          if(k?.startsWith('golfbag-whs-goal:'))keys.push(k);
        }
        for(const k of [...keys,key])localStorage.removeItem(k);
      }catch(error){await gps().restore(previous);throw error}
      // Remove any locally buffered, shared scorecard files; public offline assets stay installed.
      try{await caches.delete('golfbag-dgv-share-v1')}catch{}
      return true;
    }finally{locked=false}
  }
  async function openRestore(x){
    if(!validateImport(x))return false;
    return (await restore({files:[new File([JSON.stringify(x)],'Golfbag.json',{type:'application/json'})]}))===true;
  }
  globalThis.GolfDataBridge=Object.freeze({snapshot,validateImport,applyMerge,clearPersonal,openRestore});
})();
