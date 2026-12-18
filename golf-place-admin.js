/* Course management changes a private presentation overlay, never scorecards or ratings. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else {root.GolfPlaceRules=api;root.GolfPlaceAdmin=install(api);}
 function install(R){
  'use strict';
  const L=(de,en)=>document.documentElement.lang==='en'?en:de;
  const el=(tag,text,attrs={})=>{
   const n=document.createElement(tag);if(text!=null)n.textContent=text;
   for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;
  };
  const btn=(label,click,cls='secondary')=>{
   const b=el('button',label,{type:'button',class:cls});b.onclick=click;return b;
  };
  const owner=()=>data.profile?.id;
  const raw=()=>owner()&&Object.hasOwn(data.golfPlaceManagement||{},owner())?data.golfPlaceManagement[owner()]:null;
  const rules=()=>R.index(raw());
  const masters=new Map(GolfTravelMaps.world.regions.map(r=>[r.id,r]));
  const federal=new Map(GolfTravelMaps.germany.regions.map(r=>[r.id,r]));
  const label=r=>L(r.de,r.en);
  const localSort=(a,b)=>a.localeCompare(b,L('de','en'));
  let dialog,opener,active='',message='',showMissing=false;
  function all(){
   const catalog=(data.courses||[]).map(c=>({r:{c},skipRound:true}));
   return golfPlayedRoster([...ownRounds().map(r=>({r,skipRound:true})),...catalog],ownLife()).allCourses;
  }
  function coverage(roster){return globalThis.GolfWorldMap?.coverageFor({allCourses:roster})||[];}
  function missingList(roster){
   const panel=el('section',null,{id:'gpm-missing',class:'gpm-missing','aria-labelledby':'gpm-missing-title'});
   panel.append(el('h3',L('Fehlende Kartenangaben','Missing map details'),{id:'gpm-missing-title',tabindex:'-1'}));
   panel.append(el('p',L('Hier stehen gespeicherte und bespielte Clubs, bei denen Land oder Kartenpunkt fehlen. Die Koordinaten sind freiwillig.','Saved and played clubs are listed here if they are missing a country or map location. Coordinates are optional.')));
   const rows=coverage(roster).filter(x=>x.countryMissing||x.pointMissing).sort((a,b)=>localSort(a.course.name,b.course.name));
   panel.append(el('p',rows.length+' / '+roster.size+' '+L('Golfplätze mit offenen Kartenangaben','courses with missing map details'),{class:'gpm-missing-count',role:'status'}));
   if(!rows.length)panel.append(el('p',L('Für die Karte fehlt nichts.','No map details are missing.')));
   const list=el('ul',null,{class:'gpm-missing-list'});
   for(const x of rows){
    const row=el('li'),c=x.course;
    const flag=GolfbagTravelStats.courseFlag(c,GolfTravelMaps);
    const title=el('strong',(flag?flag+' ':'')+c.name);
    const bits=[x.countryMissing?L('Land oder Gebiet fehlt','Country or territory missing'):'',
      x.pointMissing?L('Breiten- und Längengrad fehlen','Latitude and longitude missing'):''].filter(Boolean);
    const edit=btn(L('Ergänzen','Add details'),()=>{
     active=c.key;showMissing=false;message='';paint();
     const field=x.countryMissing?$('gpm-country'):$('gpm-lat');
     field?.focus();
    });
    edit.setAttribute('aria-label',L('Kartenangaben ergänzen: ','Add map details: ')+c.name);
    row.append(title,el('small',bits.join(' · ')),edit);list.append(row);
   }
   if(rows.length)panel.append(list);
   return panel;
  }
  function store(next){
   if(!owner()||!next)return false;
   const golfPlaceManagement={...data.golfPlaceManagement,[owner()]:next};
   try{localStorage.setItem('golfExperience1',JSON.stringify({...data,golfPlaceManagement}));}
   catch{return false;}
   data.golfPlaceManagement=golfPlaceManagement;
   if(typeof golfBackupUI==='function')golfBackupUI();
   document.dispatchEvent(new Event('golf-place-map-change'));
   return true;
  }
  function redraw(){
   const section=[...document.querySelectorAll('main > section')].find(x=>!x.hidden)?.id;
   if(section==='home'&&typeof homeRender==='function')homeRender();
   else if(section==='stats') {statistics();lifeRender();}
   if(section==='statsDetailPage'){
    const selected=$('statsDetailContent')?.dataset.stat;
    statistics();
    if(selected==='1'||selected==='0'||selected==='13')document.querySelector('#statBody [data-stat="'+selected+'"]')?.click();
   }
  }
  const keyOptions=(records,empty)=>{
   const rows=[...records.values()].sort((a,b)=>localSort(a.name,b.name)||localSort(a.country,b.country));
   return [[ '',empty],...rows.map(x=>[x.key,x.name+(masters.has(x.country)?' · '+label(masters.get(x.country)):'')])];
  };
  function paint(){
   const roster=all(),header=el('header',null,{class:'gpm-header'});
   header.append(el('h2',L('Zentrale Golfplatzbearbeitung','Manage golf courses'),{id:'gpm-title'}),btn(L('Schließen','Close'),()=>dialog.close()));
   const help=el('p',L('Bearbeite die Angaben eines Platzes oder fasse Dubletten zusammen. Scorekarten, Besuchseinträge und Abschläge werden nicht umgeschrieben.','Edit a course profile or combine duplicate listings. Scorecards, visit entries and tees are not rewritten.'));
   const status=el('p',message,{role:'status',class:'gpm-status'});
   dialog.replaceChildren(header,help,status);
   if(!owner()){dialog.append(el('p',L('Bitte zuerst dein Spielerprofil einrichten.','Set up your player profile first.')));return;}
   const missing=btn(showMissing?L('Zurück zur Platzbearbeitung','Back to course editing'):L('Fehlende Kartenangaben','Missing map details'),()=>{
    showMissing=!showMissing;paint();
    $(showMissing?'gpm-missing-title':'gpm-target')?.focus();
   });
   missing.id='gpm-toggle-missing';
   missing.setAttribute('aria-expanded',String(showMissing));missing.setAttribute('aria-controls','gpm-missing');
   dialog.append(missing);
   if(showMissing){dialog.append(missingList(roster));return;}
   if(raw()?.undo){
    dialog.append(btn(L('Letzte Änderung rückgängig','Undo last change'),()=>{
     if(!store(R.undo(raw()))){message=L('Änderung konnte nicht rückgängig gemacht werden.','Could not undo the change.');paint();return;}
     active='';message=L('Letzte Änderung rückgängig gemacht.','Last change undone.');redraw();paint();
    }));
   }
   const form=el('form',null,{id:'gpm-form'});
   const slot=el('div',null,{class:'gpm-fields'});let preview;
   const field=(host,n,caption)=>{
    const l=el('label',caption,{for:n.id});l.append(n);host.append(l);return n;
   };
   const select=(host,id,caption,options)=>{
    const n=el('select',null,{id});for(const [k,v] of options)n.append(el('option',v,{value:k}));return field(host,n,caption);
   };
   const input=(host,id,caption,max)=>field(host,el('input',null,{id,maxlength:max}),caption);
   const target=select(form,'gpm-target',L('Golfplatz behalten oder bearbeiten','Course to keep or edit'),keyOptions(roster,L('Golfplatz wählen …','Choose course …')));
   target.value=roster.has(active)?active:'';
   const source=select(form,'gpm-source',L('Doppelten Platz zusammenführen (optional)','Duplicate to combine (optional)'),[]);
   form.append(slot);
   const name=input(slot,'gpm-name',L('Anzeigename','Display name'),120);name.required=true;
   const city=input(slot,'gpm-city',L('Ort','Town or city'),100);
   const country=select(slot,'gpm-country',L('Land oder Gebiet','Country or territory'),
    [['',L('Nicht zugeordnet','Unassigned')],...[...masters.values()].sort((a,b)=>localSort(label(a),label(b))).map(r=>[r.id,label(r)])]);
   const state=select(slot,'gpm-state',L('Bundesland','German state'),
    [['',L('Nicht zugeordnet','Unassigned')],...[...federal.values()].sort((a,b)=>localSort(label(a),label(b))).map(r=>[r.id,label(r)])]);
   const uk=select(slot,'gpm-uk',L('Spielgebiet im Vereinigten Königreich','UK playing region'),[
    ['',L('Nicht zugeordnet','Unassigned')],['GB-ENG','England'],['GB-SCT',L('Schottland','Scotland')],['GB-WLS','Wales'],['GB-NIR',L('Nordirland','Northern Ireland')]
   ]);
   const architect=input(slot,'gpm-architect',L('Architektur (optional)','Architecture (optional)'),160);
   const gf=el('fieldset',null,{class:'gpm-coordinate-fields'});
   gf.append(el('legend',L('Kartenpunkt (optional)','Map location (optional)')));
   const coordHint=el('p',null,{id:'gpm-coord-hint'});
   coordHint.textContent=L('Ein Punkt auf der Anlage reicht, etwa am Clubhaus. Beide Felder leer lassen, wenn du keine Koordinaten hast.','One point on the property is enough, such as the clubhouse. Leave both fields blank if you do not have coordinates.');
   gf.append(coordHint);
   const pointRow=el('div',null,{class:'gpm-coordinates'});
   const latitude=input(pointRow,'gpm-lat',L('Breitengrad','Latitude'),28);
   const longitude=input(pointRow,'gpm-lon',L('Längengrad','Longitude'),28);
   for(const node of [latitude,longitude]){node.inputMode='text';node.autocomplete='off';node.setAttribute('aria-describedby',coordHint.id);}
   gf.append(pointRow);
   const pinStatus=el('p',null,{class:'gpm-pin-status',role:'status'});gf.append(pinStatus);slot.append(gf);

   const hint=el('p','',{class:'gpm-plan'});preview=el('p','',{class:'gpm-plan','aria-live':'polite'});
   const consent=el('input',null,{type:'checkbox',id:'gpm-review'});
   const consentLabel=field(slot,consent,L('Ich habe geprüft, dass beide Einträge denselben Golfplatz meinen.','I checked that both entries refer to the same golf course.'));
   consentLabel.className='gpm-consent';
   const error=el('p','',{role:'alert',class:'gpm-error'});
   const save=el('button',L('Änderungen speichern','Save changes'),{type:'submit',id:'gpm-save'});
   slot.append(hint,preview,error,save);
   const geo=()=>{state.parentElement.hidden=country.value!=='DE';uk.parentElement.hidden=country.value!=='GB';};
   let pointEdited=false;
   const suggestedPoint=()=>{
    const other=roster.get(source.value);
    return !pointEdited&&!latitude.value.trim()&&!longitude.value.trim()&&other?.country===country.value
     ?(other.mapPoint||null):null;
   };
   const renderHint=()=>{
    hint.textContent=roster.has(source.value)?L('Die Originale und abweichende Abschläge bleiben erhalten. Nur die gemeinsame Anzeige ändert sich.','Original records and differing tees are kept. Only the shared display changes.'):'';
    if(suggestedPoint())hint.textContent+=' '+L('Beim Zusammenführen wird der eigene Kartenpunkt des gewählten zweiten Eintrags übernommen.','Combining will keep the selected duplicate’s custom map location.');
   };
   const review=()=>{
    const one=roster.get(target.value),two=roster.get(source.value);
    consentLabel.hidden=!two;consent.required=!!two;consent.checked=false;
    preview.textContent=one&&two?(one.name+' + '+two.name+' → '+(name.value.trim()||one.name)):'';
    renderHint();
   };
   const load=()=>{
    const current=roster.get(target.value);pointEdited=false;
    slot.hidden=!current;source.disabled=!current;
    source.replaceChildren();
    for(const [k,v] of keyOptions(roster,L('Keinen weiteren Platz verknüpfen','No duplicate to combine')))if(k!==target.value||k==='')source.append(el('option',v,{value:k}));
    if(current){
     name.value=current.name;city.value=current.location||'';country.value=current.country||'';
     state.value=current.state||'';uk.value=GolfbagTravelStats.courseCountryLabel(current,GolfTravelMaps)?.id||'';architect.value=[...current.architects.values()].join(', ');
     latitude.value=current.mapPoint?.[0]??'';longitude.value=current.mapPoint?.[1]??'';
     const info=coverage(new Map([[current.key,current]]))[0];
     pinStatus.textContent=current.mapPoint?L('Eigener Kartenpunkt gespeichert. Leere Felder entfernen nur diesen eigenen Punkt.','Your map location is saved. Clearing both fields removes only your custom location.'):
      info?.pin?L('Ein Kartenpunkt ist bereits vorhanden. Eine eigene Angabe hat Vorrang.','A map location is already available. Entering your own takes precedence.'):L('Noch kein Kartenpunkt vorhanden.','No map location yet.');

    }
    geo();review();
   };
   country.onchange=()=>{state.value='';uk.value='';geo();renderHint();};
   source.onchange=review;
   latitude.oninput=longitude.oninput=()=>{pointEdited=true;renderHint();};
   target.onchange=load;
   name.oninput=()=>{const one=roster.get(target.value),two=roster.get(source.value);
    if(one&&two)preview.textContent=one.name+' + '+two.name+' → '+name.value.trim();
   };
   form.onsubmit=e=>{
    e.preventDefault();
    const one=roster.get(target.value),two=roster.get(source.value);
    if(!one||!name.value.trim()||two&&!consent.checked)return;
    const coord=R.parsePoint(latitude.value,longitude.value)??suggestedPoint();
    if(coord===false){
     error.textContent=L('Gib beide Koordinaten in Dezimalgrad ein (Breite −90 bis 90, Länge −180 bis 180), oder lass beide leer.','Enter both decimal-degree coordinates (latitude −90 to 90, longitude −180 to 180), or leave both blank.');
     latitude.focus();return;
    }

    const duplicateName=[...roster.values()].find(x=>x!==one&&x!==two&&x.country===country.value&&geoKey(x.name)===geoKey(name.value));
    if(duplicateName){error.textContent=L('Dieser Platzname ist bereits vorhanden. Wähle den Eintrag ausdrücklich zum Zusammenführen aus.','That course name already exists. Select the listing explicitly to combine it.');return;}
    const ids=new Set([...one.managementMembers,...(two?.managementMembers||[])]);
    const groupId=one.managementId||crypto.randomUUID();
    const m={name:name.value.trim(),city:city.value.trim(),country:country.value,state:country.value==='DE'?state.value:'',uk:country.value==='GB'?uk.value:'',architect:architect.value.trim(),mapPoint:coord};
    const next=R.revise(raw(),groupId,ids,m);
    if(!store(next)){error.textContent=L('Speichern fehlgeschlagen. Deine Daten wurden nicht geändert.','Unable to save. Your data was not changed.');return;}
    active='managed:'+groupId;
    message=two?L('Einträge zusammengeführt. Scorekarten und Abschläge blieben unverändert.','Listings combined. Scorecards and tees were unchanged.'):L('Platzangaben gespeichert.','Course details saved.');
    redraw();paint();
   };
   load();dialog.append(form);
  }
  function open(key,trigger,missing=false){
   active=key||'';message='';showMissing=missing;opener=trigger||document.activeElement;
   if(!dialog){
    dialog=el('dialog',null,{id:'gpm-dialog',class:'gpm-dialog',translate:'no','aria-labelledby':'gpm-title'});document.body.append(dialog);
    dialog.addEventListener('close',()=>{(opener?.isConnected?opener:document.getElementById(opener?.id))?.focus();});
   }
   paint();if(!dialog.open)dialog.showModal();
  }
  function openByName(k,trigger){
   const rows=[...all().values()].filter(c=>canonical({name:c.name})===k||[...c.managementNames].some(n=>canonical({name:n})===k));
   open(rows.length===1?rows[0].key:'',trigger);
  }
  function teeGroups(rows){
   if(!rules().size)return new Map();
   const rawRows=rows.map(x=>({c:x.c}));
   const map=golfPlayedRoster(rawRows.map(r=>({r,skipRound:true})),[]).courseByRound;
   return new Map(rawRows.flatMap((r,i)=>{
    const p=map.get(r);return p?.managementId?[[rows[i],p]]:[];
   }));
  }
  function mount(){
   const button=document.createElement('button');
   button.type='button';button.id='gpm-entry';button.className='secondary';
   const text=()=>{button.textContent=L('Golfplätze zentral bearbeiten / zusammenführen','Manage or combine golf courses');};
   text();button.onclick=()=>open('',button);
   const missing=btn('',e=>open('',e.currentTarget,true));missing.id='gpm-missing-entry';
   const caption=()=>{missing.textContent=L('Fehlende Kartenangaben','Missing map details');};
   caption();$('courses')?.querySelector('h2')?.after(button,missing);
   new MutationObserver(caption).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
   new MutationObserver(text).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
   document.addEventListener('click',e=>{
    const n=e.target.closest?.('[data-central-place]');
    if(n)open(n.dataset.centralPlace,n);
   });
  }
  return {open,showMissing:trigger=>open('',trigger,true),openByName,rules,teeGroups,mount};
 }
})(globalThis,function(){
'use strict';
const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const safePoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180&&(p[0]!==0||p[1]!==0);
function parsePoint(a,b){
 const parts=[a,b].map(v=>String(v??'').trim().replace('−','-').replace(',','.'));
 if(parts.every(v=>v===''))return null;
 if(!parts.every(v=>/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(v)))return false;
 const p=parts.map(Number);return safePoint(p)?p:false;
}
function groups(state){
 const result=[];
 if(!Array.isArray(state?.groups))return result;
 const used=new Set(),ids=new Set();
 for(const x of state.groups){
  const id=str(x?.id,80),meta=x?.meta||{};
  if(!id||ids.has(id)||!Array.isArray(x.members))continue;
  const members=[...new Set(x.members.filter(k=>typeof k==='string'&&k.length<500&&!used.has(k)))];
  if(!members.length)continue;
  for(const k of members)used.add(k);
  ids.add(id);
  result.push({id,members,meta:{name:str(meta.name,120),city:str(meta.city,100),country:str(meta.country,20),state:str(meta.state,12),uk:str(meta.uk,12),architect:str(meta.architect,160),...(safePoint(meta.mapPoint)?{mapPoint:meta.mapPoint.slice()}: {})}});
 }
 return result;
}
function index(state){
 return new Map(groups(state).flatMap(g=>g.members.map(k=>[k,g])));
}
function revise(state,id,keys,meta){
 if(!keys.size||!id||!meta.name)return null;
 const before=groups(state),all=new Set(keys);
 for(const g of before)if(g.id===id||g.members.some(k=>keys.has(k)))for(const k of g.members)all.add(k);
 const retained=before.filter(g=>g.id!==id&&!g.members.some(k=>all.has(k)));
 return {groups:groups({groups:[...retained,{id,members:[...all],meta}]}),undo:before};
}
function undo(state){
 return Array.isArray(state?.undo)?{groups:groups({groups:state.undo})}:null;
}
return {index,revise,undo,parsePoint};
});
