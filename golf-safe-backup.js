(function(root,factory){
 'use strict';
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.GolfSafeBackup=api;
})(globalThis,function(root){
 'use strict';
 const format='golfbag-encrypted-backup', version=1, iterations=600000, maxBytes=32*1024*1024;
 const fields=['format','version','cipher','kdf','iterations','salt','iv','payload'];
 const E=new TextEncoder(), D=new TextDecoder('utf-8',{fatal:true});
 const aad=E.encode(JSON.stringify([format,version,'AES-256-GCM','PBKDF2-SHA256',iterations]));
 const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
 const own=(o,k)=>!!o&&Object.hasOwn(o,k);
 const key=s=>typeof s==='string'&&s.length>0&&s.length<=180&&!['__proto__','prototype','constructor'].includes(s);
 const name=x=>typeof x==='string'&&x.trim()&&x.length<=250;
 const parse=(s,max)=>{if(typeof s!=='string'||s.length>max)throw Error('size');return JSON.parse(s);};
 function safeTree(x,depth=0){
   if(depth>40)throw Error('depth');
   if(Array.isArray(x)){if(x.length>30000)throw Error('entries');for(const v of x)safeTree(v,depth+1);}
   else if(plain(x)){for(const [k,v] of Object.entries(x)){if(['__proto__','constructor','prototype'].includes(k))throw Error('unsafe key');safeTree(v,depth+1);}}
   else if(x!==null&&typeof x!=='string'&&typeof x!=='boolean'&&!Number.isFinite(x))throw Error('invalid value');
 }
 const clone=x=>JSON.parse(JSON.stringify(x));
 const normalized=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const iso=s=>{const m=/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(s??''));return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):String(s??'').slice(0,10);};
 function stable(x){
   if(Array.isArray(x))return '['+x.map(v=>v===undefined?'null':stable(v)).join(',')+']';
   if(plain(x))return '{'+Object.keys(x).filter(k=>x[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}';
   return JSON.stringify(x);
 }
 function versionOne(x){
   return plain(x)&&Object.keys(x).length===fields.length&&fields.every(k=>own(x,k))&&x.format===format&&x.version===version&&
      x.cipher==='AES-256-GCM'&&x.kdf==='PBKDF2-SHA256'&&x.iterations===iterations;
 }
 const encrypted=x=>plain(x)&&x.format===format;
 const bytes=(v,n)=>{if(typeof v!=='string'||v.length>Math.ceil(n/3)*4||v.length%4||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(v))throw Error('invalid binary');const s=root.atob(v);if(s.length>n)throw Error('size');return Uint8Array.from(s,c=>c.charCodeAt(0));};
 function b64(b){let out='';for(let i=0;i<b.length;i+=24576)out+=root.btoa(String.fromCharCode(...b.subarray(i,i+24576)));return out;}
 async function derive(pass,salt){
   if(typeof pass!=='string'||!pass.length||pass.length>1024||!root.crypto?.subtle)throw Error('password or browser');
   const bytes=E.encode(pass);
   try {
     const raw=await root.crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey']);
     return await root.crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   } finally {bytes.fill(0);}
 }
 async function seal(snapshot,password){
   if(typeof password!=='string'||Array.from(password).length<12)throw Error('password length');
   const clear=E.encode(JSON.stringify(snapshot));
   if(clear.length>maxBytes)throw Error('size');
   try{
     const salt=root.crypto.getRandomValues(new Uint8Array(16)),iv=root.crypto.getRandomValues(new Uint8Array(12));
     const k=await derive(password,salt);
     const enc=new Uint8Array(await root.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},k,clear));
     return {format,version,cipher:'AES-256-GCM',kdf:'PBKDF2-SHA256',iterations,salt:b64(salt),iv:b64(iv),payload:b64(enc)};
   } finally {clear.fill(0);}
 }
 async function unseal(x,password){
   if(!versionOne(x))throw Error('unsupported version');
   const salt=bytes(x.salt,16),iv=bytes(x.iv,12);
   if(salt.length!==16||iv.length!==12)throw Error('invalid metadata');
   const payload=bytes(x.payload,maxBytes+16);
   if(payload.length<17)throw Error('missing data');
   const k=await derive(password,salt);
   const clear=new Uint8Array(await root.crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},k,payload));
   try{return JSON.parse(D.decode(clear));}finally{clear.fill(0);}
 }
 const array=(x,n=10000)=>Array.isArray(x)&&x.length<=n;
 function validClub(c, rating=false){
   if(!plain(c)||!name(c.name)||!name(c.tee)||[c.country,c.location,c.architect,c.layout,c.layoutName].some(v=>v!=null&&typeof v!=='string')) return false;
   if(c.pars!==undefined&&(!array(c.pars,18)||![9,18].includes(c.pars.length)||c.pars.some(v=>!(v==null||v===''||v==='–'||Number.isInteger(Number(v))&&Number(v)>=3&&Number(v)<=6))))return false;
   if(c.idx!==undefined&&(!array(c.idx,18)||![9,18].includes(c.idx.length)||c.idx.some(v=>!(v==null||v===''||v==='–'||Number.isInteger(Number(v))&&Number(v)>=1&&Number(v)<=18))))return false;
   if(!rating)return true;
   // Saved tees are used by scoring; incomplete or invalid imports are not copied automatically.
   return array(c.pars,18)&&[9,18].includes(c.pars.length)&&c.pars.every(v=>Number.isInteger(Number(v))&&Number(v)>=3&&Number(v)<=6)&&
      array(c.idx,18)&&c.idx.length===c.pars.length&&c.idx.every(v=>Number.isInteger(Number(v))&&Number(v)>=1&&Number(v)<=18)&&
      new Set(c.idx.map(Number)).size===c.idx.length&&
      (c.cr==null||c.cr===''||Number(c.cr)>=20&&Number(c.cr)<=90)&&
      (c.slope==null||c.slope===''||Number.isInteger(Number(c.slope))&&Number(c.slope)>=55&&Number(c.slope)<=155);
 }
 const validRound=(r,nested=false)=>plain(r)&&validClub(r.c)&&name(r.player)&&/^\d{4}-\d{2}-\d{2}$/.test(iso(r.date))&&
    array(r.scores,18)&&r.scores.length>=1&&r.scores.every(v=>v==null||v===''||v==='–'||v==='-'||v==='X'||Number.isInteger(Number(v))&&Number(v)>=1&&Number(v)<=200)&&
    (r.ownerId==null||key(r.ownerId))&&(!r.guests||!nested&&array(r.guests,8)&&r.guests.every(x=>validRound(x,true)));
 const validLife=r=>plain(r)&&name(r.club)&&name(r.kind)&&(r.ownerId==null||key(r.ownerId))&&
    (r.photo==null||typeof r.photo==='string'&&/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(r.photo))&&
    (r.travelWhen==null||plain(r.travelWhen)&&typeof r.travelWhen.value==='string');
 const relation=(o,src,dst)=>{
   if(o.ownerId===src&&src===dst)return true;
   return false;
 };
 const label=(...xs)=>xs.filter(Boolean).join(' · ');
 function validateSnapshot(s){
   if(!plain(s)||!array(s.courses)||!array(s.archive)||
      (s.life!==undefined&&!array(s.life))||(s.friends!==undefined&&!array(s.friends)))throw Error('invalid Golfbag backup');
   safeTree(s);return s;
 }
 const categories=['courses','archive','life','friends','dgvHistory','dgvExchangeHistory','profile','personal','golfPlaceManagement','travelGeo','geoOverrides','gps'];
 const ident={
   courses:r=>JSON.stringify([normalized(r.name),normalized(r.tee)]),
   archive:r=>JSON.stringify([r.ownerId||'',normalized(r.player),iso(r.date),normalized(r.c?.name),normalized(r.c?.tee)]),
   life:r=>JSON.stringify([r.ownerId||'',normalized(r.club),r.travelWhen?.value||iso(r.date),normalized(r.kind),String(r.hole??'')]),
   friends:r=>normalized(r.name),
   dgvHistory:r=>JSON.stringify([r.ownerId,iso(r.date),normalized(r.club),r.courseCode,r.round,r.holes]),
   dgvExchangeHistory:r=>JSON.stringify([r.ownerId,r.roundId||[iso(r.date),r.recordType,normalized(r.courseName),normalized(r.eventName)]]),
   profile:r=>iso(r.date)
 };
 const ids=(r,kind)=>kind==='archive'?(r.dgvRound?.roundId?'dgv:'+r.dgvRound.roundId:r.id||r.roundId):r.id;
 const coarse={
   archive:r=>JSON.stringify([r.ownerId,iso(r.date),normalized(r.c?.name)]),
   life:r=>JSON.stringify([r.ownerId,normalized(r.club),normalized(r.kind),String(r.hole??''),String(r.travelWhen?.value||iso(r.date)).slice(0,4)])
 };
 const groupBy=(rows,fn)=>{
   const map=new Map();
   for(const row of rows){const k=fn(row);if(!k)continue;if(!map.has(k))map.set(k,[]);map.get(k).push(row);}
   return map;
 };
 const same=(a,b)=>stable(a)===stable(b);
 function plan(local,incoming){
   validateSnapshot(local);validateSnapshot(incoming);
   const src=incoming.profile?.id, dst=local.profile?.id, sameProfile=key(src)&&key(dst)&&src===dst;
   const entries=[];
   function basic(kind,accepted,describe){
      const existing=local[kind]||[], proposed=incoming[kind]||[];
      const oldBy=groupBy(existing.filter(plain),ident[kind]),oldId=groupBy(existing.filter(plain),r=>ids(r,kind));
      const newBy=groupBy(proposed.filter(plain),ident[kind]),newId=groupBy(proposed.filter(plain),r=>ids(r,kind));
      const oldCoarse=coarse[kind]?groupBy(existing.filter(plain),coarse[kind]):null;
      for(const [index,row] of proposed.entries()){
         const extId=plain(row)?ids(row,kind):null;
         const base={kind,index,label:plain(row)?describe(row):String(index+1),row};
         if(!accepted(row)){entries.push({...base,status:'skipped'});continue;}
         const oldExact=[...new Set([...(extId?oldId.get(extId)||[]:[]),...oldBy.get(ident[kind](row))||[]])];
         if(oldExact.some(x=>same(x,row))){entries.push({...base,status:'same'});continue;}
         if(oldExact.length>1||newBy.get(ident[kind](row))?.length>1||(extId&&newId.get(extId)?.length>1)){
           entries.push({...base,status:'ambiguous'});continue;
         }
         if(oldExact.length===1){
           if(kind==='courses'&&oldExact[0].country&&row.country&&normalized(oldExact[0].country)!==normalized(row.country)){
             entries.push({...base,status:'ambiguous'});continue;
           }
           entries.push({...base,status:'conflict',old:oldExact[0],at:existing.indexOf(oldExact[0])});
         }else{
           const close=oldCoarse?.get(coarse[kind](row))||[];
           const ambiguous=close.some(old=>{
             const oldKey=ids(old,kind);
             if(extId&&oldKey&&extId!==oldKey)return false;
             if(kind==='archive')return true;
             const date=String(row.travelWhen?.value||iso(row.date)), oldDate=String(old.travelWhen?.value||iso(old.date));
             return !date||!oldDate||date.startsWith(oldDate)||oldDate.startsWith(date);
           });
           entries.push({...base,status:ambiguous?'ambiguous':'new'});
         }
      }
   }
   basic('courses',r=>validClub(r,true)&&!/^Demoplatz \(fiktiv\)$/i.test(r.name),r=>label(r.name,r.tee,r.location,r.country));
   basic('archive',r=>sameProfile&&validRound(r)&&relation(r,src,dst)&&(!r.guests?.some(g=>g.ownerId&&g.ownerId!==src)),
     r=>label(iso(r.date),r.c?.name,r.c?.tee,r.player));
   basic('life',r=>sameProfile&&validLife(r)&&relation(r,src,dst),r=>label(r.travelWhen?.value||iso(r.date),r.club,r.kind));
   basic('friends',r=>sameProfile&&plain(r)&&key(r.id)&&name(r.name)&&!r.deleted,r=>label(r.name));
   function compareField(kind,id,row,old){
     entries.push({kind,id,label:id,row,old,status:old===undefined?'new':same(row,old)?'same':'conflict'});
   }
   function compareList(field,path,proposed,existing,identity,describe){
     if(!Array.isArray(proposed)||(existing!==undefined&&!Array.isArray(existing)))return;
     const old=groupBy(existing||[],identity),fresh=groupBy(proposed,identity);
     for(const row of proposed){
       const id=identity(row), prior=id?old.get(id)||[]:[], candidates=id?fresh.get(id)||[]:[];
       const status=!id?'skipped':prior.length>1||candidates.length>1?'ambiguous':
         prior.length?(same(prior[0],row)?'same':'conflict'):'new';
       entries.push({kind:field,path,id,label:describe(row)||id||path.at(-1),row,old:prior[0],status,at:prior.length?(existing||[]).indexOf(prior[0]):-1});
     }
   }
   const byId=x=>key(x?.id)?x.id:'';
   function compareDict(field,path,proposed,existing,describe){
     if(!plain(proposed)||(existing!==undefined&&!plain(existing)))return;
     for(const [id,row] of Object.entries(proposed)){
       const old=own(existing,id)?existing[id]:undefined;
       entries.push({kind:field,path,id,label:describe(row)||id,row,old,status:old===undefined?'new':same(old,row)?'same':'conflict'});
     }
   }
   if(sameProfile){
     for(const kind of ['dgvHistory','dgvExchangeHistory']){
       if(!array(incoming[kind]||[])||!array(local[kind]||[]))continue;
       basic(kind,r=>plain(r)&&r.ownerId===src&&/^\d{4}-\d{2}-\d{2}$/.test(iso(r.date))&&name(r.club||r.courseName),
          r=>label(iso(r.date),r.club||r.courseName,r.event||r.eventName));
     }
     compareList('profile',['profile','hcpHistory'],incoming.profile?.hcpHistory,local.profile?.hcpHistory,
       r=>plain(r)&&/^\d{4}-\d{2}-\d{2}$/.test(iso(r.date))&&Number.isFinite(r.hcp)&&r.hcp>=-10&&r.hcp<=54?iso(r.date):'',r=>label(r?.date,Number.isFinite(r?.hcp)?'HCP '+r.hcp:''));
     const p=incoming.golfPersonalV1?.[src], q=local.golfPersonalV1?.[dst];
     if(plain(p)){
       const path=['golfPersonalV1',src];
       for(const id of ['missions','birdiebook','clubs','formats']){
         compareList('personal',[...path,id],p[id],q?.[id],
           id==='birdiebook'?r=>typeof r?.key==='string'&&Number.isInteger(r.hole)?JSON.stringify([r.key,r.hole]):'':byId,
           r=>label(r?.name||r?.title||r?.model,Number.isInteger(r?.hole)?'#'+r.hole:''));
       }
       compareList('personal',[...path,'fairway'],p.fairway,q?.fairway,
         r=>r?.source==='round'&&typeof r.roundRef==='string'&&r.roundRef?r.roundRef:byId(r),r=>label('Fairway',r?.name,r?.date));
       compareDict('personal',[...path,'diary','notes'],p.diary?.notes,q?.diary?.notes,x=>label(x?.name,x?.date));
       compareList('personal',[...path,'diary','wishes'],p.diary?.wishes,q?.diary?.wishes,
         x=>normalized(x?.name)&&JSON.stringify([normalized(x.name),normalized(x.country)]),x=>label(x?.name,x?.country));
     }
     if(plain(incoming.golfPlaceManagement?.[src])){
       entries.push({kind:'golfPlaceManagement',path:['golfPlaceManagement'],id:src,label:'Golfplatzverwaltung / Course management',
        row:incoming.golfPlaceManagement[src],old:local.golfPlaceManagement?.[src],
        status:!own(local.golfPlaceManagement,src)?'new':same(local.golfPlaceManagement[src],incoming.golfPlaceManagement[src])?'same':'conflict'});
     }
     compareDict('travelGeo',['travelGeo',src],incoming.travelGeo?.[src],local.travelGeo?.[src],x=>x?.name);
     compareDict('geoOverrides',['geoOverrides'],incoming.geoOverrides,local.geoOverrides,x=>label(x?.city,x?.country));
   }
   if(sameProfile&&plain(incoming.gpsBackup?.records)){
      for(const [id,row] of Object.entries(incoming.gpsBackup.records))compareField('gps',id,row,local.gpsBackup?.records?.[id]);
   }
   // An explicit replacement must refer to exactly one incoming row as well as one local row.
   const replaces=groupBy(entries.filter(x=>x.status==='conflict'&&x.at>=0),
     x=>JSON.stringify([x.kind,x.path||null,x.at]));
   for(const rows of replaces.values())if(rows.length>1)for(const e of rows)e.status='ambiguous';
   return {local,incoming,sameProfile,entries};
 }
 function merged(p,selected){
   const next=clone(p.local);
   const owner=next.profile?.id;
   for(const row of p.entries){
      if(!selected.has(row)||!['new','conflict'].includes(row.status))continue;
      const r=clone(row.row);
      if(row.kind==='gps'){
         if(!p.sameProfile)throw Error('account');
         next.gpsBackup??={version:1,records:{},unit:'m'};
         next.gpsBackup.records[row.id]=r;
      }else if(row.path){
         if(!p.sameProfile)throw Error('account');
         let obj=next;
         if(row.path[0]==='golfPersonalV1'&&row.path[2]==='diary'){
           obj.golfPersonalV1??={};obj.golfPersonalV1[owner]??={};
           obj.golfPersonalV1[owner].diary??={notes:{},wishes:[]};
         }
         const list=Number.isInteger(row.at);
         for(const [index,k] of row.path.entries()){
           if(!key(k))throw Error('field');
           obj[k]??=list&&index===row.path.length-1?[]:{};
           obj=obj[k];
         }
         if(list){if(row.at>=0)obj[row.at]=r;else obj.push(r);}
         else obj[row.id]=r;
      }else{
         next[row.kind]??=[];
         if(row.status==='conflict')next[row.kind][row.at]=r;
         else next[row.kind].push(r);
      }
   }
   safeTree(next);return next;
 }
 const text=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
 const button=(s,fn)=>{const n=text('button',s);n.type='button';n.className='secondary';n.onclick=fn;return n;};
 const isoStamp=()=>new Date().toISOString().slice(0,10);
 function download(obj,extension){
   const a=text('a'),url=URL.createObjectURL(new Blob([JSON.stringify(obj)],{type:'application/json'}));
   a.href=url;a.download='Die-Welt-im-Golfbag-Backup-'+isoStamp()+extension;document.body.append(a);
   a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function mount(host,adapter){
   const t=(de,en)=>(adapter.lang?.()||document.documentElement.lang)==='en'?en:de;
   const shell=text('section');shell.className='gsb-panel';
   const p=text('p',t('Alles bleibt auf diesem Gerät. Die Sicherung enthält deinen persönlichen Golfbag-Datenbestand, nicht den separat geladenen OpenGC-Katalog.',
     'Everything stays on this device. The backup includes your personal Golfbag data, not the separately downloaded OpenGC catalog.'));
   const outStatus=text('p'),status=text('p');for(const e of [outStatus,status]){e.setAttribute('role','status');e.setAttribute('aria-live','polite');}
   const exportBox=text('details'),importBox=text('details');
   const title=(host,de,en)=>host.append(text('summary',t(de,en)));
   title(exportBox,'Verschlüsselte Sicherung erstellen','Create encrypted backup');
   title(importBox,'Sicherung prüfen oder zusammenführen','Preview or merge a backup');
   function input(host,label,type,auto){
     const l=text('label',label),n=text('input');n.type=type;
     if(auto)n.autocomplete=auto;
     if(type==='password'){n.minLength=12;n.maxLength=1024;}
     l.append(n);host.append(l);return n;
   }
   exportBox.append(text('p',t('Nutze ein langes, einzigartiges Passwort oder eine Passphrase. Ohne dieses Passwort ist die Datei nicht wiederherstellbar. Die App speichert das Passwort nicht.',
     'Use a long, unique password or passphrase. The file cannot be recovered without it. The app does not store the password.')));
   const password=input(exportBox,t('Neues Passwort (mindestens 12 Zeichen)','New password (at least 12 characters)'),'password','new-password');
   const again=input(exportBox,t('Passwort wiederholen','Confirm password'),'password','new-password');
   const save=button(t('Verschlüsselt exportieren','Export encrypted backup'),async()=>{
      if(busy)return;
      if(!root.crypto?.subtle){outStatus.textContent=t('Verschlüsselung ist in diesem Browserkontext nicht verfügbar.','Encryption is unavailable in this browser context.');return;}
      if(password.value!==again.value||Array.from(password.value).length<12){
        outStatus.textContent=t('Die Passwörter müssen übereinstimmen und mindestens 12 Zeichen haben.','Passwords must match and have at least 12 characters.');return;
      }
      let secret=password.value;
      password.value=again.value='';setBusy(true);
      outStatus.textContent=t('Sicherung wird verschlüsselt …','Encrypting backup…');
      try {
        const x=await adapter.getSnapshot();
        download(await seal(x,secret),'.golfbag');
        outStatus.textContent=t('Verschlüsselte Sicherung erstellt.','Encrypted backup created.');
        try{adapter.onExport?.();}catch{}
      } catch{outStatus.textContent=t('Sicherung fehlgeschlagen. Lokale Daten wurden nicht verändert.','Backup failed. Local data was not changed.');}
      finally{secret='';setBusy(false);}
   });
   exportBox.append(save,outStatus);
   const file=input(importBox,t('Sicherungsdatei auswählen (.json oder .golfbag)','Choose backup file (.json or .golfbag)'),'file');
   file.accept='.json,.golfbag,application/json';
   const unlock=input(importBox,t('Passwort der Sicherung (nur für verschlüsselte Dateien)','Backup password (encrypted files only)'),'password','off');
   unlock.removeAttribute('minlength');
   const results=text('div');results.className='gsb-results';
   const check=button(t('Datei prüfen','Preview file'),preview);
   importBox.append(check,status,results);
   shell.append(p,exportBox,importBox);
   host.replaceChildren(shell);
   let pending=null,undo=null,busy=false;
   function setBusy(b){busy=b;save.disabled=check.disabled=file.disabled=unlock.disabled=password.disabled=again.disabled=b;results.setAttribute('aria-busy',String(b));}
   const statuses={
     new:['Neu','New'],same:['Identisch','Identical'],conflict:['Abweichung','Conflict'],
     ambiguous:['Nicht eindeutig · nicht importiert','Ambiguous · not imported'],skipped:['Nicht übernommen','Not imported']
   };
   const labels={
     courses:['Abschläge und Plätze','Tees and courses'],archive:['Archivierte Scorekarten','Archived scorecards'],
     life:['Besuche und Erfolge','Visits and achievements'],friends:['Freunde','Friends'],
     dgvHistory:['DGV-Runden','DGV rounds'],dgvExchangeHistory:['DGV-Verlauf','DGV history'],profile:['Persönlicher HCP-Verlauf','Personal handicap history'],
     personal:['Missionen, Birdiebook, Tagebuch und weitere persönliche Module','Missions, Birdiebook, diary and other personal modules'],
     golfPlaceManagement:['Golfplatzverwaltung','Course management'],travelGeo:['Reise-Zuordnungen','Travel mappings'],
     geoOverrides:['Geografische Angaben','Geographic details'],gps:['GPS-Karten und Vermessungen','GPS maps and surveys']
   };
   file.onchange=()=>{pending=null;unlock.value='';status.textContent='';showUndo();};
   const labelPair=p=>t(...p);
   function showUndo(){
     results.replaceChildren();
     if(!undo)return;
     const u=button(t('Letzte Zusammenführung rückgängig machen','Undo last merge'),async()=>{
       if(busy||!undo)return;
       setBusy(true);
       try{
         const current=await adapter.getSnapshot();
         if(!same(current,undo.after))throw Error('stale');
         if(await adapter.applyMerge(undo.before,undo.after)!==true)throw Error('write');
         undo=null;pending=null;showUndo();
         status.textContent=t('Der Stand vor der Zusammenführung ist wiederhergestellt.','The pre-merge state has been restored.');
       }catch{
         status.textContent=t('Rückgängig nicht möglich, weil sich die Daten geändert haben oder der Speicher nicht erreichbar ist. Falls vorhanden, nutze deine vorherige Sicherung.','Undo is unavailable because the data changed or storage is unavailable. Use your earlier backup if available.');
       }finally{setBusy(false);}
     });
     results.append(u);
   }
   async function preview(){
     if(busy||!file.files?.[0])return;
     setBusy(true);pending=null;results.replaceChildren();
     status.textContent=t('Datei wird lokal geprüft …','Checking file locally…');
     let secret=unlock.value;unlock.value='';
     try{
       const f=file.files[0];
       if(f.size>Math.ceil((maxBytes+16)/3)*4+4096)throw Error('size');
       const wrapped=parse(await f.text(),Math.ceil((maxBytes+16)/3)*4+4096);
       const incoming=encrypted(wrapped)?await unseal(wrapped,secret):wrapped;
       if(!encrypted(wrapped)&&f.size>maxBytes)throw Error('size');
       const source=validateSnapshot(incoming);
       if(adapter.validateImport?.(source)===false)throw Error('validation');
       const local=await adapter.getSnapshot();
       pending=plan(local,source);
       status.textContent=t('Vorschau erstellt. Noch wurde nichts geändert.','Preview ready. Nothing has changed yet.');
       showPlan();
     }catch{
       showUndo();
       status.textContent=t('Sicherung nicht lesbar. Prüfe die Datei und bei einer verschlüsselten Sicherung das Passwort.',
         'Cannot open backup. Check the file and, for an encrypted backup, its password.');
     }finally{secret='';setBusy(false);}
   }
   function snapshotView(x){
      return JSON.stringify(x,(k,v)=>typeof v==='string'&&v.startsWith('data:image/')?
        t('[Foto, ','[Photo, ')+Math.round(v.length/1024)+' KB]':v,2);
   }
   function showPlan(){
     showUndo();
     const preview=pending, selected=new Set();
     if(!preview)return;
     if(!preview.sameProfile)results.append(text('p',t(
       'Die Profil-ID weicht ab oder fehlt. Nur Platzdaten können zusammengeführt werden. Für den Profilumzug kann die ganze Sicherung wiederhergestellt werden.',
       'Profile ID differs or is missing. Only course data can be merged. To move the profile, use full restoration.')));
     const rows=categories.map(k=>[k,preview.entries.filter(e=>e.kind===k)]).filter(x=>x[1].length);
     const notice=text('p',t('Es ist nichts vorausgewählt. Die vorhandene Version bleibt, solange du sie nicht ausdrücklich ersetzt.',
        'Nothing is selected initially. Your existing version stays unless you explicitly replace it.'));
     results.append(notice);
     const total=text('p');total.setAttribute('role','status');
     const apply=button(t('Auswahl zusammenführen','Apply selected changes'),async()=>{
       if(busy||!selected.size||pending!==preview)return;
       if(!confirm(t('Nur die ausgewählten Änderungen zusammenführen?','Merge only the selected changes?')))return;
       setBusy(true);
       try{
          const fresh=await adapter.getSnapshot();
          if(!same(fresh,preview.local))throw Error('stale');
          const next=merged(preview,selected);
          if(adapter.validateImport?.(next)===false)throw Error('validation');
          if(await adapter.applyMerge(next,preview.local)!==true)throw Error('write');
          undo={before:preview.local,after:next};
          pending=null;file.value='';showUndo();
          status.textContent=t('Zusammengeführt. Solange diese Ansicht offen bleibt und du keine weiteren Daten änderst, kannst du es hier rückgängig machen.',
              'Merged. You can undo it here while this view remains open and no data has changed.');
       }catch{
          status.textContent=t('Nicht zusammengeführt. Datenstand, Auswahl oder Speicher prüfen; erstelle die Vorschau erneut.',
            'No merge applied. Check the current data, selection or storage; regenerate the preview.');
       }finally{setBusy(false);}
     });
     const count=()=>{
       total.textContent=selected.size+' '+t('Änderungen ausgewählt','changes selected');apply.disabled=!selected.size;
     };
     for(const [kind,group] of rows){
       const d=text('details'),s=text('summary',labelPair(labels[kind])+' · '+group.length);
       const meta=Object.keys(statuses).map(key=>[key,group.filter(r=>r.status===key).length]).filter(x=>x[1]).map(([key,n])=>n+' '+labelPair(statuses[key])).join(' · ');
       d.append(s,text('p',meta));results.append(d);
       d.ontoggle=()=>{
         if(!d.open||d.childElementCount>2)return;
         const ticks=new Map();
         if(group.filter(e=>e.status==='new').length>1){
           const multi=text('div');multi.className='gsb-bulk';
           multi.append(button(t('Alle neuen auswählen','Select all new'),()=>{
             for(const [e,tick] of ticks)if(e.status==='new'){tick.checked=true;selected.add(e);}count();
           }),button(t('Auswahl hier aufheben','Clear this selection'),()=>{
             for(const [e,tick] of ticks){tick.checked=false;selected.delete(e);}count();
           }));d.append(multi);
         }
         for(const e of group){
           const row=text('div');row.className='gsb-item';
           row.append(text('strong',e.label||String(e.id??e.index??'')),text('p',labelPair(statuses[e.status])));
           if(e.status==='new'||e.status==='conflict'){
             const l=text('label'),tick=text('input');
             tick.type='checkbox';l.append(tick,document.createTextNode(e.status==='new'?t('Hinzufügen','Add'):t('Aus Sicherung übernehmen (statt vorhanden)','Use backup version (replace current)')));
             tick.checked=selected.has(e);ticks.set(e,tick);
             tick.onchange=()=>{if(tick.checked)selected.add(e);else selected.delete(e);count();};
             row.append(l);
           }
           if(e.status==='new'||e.status==='conflict'||e.status==='ambiguous'){
             const diff=text('details');
             diff.append(text('summary',t('Eintrag ansehen','Inspect entry')));
             diff.ontoggle=()=>{
               if(!diff.open||diff.childElementCount>1)return;
               if(e.old!==undefined)diff.append(text('h4',t('Vorhanden','Current')),text('pre',snapshotView(e.old)));
               diff.append(text('h4',t('Sicherung','Backup')),text('pre',snapshotView(e.row)));
             };
             row.append(diff);
           }
           d.append(row);
         }
       };
     }
     if(!rows.length)results.append(text('p',t('Keine zusammenführbaren Einträge gefunden.','No mergeable records found.')));
     results.append(total,apply);count();
     if(adapter.openRestore){
       const restore=button(t('Komplette Sicherung wiederherstellen …','Restore entire backup…'),async()=>{
         if(busy||pending!==preview)return;setBusy(true);
         try{if(await adapter.openRestore(preview.incoming)===true){pending=null;file.value='';showUndo();}}
         catch{status.textContent=t('Wiederherstellung fehlgeschlagen.','Restore failed.');}
         finally{setBusy(false);}
       });
       const hint=text('p',t('Nur für einen Profilumzug oder bewusstes Ersetzen des Gerätestands. Hierbei wird nicht zusammengeführt.',
         'Only for moving a profile or intentionally replacing device data. This does not merge records.'));
       results.append(hint,restore);
     }
   }
   return {isBusy:()=>busy,clear(){pending=null;undo=null;file.value=password.value=again.value=unlock.value='';host.replaceChildren();}};
 }
 return {seal,unseal,encrypted,validateSnapshot,plan,merged,same,categories,maxBytes,parse,mount,download};
});
