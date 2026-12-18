/* Personal golf travel statistics. Reads only deduplicated personal scorecards. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.GolfbagTravelStats=api;
})(globalThis,function(){
'use strict';
const key=v=>String(v??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/ß/g,'ss').replace(/&/g,' and ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const regionAliases={
  'USA':'US','U.S.A.':'US','United States of America':'US',
  'UK':'GB','United Kingdom':'GB','Great Britain':'GB','Vereinigtes Königreich':'GB',
  'Großbritannien':'GB','England':'GB','Scotland':'GB','Schottland':'GB','Wales':'GB',
  'Nordirland':'GB','Northern Ireland':'GB',
  'St. Kitts':'KN','St. Kitts & Nevis':'KN','St. Kitts und Nevis':'KN','St. Lucia':'LC',
  'Niederländische Antillen / Curaçao':'CW','Curacao':'CW',
  'Niederländische Antillen / Aruba':'AW','St. Maarten':'SX','Sint Maarten':'SX','Saint-Martin':'MF',
  'Bahamas':'BS','Dom. Rep.':'DO','Dominikanische Republik':'DO','Dominican Republic':'DO',
  'Frankreich / Martinique':'MQ','France / Martinique':'MQ',
  'Frankreich / Guadeloupe':'GP','France / Guadeloupe':'GP'
};
const germanPlaces={
  'golfpark leipzig':'DE-SN','golfpark leipzig meisterschaftsplatz':'DE-SN',
  'golfpark leipzig kurzplatz':'DE-SN','golfclub markkleeberg am see':'DE-SN',
  'markkleeberger golfclub':'DE-SN','markkleeberg':'DE-SN','leipzig':'DE-SN',
  'artland golfclub':'DE-NI','artland golf club':'DE-NI','achimer golf club':'DE-NI',
  'achimer golfclub':'DE-NI','achimer golf club c':'DE-NI','achimer golfclub c':'DE-NI',
  // Both Vesper layouts are in NRW, but remain separate golf courses.
  // https://www.golfclub-felderbach.de/golfanlagen
  'wuppertal':'DE-NW','sprockhovel':'DE-NW',
  // Official club address: https://www.golfclubrheinmain.de/impressum/
  'golfclub rhein main':'DE-HE','rheinblick golf course':'DE-HE','wiesbaden':'DE-HE',
  'golfclub felderbach':'DE-NW','gut frielinghausen':'DE-NW',
  'osnabruck':'DE-NI','osnabrucker golf club':'DE-NI','osnabrucker golfclub':'DE-NI'
};
const localClubs={
 'golfclub markkleeberg am see':'markkleeberg','markkleeberger golfclub':'markkleeberg',
 'golfclub felderbach sprockhovel':'golfclub felderbach','gc felderbach':'golfclub felderbach','felderbach':'golfclub felderbach',
 'rheinblick golf course':'golfclub rhein main','gc rhein main':'golfclub rhein main',
 'golfclub gut frielinghausen':'gut frielinghausen','golfclub gut frielinghausen wuppertal':'gut frielinghausen','gc gut frielinghausen':'gut frielinghausen'
};
const stateMatch=(field,states)=>states.get(key(field))||'';
const named=(obj,k)=>Object.hasOwn(obj,k)?obj[k]:undefined;
function regionIndex(regions,extra={}){
  const ids=new Set(regions.map(region=>region.id));
  const names=new Map();
  for(const r of regions){
    for(const v of [r.id,r.en,r.de,...(r.aliases||[])]){
      const k=key(v);
      if(k&&!names.has(k)) names.set(k,r.id);
      else if(k&&names.get(k)!==r.id) names.set(k,'');
    }
  }
  for(const [alias,code] of Object.entries(extra)) if(ids.has(code)) names.set(key(alias),code);
  return names;
}
const lookup=(v,regions)=>regions.get(key(v))||'';
function resolveCountry(value,names){
  const exact=lookup(value,names);
  if(exact)return exact;
  // Combined stored labels such as France / Martinique should identify the specific territory.
  const codes=String(value??'').split(/\s*[/|›]\s*/).map(x=>lookup(x,names)).filter(Boolean);
  const unique=[...new Set(codes)];
  return unique.length===1?unique[0]:'';
}
function summarize(entries){
  const a={rounds:0,visits:0,courses:new Map(),bestSD:null,best18:null,best9:null,net18:null,net9:null,pars:0,birdies:0,eagles:0,first:'',last:''};
  for(const e of entries){
    a.courses.set(e.course.key,e.course);
    if(e.date&&(!a.first||e.date<a.first))a.first=e.date;
    if(e.date&&(!a.last||e.date>a.last))a.last=e.date;
    if(e.visit){a.visits++;continue;}
    if(e.evidence)continue;
    a.rounds++;
    if(Number.isFinite(e.sd)&&(a.bestSD==null||e.sd<a.bestSD))a.bestSD=e.sd;
    if(e.gross!=null){
      const k=e.n===9?'best9':'best18',curr=a[k];
      if(!curr||e.relative<curr.relative||e.relative===curr.relative&&e.gross<curr.gross)a[k]={gross:e.gross,relative:e.relative};
    }
    if(Number.isFinite(e.net)){
      const k=e.n===9?'net9':'net18';
      if(a[k]==null||e.net>a[k])a[k]=e.net;
    }
    for(const k of ['pars','birdies','eagles'])a[k]+=e[k];
  }
  return a;
}
function courseArchitects(r,listed){
  const aliases={'harry colt':'Harry Shapland Colt','robert trent jones ii':'Robert Trent Jones Jr','robert trent jones jr':'Robert Trent Jones Jr'};
  const names=[r?.c?.architect,...listed.map(c=>c.architect)].flatMap(v=>String(v??'')
    .replace(/Kirby\s*,\s*Ron/gi,'Ron Kirby')
    .replace(/Robert Trend Jones/gi,'Robert Trent Jones')
    .replace(/,\s*(Jr\.?|Sr\.?)(?=\s*(?:[,;]|$))/gi,' $1')
    .replace(/Ault\s*,\s*Clark\s*(?:&|and)\s*Associates/gi,'Ault\uE000 Clark & Associates')
    .split(/[,;]/)).map(v=>v.replace(/\uE000/g,',').trim())
    .filter(v=>v&&!['unknown','unbekannt','n a'].includes(key(v))&&key(v));
  const result=new Map();
  for(const raw of names){
    const name=aliases[key(raw)]||raw;
    result.set(key(name),name);
  }
  return result;
}
function analyze(records,maps,W,opts={}){
  const world=maps.world.regions,eu=maps.europe.regions,de=maps.germany.regions;
  const countries=regionIndex(world,regionAliases),states=regionIndex(de);
  const countryMap=new Map(world.map(r=>[r.id,r]));
  const stateIds=new Set(de.map(r=>r.id)),euIds=new Set(eu.map(r=>r.id));
  const allCourses=new Map(),entries=[],visited=[],evidence=[],courseByRound=new Map();
  const rawClubName=name=>key(opts.clubKey?.(name)??name);
  const cname=name=>{
    const k=rawClubName(name).replace(/(?:^| )e v$/,'').replace(/^golf club /,'golfclub ').trim();
    return named(localClubs,k)||k;
  };
  const byManagedDisplay=new Map();
  for(const g of new Set(opts.management?.values()||[])){
    const k=JSON.stringify([cname(g.meta?.name),g.meta?.country||'']);
    if(!byManagedDisplay.has(k))byManagedDisplay.set(k,g);
    else byManagedDisplay.set(k,null);
  }
  const byClub=new Map();
  for(const c of Array.isArray(opts.courses)?opts.courses:[]){
    const k=cname(c?.name);
    if(k){if(!byClub.has(k))byClub.set(k,[]);byClub.get(k).push(c);}
  }
  // Visit entries can establish a played region and known dates, but are not rounds.
  const knownVisits=(Array.isArray(opts.visits)?opts.visits:[])
    .filter(a=>a?.kind==='visit'&&a.club)
    .map(a=>({visit:true,source:a,r:{date:a.date,c:{...a,name:a.club}}}));
  const historicalScores=(Array.isArray(opts.evidence)?opts.evidence:[])
    .filter(a=>a?.club&&['Hole-in-One','Albatross','Eagle','Birdie','Par'].includes(a.kind))
    .map(a=>({evidence:true,r:{date:a.date,c:{...a,name:a.club}}}));
  for(const row of [...(Array.isArray(records)?records:[]),...knownVisits,...historicalScores]){
    const r=row.r,c=r?.c;
    const stem=cname(c?.name);
    if(!stem)continue;
    const location=c.location||c.city||opts.location?.(c)||'';
    const listed=byClub.get(stem)||[];
    const hint=resolveCountry(c.territory,countries);
    const rawCountry=c.countryCode||c.country||opts.country?.(c)||'';
    const hasState=[c.stateCode,c.state,c.region,c.subdivision,c.bundesland,location].map(v=>stateMatch(v,states)).find(Boolean);
    const knownState=named(germanPlaces,stem)||named(germanPlaces,key(location))||'';
    let country=hint||resolveCountry(rawCountry,countries)||(hasState||knownState?'DE':'');
    const matching=listed.filter(c=>{
      const ct=resolveCountry(c.territory||c.countryCode||c.country,countries);
      return !country||!ct||ct===country;
    });
    if(!country){
      const candidates=[...new Set(matching.map(c=>resolveCountry(c.territory||c.countryCode||c.country,countries)).filter(Boolean))];
      if(candidates.length===1)country=candidates[0];
    }
    let state='';
    if(country==='DE'){
      const candidates=[...new Set(matching.flatMap(c=>[c.stateCode,c.state,c.region,c.subdivision,c.bundesland]).map(c=>stateMatch(c,states)).filter(Boolean))];
      state=hasState||(candidates.length===1?candidates[0]:knownState);
    }
    const id=JSON.stringify([stem,country||key(rawCountry)]);
    const previous=rawClubName(c.name);
    const oldId=JSON.stringify([named(localClubs,previous)||previous,country||key(rawCountry)]);
    const overrideMap=opts.overrides||{};
    const assignment=[id,oldId].find(k=>Object.hasOwn(overrideMap,k));
    const corrected=assignment?overrideMap[assignment]:null;
    if(corrected&&countryMap.has(corrected.country)){
      country=corrected.country;
      state=country==='DE'&&stateIds.has(corrected.state)?corrected.state:country==='DE'?state:'';
    }
    const sourceKey=JSON.stringify([stem,country||key(rawCountry)]);
    const managed=opts.management?.get(sourceKey)||opts.management?.get(id)||byManagedDisplay.get(sourceKey);
    const inferredCountry=country;
    const meta=managed?.meta;
    if(meta){
      country=countryMap.has(meta.country)?meta.country:'';
      state=country==='DE'?(stateIds.has(meta.state)?meta.state:''):'';
    }
    const mapKey=managed?'managed:'+managed.id:sourceKey;
    if(!allCourses.has(mapKey)) allCourses.set(mapKey,{key:mapKey,editKey:id,editKeys:new Set(),
      name:meta?.name||opts.displayName?.(c.name)||c.name,country,state,location:meta?.city??location,rawCountry,
      mapPoint:meta?.mapPoint,managementId:managed?.id,managementMembers:new Set(),managementNames:new Set(),
      countryLabels:new Set(),architects:new Map(),entries:[],visits:[]});
    const place=allCourses.get(mapKey);place.editKeys.add(id);place.editKeys.add(oldId);
    place.managementMembers.add(sourceKey);place.managementMembers.add(id);place.managementNames.add(c.name);
    if(managed)for(const k of managed.members)place.managementMembers.add(k);
    // The stored geography/scorecard records stay intact; only this display projects changes.
    if(country==='GB'){
      if(meta?.uk)place.countryLabels.add(meta.uk);
      else if(!meta)for(const v of [c.country,c.region,c.countryCode,opts.country?.(c)])if(v)place.countryLabels.add(v);
    }
    if(state&&!place.state)place.state=state;
    const countryListed=matching.filter(c=>{
      const t=resolveCountry(c.territory||c.countryCode||c.country,countries);
      return !country||!t||t===country;
    });
    // A read-only provenance set for the world map; never written into a scorecard.
    const sourceSet=(place.mapSources??=new Set());
    sourceSet.add(c);for(const match of countryListed)sourceSet.add(match);
    for(const pair of courseArchitects(meta?.architect?{c:{architect:meta.architect}}:r,meta?.architect?[]:countryListed)) place.architects.set(...pair);
    if(!row.visit&&!row.evidence)courseByRound.set(r,place);
    if(row.evidence||row.skipRound||(!row.visit&&!Array.isArray(r.scores))){
      if(!row.skipRound){const e={course:place,date:W.date(r.date),evidence:true,kind:c.kind};evidence.push(e);(place.history??=[]).push(e);}else evidence.push({course:place,date:W.date(r.date),evidence:true});
      continue;
    }
    if(row.visit){
      const saved=r.c.travelWhen;
      const validDate=saved?.precision==='year'&&/^[1-9]\d{3}$/.test(saved.value)||saved?.precision==='month'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(saved.value);
      const date=validDate?saved.value:W.date(r.date);
      const entry={course:place,date,source:row.source,visit:true,continent:inferredCountry===country?c.travelContinent:null,region:c.region||''};
      visited.push(entry);place.visits.push(entry);continue;
    }
    const {n,offset,scores}=W.parts(r);
    const pars=Array.isArray(c.pars)?c.pars.slice(c.pars.length===n?0:offset,(c.pars.length===n?0:offset)+n).map(W.number):[];
    const validPars=(n===9||n===18)&&pars.length===n&&pars.every(p=>Number.isInteger(p)&&p>=3&&p<=6);
    const complete=validPars&&scores.every(Number.isInteger);
    const gross=complete?scores.reduce((a,b)=>a+b,0):null;
    const relative=complete?gross-pars.reduce((a,b)=>a+b,0):null;
    const result=row.result??{};
    const net=validPars&&scores.every(v=>v==='X'||Number.isInteger(v))?(Number.isFinite(result.netPoints)?result.netPoints:opts.net?.(r,n,offset)??null):null;
    const e={course:place,source:r,date:W.date(r.date),n,sd:result.reason?null:result.sd,gross,relative,net,pars:0,birdies:0,eagles:0,achievementHoles:{pars:[],birdies:[],eagles:[]}};
    scores.forEach((s,i)=>{
      const p=pars[i];
      if(!Number.isInteger(s)||!Number.isInteger(p)||p<3||p>6)return;
      const type={0:8,[-1]:5,[-2]:6}[s-p];
      if((Array.isArray(r.excludedAchievements)?r.excludedAchievements:[]).includes((r.scores.length===n?i:offset+i)+':'+type))return;
      const k={0:'pars',[-1]:'birdies',[-2]:'eagles'}[s-p];
      if(k){e[k]++;e.achievementHoles[k].push(offset+i+1);}
    });
    entries.push(e);place.entries.push(e);
  }
  const byRegion=new Map(),byContinent=new Map(),stateSet=new Set(),countrySet=new Set(),europeSet=new Set(),continentSet=new Set();
  const add=(id,e)=>{if(!id)return;if(!byRegion.has(id))byRegion.set(id,[]);byRegion.get(id).push(e);};
  for(const e of [...entries,...visited,...evidence]){
    const {country,state}=e.course;
    if(country){countrySet.add(country);add(country,e);}
    if(state){stateSet.add(state);add(state,e);}
    if(euIds.has(country))europeSet.add(country);
    const continent=(e.visit&&e.continent)||countryMap.get(country)?.continent;
    if(continent&&continent!=='Seven seas (open ocean)'){
      continentSet.add(continent);
      if(!byContinent.has(continent))byContinent.set(continent,[]);
      byContinent.get(continent).push(e);
    }
  }
  return {allCourses,entries,visits:visited,courseByRound,byRegion,byContinent,countrySet,stateSet,europeSet,continentSet};
}
const ukNames={
 'england':['ENG','England'],
 'schottland':['SCT','Schottland'],'scotland':['SCT','Schottland'],
 'wales':['WLS','Wales'],
 'nordirland':['NIR','Nordirland'],'northern ireland':['NIR','Nordirland'],
 'gb eng':['ENG','England'],'gb sct':['SCT','Schottland'],
 'gb wls':['WLS','Wales'],'gb nir':['NIR','Nordirland']
};
function courseCountryLabel(course,maps){
  if(course?.country==='GB'){
    for(const label of course.countryLabels||[]){
      const match=named(ukNames,key(label));
      if(match)return {id:'GB-'+match[0],name:match[1]};
    }
  }
  const region=maps.world.regions.find(r=>r.id===course?.country);
  if(!region)return null;
  return {id:region.id,name:region.id==='US'?'USA':region.de};
}
function countryFlag(code){
  if(typeof code!=='string')return '';
  const k=code.toUpperCase();
  // England, Scotland and Wales have Unicode subdivision flags. Northern
  // Ireland uses the UK flag here instead of inventing a separate emoji.
  const tag={ 'GB-ENG':'gbeng','GB-SCT':'gbsct','GB-WLS':'gbwls' }[k];
  if(tag)return String.fromCodePoint(0x1f3f4,...[...tag].map(x=>0xe0000+x.charCodeAt(0)),0xe007f);
  const base=k==='GB-NIR'?'GB':k;
  return /^[A-Z]{2}$/.test(base)?String.fromCodePoint(...[...base].map(x=>127397+x.charCodeAt(0))):'';
}
function courseFlag(course,maps){
  return countryFlag(courseCountryLabel(course,maps)?.id||course?.country);
}
function countryStatistics(courses,maps){
  const groups=new Map(),europe=new Set(maps.europe.regions.map(r=>r.id));
  for(const c of courses){
    const label=courseCountryLabel(c,maps);
    if(!label)continue;
    // Display convention: French overseas territories stay separate on the map.
    const group=['GP','MQ'].includes(label.id)?{id:'FR',name:'Frankreich'}:label;
    if(!groups.has(group.id))groups.set(group.id,{name:group.name,places:new Set(),europe:false});
    const entry=groups.get(group.id);
    entry.places.add(c.key);
    if(europe.has(c.country))entry.europe=true;
  }
  return groups;
}
function metricRows(rows,k,a=summarize(rows)){
  const rounds=()=>rows.filter(e=>!e.visit&&!e.evidence);
  if(k==='rounds')return rounds();
  if(k==='visits')return rows.filter(e=>e.visit);
  if(k==='first'||k==='last')return a[k]?rows.filter(e=>e.date===a[k]):[];
  if(k==='bestSD')return a.bestSD!=null?rounds().filter(x=>x.sd===a.bestSD):[];
  if(['best18','best9','net18','net9'].includes(k)){
    const target=a[k],n=Number(k.match(/\d+$/)[0]);
    if(target==null)return [];
    return rounds().filter(e=>e.n===n&&(k.startsWith('best')?e.gross===target.gross&&e.relative===target.relative:e.net===target));
  }
  if(['eagles','birdies','pars'].includes(k))return rounds().filter(e=>e[k]>0);
  return [];
}
return {key,analyze,summarize,regionIndex,resolveCountry,courseCountryLabel,countryStatistics,metricRows,countryFlag,courseFlag};
});
