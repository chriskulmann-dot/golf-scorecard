/* Personal archived hole analysis. Pure model plus an optional DOM view. */
(function(root){
'use strict';
const whs=typeof module==='object'&&module.exports?require('./whs-engine.js'):root.GolfbagWHS;
const normalize=v=>String(v??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/ß/g,'ss').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const number=whs.number;
const parValue=v=>{const p=number(v);return Number.isInteger(p)&&p>=3&&p<=6?p:null;};
const mean=values=>values.length?values.reduce((sum,v)=>sum+v,0)/values.length:null;
const teeKey=v=>normalize(v).replace(/\bgarmin\b/g,'').replace(/\b(white|red|yellow|black|green|blue|men|male|women|female)\b/g,w=>({white:'weiss',red:'rot',yellow:'gelb',black:'schwarz',green:'grun',blue:'blau',men:'herren',male:'herren',women:'damen',female:'damen'})[w]).replace(/\s+/g,' ').trim();
const unsupported=r=>/matchplay|match play|scramble|four ball|fourball|vierball|foursome|greensome/i.test(String(r.gameFormat??r.playFormat??r.scoringFormat??''));
function collect(rounds,{placeFor}={}){
 const entries=new Map(),seen=new Set();
 for(const [position,r] of (Array.isArray(rounds)?rounds:[]).entries()){
  if(!r?.c?.name||!Array.isArray(r.scores)||unsupported(r))continue;
  const {c,d,n,offset,scores}=whs.parts(r);
  if(![9,18].includes(n)||!scores.some(v=>v!=null))continue;
  const place=placeFor?.(r)||{key:JSON.stringify([normalize(c.name),normalize(c.country)]),name:c.name,searchText:[c.name,c.city,c.location,c.country].filter(Boolean).join(' ')};
  const get=(list,i)=>list?.[(list.length===n?0:offset)+i];
  const pars=scores.map((_,i)=>parValue(get(c.pars,i)));
  const si=scores.map((_,i)=>number(get(c.idx,i)));
  const indicesValid=si.every(x=>Number.isInteger(x)&&x>=1&&x<=18)&&new Set(si).size===n;
  const order=indicesValid?[...si].sort((a,b)=>a-b):[];
  const p=number(r.ph),dgvPH=number(d.playingHandicap);
  const ph=Number.isInteger(p)&&Math.abs(p)<=100?p:null;
  const allocation=!r.noEstablishedHandicap&&indicesValid?(ph??(Number.isInteger(dgvPH)&&Math.abs(dgvPH)<=100&&scores.every((v,i)=>{
    const h=d.holes?.find(h=>Number(h.number)===i+offset+1);
    return h&&v===whs.score(h.strokes??(h.scoreStatus==='picked_up_or_struck'?'X':null))&&pars[i]===parValue(h.par)&&si[i]===number(h.strokeIndex);
  })?dgvPH:null)):null;
  const layout=[c.layoutName,c.layout,c.courseName].find(v=>typeof v==='string'&&normalize(v)!==normalize(c.name)&&normalize(v))||'';
  const explicitCode=d.dgvCourseCode??c.dgvCourseCode??'';
  const key=JSON.stringify([place.key,layout?normalize(layout):explicitCode,teeKey(c.tee),n,offset,pars,si]);
  const sourceId=d.id!=null?'dgv:'+d.id:r.garminId!=null?'garmin:'+r.garminId:'';
  if(sourceId&&seen.has(sourceId))continue;
  if(sourceId)seen.add(sourceId);
  if(!entries.has(key))entries.set(key,{key,place,tee:c.tee||'',label:layout,size:n,offset,roundCount:0,holes:pars.map((par,i)=>({number:i+offset+1,par,records:[]}))});
  const g=entries.get(key);g.roundCount++;
  const date=whs.date(r.date);
  scores.forEach((score,i)=>{
   if(score==null)return;
   const par=pars[i];
   const delta=typeof score==='number'&&par!=null?score-par:null;
   const stableford=par!=null&&allocation!=null?(score==='X'?0:Math.max(0,2-delta+whs.strokes(allocation,order.indexOf(si[i])+1,n))):null;
   g.holes[i].records.push({score,delta,stableford,date,position});
  });
 }
 return [...entries.values()].map(g=>({...g,holes:g.holes.map(h=>{
  const values=h.records.filter(v=>typeof v.score==='number').map(v=>v.score);
  const diffs=h.records.map(v=>v.delta).filter(v=>v!=null);
  const points=h.records.map(v=>v.stableford).filter(v=>v!=null);
  const chronological=h.records.filter(v=>v.date&&v.delta!=null).sort((a,b)=>b.date.localeCompare(a.date)||b.position-a.position);
  const trend=[5,10,20].map(n=>{
   const recent=chronological.length>=n?mean(chronological.slice(0,n).map(v=>v.delta)):null;
   const prior=chronological.length>=2*n?mean(chronological.slice(n,2*n).map(v=>v.delta)):null;
   return {n,recent,prior,change:prior==null?null:recent-prior};
  });
  return {number:h.number,par:h.par,count:h.records.length,scoreCount:values.length,parCount:diffs.length,pointsCount:points.length,
   average:mean(diffs),averageScore:mean(values),stableford:mean(points),best:values.length?Math.min(...values):null,worst:values.length?Math.max(...values):null,
   categories:{better:diffs.filter(x=>x<-1).length,birdie:diffs.filter(x=>x===-1).length,par:diffs.filter(x=>x===0).length,bogey:diffs.filter(x=>x===1).length,doublePlus:diffs.filter(x=>x>=2).length},
   pickedUp:h.records.length-values.length,trend};
 })}));
}
const en=()=>document.documentElement.lang==='en';
const l=(de,eng)=>en()?eng:de;
const el=(tag,value,cls)=>{const e=document.createElement(tag);if(value!=null)e.textContent=value;if(cls)e.className=cls;return e;};
const button=(name,click,cls='secondary')=>{const b=el('button',name,cls);b.type='button';b.onclick=click;return b;};
const fmt=new Map();
const average=v=>{
 if(v==null)return '–';
 const locale=l('de-DE','en-GB');
 if(!fmt.has(locale))fmt.set(locale,new Intl.NumberFormat(locale,{minimumFractionDigits:1,maximumFractionDigits:1}));
 return fmt.get(locale).format(Math.abs(v)<0.05?0:v);
};
const signed=v=>v!=null&&v>=0.05?'+'+average(v):average(v);
const countLabel=n=>n+' '+l(n===1?'Runde':'Runden',n===1?'round':'rounds');
function mount(host,{rounds=[],placeFor,searchPlaces}={}){
 host.replaceChildren();host.classList.add('golf-weakness');
 const groups=collect(rounds,{placeFor});
 if(!groups.length){host.append(el('p',l('Noch keine archivierten Einzelergebnisse vorhanden.','No archived hole scores yet.')));return;}
 const places=[...new Map(groups.map(g=>[g.place.key,g.place])).values()].sort((a,b)=>a.name.localeCompare(b.name,l('de','en')));
 const label=el('label',l('Golfplatz suchen','Find a course')),search=el('input'),suggestions=el('div',null,'gw-suggestions'),result=el('p');
 search.type='search';search.autocomplete='off';search.placeholder=l('Name, Ort oder Land','Name, city or country');label.append(search);
 result.setAttribute('role','status');
 const selection=el('label',l('Golfplatz','Course')),select=el('select');
 const variants=el('label',l('Abschlag und Layout','Tee and layout')),variant=el('select');selection.append(select);variants.append(variant);
 const view=el('div');host.append(label,suggestions,result,selection,variants,view);
 const option=(select,text,value)=>{const o=el('option',text);o.value=String(value);select.append(o);};
 let displayGroups=[],selectedHole=null;
 const description=g=>[g.tee||l('Abschlag unbekannt','Unknown tee'),g.label,
  g.size===9?(g.offset?l('Bahnen 10–18','Holes 10–18'):l('Bahnen 1–9','Holes 1–9')):l('18 Bahnen','18 holes'),
  g.holes.every(h=>h.par!=null)?'Par '+g.holes.reduce((sum,h)=>sum+h.par,0):l('Par unvollständig','Incomplete par'),countLabel(g.roundCount)].filter(Boolean).join(' · ');
 const choosePlace=index=>{select.value=String(index);resetVariants();suggestions.hidden=true;};
 const searchMatches=()=>{
  const query=normalize(search.value);
  const tokens=query.split(' ').filter(Boolean);
  return typeof searchPlaces==='function'?searchPlaces(search.value,places):places.filter(p=>tokens.every(t=>normalize(p.searchText||p.name).includes(t)));
 };
 function suggest(){
  suggestions.replaceChildren();suggestions.hidden=!search.value.trim();
  if(suggestions.hidden){result.textContent='';return;}
  const matches=searchMatches();
  result.textContent=matches.length+l(' Treffer',' matches');
  for(const p of matches.slice(0,8)){
   suggestions.append(button(p.name,()=>{search.value=p.name;choosePlace(places.indexOf(p));result.textContent='';}));
  }
 }
 search.addEventListener('input',suggest);
 search.addEventListener('keydown',e=>{if(e.key==='Enter'&&search.value.trim()){
  e.preventDefault();const p=searchMatches()[0];if(p){search.value=p.name;choosePlace(places.indexOf(p));result.textContent='';}
 }});
 places.forEach((p,i)=>option(select,p.name,i));
 function resetVariants(){
  const p=places[Number(select.value)];displayGroups=groups.filter(g=>g.place.key===p?.key);
  variant.replaceChildren();
  const labels=displayGroups.map(description);
  displayGroups.forEach((g,i)=>option(variant,labels[i]+(labels.filter(v=>v===labels[i]).length>1?' · '+l('Variante ','Variant ')+(i+1):''),i));
  selectedHole=null;render();
 }
 function render(){
  const g=displayGroups[Number(variant.value)];view.replaceChildren();if(!g)return;
  view.append(el('p',countLabel(g.roundCount)+' · '+l('Nur archivierte eigene Ergebnisse. Leere Felder bleiben unberücksichtigt.','Only your archived results. Blank holes are excluded.')));
  const tiles=el('div',null,'gw-grid'),details=el('div'),rank=el('ol',null,'gw-rank');
  const info=l('Rot: im Schnitt über Par. Grün: unter Par. Grau: kein Vergleich möglich.','Red: average above par. Green: below par. Grey: no comparison available.');
  view.append(el('h3',l('Bahnen im Überblick','Hole overview')),el('p',info),tiles,details,el('h3',l('Schwierigste Bahnen zuerst','Most challenging holes first')),rank);
  const tileMap=new Map();
  const selectHole=n=>{selectedHole=n;showDetails(g.holes.find(h=>h.number===n));for(const [k,b] of tileMap)b.setAttribute('aria-pressed',String(k===n));};
  for(const h of g.holes){
   const style=h.average==null?'gw-unknown':h.average>=0.05?'gw-over':h.average<=-0.05?'gw-under':'gw-even';
   const b=button('',()=>selectHole(h.number),'gw-hole '+style);
   b.append(el('span',l('Bahn ','Hole ')+h.number),el('strong',signed(h.average)));
   b.setAttribute('aria-pressed','false');
   tiles.append(b);tileMap.set(h.number,b);
  }
  const ranked=g.holes.filter(h=>h.average!=null).sort((a,b)=>b.average-a.average||b.parCount-a.parCount||a.number-b.number);
  for(const h of ranked){
   const row=el('li');row.append(button(l('Bahn ','Hole ')+h.number+' · '+signed(h.average)+' · '+countLabel(h.parCount),()=>{selectHole(h.number);details.scrollIntoView({block:'nearest'});}));rank.append(row);
  }
  if(!ranked.length)view.append(el('p',l('Für diese Auswahl fehlen vergleichbare Par-Werte.','This selection has no comparable par data.')));
  function showDetails(h){
   details.className='gw-detail';details.replaceChildren(el('h4',l('Bahn ','Hole ')+h.number+' · Par '+(h.par??'–')));
   const dl=el('dl');
   const line=(a,b)=>dl.append(el('dt',a),el('dd',String(b??'–')));
   line(l('Erfasste Runden','Recorded rounds'),h.count);
   line(l('Ø Schläge über/unter Par','Average strokes over/under par'),signed(h.average));
   line(l('Beste / schlechteste Schlagzahl','Best / worst strokes'),h.best==null?'–':h.best+' / '+h.worst);
   line(l('Ø Stableford netto','Average net Stableford'),h.stableford==null?'–':average(h.stableford)+' · '+countLabel(h.pointsCount));
   line(l('Aufgehoben / gestrichen','Picked up'),h.pickedUp);
   const frequency=n=>h.parCount?n+' / '+h.parCount+' ('+Math.round(n*100/h.parCount)+' %)':'–';
   line(l('Eagle oder besser','Eagle or better'),frequency(h.categories.better));line('Birdies',frequency(h.categories.birdie));line('Pars',frequency(h.categories.par));
   line('Bogeys',frequency(h.categories.bogey));line(l('Doppelbogey oder schlechter','Double bogey or worse'),frequency(h.categories.doublePlus));
   details.append(dl,el('h5',l('Form im Vergleich zum vorherigen gleich langen Zeitraum','Form compared with the preceding set of the same size')));
   for(const t of h.trend){
    details.append(el('p',l('Letzte ','Last ')+countLabel(t.n)+': '+(t.recent==null?l('noch nicht genug datierte Schlagwerte','not enough dated hole scores yet'):signed(t.recent)+(t.change==null?' · '+l('kein Vergleich möglich','not enough for comparison'):' · '+l('zuvor ','previously ')+signed(t.prior)+' ('+signed(t.change)+')'))));
   }
  }
  if(selectedHole!=null)selectHole(selectedHole);
  else if(ranked.length)selectHole(ranked[0].number);
  else selectHole(g.holes[0].number);
 }
 select.addEventListener('change',resetVariants);variant.addEventListener('change',()=>{selectedHole=null;render();});resetVariants();
}
const api={collect,mount};
if(typeof module==='object'&&module.exports)module.exports=api;else root.GolfWeakness=api;
})(globalThis);
