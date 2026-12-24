/* Golf travel UI. The only write is an explicit, profile-scoped map correction. */
(()=>{
'use strict';
const W=globalThis.GolfbagWHS,S=globalThis.GolfbagTravelStats,M=globalThis.GolfTravelMaps;
if(!W||!S||!M)return;
const en=()=>document.documentElement.lang==='en';
const l=(de,gb)=>en()?gb:de;
const name=r=>en()?r.en:r.de;
const decimal=v=>new Intl.NumberFormat(l('de-DE','en-GB'),{minimumFractionDigits:1,maximumFractionDigits:1}).format(v);
const sd=v=>v==null?'–':(v<0?'+':'')+decimal(Math.abs(v));
const fmtDate=v=>!v?'–':GolfTravelVisit.dateText({value:v,precision:v.length===4?'year':v.length===7?'month':'day'},l('de-DE','en-GB'));
const title=()=>l('Golfreisen & Golfpass','Golf trips & passport');
const worldTitle=()=>l('Golfweltkarte','Golf world map');
const langMap=()=>({germany:l('Deutschland','Germany'),europe:l('Europa','Europe'),world:l('Welt','World')});
const el=(tag,text,attrs={})=>{
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  return n;
};
const svg=(tag,attrs={})=>{
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  return n;
};
const btn=(txt,fn,attrs={})=>{
  const b=el('button',txt,{type:'button',...attrs});
  b.addEventListener('click',fn);
  return b;
};
const order=(a,b)=>name(a).localeCompare(name(b),l('de','en'));
const locale=(a,b)=>a.localeCompare(b,l('de','en'));
const list=(values)=>new Intl.ListFormat(l('de','en')).format(values);
const countries=new Map(M.world.regions.map(r=>[r.id,r]));
const countryIndex=S.regionIndex(M.world.regions);
let dialog,tab='germany',selected='',model,detail,atlasMap,editorOpen=false;
let opener=null, worldMode=false;
const own=()=>data.profile?.id;
const readOverrides=()=>own()&&Object.hasOwn(data.travelGeo||{},own())?data.travelGeo[own()]:{};
function compute(){
  const bundle=globalThis.golfbagWHSData?.()??W.build(data.archive,own(),()=>null,geoKey);
  const results=new Map(bundle.rounds.map(row=>[row.r,row.result]));
  const history=ownLife();
  return golfPlayedRoster(ownRounds().map(r=>({r,result:results.get(r),skipRound:!results.has(r)})),history);
}
function saveOverride(place,country,state){
  const owner=own();
  if(!owner||country&&!countries.has(country)||state&&!M.germany.regions.some(r=>r.id===state))return false;
  const perOwner={...readOverrides()};
  for(const k of place.editKeys||[place.editKey])delete perOwner[k];
  if(country)perOwner[place.editKey]={country,state:country==='DE'?state:''};
  const next={...data.travelGeo,[owner]:perOwner};
  try{
    // Fail atomically if local storage is full. Do not edit archive or WHS state.
    localStorage.setItem('golfExperience1',JSON.stringify({...data,travelGeo:next}));
    data.travelGeo=next;
    return true;
  }catch{return false;}
}
function flagLabel(node,course){
  const emoji=S.courseFlag(course,M);
  if(!emoji)return node;
  node.prepend(el('span',emoji,{class:'golf-course-flag','aria-hidden':'true'}));
  return node;
}
const flagTitle=(tag,course)=>flagLabel(el(tag,course.name),course);
let restoreRegionMetric=null;
function regionScore(r,metric){
 const idx=data.archive.findIndex(a=>a===r||(a?.guests||[]).includes(r));
 if(idx<0||r?.ownerId!==own())return;
 const previous={tab,selected,worldMode};
 dialog.close();archiveReturn={stat:'golftravel-region'};
 viewRound(idx,r);
 const back=$('archiveBack');
 if(!back)return;
 back.textContent=l('Zurück zur Kartenstatistik','Back to map statistics');
 back.onclick=()=>{
  archiveReturn=null;show('stats');
  tab=previous.tab;selected=previous.selected;
  restoreRegionMetric={region:selected,key:metric};
  openTravel($(previous.worldMode?'golfWorldTile':'golfTravelTile'),previous.worldMode,true);
    atlasMap?.restore(previous.atlas);
    dialog.scrollTop=previous.scroll;
 };
}
function statGrid(values,rows,summary,regionId){
 const frame=el('div',null,{class:'gt-region-metrics'});
 const grid=el('dl',null,{class:'gt-stat-grid'});
 const panel=el('div',null,{id:'gtMetricDetails',class:'gt-metric-details',hidden:'',tabindex:'-1'});
 const buttons=new Map();
 let active='';
 function open(k,scroll=true){
  const was=active;active=active===k?'':k;
  for(const [id,b] of buttons)b.setAttribute('aria-expanded',String(id===active));
  panel.hidden=!active;
  if(!active){if(scroll)buttons.get(was)?.focus({preventScroll:true});return;}
  const [,label]=values.find(x=>x[0]===active);
  const metric=active;
  panel.replaceChildren(el('h4',label,{id:'gtMetricTitle'}),
   btn(l('Schließen','Close'),()=>open(metric),{class:'secondary','aria-label':l('Detail schließen','Close details')}));
  panel.setAttribute('role','region');panel.setAttribute('aria-labelledby','gtMetricTitle');
  const ul=el('ul',null,{class:'gt-pass-list'});
  if(k==='courses'){
   for(const c of [...summary.courses.values()].sort((a,b)=>locale(a.name,b.name))){
    const li=el('li');li.append(flagLabel(btn(c.name+' ›',()=>openCourseHistory(c.key),{class:'secondary'}),c));ul.append(li);
   }
  }else{
   for(const e of S.metricRows(rows,k,summary).sort(byDate)){
    const li=el('li');
    const tags=[e.date?fmtDate(e.date):l('Datum unbekannt','Date unknown')];
    if(e.visit)tags.push(noCard());
    else if(e.evidence)tags.push(l('Historischer Eintrag','Historical record'));
    else{
     tags.push(e.n+' '+l('Loch','holes'));
     if(k==='bestSD')tags.push(l('Score Differential ','Score Differential ')+sd(e.sd));
     if(k.startsWith('best')&&k!=='bestSD')tags.push(e.gross+' '+l('Schläge','strokes'));
     if(k.startsWith('net'))tags.push(e.net+' '+l('Nettopunkte','net points'));
     if(e.achievementHoles?.[k]?.length)tags.push(l('Bahn ','Hole ')+e.achievementHoles[k].join(', '));
    }
    li.append(flagTitle('strong',e.course),el('small',tags.join(' · ')));
    if(e.source?.scores&&Array.isArray(e.source.c?.pars)&&Array.isArray(e.source.c?.idx))
     li.append(btn(l('Scorecard öffnen','Open scorecard'),()=>regionScore(e.source,k),{class:'secondary'}));
    ul.append(li);
   }
  }
  panel.append(ul.children.length?ul:el('p',l('Keine Einträge für diese Kennzahl.','No records for this statistic.')));
  if(scroll){panel.scrollIntoView({block:'nearest'});panel.focus({preventScroll:true});}
 }
 for(const [key,label,value] of values){
  const cell=el('div',null,{class:'gt-metric-cell'});
  const term=el('dt',label,{id:'gtMetricLabel-'+key});
  const number=el('dd',value,{id:'gtMetricValue-'+key});
  const trigger=btn(null,()=>open(key),{class:'gt-metric-toggle','data-gt-metric':key,
   'aria-controls':panel.id,'aria-expanded':'false','aria-labelledby':term.id+' '+number.id});
  number.append(trigger);
  cell.append(term,number);grid.append(cell);buttons.set(key,trigger);
 }
 frame.append(grid,panel);
 if(restoreRegionMetric?.region===regionId){
  const key=restoreRegionMetric.key;restoreRegionMetric=null;
  if(buttons.has(key)){open(key,false);requestAnimationFrame(()=>{if(panel.isConnected){panel.scrollIntoView({block:'nearest'});panel.focus({preventScroll:true});}});}
 }
 return frame;
}
function openCourseHistory(key){
  const previous={tab,selected,worldMode,atlas:atlasMap?.snapshot(),scroll:dialog.scrollTop};
  dialog.close();
  GolfPlayedCourses.reveal(key,()=>{
    tab=previous.tab;selected=previous.selected;
    openTravel($(previous.worldMode?'golfWorldTile':'golfTravelTile'),previous.worldMode,true);
    atlasMap?.restore(previous.atlas);
    dialog.scrollTop=previous.scroll;
  });
  show('stats');
  // The worldwide view is all-time; a year filter must not hide the selected history.
  if($('statYear')?.value){$('statYear').value='';statistics();}
  const tile=document.querySelector('#stats-world [data-stat="1"]');
  tile?.click();
  const row=[...document.querySelectorAll('#golfPlayedCourses [data-course-key]')].find(n=>n.dataset.courseKey===key);
  row?.scrollIntoView({block:'nearest'});
  row?.querySelector('summary')?.focus({preventScroll:true});
}
function renderRegion(region=M[tab].regions.find(r=>r.id===selected),rows=model.byRegion.get(region?.id)||[],pins=[]){
  detail.replaceChildren();
  if(!region){
    detail.append(el('p',l('Tippe eine Region an oder wähle sie aus der Liste.','Tap a region or choose it from the list.')));
    return;
  }
  const a=S.summarize(rows);
  const heading=el('h3',null,{class:tab==='world'?'gw-country-heading':''});
  const flag=tab==='world'?GolfWorldMap.isoFlag(region.id):'';
  if(flag)heading.append(el('span',flag,{'aria-hidden':'true',class:'gw-country-flag'}));
  heading.append(region.label||name(region));
  detail.append(heading);
  if(tab==='world'&&a.courses.size)detail.append(el('p',courseCount(a.courses.size),{class:'gw-country-count'}));
  if(!a.courses.size){detail.append(el('p',l('Noch kein gespielter Platz in dieser Region.','No played courses in this region yet.')));return;}
  const formatBest=x=>x?x.gross+' ('+(x.relative>0?'+':'')+x.relative+' '+l('zu Par','to par')+')':'–';
  const metrics=statGrid([
    ['courses',l('Golfplätze','Courses'),a.courses.size],['rounds',l('Archivierte Runden','Archived rounds'),a.rounds],
    ['visits',l('Besuche ohne Scorecard','Visits without scorecard'),a.visits],
    ['bestSD',l('Bester Score Differential','Best Score Differential'),sd(a.bestSD)],
    ['best18',l('Bestes Ergebnis zu Par · 18 Loch','Best score to par · 18 holes'),formatBest(a.best18)],
    ['best9',l('Bestes Ergebnis zu Par · 9 Loch','Best score to par · 9 holes'),formatBest(a.best9)],
    ['net18',l('Beste Nettopunkte · 18 Loch','Best net points · 18 holes'),a.net18??'–'],
    ['net9',l('Beste Nettopunkte · 9 Loch','Best net points · 9 holes'),a.net9??'–'],
    ['eagles','Eagles',a.rounds?a.eagles:'–'],['birdies','Birdies',a.rounds?a.birdies:'–'],['pars','Pars',a.rounds?a.pars:'–'],
    ['first',l('Erster Besuch','First visit'),fmtDate(a.first)],['last',l('Letzter Besuch','Last visit'),fmtDate(a.last)]
  ],rows,a,region.id);

  detail.append(el('h4',l('Bespielte Golfplätze','Courses played')));
  const ul=el('ul',null,{class:'gt-courses gw-course-links'});
  const pinpoint=new Set(pins.map(p=>p.course.key));
  for(const c of [...a.courses.values()].sort((x,y)=>locale(x.name,y.name))){
    const li=el('li');
    li.append(flagLabel(btn(c.name+' ›',()=>openCourseHistory(c.key),{class:'secondary','data-gw-history':c.key}),c));
    li.append(el('span',c.entries.length?c.entries.length+' '+l(c.entries.length===1?'Runde':'Runden',c.entries.length===1?'round':'rounds'):c.visits.length?l('Historischer Besuch · keine Scorecard','Historical visit · no scorecard'):l('Historisch gespielt · keine Scorecard','Played historically · no scorecard')));
    if(!pinpoint.has(c.key))li.append(el('small',l('Ohne Kartenmarkierung','No map pin')));
    if(c.visits.length)li.append(el('small',c.visits.length+' · '+l('Besuche ohne Scorecard','Visits without scorecard')));
    if(c.architects.size)li.append(el('small',l('Architektur: ','Architecture: ')+list([...c.architects.values()].sort(locale))));
    ul.append(li);
  }
  detail.append(ul);
  detail.append(metrics);
}
function diaryAdapter(){return own()?globalThis.GolfPersonalDiaryAdapter:null;}
function openDiary(trigger,mode='diary'){
 const adapter=diaryAdapter();
 if(!adapter||!globalThis.GolfTravelDiary)return;
 return GolfTravelDiary.open({adapter,mode,trigger,roster:compute,
  searchCourses:q=>globalThis.GolfPersonal?.searchCourses?.(q)||[],
  addVisit:worldMode?null:()=>dialog.querySelector('#gtAddVisit')?.click(),
  addPhotoVisit:worldMode||!globalThis.GolfPhotoVisit?null:()=>{
   dialog.querySelector('#gtAddVisit')?.click();const box=dialog.querySelector('#gtVisitPhotoBox');if(box)box.open=true;
  },
  onChange:()=>{
   const host=dialog.querySelector('.gt-map-area');
   if(host){const previous=atlasMap?.snapshot();renderMap(host);atlasMap?.restore(previous);}
  }});
}
function renderMap(host){
  detail=el('section',null,{class:'gt-detail gw-detail','aria-live':'polite','aria-label':l('Region im Detail','Region details')});
  atlasMap=GolfWorldMap.mount(host,{kind:tab,roster:model,map:M[tab],t:l,el,svg,button:btn,detail,selected,
    normalize:S.key,countryOf:c=>S.resolveCountry(c.territory||c.countryCode||c.country,countryIndex),
    records:globalThis.GolfbagGPSStore?.records()||{},
    onPick:(id,r,rows,pins)=>{selected=id;renderRegion(r,rows,pins);},onCourse:openCourseHistory,
    onMissing:trigger=>GolfPlaceAdmin.showMissing(trigger),
    wishes:diaryAdapter()&&globalThis.GolfTravelDiary?GolfTravelDiary.mapWishes(diaryAdapter().read(),model):null,
    onWishlist:trigger=>openDiary(trigger,'wishlist')});
}
let passportActive='',returningToPass=false;
const passportSort=rows=>[...rows].sort((a,b)=>locale(a.name,b.name));
const byDate=(a,b)=>(b.date||'').localeCompare(a.date||'')||locale(a.course.name,b.course.name);
const courseCount=n=>n+' '+l(n===1?'Golfplatz':'Golfplätze',n===1?'course':'courses');
function passCourses(courses,withLocation=false){
 const out=el('ul',null,{class:'gt-pass-list'});
 for(const c of passportSort(courses)){
  const item=el('li');item.append(flagTitle('strong',c));
  const bits=[c.location,S.courseCountryLabel(c,M)?.name].filter(Boolean);
  if(withLocation&&bits.length)item.append(el('small',bits.join(' · ')));
  out.append(item);
 }
 return out;
}
function passGroups(groups,withMap=false){
 const out=el('div',null,{class:'gt-pass-groups'});
 for(const g of passportSort(groups)){
  const row=el('details',null,{class:'gt-pass-group'});
  const courseList=[...g.courses];
  row.append(el('summary',g.name+' · '+courseCount(courseList.length)),passCourses(courseList));
  if(withMap){
   row.append(btn(l('Auf der Karte anzeigen','Show on map'),()=>{
    dialog.querySelector('[data-map="germany"]')?.click();
    atlasMap?.selectRegion(g.id,true);
    atlasMap?.canvas.scrollIntoView({block:'nearest'});
   },{class:'secondary'}));
  }
  out.append(row);
 }
 return out;
}
function passportRound(r){
 const parentIndex=(data.archive||[]).findIndex(a=>a===r||(a?.guests||[]).includes(r));
 if(parentIndex<0||r?.ownerId!==own()||typeof viewRound!=='function'||!Array.isArray(r.scores)||!Array.isArray(r.c?.pars)||!Array.isArray(r.c?.idx))return;
 dialog.close();archiveReturn={stat:'golfpass'};
 viewRound(parentIndex,r);
 const back=$('archiveBack');
 if(!back)return;
 back.textContent=l('Zurück zum Golfpass','Back to Golf Passport');
 back.onclick=()=>{
  archiveReturn=null;
  show('stats');
  returningToPass=true;
  $('golfTravelTile')?.click();
 };
}
function passportContent(key,countryStats){
 const pick=entries=>[...S.summarize(entries||[]).courses.values()];
 switch(key){
  case 'states':
   return passGroups(M.germany.regions.filter(r=>model.stateSet.has(r.id)).map(r=>({
    id:r.id,name:name(r),courses:pick(model.byRegion.get(r.id))
   })),true);
  case 'europe':
  case 'world':
   return passGroups([...countryStats.values()].filter(g=>key==='world'||g.europe).map(g=>({
    name:typeof countryDisplayName==='function'?countryDisplayName(g.name):g.name,
    courses:[...g.places].map(k=>model.allCourses.get(k)).filter(Boolean)
   })));
  case 'continents':
   return passGroups([...model.continentSet].map(c=>({name:continentName(c),courses:pick(model.byContinent.get(c))})));
  case 'courses':
   return passCourses(model.allCourses.values(),true);
  case 'visits':
  case 'rounds':{
   const out=el('ul',null,{class:'gt-pass-list'});
   const visit=key==='visits';
   for(const x of [...(visit?model.visits:model.entries)].sort(byDate)){
    const row=el('li');
    row.append(flagTitle('strong',x.course),el('small',
      (x.date?fmtDate(x.date):l('Datum unbekannt','Date unknown'))+' · '+
      (visit?noCard():x.n+' '+l('Loch','holes')+(x.gross==null?'':' · '+l('Brutto ','Gross ')+x.gross))));
    if(!visit&&x.source?.scores&&Array.isArray(x.source.c?.pars)&&Array.isArray(x.source.c?.idx)){
     row.append(btn(l('Scorecard öffnen','Open scorecard'),()=>passportRound(x.source),{class:'secondary'}));
    }
    out.append(row);
   }
   return out;
  }
 }
}
function passport(){
 const sub=el('section',null,{class:'gt-passport'});
 sub.append(el('h3',l('Persönlicher Golfpass','Personal Golf Passport')));
 const listBox=el('div',null,{class:'gt-pass-grid'});
 const details=el('section',null,{id:'gtPassportDetails',class:'gt-pass-details',tabindex:'-1','aria-labelledby':'gtPassportHeading'});
 const countryStats=S.countryStatistics(model.allCourses.values(),M);
 const vals=[
  ['states',l('Bundesländer','German states'),model.stateSet.size,16],
  ['europe',l('Europäische Länder und Spielgebiete','European countries and playing regions'),[...countryStats.values()].filter(r=>r.europe).length],
  ['world',l('Länder und Spielgebiete weltweit','Countries and playing regions worldwide'),countryStats.size],
  ['continents',l('Kontinente','Continents'),model.continentSet.size,7,list([...model.continentSet].map(continentName).sort(locale))],
  ['courses',l('Golfplätze weltweit','Courses worldwide'),model.allCourses.size],
  ['visits',l('Besuche ohne Scorecard','Visits without scorecard'),model.visits.length],
  ['rounds',l('Archivierte Runden','Archived rounds'),model.entries.length]
 ];
 let tiles;
 function showDetails(scroll=false){
  for(const b of tiles)b.setAttribute('aria-expanded',String(b.dataset.gtPass===passportActive));
  const item=vals.find(([k])=>k===passportActive);
  details.hidden=!item;
  details.replaceChildren();
  if(!item)return;
  const [key,title,value]=item;
  const header=el('div',null,{class:'gt-pass-detail-head'});
  header.append(el('h4',title,{id:'gtPassportHeading'}),btn(l('Zuklappen','Collapse'),()=>{
   const focused=tiles.find(b=>b.dataset.gtPass===key);
   passportActive='';showDetails();focused?.focus();
  },{class:'secondary'}));
  details.append(header);
  if(value)details.append(passportContent(key,countryStats));
  else details.append(el('p',l('Hier gibt es noch keine Einträge.','Nothing recorded here yet.')));
  if(scroll){details.focus({preventScroll:true});details.scrollIntoView({block:'nearest'});}
 }
 tiles=vals.map(([key,title,value,max,note])=>{
  const card=btn('',()=>{passportActive=passportActive===key?'':key;showDetails(Boolean(passportActive));},
   {class:'gt-pass-item','data-gt-pass':key,'aria-controls':details.id,'aria-expanded':'false'});
  card.append(el('strong',max?value+' / '+max:value),el('span',title));
  if(max)card.append(el('progress',null,{value,max,'aria-label':title}));
  if(note)card.append(el('small',note));
  card.append(el('span','›',{class:'gt-pass-chevron','aria-hidden':'true'}));
  listBox.append(card);
  return card;
 });
 showDetails();
 sub.append(listBox,details,el('p',l('Eigene Runden und historische Platzbesuche zählen für Karte und Golfpass. Auch ein historisches Spielergebnis belegt einen bespielten Platz. Jeder Platz zählt einmal; Rundenzahl und Spielstatistik hier stammen nur aus Scorecards.','Your rounds, historical visits and recorded historical achievements mark courses as played. Each course counts once; round counts and playing statistics here come only from scorecards.'),{class:'muted'}));
 sub.append(el('p',l('Wie in der Länderstatistik zählen England, Schottland, Wales und Nordirland einzeln; auf der Karte liegen sie unter Vereinigtes Königreich. Guadeloupe und Martinique sind nur auf der Karte separat.','As in the country statistics, England, Scotland, Wales and Northern Ireland count individually but share the United Kingdom on the map. Guadeloupe and Martinique are separate only on the map.'),{class:'muted'}));
 return sub;
}
function editor(){
  const overrides=readOverrides()||{}, unresolved=[], edited=[];
  const isEdited=c=>[...(c.editKeys||[c.editKey])].some(k=>Object.hasOwn(overrides,k));
  for(const c of model.allCourses.values()){
    if(c.managementId)continue;
    if(!c.country||(c.country==='DE'&&!c.state))unresolved.push(c);
    else if(isEdited(c))edited.push(c);
  }
  if(!unresolved.length&&!edited.length)return null;
  const block=el('details',null,{class:'gt-editor'});
  block.open=editorOpen;
  block.addEventListener('toggle',()=>{editorOpen=block.open;});
  block.append(el('summary',l('Regionen zuordnen','Assign regions')+' · '+unresolved.length+' '+l('offen','missing')));
  block.append(el('p',l('Ergänzungen gelten nur für deinen Golfpass und seine Karten. Die Scorekarten bleiben unverändert.','Assignments are used only for your travel maps and passport. They do not change your scorecards.')));
  const ul=el('div',null,{class:'gt-editor-list'});
  for(const c of [...unresolved.sort((a,b)=>locale(a.name,b.name)),...edited.sort((a,b)=>locale(a.name,b.name))]){
    const card=el('div',null,{class:'gt-editor-item'});
    const label=el('p',[c.location,c.rawCountry].filter(Boolean).join(' · '));
    card.append(flagTitle('h4',c),label);
    const country=el('select',null,{'aria-label':l('Land für ','Country for ')+c.name});
    country.append(el('option',l('Land/Gebiet auswählen …','Choose country/territory …'),{value:''}));
    for(const r of [...M.world.regions].sort(order))country.append(el('option',name(r),{value:r.id}));
    country.value=c.country;
    const state=el('select',null,{'aria-label':l('Bundesland für ','German state for ')+c.name});
    state.append(el('option',l('Bundesland auswählen …','Choose German state …'),{value:''}));
    for(const r of [...M.germany.regions].sort(order))state.append(el('option',name(r),{value:r.id}));
    state.value=c.state;
    state.hidden=country.value!=='DE';
    country.addEventListener('change',()=>{state.hidden=country.value!=='DE';});
    const err=el('p','',{role:'alert'});
    function commit(doReset){
      if(!doReset&&(!country.value||(country.value==='DE'&&!state.value))){
        err.textContent=l('Bitte Land und gegebenenfalls Bundesland auswählen.','Choose a country and, if applicable, a German state.');
        return;
      }
      if(!saveOverride(c,doReset?'':country.value,doReset?'':state.value)){
        err.textContent=l('Zuordnung konnte nicht gespeichert werden.','The assignment could not be saved.');
        return;
      }
      editorOpen=true;
      const old=dialog.scrollTop;
      paint();
      dialog.scrollTop=old;
      dialog.querySelector('.gt-editor summary')?.focus();
    }
    const actions=el('div',null,{class:'gt-tools'});
    actions.append(btn(l('Zuordnung speichern','Save assignment'),()=>commit(false)));
    if(isEdited(c))actions.append(btn(l('Zurücknehmen','Undo'),()=>commit(true),{class:'secondary'}));
    card.append(country,state,actions,err);
    ul.append(card);
  }
  block.append(ul);
  return block;
}
const V=globalThis.GolfTravelVisit;
const continentNames={Africa:'Afrika',Europe:'Europa',Asia:'Asien',Oceania:'Ozeanien','South America':'Südamerika','North America':'Nordamerika',Antarctica:'Antarktis'};
const continentName=x=>en()?x:continentNames[x]||x;
// ISO codes for Caribbean islands and territories; this is a subregion, not a continent.
const caribbeanCountries=new Set('AG AI AW BB BL BQ BS CU CW DM DO GD GP HT JM KN KY LC MF MQ MS PR SX TC TT VC VG VI'.split(' '));
const dateLocale=()=>l('de-DE','en-GB');
const visitLabel=()=>l('Golfplatzbesuch hinzufügen','Add a golf course visit');
const noCard=()=>l('Besuch ohne Scorecard','Visit without scorecard');
let visitEditing=null,visitMode=false,visitListOpen=false,visitFeedback='';
const mapCountries=()=>[...M.world.regions].sort(order);
const stateIndex=new Map(M.germany.regions.map(r=>[r.id,r]));
const regionIds=S.regionIndex(M.world.regions,{'USA':'US','UK':'GB','Schottland':'GB','Nordirland':'GB','Dom. Rep.':'DO','Frankreich / Guadeloupe':'GP','Frankreich / Martinique':'MQ'});
const getCountry=c=>S.resolveCountry(c.territory||c.countryCode||c.country||countryOf(c),regionIds);
const getVisitDate=a=>V.dateText(V.when(a,W),dateLocale())||l('Datum unbekannt','Date unknown');
function saveLifeVisits(next){
 if(!next)return false;
 try{
  const snapshot={...data,life:next};
  localStorage.setItem('golfExperience1',JSON.stringify(snapshot));
  data.life=next;
 }catch{return false;}
 if(typeof statistics==='function')statistics();
 if(typeof lifeRender==='function')lifeRender();
 if(typeof golfBackupUI==='function')golfBackupUI();
 return true;
}
function repaintVisits(focusId,scroll){
 const old=dialog.scrollTop;
 paint();
 if(scroll)dialog.querySelector('#'+focusId)?.scrollIntoView({block:'nearest'});
 else dialog.scrollTop=old;
 dialog.querySelector('#'+focusId)?.focus({preventScroll:true});
}
function visitControls(){
 const current=typeof ownLife==='function'?ownLife().filter(a=>a.kind==='visit'):[];
 const wrapper=el('section',null,{class:'gt-visit-controls'});
 if(!own()){
  wrapper.append(el('p',l('Richte dein Spielerprofil ein, um Golfplatzbesuche zu speichern.','Set up your player profile to save golf course visits.')));
  return wrapper;
 }
 const add=btn(visitLabel(),()=>{
  visitEditing=null;visitMode=true;visitFeedback='';repaintVisits('gtVisitCourse',true);
 },{id:'gtAddVisit',class:'gt-primary'});
 wrapper.append(add,el('p',visitFeedback,{role:'status',class:'gt-visit-status'}));
 const onFinish=text=>{
  visitMode=false;visitEditing=null;visitFeedback=text;visitListOpen=false;repaintVisits('gtAddVisit',true);
 };
 if(visitMode)wrapper.append(visitForm(visitEditing,onFinish));
 if(current.length){
  const list=el('details',null,{class:'gt-visit-list'});
  list.open=visitListOpen;
  list.addEventListener('toggle',()=>{if(list.isConnected)visitListOpen=list.open;});
  list.append(el('summary',l('Besuche verwalten','Manage visits')+' · '+current.length));
  const rows=el('ul',null,{class:'gt-courses'});
  const byVisit=new Map(model.visits.map(e=>[e.source,e.course]));
  for(const row of current.slice().reverse()){
   const item=el('li');
   item.append(flagLabel(el('strong',row.club),byVisit.get(row)||{country:getCountry({name:row.club,...row})}),el('small',getVisitDate(row)+' · '+noCard()),
    el('small',[name(countries.get(getCountry({name:row.club,...row}))||{de:row.country,en:row.country}),stateIndex.has(row.stateCode)?name(stateIndex.get(row.stateCode)):row.region].filter(Boolean).join(' · ')));
   if(row.travelPhotoCourseSource==='OpenGC')item.append(el('a','OpenGC · ODbL 1.0',{href:'https://opendatacommons.org/licenses/odbl/1-0/',target:'_blank',rel:'noopener'}));
   const actions=el('div',null,{class:'gt-tools'});
   actions.append(btn(l('Bearbeiten','Edit'),()=>{
    visitEditing=row;visitMode=true;visitFeedback='';repaintVisits('gtVisitName',true);
   },{class:'secondary','aria-label':l('Besuch bearbeiten: ','Edit visit: ')+row.club}),
   btn(l('Löschen','Delete'),()=>{
    if(!confirm(l('Diesen Besuch ohne Scorecard löschen?','Delete this visit without a scorecard?')+'\n'+row.club+' · '+getVisitDate(row)))return;
    const index=lifeRows().indexOf(row);
    const ok=saveLifeVisits(V.change(lifeRows(),own(),row,null));
    if(ok&&typeof lifeEdit!=='undefined'&&lifeEdit!=null&&index>=0&&lifeEdit>=index)lifeEdit=lifeEdit===index?null:lifeEdit-1;
    onFinish(ok?l('Besuch gelöscht.','Visit deleted.'):l('Besuch konnte nicht gelöscht werden.','Visit could not be deleted.'));
   },{class:'secondary','aria-label':l('Besuch löschen: ','Delete visit: ')+row.club}));
   item.append(actions);rows.append(item);
  }
  list.append(rows);wrapper.append(list);
 }
 return wrapper;
}
function visitForm(old,onFinish){
 const form=el('form',null,{id:'gtVisitForm',class:'gt-visit-form'});
 const heading=l(old?'Besuch bearbeiten':'Neuer Besuch',old?'Edit visit':'New visit');
 form.append(el('h3',heading),el('p',noCard()+' · '+l('Ändert keine Rundenergebnisse.','Does not change round results.')));
 function input(id,label,attrs={}){
  const n=el('input',null,{id,...attrs});field(n,label);return n;
 }
 function field(n,label){
  const labelEl=el('label',label,{for:n.id});labelEl.append(n);form.append(labelEl);
  return labelEl;
 }
 function select(id,label,options){
  const n=el('select',null,{id});
  for(const [value,text] of options)n.append(el('option',text,{value}));
  field(n,label);return n;
 }
 const available=[],byKey=new Set();
 for(const c of data.courses||[]){
  const id=JSON.stringify([geoKey(c.name),getCountry(c)]);
  if(!c.name||byKey.has(id))continue;
  byKey.add(id);available.push(c);
 }
 // Courses from earlier archive/history also remain selectable if not in the active tee catalogue.
 for(const c of model.allCourses.values()){
  const id=JSON.stringify([geoKey(c.name),c.country]);
  if(byKey.has(id))continue;
  byKey.add(id);available.push({name:c.name,countryCode:c.country,stateCode:c.state,city:c.location,architect:[...c.architects.values()].join(', ')});
 }
 available.sort((a,b)=>locale(a.name,b.name));
 const picker=select('gtVisitCourse',l('Aus vorhandenen Plätzen wählen','Choose an existing course'),[
  ['',l('Platz auswählen …','Choose a course …')],['manual',l('Anderen Platz manuell eingeben','Enter another course manually')],
  ...available.map((c,i)=>[String(i),c.name+(getCountry(c)?' · '+name(countries.get(getCountry(c))):'')])
 ]);
 const courseName=input('gtVisitName',l('Golfplatzname','Golf course name'),{required:'',maxlength:120,autocomplete:'off'});
 const country=select('gtVisitCountry',l('Land oder Gebiet','Country or territory'),[['',l('Bitte auswählen','Select one')],...mapCountries().map(r=>[r.id,name(r)])]);
 country.required=true;
 const state=select('gtVisitState',l('Bundesland (optional)','German state (optional)'),[['',l('Nicht bekannt','Unknown')],...[...M.germany.regions].sort(order).map(r=>[r.id,name(r)])]);
 const region=input('gtVisitRegion',l('Region (optional)','Region (optional)'),{maxlength:100});
 const city=input('gtVisitCity',l('Ort (optional)','Town or city (optional)'),{maxlength:100});
 const continent=select('gtVisitContinent',l('Kontinent','Continent'),[['',l('Nicht bekannt','Unknown')],...Object.keys(continentNames).flatMap(k=>k==='North America'?[[k,continentName(k)],['Caribbean',l('Karibik (Nordamerika)','Caribbean (North America)')]]:[[k,continentName(k)]])]);
 const architect=input('gtVisitArchitect',l('Golfplatzarchitekt (optional)','Course architect (optional)'),{maxlength:160});
 const dateKind=select('gtVisitDateKind',l('Besuchsdatum','Visit date'),[['unknown',l('Unbekannt','Unknown')],['year',l('Nur Jahr','Year only')],['month',l('Monat und Jahr','Month and year')],['day',l('Genaues Datum','Exact date')]]);
 const year=input('gtVisitYear',l('Jahr','Year'),{inputmode:'numeric',maxlength:4,placeholder:'2026'});
 const month=select('gtVisitMonth',l('Monat','Month'),[['',l('Bitte auswählen','Select one')],...Array.from({length:12},(_,i)=>[String(i+1).padStart(2,'0'),new Intl.DateTimeFormat(dateLocale(),{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2024,i,1)))])]);
 const day=input('gtVisitDay',l('Datum','Date'),{type:'date'});
 const alert=el('p','',{role:'alert'});
 const actions=el('div',null,{class:'gt-tools'});
 const save=el('button',l('Besuch speichern','Save visit'),{type:'submit',id:'gtSaveVisit'});
 const cancel=btn(l('Abbrechen','Cancel'),()=>{visitMode=false;visitEditing=null;repaintVisits('gtAddVisit');},{class:'secondary'});
 actions.append(save,cancel);form.append(alert,actions);
 const toggDate=()=>{
  const k=dateKind.value;
  year.parentElement.hidden=!(k==='year'||k==='month');
  month.parentElement.hidden=k!=='month';
  day.parentElement.hidden=k!=='day';
 };
 function toggleGeo(fill){
  state.parentElement.hidden=country.value!=='DE';
  region.parentElement.hidden=country.value==='DE';
  const isCaribbean=caribbeanCountries.has(country.value);
  continent.querySelector('option[value="Caribbean"]').disabled=!isCaribbean;
  if(fill)continent.value=isCaribbean?'Caribbean':countries.get(country.value)?.continent||'';
 }
 function fill(c){
  courseName.value=c.name||'';country.value=getCountry(c);city.value=c.city||c.location||locationOf(c)||'';
  state.value=c.stateCode||[...stateIndex.values()].find(r=>[r.id,r.de,r.en].some(x=>S.key(x)===S.key(c.state||c.bundesland||c.region)))?.id||'';
  region.value=c.region||'';architect.value=c.architect||'';
  toggleGeo(true);
  if(caribbeanCountries.has(country.value)&&c.travelSubregion==='Caribbean')continent.value='Caribbean';
  else if(Object.hasOwn(continentNames,c.travelContinent))continent.value=c.travelContinent;
 }
 const Photo=globalThis.GolfPhotoVisit;
 const photoHistory=()=>[
  ...model.visits.map(v=>({name:v.course.name,country:v.course.country,date:v.date,visit:true,searchNames:[v.source.club,...v.course.managementNames]})),
  ...model.entries.map(r=>({name:r.course.name,country:r.course.country,date:r.date,visit:false,searchNames:[r.source.c.name,...r.course.managementNames]}))
 ];
 const photoOpts={key:geoKey,countryKey:value=>S.resolveCountry(value,regionIds)||S.key(value)};
 function matchPhotoHistory(club,land,date){
  const results=[];
  for(const r of photoHistory()){
   const match=Photo.matchingHistory(r.searchNames.filter(Boolean).map(n=>({...r,name:n})),{name:club,country:land,date},photoOpts)[0];
   if(match)results.push(match);
  }
  return results;
 }
 let photoState,photoCourse=null,previousPhoto=false;
 if(!old&&Photo){
  const photoBox=el('details',null,{class:'gt-photo-visit',id:'gtVisitPhotoBox'});
  photoBox.append(el('summary',l('Besuch aus Fotos erfassen','Add a visit from photos')));
  photoState=Photo.mount(photoBox,{t:l,el,btn,countryKey:photoOpts.countryKey,
   getRows:async()=>{
    let catalog=[];
    try{catalog=await globalThis.GolfbagOpenGCCatalog?.mapPoints()||[];}catch{/* Saved courses remain usable. */}
    const saved=[...available].flatMap(c=>{
     const coords=GolfWorldMap.explicit(c);
     return coords?[{name:c.name,city:c.location||c.city,country:getCountry(c),coords,personal:true,saved:c}]:[];
    });
    const played=GolfWorldMap.locations(model,globalThis.GolfWorldPublicPins||[],S.key,globalThis.GolfbagGPSStore?.records()||{},c=>getCountry(c));
    const local=[...saved,...played.map(p=>({name:p.course.name,city:p.course.location,country:p.course.country,coords:p.point,personal:true}))];
    return {rows:[...local,...catalog],catalogLoaded:catalog.length>0};
   },
   onActivate:()=>{
    if(previousPhoto){picker.value='';fill({});dateKind.value='unknown';day.value='';year.value='';month.value='';toggDate();}
    previousPhoto=true;photoCourse=null;alert.textContent='';
   },
   onDate:value=>{if(dateKind.value==='unknown'){day.value=value;dateKind.value='day';toggDate();}},
   onPick:c=>{
    const course=c.saved||available.find(x=>geoKey(x.name)===geoKey(c.name)&&getCountry(x)===photoOpts.countryKey(c.country));
    picker.value=course?String(available.indexOf(course)):'manual';
    fill(course||{name:c.name,country:c.country,city:c.city});
    photoCourse=c.personal||course?null:{name:courseName.value,country:country.value};
    const same=matchPhotoHistory(courseName.value,country.value,day.value);
    alert.textContent=same.length?l('Dieser Platz ist schon in deiner Historie. Prüfe das Besuchsdatum vor dem Speichern.','This course is already in your history. Check the visit date before saving.'):'';
    courseName.focus({preventScroll:true});
   },
   history:(c,date)=>{
    const matches=matchPhotoHistory(c.name,c.country,date);
    const exact=matches.find(r=>date&&r.date===date);
    return {label:exact?l('Bereits an diesem Datum erfasst','Already recorded on this date'):
     matches.length?l('In deiner Historie','In your history'):''};
   }});
  form.insertBefore(photoBox,picker.parentElement);
 }
 if(old){
  fill({...old,name:old.club});picker.value='manual';
  const d=V.when(old,W);dateKind.value=d.precision;
  if(d.precision==='day')day.value=d.value;
  if(d.precision==='year'||d.precision==='month'){year.value=d.value.slice(0,4);month.value=d.value.slice(5);}
 }
 picker.addEventListener('change',()=>{
  if(picker.value&&picker.value!=='manual')fill(available[Number(picker.value)]);
  courseName.focus();
 });
 country.addEventListener('change',()=>{state.value='';toggleGeo(true);});
 dateKind.addEventListener('change',toggDate);toggleGeo(!old);toggDate();
 form.addEventListener('submit',e=>{
  e.preventDefault();
  const k=dateKind.value,owner=own(),raw=k==='day'?day.value:k==='month'?year.value.trim()+'-'+month.value:year.value;
  const when=V.parse(k,raw),land=countries.get(country.value),club=courseName.value.trim();
  if(!when){alert.textContent=l('Bitte ein gültiges Datum bzw. Jahr eingeben.','Enter a valid date or year.');return;}
  if(!owner||!land||!club){alert.textContent=l('Bitte Golfplatzname und Land angeben.','Enter a course name and country.');return;}
  if(photoState?.active){
   if(photoState.pending){alert.textContent=l('Die Fotoauswertung läuft noch.','The photo is still being analysed.');return;}
   const history=matchPhotoHistory(club,land.id,when.value);
   if(when.precision==='day'&&history.some(r=>r.date===when.value)){
    alert.textContent=l('Für diesen Platz ist an diesem Datum bereits ein Besuch oder eine Runde erfasst. Nichts wurde doppelt gespeichert.','A visit or round is already recorded for this course and date. No duplicate was saved.');
    return;
   }
   if(history.length&&when.precision!=='day'&&!confirm(l('Der Platz ist bereits in deiner Historie. Ohne genaues Datum ist ein Dublettenabgleich nicht möglich. Weiteren Besuch speichern?',
     'The course is already in your history. Without an exact date duplicates cannot be checked. Save a separate visit?')))return;
  }
  const same=available.find(c=>geoKey(c.name)===geoKey(club)&&getCountry(c)===land.id);
  const next={...old,kind:'visit',ownerId:owner,player:data.profile.name,club:same?.name||club,country:land.de,countryCode:land.id,
   stateCode:land.id==='DE'?state.value:'',region:land.id==='DE'?'':region.value.trim(),city:city.value.trim(),
   architect:architect.value.trim(),travelContinent:continent.value==='Caribbean'?'North America':continent.value,travelSubregion:continent.value==='Caribbean'?'Caribbean':undefined,date:when.precision==='day'?when.value:'',
   travelWhen:when,travelVisitId:old?.travelVisitId||crypto.randomUUID()};
  if(photoCourse&&geoKey(club)===geoKey(photoCourse.name)&&land.id===photoCourse.country)next.travelPhotoCourseSource='OpenGC';
  if(!saveLifeVisits(V.change(lifeRows(),owner,old,next))){alert.textContent=l('Besuch konnte nicht gespeichert werden.','Visit could not be saved.');return;}
  if(photoState?.active){model=compute();}
  if(!photoState?.next())onFinish(l('Besuch gespeichert.','Visit saved.'));
 });
 return form;
}

function paint(){
  model=compute();
  const bar=el('div',null,{class:'gt-bar'});
  bar.append(el('h2',worldMode?l('Meine Golfwelt','My Golf World'):title(),{id:'gtDialogTitle'}),btn(l('Schließen','Close'),()=>dialog.close()));
  const tabs=el('div',null,{class:'gt-tabs',role:'group','aria-label':l('Karte auswählen','Choose a map')});
  const host=el('div',null,{class:'gt-map-area'});
  for(const [id,txt] of Object.entries(langMap())){
    tabs.append(btn(txt,()=>{
      if(tab===id)return;
      tab=id;
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.map===id));
      renderMap(host);
    },{'data-map':id,'aria-pressed':String(id===tab)}));
  }
  const footer=el('p',null,{class:'gt-sources'});
  footer.append(el('a',l('Kartendaten und Quellen','Map data and sources'),{href:'./golf-travel-map-sources.html',target:'_blank',rel:'noopener'}));
  const form=editor();
  const fairway=own()&&globalThis.GolfFairway?btn('Fairway Top 100',ev=>GolfFairway.open(ev.currentTarget),{class:'secondary',id:'gtFairwayOpen'}):null;
  const diary=diaryAdapter()&&globalThis.GolfTravelDiary?btn(l('Reisetagebuch','Golf diary'),ev=>openDiary(ev.currentTarget),{class:'secondary',id:'gtDiaryOpen'}):null;
  dialog.replaceChildren(bar,...(worldMode?[tabs,host]:[visitControls(),...(diary?[diary]:[]),...(fairway?[fairway]:[]),passport(),tabs,host,...(form?[form]:[])]),footer);
  renderMap(host);
}
function openTravel(tile,world=false,keep=false){
  if(!dialog){
    dialog=el('dialog',null,{class:'gt-dialog',id:'golfTravelDialog','aria-labelledby':'gtDialogTitle',translate:'no'});
    document.body.append(dialog);
    dialog.addEventListener('close',()=>{if($('stats')?.hidden)return;(opener?.isConnected?opener:document.getElementById('golfTravelTile'))?.focus();});
  }
  worldMode=world;dialog.classList.toggle('gw-dialog',world);
  if(world){if(!keep){tab='world';selected='';}}
  else if(!keep&&!returningToPass)tab='germany';
  opener=tile;
  visitMode=false;visitEditing=null;visitFeedback='';
  passportActive=returningToPass?'rounds':'';returningToPass=false;
  paint();
  if(!dialog.open)dialog.showModal();
  if(passportActive)dialog.querySelector('#gtPassportDetails')?.scrollIntoView({block:'nearest'});
  else dialog.scrollTop=0;
}
function mount(menu){
  if(!menu||menu.querySelector('#golfTravelTile'))return;
  const tile=btn(null,()=>openTravel(tile),{id:'golfTravelTile',class:'stat-tile gt-tile'});
  const mapTile=btn(null,()=>openTravel(mapTile,true),{id:'golfWorldTile',class:'stat-tile gt-tile'});
  const globe=svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'});
  globe.append(svg('circle',{cx:12,cy:12,r:9}),svg('path',{d:'M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18'}));
  tile.append(globe,el('span',title()));
  mapTile.append(globe.cloneNode(true),el('span',worldTitle()));
  menu.append(tile,mapTile);
}
document.addEventListener('golf-place-map-change',()=>{
 if(!dialog?.open||visitMode)return;
 const host=dialog.querySelector('.gt-map-area');
 if(host){model=compute();renderMap(host);}
});
globalThis.GolfbagTravel={mount};
})();
