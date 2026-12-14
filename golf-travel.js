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
const fmtDate=v=>v?new Intl.DateTimeFormat(l('de-DE','en-GB'),{dateStyle:'medium',timeZone:'UTC'}).format(new Date(v+'T00:00Z')):'–';
const title=()=>l('Meine Golfreisen','My Golf Travels');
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
const regionsSorted={};
let sortedLang='';
let dialog,tab='germany',selected='',zoom=1,model,pan,detail,select,svgMap,minus,plus,centerBtn,editorOpen=false;
let opener=null;
const own=()=>data.profile?.id;
const readOverrides=()=>own()&&Object.hasOwn(data.travelGeo||{},own())?data.travelGeo[own()]:{};
function compute(){
  const bundle=globalThis.golfbagWHSData?.()??W.build(data.archive,own(),()=>null,geoKey);
  const courses=Array.isArray(data.courses)?data.courses.slice():[];
  const historical=typeof ownLife==='function'?ownLife():[];
  for(const a of historical){
    if(a?.club)courses.push({...a,name:a.club});
  }
  return S.analyze(bundle.rounds,M,W,{courses,visits:historical,country:countryOf,location:locationOf,clubKey:geoKey,overrides:readOverrides()});
}
function saveOverride(place,country,state){
  const owner=own();
  if(!owner||country&&!countries.has(country)||state&&!M.germany.regions.some(r=>r.id===state))return false;
  const perOwner={...readOverrides()};
  if(country)perOwner[place.editKey]={country,state:country==='DE'?state:''};
  else delete perOwner[place.editKey];
  const next={...data.travelGeo,[owner]:perOwner};
  try{
    // Fail atomically if local storage is full. Do not edit archive or WHS state.
    localStorage.setItem('golfExperience1',JSON.stringify({...data,travelGeo:next}));
    data.travelGeo=next;
    return true;
  }catch{return false;}
}
function setZoom(next,focus){
  const old=zoom;
  zoom=Math.max(1,Math.min(8,next));
  const cx=(pan.scrollLeft+pan.clientWidth/2)/old,cy=(pan.scrollTop+pan.clientHeight/2)/old;
  svgMap.style.width=(100*zoom)+'%';
  minus.disabled=zoom<=1;plus.disabled=zoom>=8;
  centerBtn.disabled=zoom<=1;
  if(focus&&Number.isFinite(focus.x)&&Number.isFinite(focus.y)){
    const vv=M[tab].viewBox.split(/\s+/).map(Number),w=svgMap.clientWidth,h=svgMap.clientHeight;
    pan.scrollLeft=(focus.x-vv[0])/vv[2]*w-pan.clientWidth/2;
    pan.scrollTop=(focus.y-vv[1])/vv[3]*h-pan.clientHeight/2;
  }else{
    pan.scrollLeft=cx*zoom-pan.clientWidth/2;
    pan.scrollTop=cy*zoom-pan.clientHeight/2;
  }
}
function selectRegion(id){
  selected=id;
  select.value=id;
  svgMap.querySelectorAll('[data-region]').forEach(n=>n.classList.toggle('gt-selected',n.getAttribute('data-region')===id));
  renderRegion();
}
function statGrid(values){
  const grid=el('dl',null,{class:'gt-stat-grid'});
  for(const [label,value] of values){
    const cell=el('div');
    cell.append(el('dt',label),el('dd',value));
    grid.append(cell);
  }
  return grid;
}
function renderRegion(){
  detail.replaceChildren();
  const region=M[tab].regions.find(r=>r.id===selected);
  if(!region){
    detail.append(el('p',l('Tippe eine Region an oder wähle sie aus der Liste.','Tap a region or choose it from the list.')));
    return;
  }
  const a=S.summarize(model.byRegion.get(region.id)||[]);
  detail.append(el('h3',name(region)));
  if(!a.courses.size){detail.append(el('p',l('Noch kein gespielter Platz in dieser Region.','No played courses in this region yet.')));return;}
  const formatBest=x=>x?x.gross+' ('+(x.relative>0?'+':'')+x.relative+' '+l('zu Par','to par')+')':'–';
  detail.append(statGrid([
    [l('Golfplätze','Courses'),a.courses.size],[l('Archivierte Runden','Archived rounds'),a.rounds],
    [l('Bester Score Differential','Best Score Differential'),sd(a.bestSD)],
    [l('Bestes Ergebnis zu Par · 18 Loch','Best score to par · 18 holes'),formatBest(a.best18)],
    [l('Bestes Ergebnis zu Par · 9 Loch','Best score to par · 9 holes'),formatBest(a.best9)],
    [l('Beste Nettopunkte · 18 Loch','Best net points · 18 holes'),a.net18??'–'],
    [l('Beste Nettopunkte · 9 Loch','Best net points · 9 holes'),a.net9??'–'],
    ['Eagles',a.rounds?a.eagles:'–'],['Birdies',a.rounds?a.birdies:'–'],['Pars',a.rounds?a.pars:'–'],
    [l('Erster Besuch','First visit'),fmtDate(a.first)],[l('Letzter Besuch','Last visit'),fmtDate(a.last)]
  ]));
  detail.append(el('h4',l('Bespielte Golfplätze','Courses played')));
  const ul=el('ul',null,{class:'gt-courses'});
  for(const c of [...a.courses.values()].sort((x,y)=>locale(x.name,y.name))){
    const li=el('li');
    li.append(el('strong',c.name),el('span',c.entries.length?c.entries.length+' '+l(c.entries.length===1?'Runde':'Runden',c.entries.length===1?'round':'rounds'):l('Historischer Besuch · keine Scorecard','Historical visit · no scorecard')));
    if(c.architects.size)li.append(el('small',l('Architektur: ','Architecture: ')+list([...c.architects.values()].sort(locale))));
    ul.append(li);
  }
  detail.append(ul);
}
function renderMap(host){
  const language=l('de','en');
  if(language!==sortedLang){for(const k of Object.keys(regionsSorted))delete regionsSorted[k];sortedLang=language;}
  const map=M[tab],regions=(regionsSorted[tab]??=[...map.regions].sort(order));
  zoom=1;
  if(!map.regions.some(r=>r.id===selected))selected='';
  svgMap=svg('svg',{viewBox:map.viewBox,role:'img','aria-label':langMap()[tab],class:'gt-map'});
  for(const marker of [false,true]){
    for(const r of map.regions){
      const isMarker=r.tiny||!r.path;
      if(marker&&!isMarker)continue;
      if(!marker&&!r.path)continue;
      if(marker&&(!Number.isFinite(r.x)||!Number.isFinite(r.y)))continue;
      const path=marker?svg('circle',{cx:r.x,cy:r.y,r:4}):svg('path',{d:r.path,'fill-rule':'evenodd'});
      path.setAttribute('class','gt-region'+(model.byRegion.has(r.id)?' gt-played':'')+(r.id===selected?' gt-selected':'')+(marker?' gt-marker':''));
      path.setAttribute('data-region',r.id);
      const t=svg('title');
      t.textContent=name(r)+(model.byRegion.has(r.id)?' · '+l('bespielt','played'):'');
      path.append(t);
      path.addEventListener('click',()=>selectRegion(r.id));
      svgMap.append(path);
    }
  }
  pan=el('div',null,{class:'gt-map-pan',tabindex:'0','aria-label':l('Karte. Zum Verschieben bei Vergrößerung scrollen.','Map. Scroll to pan when zoomed in.')});
  pan.append(svgMap);
  minus=btn('−',()=>setZoom(zoom/1.6),{'aria-label':l('Verkleinern','Zoom out')});
  plus=btn('+',()=>{
    const target=zoom===1?map.regions.find(r=>r.id===selected):null;
    setZoom(zoom*1.6,target);
  },{'aria-label':l('Vergrößern','Zoom in')});
  centerBtn=btn(l('Zurücksetzen','Reset'),()=>setZoom(1));
  minus.disabled=centerBtn.disabled=true;
  const tools=el('div',null,{class:'gt-tools'});
  tools.append(minus,plus,centerBtn);
  select=el('select',null,{id:'gtRegionSelect'});
  select.append(el('option',l('Region auswählen …','Choose a region …'),{value:''}));
  // List all regions, with played regions shown first and tiny islands selectable even when dots overlap.
  for(const played of [true,false]){
    const matches=regions.filter(r=>model.byRegion.has(r.id)===played);
    if(!matches.length)continue;
    const group=el('optgroup',null,{label:played?l('Bespielt','Played'):l('Noch nicht bespielt','Not yet played')});
    for(const r of matches)group.append(el('option',name(r),{value:r.id}));
    select.append(group);
  }
  select.value=selected;
  select.addEventListener('change',()=>{selectRegion(select.value);if(zoom>1)setZoom(zoom,map.regions.find(r=>r.id===selected));});
  detail=el('section',null,{class:'gt-detail','aria-live':'polite','aria-label':l('Region im Detail','Region details')});
  host.replaceChildren(tools,pan,el('p',l('● Grün: bespielt · Grau: noch nicht bespielt','● Green: played · Grey: not yet played'),{class:'gt-legend'}),
    el('label',l('Region','Region'),{for:'gtRegionSelect'}),select,detail);
  renderRegion();
}
function passport(){
  const sub=el('section',null,{class:'gt-passport'});
  const continents={Africa:'Afrika',Europe:'Europa',Asia:'Asien',Oceania:'Ozeanien','South America':'Südamerika','North America':'Nordamerika',Antarctica:'Antarktis'};
  sub.append(el('h3',l('Persönlicher Golfpass','Personal Golf Passport')));
  const listBox=el('div',null,{class:'gt-pass-grid'});
  const vals=[
    [l('Bundesländer','German states'),model.stateSet.size,16],
    [l('Europäische Länder','European countries'),model.europeSet.size],
    [l('Länder und Gebiete weltweit','Countries and territories worldwide'),model.countrySet.size],
    [l('Kontinente','Continents'),model.continentSet.size,7,list([...model.continentSet].map(x=>en()?x:continents[x]||x).sort(locale))],
    [l('Golfplätze weltweit','Courses worldwide'),model.allCourses.size]
  ];
  for(const [label,value,max,note] of vals){
    const card=el('div',null,{class:'gt-pass-item'});
    card.append(el('strong',max?value+' / '+max:value),el('span',label));
    if(max)card.append(el('progress',null,{value,max,'aria-label':label}));
    if(note)card.append(el('small',note));
    listBox.append(card);
  }
  sub.append(listBox,el('p',l('Eigene Runden und historische Platzbesuche zählen für Karte und Golfpass. Ein Platz zählt nur einmal. Rundenzahl und Spielstatistik stammen ausschließlich aus Scorecards.','Your archived rounds and historical course visits count towards the maps and passport. Each course counts once. Round counts and playing statistics come only from scorecards.'),{class:'muted'}));
  return sub;
}
function editor(){
  const overrides=readOverrides()||{}, unresolved=[], edited=[];
  for(const c of model.allCourses.values()){
    if(!c.country||(c.country==='DE'&&!c.state))unresolved.push(c);
    else if(Object.hasOwn(overrides,c.editKey))edited.push(c);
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
    card.append(el('h4',c.name),label);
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
    if(Object.hasOwn(overrides,c.editKey))actions.append(btn(l('Zurücknehmen','Undo'),()=>commit(true),{class:'secondary'}));
    card.append(country,state,actions,err);
    ul.append(card);
  }
  block.append(ul);
  return block;
}
function paint(){
  model=compute();
  const bar=el('div',null,{class:'gt-bar'});
  bar.append(el('h2',title(),{id:'gtDialogTitle'}),btn(l('Schließen','Close'),()=>dialog.close()));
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
  dialog.replaceChildren(bar,passport(),tabs,host,...(form?[form]:[]),footer);
  renderMap(host);
}
function mount(menu){
  if(!menu||menu.querySelector('#golfTravelTile'))return;
  const tile=btn(null,()=>{
    if(!dialog){
      dialog=el('dialog',null,{class:'gt-dialog',id:'golfTravelDialog','aria-labelledby':'gtDialogTitle',translate:'no'});
      document.body.append(dialog);
      dialog.addEventListener('close',()=>opener?.focus());
    }
    opener=tile;
    paint();
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  },{id:'golfTravelTile',class:'stat-tile gt-tile'});
  const globe=svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'});
  globe.append(svg('circle',{cx:12,cy:12,r:9}),svg('path',{d:'M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18'}));
  tile.append(globe,el('span',title()));
  menu.append(tile);
}
globalThis.GolfbagTravel={mount};
})();
