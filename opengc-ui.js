(function(){
'use strict';
const core=globalThis.GolfbagOpenGC, host=document.getElementById('opengcCatalog');
if(!host||!core)return;
const find=id=>host.querySelector('#'+id), en=()=>document.documentElement.lang==='en', tr=(de,eng)=>en()?eng:de;
const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
const button=(title,fn)=>{const b=el('button',title);b.type='button';b.className='secondary';b.onclick=fn;return b;};
const msg=find('ogcStatus'), query=find('ogcQuery'), country=find('ogcCountry'), rated=find('ogcRated'), results=find('ogcResults'), prev=find('ogcPrev'), next=find('ogcNext'), exportBtn=find('ogcExport'), file=find('ogcFile');
const tools=find('csCatalogTools'),pages=find('csCatalogPages');
let meta,aliases={},countries=new Map(),offset=0,busy=false,worker,sequence=0,revision=0,delay,idle,initializing;
const pending=new Map(), maps=globalThis.GolfTravelMaps, stats=globalThis.GolfbagTravelStats;
const world=maps?.world?.regions||[], geo=stats?.regionIndex(world), byCode=new Map(world.map(r=>[r.id,r]));
function rpc(type,payload={}){
 clearTimeout(idle);
 if(!worker){
  worker=new Worker(globalThis.GolfDemo?.active?'opengc-worker.js?demo=1':'opengc-worker.js');
  worker.onerror=()=>{worker?.terminate();worker=null;for(const p of pending.values())p.reject(Error('worker'));pending.clear();};
  worker.onmessage=({data:m})=>{
   const p=pending.get(m.id);if(!p)return;
   pending.delete(m.id);
   m.error?p.reject(Error(m.error)):p.resolve(m.result);
   if(!pending.size)idle=setTimeout(()=>{worker?.terminate();worker=null;},180000);
  };
 }
 const id=++sequence;
 return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});worker.postMessage({id,type,...payload});});
}
globalThis.GolfbagOpenGCCatalog={mapPoints:()=>rpc('points')};
function catalogStatus(){
 msg.textContent=meta?format(meta.count)+' '+tr('Einträge · Stand ','entries · as of ')+meta.exportedAt.slice(0,10)+tr(' · offline gespeichert',' · saved offline'):tr('Noch kein Katalog geladen. OpenGC-Datei einmal auswählen.','No catalog loaded. Select an OpenGC file once.');
 exportBtn.disabled=!meta;
 if(tools&&!meta)tools.open=true;
}
const format=n=>Number(n).toLocaleString(en()?'en':'de');
function region(value){if(!countries.has(value)){
 const code=stats?.resolveCountry(value,geo);
 countries.set(value,byCode.get(code));
 }return countries.get(value);}
