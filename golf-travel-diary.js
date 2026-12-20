/* A private annotation layer for Golfbag Travel. It does not write visits, rounds or course records. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GolfTravelDiary=api;})(globalThis,function(){
'use strict';
const own=(o,k)=>Object.hasOwn(o,k);
const empty=()=>({notes:{},wishes:[]});
const fields=['overall','greens','fairways','layout','service'];
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
let countryIndex;
function countryKey(country){
 const S=globalThis.GolfbagTravelStats,M=globalThis.GolfTravelMaps;
 if(S&&M){countryIndex??=S.regionIndex(M.world.regions);const code=S.resolveCountry(country,countryIndex);if(code)return code.toLowerCase();}
 return normalize(country);
}
const placeKey=(name,country)=>JSON.stringify([normalize(name),countryKey(country)]);
const string=(v,limit)=>typeof v==='string'&&v.length<=limit;
const plain=v=>v&&Object.getPrototypeOf(v)===Object.prototype;
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180&&(p[0]!==0||p[1]!==0);
const photoRE=/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
const types=new Set(['manual','course']);
function validate(d){
 if(!plain(d)||!plain(d.notes)||!Array.isArray(d.wishes)||Object.keys(d.notes).length>500||d.wishes.length>300)return false;
 let bytes=0;const ids=new Set(),identities=new Set();
 for(const [key,n] of Object.entries(d.notes)){
  if(!key||!string(key,1500)||!plain(n)||!string(n.name,200)||!n.name.trim()||!string(n.date,60)||!string(n.memory,4000)||
     !plain(n.ratings)||Object.entries(n.ratings).some(([k,v])=>!fields.includes(k)||!Number.isInteger(v)||v<1||v>5)||
     !(n.fee===null||plain(n.fee)&&Number.isFinite(n.fee.amount)&&n.fee.amount>=0&&n.fee.amount<=10000000&&/^[A-Z]{3}$/.test(n.fee.currency))||
     !(n.hole===null||Number.isInteger(n.hole)&&n.hole>=1&&n.hole<=18)||
     !Array.isArray(n.photos)||n.photos.length>3||n.photos.some(p=>!string(p,160000)||!photoRE.test(p)))return false;
  bytes+=n.photos.reduce((sum,p)=>sum+p.length,0);
 }
 if(bytes>1000000)return false;
 for(const w of d.wishes){
  if(!plain(w)||!string(w.id,80)||!w.id||ids.has(w.id)||!string(w.name,200)||!w.name.trim()||!string(w.country,110)||!string(w.location,200)||
     !(w.point===null&&w.pointSource===null||validPoint(w.point)&&types.has(w.pointSource))||
     !string(w.courseKey,500)||identities.has(placeKey(w.name,w.country)))return false;
  ids.add(w.id);identities.add(placeKey(w.name,w.country));
 }
 return true;
}
function visits(roster){
 const result=[],duplicate=new Map();
 for(const place of roster?.allCourses?.values()||[]){
  for(const item of [...place.visits,...place.entries]){
   const a=item.source;if(!a)continue;
   const simple=item.visit?'visit':'round';
   const known=item.visit?a.travelVisitId:a.roundId;
   // Legacy rows lacking IDs use frozen archival evidence; include identical entries separately.
   const legacy=item.visit?[a.club,a.country,a.city,a.travelWhen,a.date,a.architect]:[a.c?.name,a.c?.tee,a.c?.country,a.date,a.mode,a.scores];
   const stem=JSON.stringify([simple,known||legacy]),occurrence=(duplicate.get(stem)||0)+1;
   duplicate.set(stem,occurrence);
   const id=stem+':'+occurrence;
   result.push({id,name:place.name,key:place.key,date:item.date||'',country:place.country||place.rawCountry||'',visit:item.visit===true,holes:a.c?.pars?.length===9?9:18});
  }
 }
 return result.sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name));
}
function rankings(rows,notes){
 const groups=new Map();
 for(const r of rows){
  const overall=own(notes,r.id)?notes[r.id].ratings.overall:null;
  if(!Number.isFinite(overall))continue;
  if(!groups.has(r.key))groups.set(r.key,{name:r.name,ratings:[]});
  groups.get(r.key).ratings.push(overall);
 }
 return [...groups.values()].map(g=>({name:g.name,count:g.ratings.length,rating:g.ratings.reduce((a,b)=>a+b,0)/g.ratings.length}))
  .sort((a,b)=>b.rating-a.rating||b.count-a.count||a.name.localeCompare(b.name));
}
function coursePoint(c){
 const number=v=>typeof v==='number'||typeof v==='string'&&v.trim()?Number(v):NaN;
 const p=[number(c?.latitude??c?.lat),number(c?.longitude??c?.lng??c?.lon)];
 return [c?.mapPoint,c?.coursePoint,p].find(validPoint)||null;
}
function wishStatus(w,roster){
 return [...(roster?.allCourses?.values()||[])].find(p=>
   (w.courseKey&&p.key===w.courseKey)||
   [p.country,p.rawCountry].some(c=>c&&placeKey(p.name,c)===placeKey(w.name,w.country))
 );
}
function mapWishes(d,roster){
 return (d?.wishes||[]).filter(w=>!wishStatus(w,roster));
}
async function encode(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15*1024*1024)throw Error('photo');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw Error('photo');
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
  if(!g)throw Error('photo');
  for(const max of [1050,800,560]){
   const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   g.fillStyle='#fff';g.fillRect(0,0,canvas.width,canvas.height);g.drawImage(img,0,0,canvas.width,canvas.height);
   for(const q of [.8,.62,.42]){const photo=canvas.toDataURL('image/jpeg',q);if(photo.length<=160000&&photoRE.test(photo))return photo;}
  }
  throw Error('photo');
 }finally{URL.revokeObjectURL(url);}
}
function open(ctx){
 const adapter=ctx.adapter, locale=document.documentElement.lang==='en'?'en':'de',t=(de,en)=>locale==='en'?en:de;
 const el=(tag,s,attrs={})=>{const n=document.createElement(tag);if(s!=null)n.textContent=s;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
 const button=(name,fn,attrs={})=>{const b=el('button',name,{type:'button',class:'secondary',...attrs});b.onclick=fn;return b;};
 const input=(type,val,attrs={})=>{const n=el('input',null,{type,...attrs});n.value=val??'';return n;};
 const label=(s,n)=>{const b=el('label',s);b.append(n);return b;};
 const error=el('p',null,{role:'status',class:'gtd-feedback'});
 const dialog=el('dialog',null,{class:'gt-dialog gtd-dialog','aria-labelledby':'gtDiaryTitle',translate:'no'});
 const body=el('section');
 const head=el('div',null,{class:'gt-dialog-head gtd-head'});
 head.append(el('h2',t('Mein Golf-Reisetagebuch','My Golf Travel Diary'),{id:'gtDiaryTitle'}),button(t('Schließen','Close'),()=>dialog.close()));
 const tabs=el('div',null,{class:'gt-tabs gtd-tabs'});
 let mode=ctx.mode||'diary';
 const tabInfo=[['diary',t('Besuche','Visits')],['wishlist',t('Wunschliste','Wishlist')],['rankings',t('Lieblingsplätze','Favourites')]];
 for(const [k,title] of tabInfo)tabs.append(button(title,()=>{mode=k;render();},{'data-gtd-tab':k}));
 dialog.append(head,tabs,error,body);
 const retrieve=()=>adapter.read()||empty();
 const fail=()=>{error.textContent=t('Nicht gespeichert. Prüfe die Eingaben oder entferne ein Foto, wenn der Speicher voll ist.','Not saved. Check the inputs or remove a photo if storage is full.');};
 function save(next){if(!validate(next)||adapter.save(next)!==true){fail();return false;}ctx.onChange?.();return true;}
 const summaries=()=>visits(ctx.roster());
 const date=v=>v?t('Datum: ','Date: ')+v:t('Datum unbekannt','Date unknown');
 const decimal=v=>v.toLocaleString(locale,{maximumFractionDigits:2});
 const formatRow=r=>r.name+' · '+date(r.date)+' · '+(r.visit?t('Besuch ohne Scorecard','Visit without scorecard'):t('Gespielte Runde','Played round'));
 const names={overall:t('Platz insgesamt','Overall course'),greens:t('Grüns','Greens'),fairways:'Fairways',layout:'Layout',service:'Service'};
 function render(){
  error.textContent='';body.replaceChildren();
  [...tabs.children].forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gtdTab===mode)));
  if(mode==='wishlist'){listWishes();return;}
  if(mode==='rankings'){
   const rows=rankings(summaries(),retrieve().notes);
   body.append(el('p',t('Sortiert nach der durchschnittlichen Gesamtbewertung deiner Besuche.','Ranked by the average overall rating across your visits.')));
   for(const r of rows)body.append(el('p',r.name+' · ★ '+decimal(r.rating)+' / 5 · '+r.count+' '+t('Bewertung(en)','rating(s)'),{class:'gtd-card'}));
   if(!rows.length)body.append(el('p',t('Bewerte zuerst einen Platzbesuch.','Rate a course visit first.')));
   return;
  }
  const rows=summaries(),notes=retrieve().notes;
  body.append(el('p',t('Ergänze Erinnerungen zu früheren Besuchen oder gespielten Runden. Scorecards und Golfpass bleiben unverändert.','Add memories to past visits or played rounds. Scorecards and Golf Passport stay unchanged.')));
  if(ctx.addVisit)body.append(button(t('Historischen Besuch hinzufügen','Add historical visit'),()=>{dialog.close();ctx.addVisit();}));
  if(ctx.addPhotoVisit)body.append(button(t('Besuch aus Fotos erfassen','Add a visit from photos'),()=>{dialog.close();ctx.addPhotoVisit();}));
  const query=input('search','',{'aria-label':t('Besuche nach Golfplatz suchen','Find visits by course')});
  const list=el('div',null,{class:'gtd-list'});
  const draw=()=>{list.replaceChildren();const q=normalize(query.value);let hits=0;
   for(const r of rows){if(q&&!normalize(r.name).includes(q))continue;hits++;
    const n=own(notes,r.id)?notes[r.id]:null;
    const d=el('div',null,{class:'gtd-card'});
    d.append(el('strong',r.name),el('small',date(r.date)+' · '+(r.visit?t('Besuch ohne Scorecard','Visit without scorecard'):t('Gespielte Runde','Played round'))));
    if(n){
     const score=n.ratings.overall;if(score)d.append(el('span','★ '+score+' / 5'));
     if(n.memory)d.append(el('p',n.memory));
     if(n.photos.length)d.append(el('small',n.photos.length+' '+t('Foto(s)','photo(s)')));
    }
    d.append(button(n?t('Eintrag bearbeiten','Edit entry'):t('Erinnerung hinzufügen','Add memory'),()=>editNote(r,n)));
    list.append(d);
   }
   if(!hits)list.append(el('p',t('Keine passenden Besuche oder Runden.','No matching visits or rounds.')));
   // Retain annotations after removed/edited legacy entries; they can be relinked explicitly.
   if(!q){
    const live=new Set(rows.map(r=>r.id));
    for(const [id,n] of Object.entries(notes))if(!live.has(id)){
     const d=el('div',null,{class:'gtd-card'});d.append(el('strong',n.name),el('small',date(n.date)+' · '+t('Besuch nicht mehr zugeordnet','Visit no longer linked')));
     d.append(button(t('Erinnerung anzeigen / neu zuordnen','View or relink memory'),()=>editNote({id,name:n.name,date:n.date,holes:18},n,true)));
     list.append(d);
    }
   }
  };
  query.oninput=draw;body.append(label(t('Golfplatz suchen','Find a course'),query),list);draw();
 }
 function editNote(row,n,orphan=false){
  error.textContent='';body.replaceChildren(el('h3',orphan?row.name:formatRow(row)));
  const form=el('form',null,{class:'gtd-form'});
  const text=el('textarea',null,{rows:'4',maxlength:'4000'});text.value=n?.memory||'';
  form.append(label(t('Erlebnisse und Erinnerungen','Experiences and memories'),text));
  const grouped=el('div',null,{class:'gtd-grid'});
  const inputs={};
  for(const f of fields){
   const s=el('select');s.append(el('option',t('Nicht bewertet','Not rated'),{value:''}));
   for(let i=1;i<=5;i++)s.append(el('option',i+' / 5',{value:i}));
   s.value=n?.ratings[f]||'';inputs[f]=s;grouped.append(label(names[f],s));
  }
  const amount=input('number',n?.fee?.amount,{min:0,max:10000000,step:'.01',inputmode:'decimal'});
  const currency=input('text',n?.fee?.currency,{maxlength:3,placeholder:'EUR / USD',pattern:'[A-Za-z]{3}','autocapitalize':'characters'});
  const hole=input('number',n?.hole,{min:1,max:row.holes||18,step:1});
  grouped.append(label('Greenfee',amount),label(t('Währung (ISO, z. B. EUR)','Currency (ISO, e.g. EUR)'),currency),label(t('Lieblingsbahn','Favourite hole'),hole));
  form.append(grouped);
  const images=el('div',null,{class:'gtd-photos'}),photos=[...(n?.photos||[])];
  const file=input('file','',{accept:'image/jpeg,image/png,image/webp'});
  const filesStatus=el('p',null,{role:'status'});
  const saveButton=el('button',t('Eintrag speichern','Save entry'),{type:'submit'});
  function renderPhotos(){
   images.replaceChildren();
   photos.forEach((p,i)=>{const f=el('figure');f.append(el('img',null,{src:p,alt:t('Besuchsfoto','Visit photo')+' '+(i+1)}),button(t('Foto entfernen','Remove photo'),()=>{photos.splice(i,1);renderPhotos();}));images.append(f);});
   file.disabled=photos.length>=3;
  }
  file.onchange=async()=>{if(!file.files[0])return;saveButton.disabled=true;file.disabled=true;filesStatus.textContent=t('Foto wird verkleinert …','Compressing photo …');
   try{photos.push(await encode(file.files[0]));filesStatus.textContent='';}catch{filesStatus.textContent=t('Foto konnte nicht geladen werden. Nutze JPEG, PNG oder WebP bis 15 MB.','Photo could not be loaded. Use JPEG, PNG or WebP up to 15 MB.');}
   finally{file.value='';saveButton.disabled=false;renderPhotos();}
  };
  renderPhotos();form.append(label(t('Bis zu 3 Fotos (offline)','Up to 3 photos (offline)'),file),filesStatus,images);
  let relink;
  if(orphan){relink=el('select');relink.append(el('option',t('Nicht neu zuordnen','Do not relink'),{value:''}));for(const v of summaries())if(!own(retrieve().notes,v.id))relink.append(el('option',formatRow(v),{value:v.id}));form.append(label(t('Optional: Besuch neu zuordnen','Optional: relink visit'),relink));}
  form.onsubmit=e=>{
   e.preventDefault();error.textContent='';
   if((amount.value===''&&currency.value)||(amount.value!==''&&!/^[a-z]{3}$/i.test(currency.value))){error.textContent=t('Gib Greenfee und Währung zusammen an.','Enter the green fee and currency together.');return;}
   const d=retrieve(),notes={...d.notes};const attach=relink?.value&&summaries().find(v=>v.id===relink.value);
   if(attach&&own(notes,attach.id)){fail();return;}
   const item={name:(attach?.name||row.name).slice(0,200),date:attach?.date||row.date,memory:text.value.trim(),photos:[...photos],
    fee:amount.value!==''?{amount:Number(amount.value),currency:currency.value.toUpperCase()}:null,hole:hole.value?Number(hole.value):null,
    ratings:Object.fromEntries(fields.filter(f=>inputs[f].value).map(f=>[f,Number(inputs[f].value)]))};
   if(attach)delete notes[row.id];notes[attach?.id||row.id]=item;
   if(save({...d,notes}))render();
  };
  form.append(saveButton,button(t('Abbrechen','Cancel'),render));
  if(n)form.append(button(t('Erinnerung löschen','Delete memory'),()=>{if(!confirm(t('Nur die Erinnerung löschen? Besuch und Scorecard bleiben erhalten.','Delete only the memory? The visit and scorecard will be kept.')))return;const d=retrieve(),notes={...d.notes};delete notes[row.id];if(save({...d,notes}))render();}));
  body.append(form);
 }
 function listWishes(){
  body.append(el('p',t('Wunschplätze zählen nicht als Besuche. Auf der Weltkarte erscheinen nur Wünsche mit bekannten Koordinaten.','Wishlist courses are not counted as visits. Only wishes with known coordinates appear on the world map.')));
  body.append(button(t('Wunschplatz hinzufügen','Add wishlist course'),()=>editWish()));
  for(const w of retrieve().wishes){
   const status=wishStatus(w,ctx.roster());
   const item=el('div',null,{class:'gtd-card'});
   item.append(el('strong',w.name),el('small',[w.location,w.country,status?(status.entries.length?t('Bespielt','Played'):t('Besucht','Visited')):t('Gewünscht','Wishlisted'),
    !status&&!w.point?t('Ohne Kartenposition','No map location'):null].filter(Boolean).join(' · ')));
   item.append(button(t('Bearbeiten','Edit'),()=>editWish(w)));
   body.append(item);
  }
 }
 function editWish(old){
  error.textContent='';body.replaceChildren(el('h3',old?t('Wunschplatz bearbeiten','Edit wishlist course'):t('Wunschplatz hinzufügen','Add wishlist course')));
  const form=el('form',null,{class:'gtd-form'});
  const name=input('text',old?.name,{required:'',maxlength:'200'}),country=input('text',old?.country,{maxlength:'110'}),location=input('text',old?.location,{maxlength:'200'});
  const lat=input('number',old?.point?.[0],{min:-90,max:90,step:'any',inputmode:'decimal'}),lon=input('number',old?.point?.[1],{min:-180,max:180,step:'any',inputmode:'decimal'});
  let picked=old?.courseKey||'',source=old?.pointSource||null;
  const suggestions=el('div',null,{role:'region','aria-label':t('Golfplatzvorschläge','Course suggestions'),class:'gtd-list'});
  function reset(){
   if(picked){picked='';if(source==='course'){source=null;lat.value='';lon.value='';}}
  }
  const suggest=()=>{
   suggestions.replaceChildren();if(normalize(name.value).length<2)return;
   for(const item of (ctx.searchCourses?.(name.value)||[]).slice(0,6)){
    suggestions.append(button([item.name,item.location,item.country].filter(Boolean).join(' · '),()=>{
     const p=coursePoint(item.course);name.value=item.name;location.value=item.location||'';country.value=item.country||'';
     lat.value=p?.[0]??'';lon.value=p?.[1]??'';picked=item.key||'';source=p?'course':null;suggestions.replaceChildren();
    }));
   }
  };
  name.oninput=()=>{reset();suggest();};country.oninput=reset;location.oninput=reset;
  lat.oninput=lon.oninput=()=>{source='manual';};
  const coords=el('details');coords.append(el('summary',t('Kartenposition (optional)','Map location (optional)')),el('p',t('Nur die tatsächliche Platzlage eintragen, keine Grün- oder Abschlagposition.','Enter the actual course location, not a green or tee position.')),label(t('Breitengrad','Latitude'),lat),label(t('Längengrad','Longitude'),lon));
  form.append(label(t('Golfplatz (Suche oder eigener Eintrag)','Course (search or enter manually)'),name),suggestions,label(t('Land oder Gebiet','Country or territory'),country),label(t('Ort','City'),location),coords);
  form.onsubmit=e=>{
   e.preventDefault();error.textContent='';
   const pair=lat.value!==''||lon.value!==''?[lat.value===''?NaN:Number(lat.value),lon.value===''?NaN:Number(lon.value)]:null;
   if(pair&&!validPoint(pair)){error.textContent=t('Gib einen gültigen Breiten- und Längengrad ein.','Enter a valid latitude and longitude.');coords.open=true;return;}
   const w={id:old?.id||crypto.randomUUID(),name:name.value.trim(),country:country.value.trim(),location:location.value.trim(),courseKey:picked,point:pair,pointSource:pair?source||'manual':null};
   const d=retrieve();
   if(!old&&wishStatus(w,ctx.roster())){error.textContent=t('Der Platz steht bereits in deiner Besuchs- oder Rundenhistorie.','The course is already in your visit or round history.');return;}
   if(d.wishes.some(x=>x.id!==w.id&&(placeKey(x.name,x.country)===placeKey(w.name,w.country)||w.courseKey&&x.courseKey===w.courseKey))){
    error.textContent=t('Der Platz steht bereits auf deiner Wunschliste.','The course is already on your wishlist.');return;
   }
   if(save({...d,wishes:old?d.wishes.map(x=>x.id===old.id?w:x):[...d.wishes,w]}))render();
  };
  form.append(el('button',t('Wunschplatz speichern','Save wishlist course'),{type:'submit'}),button(t('Abbrechen','Cancel'),render));
  if(old)form.append(button(t('Von der Wunschliste entfernen','Remove from wishlist'),()=>{if(confirm(t('Wunschplatz entfernen?','Remove this course from the wishlist?'))){const d=retrieve();if(save({...d,wishes:d.wishes.filter(w=>w.id!==old.id)}))render();}}));
  body.append(form);
 }
 dialog.addEventListener('close',()=>{dialog.remove();if(ctx.trigger?.isConnected)ctx.trigger.focus();});
 document.body.append(dialog);render();dialog.showModal();return dialog;
}
return {empty,validate,visits,rankings,mapWishes,coursePoint,wishStatus,open};
});
