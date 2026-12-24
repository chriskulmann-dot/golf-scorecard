/* Preview-only personal modules. No catalog or scorecard writes. */
(function(root){
 'use strict';
 const fields=Object.freeze({
  missions:v=>root.GolfMissions?.validateMissions(v),
  birdiebook:v=>{try{return Array.isArray(root.GolfBirdiebook?.validateEntries(v));}catch{return false;}},
  diary:v=>root.GolfTravelDiary?.validate(v),
  clubs:v=>root.GolfPersonalClubs?.validateClubs(v),
  formats:v=>root.GolfFormats?.validate(v),
  fairway:v=>root.GolfFairway?.validate(v)
 });
 const key='golfPersonalV1', own=(o,k)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
 const plain=v=>v!=null&&typeof v==='object'&&!Array.isArray(v);
 const safeOwner=id=>typeof id==='string'&&!!id.trim()&&id.length<=180&&!['__proto__','prototype','constructor'].includes(id);
 const normal=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim();
 function matches(query,...values){
   const hay=normal(values.filter(Boolean).join(' '));
   return normal(query).split(/\s+/).filter(Boolean).every(word=>hay.includes(word));
 }
 function search(query,items){
   return items.filter(item=>matches(query,item.name,item.location,item.country,item.searchText));
 }
 function validate(value){
   if(!plain(value)||Object.keys(value).length>50) return false;
   return Object.entries(value).every(([id,record])=>safeOwner(id)&&plain(record)&&
      Object.entries(record).every(([field,v])=>own(fields,field)&&fields[field](v)===true));
 }
 function get(field,snapshot,id){
   if(!safeOwner(id)||!own(fields,field)||!own(snapshot?.[key],id))return undefined;
   const entry=snapshot[key][id];
   return own(entry,field)?entry[field]:undefined;
 }
 function set(snapshot,id,field,value){
   if(!safeOwner(id)||snapshot.profile?.id!==id||!own(fields,field)||fields[field](value)!==true)return null;
   const prior=snapshot[key];
   if(prior!==undefined&&!validate(prior))return null;
   return {...snapshot,[key]:{...prior,[id]:{...(own(prior,id)?prior[id]:{}),[field]:value}}};
 }
 const api={key,normal,matches,search,validate,get,set};
 if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
 function records(includeUnplayed=false){
   const rounds=ownRounds();
   const saved=includeUnplayed?data.courses.map(c=>({c})):[];
   const roster=golfPlayedRoster([...rounds.map(r=>({r})),...saved.map(r=>({r,skipRound:true}))],ownLife());
   return {rounds,roster,places:saved.map(r=>({course:r.c,place:roster.courseByRound.get(r)}))};
 }
 function asPlace(p){
   if(!p)return null;
   const country=golfRosterCountry(p)||p.rawCountry||p.country||'';
   return {key:p.key,name:p.name,location:p.location||'',country,searchText:[p.name,p.location,country,p.rawCountry,p.country,...(p.managementNames||[])].filter(Boolean).join(' ')};
 }
 function searchCourses(query){
   const {roster}=records(true);
   const list=[...roster.allCourses.values()].map(p=>({...asPlace(p),course:[...(p.mapSources||[])][0]}));
   return search(query,list).sort((a,b)=>a.name.localeCompare(b.name,document.documentElement.lang||'de'));
 }
 function courseKey(c){
   const r={c};
   return golfPlayedRoster([{r,skipRound:true}],[]).courseByRound.get(r)?.key;
 }
 function save(field,value,id=data.profile?.id){
   try{
     const next=set(data,id,field,value);
     if(!next)return false;
     localStorage.setItem('golfExperience1',JSON.stringify(next));data=next;
   }catch{return false;}
   try{golfBackupUI();}catch{/* backup status UI does not gate saving */}
   return true;
 }
 function restoreCheck(incoming,previous){
   if(own(incoming,key)) {if(!validate(incoming[key]))throw Error('GolfPersonal');}
   else if(previous&&own(previous,key))incoming[key]=previous[key];
   // Older complete backups lack the new optional field. Preserve the same profile's ratings.
   const owner=incoming.profile?.id;
   if(safeOwner(owner)&&previous?.profile?.id===owner&&own(previous?.[key]?.[owner],'fairway')&&!own(incoming[key]?.[owner],'fairway')){
    incoming[key]={...incoming[key],[owner]:{...incoming[key]?.[owner],fairway:previous[key][owner].fairway}};
   }
   return incoming;
 }
 function selectLocale(){
   return document.documentElement.lang==='en'?'en':'de';
 }
 function label(de,en){return selectLocale()==='en'?en:de;}
 function openPanel(title,tile,mount){
   const dialog=document.createElement('dialog');
   dialog.className='gp-personal-dialog';
   const header=document.createElement('header'),h=document.createElement('h2'),close=document.createElement('button'),body=document.createElement('div');
   h.id=tile.id+'Heading';h.textContent=title;
   dialog.setAttribute('aria-labelledby',h.id);
   close.type='button';close.textContent=label('Schließen','Close');
   let controls;
   close.onclick=()=>{if(controls?.canClose?.()!==false)dialog.close();};
   dialog.addEventListener('cancel',e=>{if(controls?.canClose?.()===false)e.preventDefault();});
   header.append(h,close);dialog.append(header,body);
   dialog.addEventListener('close',()=>{dialog.remove();if(tile.isConnected&&tile.offsetParent)tile.focus({preventScroll:true});},{once:true});
   document.body.append(dialog);
   try{controls=mount(body,dialog);}catch(error){
     console.error(error);
     const p=document.createElement('p');p.textContent=label('Dieser Bereich konnte nicht geöffnet werden.','This section could not be opened.');body.replaceChildren(p);
   }
   dialog.showModal();
   close.focus({preventScroll:true});
 }
 function mountYear(host,dialog,resume){
   root.GolfYear.mount(host,{language:selectLocale,resume,getState:()=>({
     ownerId:data.profile?.id,whs:root.golfbagWHSData?.(),roster:records().roster,life:ownLife(),
     dreams:root.golfMissionDreams?.()||[],missions:get('missions',data,data.profile?.id)||[],
     diary:get('diary',data,data.profile?.id),maps:root.GolfTravelMaps,
     countryKey:p=>GolfbagTravelStats.courseCountryLabel(p,GolfTravelMaps)?.id
   }),openScorecard:(round,restore)=>{
     if(!ownRounds().includes(round))return;
     dialog.close();
     archiveReturn=null;
     viewRound(data.archive.indexOf(round),round);
     const back=document.getElementById('archiveBack');
     if(back)back.textContent=label('Zurück zu Mein Golfjahr','Back to My golf year');
     if(back)back.onclick=()=>{
       openStats('world');
       const tile=document.getElementById('golfYearTile');
       if(tile)openPanel(label('Mein Golfjahr','My golf year'),tile,(h,d)=>mountYear(h,d,restore));
     };
   }});
 }
 const definitions=[
   ['golfYearTile','📅','Mein Golfjahr','My golf year',()=>root.GolfYear,mountYear,'#stats-world .stat-grid'],

   ['golfWeaknessTile','🎯','Bahn-Analyse','Hole-by-hole analysis',()=>root.GolfWeakness,(host)=>{
    const {rounds,roster}=records();
    root.GolfWeakness.mount(host,{rounds,placeFor:r=>asPlace(roster.courseByRound.get(r)),searchPlaces:search});
   }],
   ['golfMissionsTile','🏅','Meine Golfmissionen','My golf missions',()=>root.GolfMissions,(host)=>{
    root.GolfMissions.mount(host,{
     getState:()=>{const {roster}=records();return {ownerId:data.profile?.id,missions:get('missions',data,data.profile?.id)||[],
       whs:root.golfbagWHSData?.(),roster,countryKey:p=>GolfbagTravelStats.courseCountryLabel(p,GolfTravelMaps)?.id,dreams:root.golfMissionDreams?.()||[]};},
     saveMissions:(next,id)=>save('missions',next,id),lang:selectLocale,normalizeCourseSearch:normal
    });
   },'#stats-achievements .stat-grid'],
   ['golfBirdiebookTile','📘','Mein Birdiebook','My birdie book',()=>root.GolfBirdiebook,(host,dialog)=>{
    // Resolve all saved tees and archived layouts in one pass. Calling courseKey
    // on both sides of a nested search rebuilt the whole roster thousands of times.
    const {rounds,roster,places}=records(true);
    const keys=new WeakMap(), known=new Set();
    for(const {course,place} of places)if(place){keys.set(course,place.key);known.add(place.key);}
    for(const r of rounds){const place=roster.courseByRound.get(r);if(r.c&&place)keys.set(r.c,place.key);}
    const extra=[...roster.allCourses.values()].filter(p=>!known.has(p.key)).map(p=>{
     const view=asPlace(p), course={...[...(p.mapSources||[])][0],name:view.name,location:view.location,country:view.country};
     keys.set(course,p.key);return course;
    });
    const keyFor=c=>keys.get(c)||courseKey(c);
    const ownerId=data.profile?.id;
    const panel=root.GolfBirdiebook.mount(host,{
      getCourses:()=>[...data.courses,...extra],getRounds:()=>rounds,
      getEntries:()=>get('birdiebook',data,ownerId)||[],
      saveEntries:next=>save('birdiebook',next,ownerId),placeKey:keyFor,language:selectLocale,
      openScorecard:r=>{
       if(!ownRounds().includes(r)||panel?.canClose?.()===false)return;
       dialog.close();archiveReturn=null;viewRound(data.archive.indexOf(r),r);
      },
      hasGps:(c,hole)=>root.GolfbagPersonalGPS?.has(c,hole),
      openGps:(c,hole)=>root.GolfbagPersonalGPS?.open(c,hole)
    });
    return panel;
   },'#stats-tools .stat-grid'],
   ['golfShotStatsTile','📊','Meine Schlagstatistik','My shot statistics',()=>root.GolfShotStats,(host)=>{
    const {rounds,roster}=records();
    root.GolfShotStats.mountStats(host,{rounds,placeFor:r=>asPlace(roster.courseByRound.get(r))});
   }],
   ['golfClubsTile','🏌️','Mein Golfbag','My golf bag',()=>root.GolfPersonalClubs,(host)=>{
    root.GolfPersonalClubs.mount(host,root.GolfbagClubConfig);
   },'#stats-tools .stat-grid']
 ];
 function addTiles(){
   for(const [id,icon,de,en,ready,mount,selector='#stats-performance .stat-grid'] of definitions){
    const grid=document.querySelector(selector);
    if(!grid||!ready())continue;
    let tile=document.getElementById(id);
    if(!tile){
     tile=document.createElement('button');tile.type='button';tile.className='stat-tile';tile.id=id;
     tile.setAttribute('aria-haspopup','dialog');
     const top=document.createElement('span'),bottom=document.createElement('span');
     top.className='stat-top';top.setAttribute('aria-hidden','true');top.textContent=icon;
     bottom.className='stat-bottom';tile.append(top,bottom);grid.append(tile);
     tile.onclick=()=>openPanel(label(de,en),tile,mount);
    }
    tile.lastElementChild.textContent=label(de,en)+' ›';
   }
 }
 const original=statistics;
 statistics=function(){const value=original.apply(this,arguments);addTiles();return value;};
 function addFormatsEntry(){
   const host=document.getElementById('setup');
   if(!host||!root.GolfFormats)return;
   let entry=document.getElementById('golfFormatsEntry');
   if(!entry){
    const container=document.createElement('details');
    container.className='gp-private-formats';
    const summary=document.createElement('summary');
    summary.id='golfFormatsSection';
    entry=document.createElement('button');
    entry.type='button';entry.className='secondary';entry.id='golfFormatsEntry';
    entry.setAttribute('aria-haspopup','dialog');
    entry.onclick=()=>{
     const owner=data.profile?.id;
     if(!owner)return;
     openPanel(label('Private Spielformen','Private formats'),entry,(body)=>{
      return root.GolfFormats.mount(body,{
       getEntries:()=>get('formats',data,owner)||[],
       saveEntries:next=>save('formats',next,owner),
       searchCourses,language:selectLocale
      });
     });
    };
    container.append(summary,entry);host.append(container);
   }
   document.getElementById('golfFormatsSection').textContent=label('Weitere Spielformen','Other formats');
   entry.textContent=label('Privates Spiel oder Turnier öffnen','Open private play or competition');
 }
 function refresh(){addTiles();addFormatsEntry();}
 refresh();
 new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 root.GolfbagClubConfig={
  getState:()=>({ownerId:data.profile?.id,clubs:get('clubs',data,data.profile?.id)||[]}),
  saveClubs:(value,owner)=>save('clubs',value,owner),
  lang:selectLocale
 };
 root.GolfPersonalDiaryAdapter={read:()=>get('diary',data,data.profile?.id),save:next=>save('diary',next)};
 root.GolfPersonal={...api,records,courseKey,searchCourses,restoreCheck,read:field=>get(field,data,data.profile?.id),save,label,language:selectLocale,openPanel};
})(typeof globalThis!=='undefined'?globalThis:this);
