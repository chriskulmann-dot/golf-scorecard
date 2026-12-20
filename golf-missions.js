/* Personal mission definitions. Records and progress are read-only projections of
   the same handicap, course-roster and Dream Round sources as the existing app. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.GolfMissions=api;
})(globalThis,function(){
 'use strict';
 const kinds={
  official:['DGV-Handicap erreichen','Reach a DGV Handicap Index',-10,54,.1,9.9],
  handicap:['Golfbag-Handicap erreichen (inoffiziell)','Reach an unofficial Golfbag handicap',-10,54,.1,9.9],
  gross:['18-Loch-Runde unter … Schlägen','Play 18 holes in fewer than … strokes',37,500,1,100],
  differential:['Score Differential erreichen','Reach a Score Differential',-40,99,.1,20],
  courses:['Golfplätze spielen','Play golf courses',1,100000,1,100],
  countries:['Länder und Spielgebiete spielen','Play countries and territories',1,500,1,30],
  pars:['Auf jeder Bahn ein Par spielen','Make par on every hole'],
  birdies:['Auf jeder Bahn ein Birdie spielen','Make birdie on every hole'],
  dream:['Traumrunde vervollständigen','Complete a Dream Round'],
  architects:['Golfplatzarchitekten entdecken','Discover course architects',1,10000,1,20],
  improve:['Meine persönliche 18-Loch-Bestleistung verbessern','Improve my personal 18-hole best'],
  custom:['Freies Ziel mit manuellem Fortschritt','Custom goal with manual progress',1,100000,1,10]
 };
 const layoutKinds=new Set(['pars','birdies','dream']);
 const maxMissions=250;
 const norm=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/ß/g,'ss').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 function day(v){
  if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d$/.test(v))return '';
  const at=new Date(v+'T00:00:00Z');
  return Number.isFinite(at.getTime())&&at.toISOString().slice(0,10)===v?v:'';
 }
 function today(){
  const t=new Date(),pad=x=>String(x).padStart(2,'0');
  return t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate());
 }
 function archiveDay(raw){
  const s=typeof raw==='string'?raw.trim():'';
  const m=s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  return day(m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):s.slice(0,10));
 }
 const size=v=>typeof v==='string'?v.trim().length:0;
 function validMission(m){
  if(!m||typeof m!=='object'||!Object.hasOwn(kinds,m.kind)||!size(m.id)||m.id.length>100||
     !size(m.title)||m.title.length>100||!day(m.created))return false;
  if(!Object.keys(m).every(k=>['id','kind','title','created','target','layout','layoutName','baseline','asOf','manual','completed'].includes(k)))return false;
  const [, ,min,max,step]=kinds[m.kind];
  if(min!==undefined){
   if(!Number.isFinite(m.target)||m.target<min||m.target>max||Math.abs(Math.round(m.target/step)-m.target/step)>1e-8)return false;
  }else if(m.target!==undefined)return false;
  if(layoutKinds.has(m.kind)){
   if(!size(m.layout)||m.layout.length>1200||!size(m.layoutName)||m.layoutName.length>300)return false;
  }else if(m.layout!==undefined||m.layoutName!==undefined)return false;
  if(m.kind==='improve'){
   if(!Number.isInteger(m.baseline)||m.baseline<18||m.baseline>2000||!day(m.asOf))return false;
  }else if(m.baseline!==undefined||m.asOf!==undefined)return false;
  if(m.kind==='custom'){
   if(!Number.isInteger(m.manual)||m.manual<0||m.manual>m.target)return false;
   if(m.manual===m.target?!day(m.completed):m.completed!==undefined)return false;
  }else if(m.manual!==undefined||m.completed!==undefined)return false;
  return true;
 }
 function validateMissions(ms){
  return Array.isArray(ms)&&ms.length<=maxMissions&&ms.every(validMission)&&new Set(ms.map(m=>m.id)).size===ms.length;
 }
 const metricRows=(rows,key)=>rows.filter(x=>day(x?.date)&&Number.isFinite(x[key])).map(x=>({date:x.date,value:x[key]}));
 const grossRows=w=>(w?.rounds||[]).filter(x=>x.n===18&&day(x.date)&&Array.isArray(x.scores)&&x.scores.length===18&&
                         x.scores.every(s=>Number.isInteger(s)&&s>0)).map(x=>({date:x.date,value:x.scores.reduce((a,b)=>a+b,0)}));
 function bestGross(w){
  const a=grossRows(w);
  return a.length?Math.min(...a.map(x=>x.value)):null;
 }
 function countEvidence(map,unknown=null){
  const ranked=[...map.values()].sort((a,b)=>!a-!b||(a||'').localeCompare(b||''));
  return {count:ranked.length,dates:ranked,unknown};
 }
 function put(map,k,date){
  if(!k)return;
  const d=day(date);
  if(!map.has(k)||d&&(!map.get(k)||d<map.get(k)))map.set(k,d);
 }
 function makeEvidence(state){
  const course=new Map(),country=new Map(),architect=new Map();
  for(const p of state.roster?.allCourses?.values()||[]){
   const entries=[...(p.entries||[]),...(p.visits||[]),...(p.history||[])];
   if(!entries.length)continue;
   // History with only a year or month counts, but never manufactures a day for the award.
   const first=entries.map(e=>day(e.date)).filter(Boolean).sort()[0]||'';
   put(course,p.key,first);
   put(country,state.countryKey?state.countryKey(p):p.country,first);
   for(const k of p.architects?.keys()||[])put(architect,k,first);
  }
  return {courses:countEvidence(course),countries:countEvidence(country),architects:countEvidence(architect)};
 }
 function layoutEvidence(g,kind){
  const done=new Map();
  for(const r of g.origins||[]){
   g.holes.forEach((h,i)=>{
    const idx=r.scores.length===g.size?i:h-1,s=r.scores[idx],p=g.pars[i];
    const score=(typeof s==='number'||typeof s==='string'&&/^\d+$/.test(s))?Number(s):NaN;
    if(!Number.isInteger(score)||score<1)return;
    const achievement=kind==='pars'?8:kind==='birdies'?5:0;
    if(achievement&&(r.excludedAchievements||[]).includes(idx+':'+achievement))return;
    if((kind==='pars'&&score===p)||(kind==='birdies'&&score===p-1)||kind==='dream')put(done,h,archiveDay(r.date));
   });
  }
  return countEvidence(done);
 }
 function progress(m,state,evidence=makeEvidence(state)){
  const kind=m.kind,w=state.whs||{};
  if(kind==='custom')return {value:m.manual,goal:m.target,completed:m.manual===m.target,completedDate:m.completed||''};
  if(evidence[kind]||layoutKinds.has(kind)){
   const group=layoutKinds.has(kind)?state.dreams?.find(g=>g.key===m.layout&&!g.unclear&&g.pars.every(p=>Number.isInteger(p))):null;
   if(layoutKinds.has(kind)&&!group)return {value:null,goal:null,completed:false,completedDate:''};
   const {count,dates}=group?layoutEvidence(group,kind):evidence[kind],goal=group?group.size:m.target;
   return {value:count,goal,completed:count>=goal,completedDate:dates[goal-1]||''};
  }
  let source=[];
  if(kind==='official')source=metricRows(w.official||[],'hi');
  if(kind==='handicap')source=metricRows(w.state?.history||[],'hi');
  if(kind==='differential')source=w.rounds?.filter(x=>!x.result?.reason&&Number.isFinite(x.result?.sd)&&day(x.date))
   .map(x=>({value:x.result.sd,date:x.date}))||[];
  if(kind==='gross'||kind==='improve')source=grossRows(w);
  if(kind==='improve')source=source.filter(x=>x.date>=m.asOf);
  const strict=kind==='gross'||kind==='improve',target=kind==='improve'?m.baseline:m.target;
  const matched=source.filter(x=>strict?x.value<target:x.value<=target).sort((a,b)=>a.date.localeCompare(b.date));
  return {value:matched.length?1:0,goal:1,best:source.length?Math.min(...source.map(x=>x.value)):null,completed:matched.length>0,completedDate:matched[0]?.date||''};
 }
 function searchLayouts(dreams,q,normalizer=norm){
  const tokens=normalizer(q).split(/\s+/).filter(Boolean);
  return (dreams||[]).filter(g=>!g.unclear&&g.pars.every(Number.isInteger)&&tokens.every(t=>normalizer(g.name+' '+g.caption+' '+(g.land||'')).includes(t)));
 }
 function mount(host,{getState,saveMissions,lang,normalizeCourseSearch}){
  const en=typeof lang==='function'?lang()==='en':(lang||document.documentElement.lang)==='en';
  const t=(de,gb)=>en?gb:de,loc=en?'en-GB':'de-DE',doc=host.ownerDocument;
  const el=(tag,value)=>{const e=doc.createElement(tag);if(value!=null)e.textContent=value;return e;};
  const btn=(name,fire)=>{const b=el('button',name);b.type='button';b.onclick=fire;return b;};
  const dateFmt=d=>new Intl.DateTimeFormat(loc,{dateStyle:'medium',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
  const fmt=n=>new Intl.NumberFormat(loc,{maximumFractionDigits:1}).format(n);
  const inputLabel=(name,x)=>{const label=el('label',name);label.append(x);return label;};
  const root=el('section');root.className='golf-missions';
  const info=el('p',t('Persönliche Ziele mit deinem bisherigen Golfarchiv. Die Missionen verändern keine Runden oder Handicap-Werte.','Personal goals based on your golf history. Missions do not change any rounds or handicap values.'));
  const action=el('div'),formPlace=el('div'),list=el('div'),status=el('p');status.setAttribute('role','status');
  const add=btn(t('＋ Mission erstellen','＋ Create mission'),()=>edit());action.append(add);
  root.append(info,action,formPlace,list,status);host.replaceChildren(root);
  function show(){
   const state=getState();
   add.disabled=!state.ownerId||(state.missions||[]).length>=maxMissions;
   list.replaceChildren();
   if(!state.ownerId){list.append(el('p',t('Richte zuerst dein Profil ein.','Set up your profile first.')));return;}
   const missions=(state.missions||[]).filter(validMission);
   if(!missions.length)list.append(el('p',t('Noch keine Missionen. Wähle ein Ziel, um deinen Fortschritt zu sehen.','No missions yet. Choose a goal to see your progress.')));
   const evidence=makeEvidence(state);
   for(const m of missions){
    const p=progress(m,state,evidence),card=el('article'),head=el('h3',m.title);card.className='golf-mission-card';
    const currentLayout=m.layout&&state.dreams?.find(g=>g.key===m.layout);
    const layoutName=currentLayout?[currentLayout.name,currentLayout.caption].filter(Boolean).join(' · '):m.layoutName;
    card.append(head,el('p',kinds[m.kind][+en]+(m.target!=null&&m.kind!=='custom'?' · '+fmt(m.target):'')+(layoutName?' · '+layoutName:'')));
    if(p.goal!==null){
     const progressBar=el('progress');progressBar.max=p.goal;progressBar.value=Math.min(p.value,p.goal);progressBar.setAttribute('aria-label',m.title);
     const pct=Math.min(100,Math.floor(100*p.value/p.goal));
     const text=typeof p.best!=='undefined'?(p.best==null?t('Noch kein vergleichbarer Wert','No comparable result yet'):t('Bisheriger Bestwert: ','Best so far: ')+fmt(p.best)):
      fmt(p.value)+' / '+fmt(p.goal)+' · '+pct+' %';
     card.append(progressBar,el('p',text));
     if(p.goal>1){
      const milestones=el('small',[25,50,75,100].map(n=>(pct>=n?'✓ ':'○ ')+n+' %').join('  ·  '));
      milestones.setAttribute('aria-label',t('Meilensteine: ','Milestones: ')+[25,50,75,100].filter(n=>pct>=n).join(', ')+' %');
      card.append(milestones);
     }
    }else card.append(el('p',t('Das gespeicherte Layout ist nicht mehr eindeutig verfügbar.','The saved course layout is no longer unambiguously available.')));
    if(m.kind==='improve')card.append(el('p',t('Vergleichswert: ','Benchmark: ')+fmt(m.baseline)+' · '+dateFmt(m.asOf)));
    if(p.completed){
     const badge=el('p','🏅 '+t('Erreicht','Achieved')+(p.completedDate?' · '+dateFmt(p.completedDate):' · '+t('Datum unbekannt','Date unknown')));
     badge.className='golf-mission-badge';card.append(badge);
    }
    const actions=el('div');actions.className='golf-mission-actions';
    const modify=btn(t('Bearbeiten','Edit'),()=>edit(m));modify.setAttribute('aria-label',t('Bearbeiten: ','Edit: ')+m.title);
    const del=btn(t('Löschen','Delete'),()=>{
     const state=getState();
     if(globalThis.confirm(t('Diese Mission löschen?','Delete this mission?'))&&save((state.missions||[]).filter(x=>x.id!==m.id),state.ownerId))add.focus();
    });
    del.className='secondary';del.setAttribute('aria-label',t('Löschen: ','Delete: ')+m.title);
    actions.append(modify,del);card.append(actions);list.append(card);
   }
  }
  function save(ms,owner){
   if(!validateMissions(ms)||saveMissions(ms,owner)!==true){status.textContent=t('Die Mission konnte nicht gespeichert werden.','Could not save the mission.');return false;}
   formPlace.replaceChildren();show();status.textContent=t('Missionen gespeichert.','Missions saved.');return true;
  }
  function edit(existing){
   const snapshot=getState();if(!snapshot.ownerId)return;
   const form=el('form');form.className='golf-mission-card';
   const kind=el('select');
   for(const [key,labels] of Object.entries(kinds)){const o=el('option',labels[+en]);o.value=key;kind.append(o);}
   kind.value=existing?.kind||'gross';
   const name=el('input');name.type='text';name.maxLength=100;name.placeholder=t('Optional: eigener Titel','Optional: custom title');name.value=existing?.title||'';
   const details=el('div'),message=el('p');message.setAttribute('role','alert');
   const submit=el('button',t('Mission speichern','Save mission'));submit.type='submit';
   const controls=el('div');controls.className='golf-mission-actions';
   const cancel=btn(t('Abbrechen','Cancel'),()=>{formPlace.replaceChildren();add.focus();});cancel.className='secondary';
   controls.append(submit,cancel);
   form.append(el('h3',existing?t('Mission bearbeiten','Edit mission'):t('Neue Mission','New mission')),
    inputLabel(t('Art des Ziels','Goal type'),kind),inputLabel(t('Titel','Title'),name),details,message,controls);
   let target,manual,chosen;
   function fields(){
    details.replaceChildren();target=manual=chosen=null;
    const [,,min,max,step,initial]=kinds[kind.value];
    if(min!==undefined){
     target=el('input');target.type='number';target.min=min;target.max=max;target.step=step;target.required=true;
     target.value=existing?.kind===kind.value?existing.target:initial;
     details.append(inputLabel(t('Zielwert','Target'),target));
    }
    if(layoutKinds.has(kind.value)){
     const search=el('input'),results=el('div'),picked=el('p');search.type='search';search.autocomplete='off';results.className='golf-mission-suggestions';
     picked.setAttribute('role','status');search.placeholder=t('z. B. La Estancia','e.g. La Estancia');
     const apply=g=>{chosen=g;picked.textContent=g?t('Ausgewählt: ','Selected: ')+g.name+' · '+g.caption:t('Noch kein Layout ausgewählt.','No layout selected.');};
     if(existing?.kind===kind.value)apply(snapshot.dreams?.find(g=>g.key===existing.layout&&!g.unclear)||{key:existing.layout,name:existing.layoutName,caption:''});else apply(null);
     const paint=()=>{
      results.replaceChildren();
      const hits=searchLayouts(snapshot.dreams,search.value,normalizeCourseSearch).sort((a,b)=>a.name.localeCompare(b.name,loc)||a.caption.localeCompare(b.caption,loc));
      if(!hits.length)results.append(el('p',t('Keine eindeutigen Layouts mit archivierten Runden gefunden.','No confirmed layouts with archived rounds found.')));
      for(const g of hits.slice(0,8)){
       const b=btn(g.name+' · '+g.caption,()=>{apply(g);search.value=g.name;results.replaceChildren();search.focus();});b.className='secondary';results.append(b);
      }
      if(hits.length>8)results.append(el('small',t('Suche eingrenzen für weitere Treffer.','Narrow the search to find more matches.')));
     };
     search.oninput=paint;details.append(inputLabel(t('Golfplatz oder Layout suchen','Search golf course or layout'),search),results,picked);paint();
    }
    if(kind.value==='custom'){
     manual=el('input');manual.type='number';manual.min=0;manual.max=target.value;manual.step=1;manual.required=true;
     manual.value=existing?.kind==='custom'?existing.manual:0;
     target.oninput=()=>{manual.max=target.value;};details.append(inputLabel(t('Aktueller Fortschritt','Current progress'),manual));
    }
    if(kind.value==='gross')details.append(el('small',t('Nur vollständig erfasste 18-Loch-Runden zählen.','Only complete 18-hole scores count.')));
    if(kind.value==='improve'){
     const base=existing?.kind==='improve'?existing.baseline:bestGross(snapshot.whs);
     details.append(el('p',base==null?t('Eine vollständige 18-Loch-Runde wird als Vergleichswert benötigt.','A complete 18-hole score is needed as a benchmark.'):
      t('Vergleichswert für künftige Runden: ','Benchmark for future rounds: ')+base));
    }
   }
   kind.onchange=fields;fields();formPlace.replaceChildren(form);kind.focus();
   form.onsubmit=e=>{
    e.preventDefault();
    const state=getState();const k=kind.value,created=existing?.created||today();
    if(state.ownerId!==snapshot.ownerId){message.textContent=t('Profil hat gewechselt. Öffne die Missionen erneut.','The profile changed. Open missions again.');return;}
    const m={id:existing?.id||(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random()),created,kind:k,title:name.value.trim()||kinds[k][+en]};
    if(target)m.target=target.valueAsNumber;
    if(layoutKinds.has(k)){
     if(!chosen){message.textContent=t('Wähle zuerst ein Golfplatzlayout.','Choose a course layout first.');return;}
     m.layout=chosen.key;m.layoutName=[chosen.name,chosen.caption].filter(Boolean).join(' · ').slice(0,300);
    }
    if(k==='custom'){m.manual=manual.valueAsNumber;if(m.manual===m.target)m.completed=existing?.completed||today();}
    if(k==='improve'){
     m.baseline=existing?.kind==='improve'?existing.baseline:bestGross(state.whs);
     m.asOf=existing?.kind==='improve'?existing.asOf:today();
     if(m.baseline==null){message.textContent=t('Eine vollständige 18-Loch-Runde wird benötigt.','A complete 18-hole round is required.');return;}
    }
    const rows=state.missions||[];
    if(!validMission(m)){message.textContent=t('Prüfe die eingegebenen Werte.','Check your values.');return;}
    if(save(existing?rows.map(o=>o.id===existing.id?m:o):[...rows,m],state.ownerId))add.focus();
   };
  }
  show();
 }
 return {validateMissions,progress,makeEvidence,searchLayouts,mount,bestGross};
});