function label(value){const r=region(value);return (en()?r?.en:r?.de)||value;}
function flag(value){
 const code=region(value)?.id;
 return /^[A-Z]{2}$/.test(code||'')?String.fromCodePoint(...[...code].map(x=>x.charCodeAt(0)+127397))+' ':'';
}
function localize(){
 for(const n of host.querySelectorAll('[data-ogc-de]'))n.textContent=tr(n.dataset.ogcDe,n.dataset.ogcEn);
 query.placeholder=tr('z. B. Leipzig, Artland oder Deutschland','e.g. Leipzig, Artland or Germany');
 const old=country.value;
 country.replaceChildren(new Option(tr('Alle Länder','All countries'),''));
 for(const value of [...(meta?.countries||[])].sort((a,b)=>label(a).localeCompare(label(b),en()?'en':'de')))country.add(new Option(flag(value)+label(value),value));
 country.value=old;
 if(!busy&&meta!==undefined)catalogStatus();
}
function install(m){
 meta=m;offset=0;
 aliases=Object.fromEntries((m?.countries||[]).map(v=>[v,[region(v)?.en,region(v)?.de].filter(Boolean).join(' ')]));
 localize();return render();
}
function initialize(){
 if(meta!==undefined)return Promise.resolve();
 if(initializing)return initializing;
 msg.textContent=tr('Offline-Speicher wird geprüft …','Checking offline storage …');
 initializing=rpc('meta').then(m=>meta===undefined?install(m):null).catch(()=>{msg.textContent=tr('Offline-Speicher konnte nicht geladen werden.','Offline storage could not be loaded.');}).finally(()=>{initializing=null;});
 return initializing;
}
function showSource(c,where){
 const a=c.attribution,p=el('p',a.label+' · ODbL 1.0');p.className='muted';
 for(const item of [a,...(Array.isArray(a.credits)?a.credits:[])]){
  try{const u=new URL(item.sourceUrl||item.attributionUrl);if(u.protocol!=='https:')continue;
   const link=el('a',item.provider||tr('Quelle','Source'));link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';p.append(' · ',link);
  }catch{}
 }where.append(p);
}
const key=s=>core.comparable(s);
function localKeys(){
 const catalog=new Set(), played=new Set();
 for(const c of data.courses||[]){const n=key(c?.name);if(n)catalog.add(n);}
 for(const r of data.archive||[]){const n=key(r?.c?.name||r?.course?.name);if(n)played.add(n);}
 for(const r of data.life||[]){const n=key(r?.club);if(n)played.add(n);}
 return {catalog,played};
}
function errorText(err){
 if(err.message==='gzip')return tr('Dieser Browser kann GZIP nicht lesen. Bitte die Datei als JSON entpacken.','This browser cannot read gzip. Unzip the file to JSON first.');
 if(err.message==='size')return tr('Datei zu groß.','File too large.');
 return tr('Katalog konnte nicht verarbeitet oder gespeichert werden.','Could not process or store the catalog.');
}
function transfer(c,selections){
 try{
  const catalog={exportedAt:meta.exportedAt,credits:{[c.credit]:c.attribution}};
  const old=data.courses, deleted=data.deletedCourses||[], saved=localStorage.getItem('golfExperience1');
  const plan=core.plan(catalog,c,selections,old,deleted);
  if(plan.conflicts.length)return alert(tr('Mögliches Duplikat oder gelöschter Abschlag. Nichts wurde übernommen. Bitte in der Platzverwaltung prüfen: ','Possible duplicate or deleted tee. Nothing was copied. Review it in course management: ')+plan.conflicts.join(', '));
  if(!confirm(tr('Offizielle Scorekarte und Rating-Kategorien dieser Abschläge geprüft? Es wird nichts überschrieben.','Have you checked these tees against the official scorecard and verified their rating categories? Nothing will be overwritten.')+'\n\n'+c.name+'\n'+plan.proposed.map(p=>p.tee+' · CR '+p.cr+' · Slope '+p.slope).join('\n')+(c.sameName?'\n\n'+tr('Namensgleichheit im Katalog: bitte Anlage und Ort abgleichen.','Matching names in the catalog: double-check the facility and city.') :'')))return;
  if(localStorage.getItem('golfExperience1')!==saved||data.courses!==old)throw Error('changed');
  const prior=saved?JSON.parse(saved):null;
  if(prior?.courses&&!prior.courses.every(p=>old.some(c=>c.name===p.name&&c.tee===p.tee&&JSON.stringify(c)===JSON.stringify(p))))throw Error('changed');
  const courses=[...old,...plan.proposed];
  // Only append to the saved list. Preserve unrelated saved keys, even on a concurrent tab.
  localStorage.setItem('golfExperience1',JSON.stringify({...data,...prior,courses}));
  data.courses=courses;
  options();
  render();
  alert(tr('Abschläge gespeichert. Die Herkunft bleibt an jedem Datensatz erhalten.','Tees saved. The source stays attached to each record.'));
 }catch(err){alert(err.message==='changed'?tr('Platzliste wurde inzwischen geändert. Bitte App neu laden; es wurde nichts gespeichert.','The course list changed. Reload the app; nothing was saved.'):tr('Speichern fehlgeschlagen. Bitte Auswahl und verfügbaren Speicher prüfen.','Save failed. Check your selection and available storage.'));}
}
function fill(c,d){
 const tees=c.tees, eligible=tees.some(t=>t.variants.some(v=>core.validateShape(c,t,v)));
 d.append(el('p',(eligible?tr('Rating-Kandidaten: offiziell gegenprüfen','Rating candidates: check official values'):tees.length?tr('Nur Vorschau / nicht freigegeben','Preview only / not eligible'):tr('Nur Standort','Facility location only'))+(c.sameName?' · '+tr('Mögliches Duplikat: gleichnamigen Platz prüfen','Possible duplicate: check similarly named courses'):'')+(c.verification?' · '+c.verification:'')));
 if(c.holes===9)d.append(el('p',tr('9-Loch-Datensatz. Nur vollständige Abschläge mit eigenen 9-Loch-Ratings sind Kandidaten.','9-hole record. Only complete tees with their own nine-hole ratings are candidates.')));
 if(c.coords)d.append(el('p',tr('Platzstandort: ','Facility location: ')+c.coords.map(n=>n.toFixed(5)).join(', ')+tr(' (keine Grünkoordinate)',' (not a green coordinate)')));
 if(c.club&&c.club!==c.name)d.append(el('p','Club: '+c.club));
 const checked=new Set();
 const take=button(tr('Ausgewählte Abschläge speichern','Save selected tees'),()=>transfer(c,[...checked]));
 take.disabled=true;
 for(const t of tees){
  const b=el('div');b.className='ogc-tee';
  b.append(el('strong',String(t.name||'–')+' · CR '+String(t.cr??'–')+' · Slope '+String(t.slope??'–')));
  b.append(el('p','Par: '+t.pars.join(' / ')+' · SI: '+t.idx.join(' / ')));
  for(const v of t.variants){
   const line=el('p'), pair=[t,v], title=(v.audience==='men'?tr('Herren','Men'):v.audience==='ladies'?tr('Damen','Women'):tr('Kategorie unbekannt','Unknown category'))+' · CR '+(v.cr??'–')+' · Slope '+(v.slope??'–');
   if(core.validateShape(c,t,v)){
    const ck=el('input');ck.type='checkbox';ck.style.width='auto';ck.onchange=()=>{ck.checked?checked.add(pair):checked.delete(pair);take.disabled=!checked.size;};
    const l=el('label');l.append(ck,' '+title+' · '+tr('Kandidat','Candidate'));line.append(l);
   }else line.textContent=title+' · '+tr('nicht freigegeben','not eligible');
   b.append(line);
  }
  d.append(b);
 }
 if(eligible)d.append(take);
 showSource(c,d);
}
async function render(){
 const rev=++revision;
 if(pages)pages.hidden=true;
 if(!meta||!host.open){prev.disabled=next.disabled=true;return;}
 if(pages&&!query.value.trim()&&!country.value&&!rated.checked){
  find('ogcCount').textContent=tr('Suche nach einem Platz, Ort oder Land.','Search for a course, city or country.');
  results.replaceChildren();prev.disabled=next.disabled=true;return;
 }
 try{
  const filter={query:query.value,country:country.value,rated:rated.checked,offset,limit:30};
  const found=await rpc('search',{filter,aliases});
  if(rev!==revision||!host.open)return;
  find('ogcCount').textContent=format(found.total)+tr(' Treffer',' results')+(found.total?' · '+(offset+1)+'–'+Math.min(offset+30,found.total):'');
  prev.disabled=offset===0;next.disabled=offset+30>=found.total;if(pages)pages.hidden=prev.disabled&&next.disabled;
  const mine=localKeys(),fragment=document.createDocumentFragment();
  for(const c of found.rows){
   const d=el('details');d.className='ogc-result';
   const names=[key(c.name),key(c.club)].filter(Boolean);
   const badges=[names.some(x=>mine.catalog.has(x))?tr('Ähnlicher Name in deinen Plätzen','Similar name in your courses'):'',names.some(x=>mine.played.has(x))?tr('Ähnlicher Name in deiner Historie','Similar name in your history'):''].filter(Boolean);
   const sum=el('summary',flag(c.country)+c.name+' · '+label(c.country)+(c.city?' · '+c.city:'')+' · '+c.holes+tr(' Loch',' holes'));
   for(const b of badges){const mark=el('span',b);mark.className='ogc-badge';sum.append(' ',mark);}
   d.append(sum);
   d.addEventListener('toggle',()=>{if(d.open&&d.childElementCount===1)fill(c,d);});
   fragment.append(d);
  }
  results.replaceChildren(fragment);
 }catch(err){if(rev===revision)msg.textContent=errorText(err);}
}
host.addEventListener('toggle',()=>{if(host.open)meta===undefined?initialize():render();else results.replaceChildren();});
query.oninput=()=>{revision++;clearTimeout(delay);delay=setTimeout(()=>{offset=0;render();},100);};
country.onchange=rated.onchange=()=>{clearTimeout(delay);offset=0;render();};
prev.onclick=()=>{offset=Math.max(0,offset-30);render();};next.onclick=()=>{offset+=30;render();};
file.onchange=async e=>{
 const f=e.target.files[0];if(!f||busy)return;busy=true;file.disabled=true;msg.textContent=tr('Datei wird lokal verarbeitet …','Processing file locally …');
 try{
  let r=await rpc('import',{file:f});
  if(r.older){
   if(!confirm(tr('Älteren Katalog wirklich laden?','Replace your catalog with an older version?')+' '+r.exportedAt.slice(0,10))){catalogStatus();return;}
   r=await rpc('import',{file:f,allowOlder:true});
  }
  busy=false;if(tools)tools.open=false;await install(r.meta);window.dispatchEvent(new Event('golfbag:opengc-updated'));
 }catch(err){msg.textContent=errorText(err)+tr(' Bisheriger Katalog unverändert.',' Existing catalog unchanged.');}
 finally{busy=false;file.disabled=false;file.value='';}
};
exportBtn.onclick=async()=>{
 if(!meta)return;
 try{const out=await rpc('export');const url=URL.createObjectURL(out),a=el('a');a.href=url;a.download='golfbag-opengc-odbl-'+meta.exportedAt.slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch(err){msg.textContent=errorText(err);}
};
let lastLanguage=en();
new MutationObserver(()=>{if(lastLanguage===en())return;lastLanguage=en();localize();if(host.open)render();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
localize();if(host.open)initialize();
})();
