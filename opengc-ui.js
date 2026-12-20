(function(){
'use strict';
const core=globalThis.GolfbagOpenGC, host=document.getElementById('opengcCatalog');
if(!host||!core)return;
const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
const find=id=>host.querySelector('#'+id);
const msg=find('ogcStatus'), query=find('ogcQuery'), country=find('ogcCountry'), rated=find('ogcRated'), results=find('ogcResults'), prev=find('ogcPrev'), next=find('ogcNext'), exportBtn=find('ogcExport');
let db,index=[],offset=0,busy=false;
function readFile(file){return new Promise((resolve,reject)=>{const worker=new Worker('opengc-worker.js');worker.onerror=()=>{worker.terminate();reject(Error('Dateiverarbeitung fehlgeschlagen'));};worker.onmessage=m=>{worker.terminate();m.data.error?reject(Error(m.data.error)):resolve(m.data);};worker.postMessage(file);});}
const storeName='catalog', databaseName='golfbag-opengc-catalog-v1';
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(databaseName,1);req.onupgradeneeded=()=>req.result.createObjectStore(storeName);req.onerror=()=>reject(req.error);req.onsuccess=()=>resolve(req.result);});}
async function access(mode,value){const conn=await openDB();try{return await new Promise((resolve,reject)=>{const tx=conn.transaction(storeName,mode);const req=mode==='readwrite'?tx.objectStore(storeName).put(value,'current'):tx.objectStore(storeName).get('current');tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||Error('Speichern abgebrochen'));tx.onerror=()=>reject(tx.error);});}finally{conn.close();}}
function install(catalog){index=core.prepare(catalog);db=catalog;country.replaceChildren(new Option('Alle Länder',''));for(const value of [...new Set(db.courses.map(c=>c.country))].sort((a,b)=>a.localeCompare(b,'de')))country.add(new Option(value,value));offset=0;exportBtn.disabled=false;msg.textContent=db.courses.length.toLocaleString('de-DE')+' Einträge · Stand '+db.exportedAt.slice(0,10)+' · offline gespeichert';render();}
function showSource(c,where){const a=db.credits[c.credit];const p=el('p',a.label+' · ODbL 1.0');p.className='muted';for(const item of [a,...(a.credits||[])]){const url=item.sourceUrl||item.attributionUrl;try{const u=new URL(url);if(u.protocol!=='https:')continue;const link=el('a',item.provider||'Quelle');link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';p.append(' · ',link);}catch{}}where.append(p);}
function transfer(c,t,v){
 try{
 const entry=core.candidate(db,c,t,v);
 if(core.conflicts(data.courses,data.deletedCourses||[],entry,c.club))return alert('Dieser Platz ist bereits lokal vorhanden oder wurde gelöscht. Es wird nichts überschrieben oder wiederhergestellt. Bitte vorhandene Platzdaten manuell prüfen.');
 if(!confirm('Offizielle Scorekarte und Rating-Kategorie geprüft? '+entry.name+' · '+entry.tee+' · CR '+entry.cr+' · Slope '+entry.slope+'\nNur diesen Abschlag neu speichern? Bestehende Daten bleiben unverändert.'))return;
 // Read current state again; append only, never modify any existing object.
 if(core.conflicts(data.courses,data.deletedCourses||[],entry,c.club))return alert('Platz inzwischen vorhanden.');
 const old=data.courses; const saved=localStorage.getItem('golfExperience1');
 // Refuse to overwrite a different view of the saved course list (e.g. another tab).
 if(saved){const prior=JSON.parse(saved);if(Array.isArray(prior.courses)&&prior.courses.some(p=>!old.some(c=>c.name===p.name&&c.tee===p.tee))){throw Error('Lokale Platzliste hat sich geändert. App neu laden und erneut prüfen.');}}
 data.courses=[...old,entry];
 try{localStorage.setItem('golfExperience1',JSON.stringify(data));}catch(e){data.courses=old;throw Error('Lokales Speichern fehlgeschlagen. Kein Platz wurde hinzugefügt.');}
 options();loadCourse();alert('Abschlag hinzugefügt. Quelle bleibt am Datensatz erhalten.');
 }catch(e){alert(e.message);}
}
function render(){
 results.replaceChildren(); if(!db){prev.disabled=next.disabled=true;return;}
 const filter={query:query.value,country:country.value,rated:rated.checked,offset,limit:30};const found=core.search(index,filter);
 find('ogcCount').textContent=found.total.toLocaleString('de-DE')+' Treffer'+(found.total?' · '+(offset+1)+'–'+Math.min(offset+30,found.total):'');
 prev.disabled=offset===0;next.disabled=offset+30>=found.total;
 for(const c of found.rows){
  const d=el('details');d.className='ogc-result';const eligible=c.tees.some(t=>t.variants.some(v=>v.eligible));
  d.append(el('summary',c.name+' · '+c.country+(c.city?' · '+c.city:'')+' · '+c.holes+' Loch'));
  d.append(el('p',(eligible?'Rating-Kandidaten (vor Übernahme prüfen)':c.tees.length?'Nur Vorschau / nicht freigegeben':'Nur Standort')+(c.sameName?' · Namensgleichheit im Land prüfen':'')+' · '+c.verification));
  if(c.coords)d.append(el('p','Platzstandort: '+c.coords.map(n=>n.toFixed(5)).join(', ')+' (keine Grünkoordinate)'));
  if(c.club&&c.club!==c.name)d.append(el('p','Club: '+c.club));
  for(const t of c.tees){
   const b=el('div');b.className='ogc-tee';
   b.append(el('strong',t.name+' · CR '+String(t.cr??'–')+' · Slope '+String(t.slope??'–')));
   b.append(el('p','Par: '+t.pars.join(' / ')+' · SI: '+t.idx.join(' / ')));
   for(const v of t.variants){
    const line=el('p',(v.audience==='men'?'Herren':v.audience==='ladies'?'Damen':'Kategorie unbekannt')+' · CR '+v.cr+' · Slope '+v.slope+(v.eligible?' · Kandidat':' · nicht freigegeben'));
    if(v.eligible){const button=el('button','Geprüften Abschlag speichern');button.type='button';button.onclick=()=>transfer(c,t,v);line.append(button);}
    b.append(line);
   }
   d.append(b);
  }
  showSource(c,d);results.append(d);
 }
}
let delay;query.oninput=()=>{clearTimeout(delay);delay=setTimeout(()=>{offset=0;render();},160);};country.onchange=rated.onchange=()=>{offset=0;render();};prev.onclick=()=>{offset=Math.max(0,offset-30);render();};next.onclick=()=>{offset+=30;render();};
find('ogcFile').onchange=async e=>{
 const f=e.target.files[0];if(!f||busy)return;busy=true;e.target.disabled=true;msg.textContent='Datei wird lokal verarbeitet …';
 try{
  const {db:catalog,stored}=await readFile(f);
  core.prepare(catalog);
  if(db&&catalog.exportedAt<db.exportedAt&&!confirm('Älteren Katalog wirklich laden?')){msg.textContent='Bisheriger Katalog bleibt erhalten.';return;}
  await access('readwrite',stored);install(catalog);
 }catch(err){msg.textContent=err.message+' · bisheriger Katalog unverändert.';}finally{busy=false;e.target.disabled=false;e.target.value='';}
};
exportBtn.onclick=()=>{
 if(!db)return;
 // Produce machine-readable data with the original attribution object on each row.
 const out={...db,courses:db.courses.map(c=>({...c,attribution:db.credits[c.credit]}))};
 const url=URL.createObjectURL(new Blob([JSON.stringify(out)],{type:'application/json'}));const a=el('a');a.href=url;a.download='golfbag-opengc-odbl-'+db.exportedAt.slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
find('ogcFile').disabled=true;
access('readonly').then(async v=>{if(v instanceof Blob){msg.textContent='Offline-Katalog wird geladen …';const {db:catalog}=await readFile(v);install(catalog);}else if(v)install(v);else msg.textContent='Noch kein Katalog geladen. OpenGC-Datei einmal auswählen.';}).catch(()=>{msg.textContent='Offline-Speicher nicht verfügbar.';}).finally(()=>{find('ogcFile').disabled=false;});
})();
