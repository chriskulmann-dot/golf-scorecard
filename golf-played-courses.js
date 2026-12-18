/* Read-only view of the central played-course roster. No data persistence. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.GolfPlayedCourses=api;
})(globalThis,function(){
 'use strict';
 const norm=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/ß/g,'ss').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const facets=['continent','country','state','architect'];
 const defaults=()=>({q:'',sort:'az',type:'',continent:'',country:'',state:'',architect:''});
 let active=defaults(),opened=new Set(),returnToMap,focusedKey,normalState;
 const scopeRows=(rows,key)=>key?rows.filter(r=>r.key===key):rows;
 function forgetMap(){
  if(focusedKey&&normalState){active=normalState.active;opened=normalState.opened;}
  returnToMap=null;focusedKey=null;normalState=null;
 }
 if(typeof document!=='undefined')document.addEventListener('click',e=>{
  if(e.target.closest?.('nav button'))forgetMap();
 },true);
 const last=(a,b)=>String(b||'').localeCompare(String(a||''));
 function select(rows,state,locale){
  const words=norm(state.q).split(' ').filter(Boolean);
  const cmp=(a,b)=>a.name.localeCompare(b.name,locale)||a.key.localeCompare(b.key);
  return rows.filter(r=>
   words.every(w=>r.search.includes(w))&&facets.every(f=>!state[f]||r[f].has(state[f]))&&
   (state.type==='cards'?r.cards.length:state.type==='visits'?r.visits.length&&!r.cards.length:true)
  ).sort((a,b)=>state.sort==='za'?-cmp(a,b):state.sort==='frequency'?(b.frequency-a.frequency||cmp(a,b)):
   state.sort==='recent'?(last(a.last,b.last)||cmp(a,b)):cmp(a,b));
 }
 function choices(rows,locale){
  return Object.fromEntries(facets.map(f=>[f,[...new Map(rows.flatMap(r=>[...r[f]])).entries()]
   .sort((a,b)=>a[1].localeCompare(b[1],locale))]));
 }
 function mount(host,ctx){
  const {roster,places,cards,architects,openRound,manage,dreams,months}=ctx;
  const en=document.documentElement.lang==='en', locale=en?'en':'de',t=(de,gb)=>en?gb:de;
  const maps=globalThis.GolfTravelMaps,stats=globalThis.GolfbagTravelStats;
  const byId=new Map(maps.world.regions.map(r=>[r.id,r]));
  const states=new Map(maps.germany.regions.map(r=>[r.id,r]));
  const getRegion=r=>r?.[locale]||'';
  const continents=new Map();
  for(const [id,entries] of roster.byContinent){
   for(const e of entries){
    if(!continents.has(e.course.key))continents.set(e.course.key,new Set());
    continents.get(e.course.key).add(id);
   }
  }
  const continentLabel=id=>en?id:({Europe:'Europa',Africa:'Afrika',Asia:'Asien',Oceania:'Ozeanien','North America':'Nordamerika','South America':'Südamerika',Antarctica:'Antarktis'}[id]||id);
  const byArchitect=new Map();
  for(const a of architects.values()){
   if(!norm(a.name)||['unbekannt','unknown'].includes(norm(a.name)))continue;
   for(const k of a.clubs.keys()){
    if(!byArchitect.has(k))byArchitect.set(k,new Map());
    byArchitect.get(k).set(norm(a.name),a.name);
   }
  }
  const allowed=new Set(cards),courseDreams=dreams();
  const datefmt=date=>date?months.dateText({value:date,precision:date.length===4?'year':date.length===7?'month':'day'},locale):t('Datum unbekannt','Unknown date');
  const allRows=[...places.values()].map(p=>{
   const c=p.course,region=byId.get(c.country),state=states.get(c.state),label=stats.courseCountryLabel(c,maps);
   const land=label&&label.id!==c.country?(en?({'GB-SCT':'Scotland','GB-NIR':'Northern Ireland'}[label.id]||label.name):label.name):getRegion(region)||c.rawCountry||'';
   const country=new Map(land?[[label?.id||norm(land),land]]:[]);
   const stateText=getRegion(state);
   const continent=new Map([...(continents.get(c.key)||[])].map(id=>[id,continentLabel(id)]));
   const roundRows=c.entries.filter(e=>allowed.has(e.source)).sort((a,b)=>last(a.date,b.date));
   const visits=c.visits.slice().sort((a,b)=>last(a.date,b.date));
   const history=c.history||[];
   const known=[...roundRows,...visits,...history].map(x=>x.date).filter(Boolean).sort(last);
   const architect=new Map([...(c.architects||[]),...(byArchitect.get(c.key)||[])].map(([,a])=>[norm(a),a]));
   return {key:c.key,name:c.name,flag:stats.courseFlag(c,maps),land,stateText,location:c.location,search:norm([c.name,p.name,...(c.managementNames||[])].join(' ')),continent,country,
    state:new Map(stateText?[[c.state,stateText]]:[]),architect,cards:roundRows,visits,history,frequency:roundRows.length+visits.length,last:known[0],dreams:courseDreams.get(c.key)||[]};
  });
  const rows=scopeRows(allRows,focusedKey);
  const el=(tag,value,attrs={})=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
  const btn=(title,fn)=>{const b=el('button',title,{type:'button',class:'secondary'});b.onclick=fn;return b;};
  const fields=new Map(),form=el('div',null,{class:'gpc-filters',role:'group','aria-label':t('Golfplatzfilter','Golf course filters')});
  function field(k,label,node){
   const wrap=el('label',label);wrap.append(node);form.append(wrap);fields.set(k,node);return node;
  }
  function dropdown(k,label,opts){
   const node=el('select',null,{'data-gpc-filter':k});
   for(const [value,text] of opts)node.append(el('option',text,{value}));
   if(!opts.some(o=>o[0]===active[k]))active[k]='';
   node.value=active[k];node.onchange=()=>{active[k]=node.value;render();};
   return field(k,label,node);
  }
  const search=field('q',t('Golfplatz suchen','Search golf courses'),el('input',null,{type:'search','data-gpc-filter':'q',autocomplete:'off'}));
  search.value=active.q;search.oninput=()=>{active.q=search.value;render();};
  dropdown('sort',t('Sortieren nach','Sort by'),[['az','A–Z'],['za','Z–A'],['frequency',t('Spielhäufigkeit (Runden + Besuche)','Times played (rounds + visits)')],['recent',t('Letzter Besuch','Most recent visit')]]);
  const options=choices(rows,locale);
  const labels={continent:t('Kontinent','Continent'),country:t('Land oder Spielgebiet','Country or playing area'),state:t('Bundesland','German state'),architect:t('Architekt','Architect')};
  for(const f of facets){
   dropdown(f,labels[f],[['',t('Alle','All')],...options[f]]);
  }
  dropdown('type',t('Nachweis','Record type'),[['',t('Alle','All')],['cards',t('Mit Scorecards','With scorecards')],['visits',t('Nur erfasste Besuche','Recorded visits only')]]);
  const toolbar=el('div',null,{class:'gpc-toolbar'});
  const count=el('strong','',{role:'status','aria-live':'polite','aria-atomic':'true',id:'gpc-count'});
  toolbar.append(count,btn(t('Filter zurücksetzen','Reset filters'),()=>{
   active=defaults();for(const [k,node] of fields)node.value=active[k];render();search.focus();
  }));
  const list=el('div',null,{class:'gpc-results'});
  const back=returnToMap?btn(t('‹ Zurück zur Weltkarte','‹ Back to world map'),()=>{const fn=returnToMap;forgetMap();globalThis.show('stats');fn();}):null;
  if(focusedKey){
   const hero=host.closest('.stat-detail-list')?.previousElementSibling;
   if(hero?.classList.contains('stats-hero')){
    hero.querySelector('h2').textContent=t('Golfplatzhistorie','Course history');
    hero.querySelector('p').textContent=rows[0]?.name||'';
   }
  }
  host.replaceChildren(...(back?[back]:[]),...(focusedKey?[]:[form,toolbar]),list);
  function render(){
   const shown=select(rows,active,locale);
   count.textContent=en?shown.length+' of '+rows.length+' courses':shown.length+' von '+rows.length+' Golfplätzen';
   const fragment=document.createDocumentFragment();
   if(!shown.length)fragment.append(el('p',t('Keine Golfplätze für diese Auswahl.','No golf courses match these filters.')));
   for(const c of shown){
    const section=el('details',null,{class:'stat-course-fold','data-course-key':c.key});
    section.open=opened.has(c.key);
    section.ontoggle=()=>{if(section.isConnected)(section.open?opened.add(c.key):opened.delete(c.key));};
    const summary=el('summary'), courseTitle=el('strong',c.name);
    if(c.flag)courseTitle.prepend(el('span',c.flag,{class:'golf-course-flag','aria-hidden':'true'}));
    summary.append(courseTitle,el('span',
      [c.location,c.stateText,c.land,c.cards.length+' '+(c.cards.length===1?t('Runde','round'):t('Runden','rounds')),
       c.visits.length?c.visits.length+' '+(c.visits.length===1?t('Besuch','visit'):t('Besuche','visits')):''].filter(Boolean).join(' · '),{class:'course-round-meta'}));
    const body=el('div',null,{class:'gpc-course-body'});
    if(c.architect.size)body.append(el('p',labels.architect+': '+[...c.architect.values()].join(', ')));
    if(c.last)body.append(el('p',t('Zuletzt erfasst: ','Most recent record: ')+datefmt(c.last)));
    for(const holes of [18,9]){
     const best=c.cards.filter(r=>r.n===holes&&Number.isFinite(r.gross)).sort((a,b)=>a.gross-b.gross)[0];
     if(best)body.append(el('p',t('Bestes Zählspielergebnis','Best stroke-play score')+' ('+holes+' '+t('Loch','holes')+'): '+best.gross+' '+t('Schläge','strokes')));
    }
    const series=[...c.cards.map(r=>({r,date:r.date})),...c.visits.map(v=>({v,date:v.date})),...c.history.map(h=>({h,date:h.date}))].sort((a,b)=>last(a.date,b.date));
    if(series.length)body.append(el('strong',t('Persönliche Historie','Personal history')));
    const history=el('ul');
    for(const row of series){
     const li=el('li');
     const date=datefmt(row.date);
     if(row.r)li.append(btn(date+' · '+t('Scorecard ansehen','View scorecard')+' ›',()=>openRound(row.r.source)));
     if(row.v)li.append(el('span',date+' · '+t('Besuch ohne Scorecard','Visit without a scorecard')));
     if(row.h)li.append(el('span',date+' · '+(row.h.kind||t('Historischer Eintrag','Historical record'))));
     history.append(li);
    }
    if(series.length)body.append(history);
    for(const d of c.dreams)body.append(btn(t('Meine Traumrunde','My Dream Round')+' · '+d.name+' ›',d.open));
    body.append(btn(t('Golfplatz bearbeiten / zusammenführen','Manage or combine this course'),e=>manage(c.key,e.currentTarget)));
    section.append(summary,body);fragment.append(section);
   }
   list.replaceChildren(fragment);
   for(const f of facets){
    const eligible=select(rows,{...active,[f]:'',sort:'az'},locale), counts=new Map();
    for(const row of eligible)for(const id of row[f].keys())counts.set(id,(counts.get(id)||0)+1);
    const opts=fields.get(f).options;
    for(const [i,[value,label]] of options[f].entries())opts[i+1].textContent=label+' ('+(counts.get(value)||0)+')';
   }
  }
  render();
 }
 return {select,choices,norm,mount,scopeRows,forgetMap,reveal:(key,back)=>{if(!focusedKey)normalState={active,opened};active=defaults();opened=new Set([key]);focusedKey=key;returnToMap=back||null;}};
});
