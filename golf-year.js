/* Personal year recap. All calculations are projections of the existing archive. */
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;else root.GolfYear=api;
})(globalThis,function(root){
 'use strict';
 const day=s=>{
  if(typeof s!=='string')return '';
  const m=s.trim().match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  const d=m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):s.trim().slice(0,10);
  if(!/^\d{4}-\d\d-\d\d$/.test(d))return '';
  const parsed=new Date(d+'T00:00:00Z');
  return Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===d?d:'';
 };
 const endDay=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
 function span(v){
  const d=day(v);if(d)return [d,d];
  if(typeof v!=='string')return null;
  if(/^[1-9]\d{3}$/.test(v))return [v+'-01-01',v+'-12-31'];
  if(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(v))return [v+'-01',v+'-'+endDay(+v.slice(0,4),+v.slice(5))];
  return null;
 }
 const inPeriod=(s,p)=>!!s&&s[0]>=p.from&&s[1]<=p.to;
 const yr=(y)=>({from:String(y)+'-01-01',to:String(y)+'-12-31'});
 function previous(p){
  const shift=s=>{
   const [y,m,d]=s.split('-').map(Number);
   return [String(y-1).padStart(4,'0'),String(m).padStart(2,'0'),String(Math.min(d,endDay(y-1,m))).padStart(2,'0')].join('-');
  };
  return {from:shift(p.from),to:shift(p.to)};
 }
 const norm=v=>String(v??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/ß/g,'ss').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const achieved={0:'Par',[-1]:'Birdie',[-2]:'Eagle',[-3]:'Albatross',1:'Bogey'};
 const awardCodes={Par:8,Birdie:5,Eagle:6,Albatross:7,'Hole-in-One':4,Bogey:9,'Double bogey+':10};
 const max=(a,b)=>!a||b.value>a.value?b:a;
 const min=(a,b)=>!a||b.value<a.value?b:a;
 const asPar=n=>(typeof n==='number'||typeof n==='string'&&/^\d+$/.test(n))&&Number.isInteger(+n)&&+n>=3&&+n<=6?+n:null;
 function events(w, p){
  const c=[], add=(_, x)=>{if(day(x.date)&&Number.isFinite(x.hi)&&x.date<=p.to)c.push({date:x.date,hi:x.hi});};
  const series=rows=>{
   c.length=0;rows.forEach(x=>add(null,x));c.sort((a,b)=>a.date.localeCompare(b.date));
   const points=c.filter(x=>x.date>=p.from);
   const before=c.filter(x=>x.date<p.from).at(-1);
   const start=before||points[0],end=points.at(-1);
   return {start,end,delta:start&&end&&(before||points.length>1)?Math.round((end.hi-start.hi)*10)/10:null,
    points:before&&points.length?[{...before,date:p.from,carry:true},...points]:points};
  };
  return {official:series(w.official||[]),golfbag:series(w.state?.history||[])};
 }
 function report(state, period){
  const whs=state.whs||{}, roster=state.roster;
  const result={period,rounds:0,holes:0,strokes:0,numericHoles:0,unknownDates:0,
   played:new Map(),visited:new Map(),newCourses:new Map(),newCountries:new Map(),countries:new Map(),
   architects:new Map(),geo:new Set(),awards:{Par:0,Birdie:0,Eagle:0,Albatross:0,'Hole-in-One':0,Bogey:0,'Double bogey+':0},
   top:null,gross9:null,gross18:null,net9:null,net18:null,sd:null,
   records:[],missions:[],detail:{rounds:[],visits:[],awards:[],firstPlayed:new Map(),firstCountry:new Map(),missions:[]},handicap:events(whs,period),monthly:new Map(),photos:[]};
  if(!state.ownerId)return result;
  const historyBefore=new Set(),countriesBefore=new Set(), ambiguous=new Set(),ambiguousCountries=new Set();
  const before={gross9:null,gross18:null,net9:null,net18:null,sd:null}, awardsSeen=new Set();
  const country=p=>state.countryKey?.(p)||p?.country||'';
  const placeFor=r=>roster?.courseByRound?.get(r)||{key:JSON.stringify([norm(r.c?.name),norm(r.c?.country)]),name:r.c?.name||'',rawCountry:r.c?.country||''};
  const includePlace=(p,col)=>{
   col.set(p.key,p);const c=country(p);if(c)result.countries.set(c,p);
   if(p.country)result.geo.add(p.country);
   for(const [id,name] of p.architects||[])result.architects.set(id,name);
  };
  const remember=(p,s)=>{
   const c=country(p);
   if(s&&s[1]<period.from){historyBefore.add(p.key);if(c)countriesBefore.add(c);}
   else if(s&&s[0]>period.to||s&&s[0]>=period.from)return;
   else {ambiguous.add(p.key);if(c)ambiguousCountries.add(c);}
  };
  const details=result.detail;
  function notePlayed(p, date){
   for(const [map,k] of [[details.firstPlayed,p.key],[details.firstCountry,country(p)]]){
    if(!k)continue;
    const prior=map.get(k);
    if(!prior||date<prior.date)map.set(k,{course:p,date});
   }
  }
  const addAward=(p,date,h,kind,original,v,par)=>{
   const k=JSON.stringify([p.key,date,h,kind]);
   // Preserve distinct archived rounds on the same day; a manual entry should not repeat one.
   if(!original&&awardsSeen.has(k))return;
   awardsSeen.add(k);result.awards[kind]++;
   details.awards.push({course:p,date,hole:h,kind,original,strokes:v,par});
  };
  for(const x of whs.rounds||[]){
   const r=x.r,n=x.n,offset=x.offset||0;
   if(!r||r.ownerId!==state.ownerId||![9,18].includes(n)||!Array.isArray(x.scores)||x.scores.length!==n)continue;
   const p=placeFor(r), d=day(x.date||r.date), s=span(d), valid=x.scores.map(v=>Number.isInteger(v)&&v>0?v:v==='X'?'X':null);
   if(!valid.some(v=>v!=null))continue;
   remember(p,s);
   if(!s){result.unknownDates++;continue;}
   const active=inPeriod(s,period);
   if(!active&&d>=period.from)continue;
   const box=active?result:before, info={name:p.name,date:d,course:p,original:r};
   const sum=valid.reduce((a,v)=>a+(Number.isInteger(v)?v:0),0);
   const complete=valid.every(Number.isInteger),card=x.result||{};
   if(complete)box['gross'+n]=min(box['gross'+n],{...info,value:sum});
   if(valid.every(v=>v!=null)&&Number.isFinite(card.netPoints))box['net'+n]=max(box['net'+n],{...info,value:card.netPoints});
   // An eligible adjusted/9-hole handicap result need not include every gross stroke.
   if(!card.reason&&Number.isFinite(card.sd))box.sd=min(box.sd,{...info,value:card.sd});
   if(!active)continue;
   result.rounds++; result.holes+=valid.filter(v=>v!=null).length;
   result.strokes+=sum;result.numericHoles+=valid.filter(Number.isInteger).length;
   details.rounds.push({...info,n,holes:valid.filter(v=>v!=null).length,numericHoles:valid.filter(Number.isInteger).length,strokes:sum,net:card.netPoints});
   notePlayed(p,d);
   const m=d.slice(0,7);result.monthly.set(m,(result.monthly.get(m)||0)+1);
   const previous=result.played.get(p.key);
   includePlace(p,result.played);
   result.played.set(p.key,{...p,frequency:(previous?.frequency||0)+1});
   for(const [i,v] of valid.entries()){
    if(!Number.isInteger(v))continue;
    const coursePar=asPar(r.c?.pars?.[(r.c?.pars?.length===n?0:offset)+i]),h=offset+i+1;
    const excluded=type=>(r.excludedAchievements||[]).includes((r.scores?.length===n?i:offset+i)+':'+awardCodes[type]);
    if(v===1&&!excluded('Hole-in-One'))addAward(p,d,h,'Hole-in-One',r,v,coursePar);
    if(coursePar==null)continue;
    const diff=v-coursePar,kind=diff>=2?'Double bogey+':achieved[diff];
    if(kind&&!excluded(kind))addAward(p,d,h,kind,r,v,coursePar);
   }
  }
  const findPlace=a=>{
   if(a?.place?.key)return a.place;
   const name=norm(a.club);
   const candidates=[...roster?.allCourses?.values()||[]].filter(p=>norm(p.name)===name||[...p.managementNames||[]].some(n=>norm(n)===name));
   if(candidates.length<=1)return candidates[0];
   const raw=norm(a.country);
   const matches=candidates.filter(p=>[p.country,p.rawCountry].some(c=>norm(c)===raw));
   return matches.length===1?matches[0]:undefined;
  };
  // Visits and recorded achievements are separate kinds of historical evidence.
  for(const p of roster?.allCourses?.values()||[]){
   for(const entry of [...p.visits||[],...p.history||[]]){
    const s=span(entry.date);
    remember(p,s);
    if(!s){result.unknownDates++;continue;}
    if(inPeriod(s,period)&&entry.visit){includePlace(p,result.visited);details.visits.push({course:p,date:entry.date,region:entry.region});}
    else if(inPeriod(s,period)&&entry.evidence){
     notePlayed(p,entry.date);
     const previous=result.played.get(p.key);includePlace(p,result.played);
     result.played.set(p.key,{...p,frequency:previous?.frequency||0});
    }
   }
  }
  for(const a of state.life||[]){
   if(a?.ownerId!==state.ownerId||!Object.hasOwn(result.awards,a.kind)||!inPeriod(span(a.date),period))continue;
   const p=findPlace(a),h=Number(a.hole), d=day(a.date)||a.date;
   addAward(p||{key:norm(a.club)+'|'+norm(a.country),name:a.club||'',rawCountry:a.country||''},d,Number.isInteger(h)&&h>0?h:null,a.kind);
  }
  const rank=[...result.played.values()].filter(p=>p.frequency).sort((a,b)=>b.frequency-a.frequency||a.name.localeCompare(b.name));
  result.top=rank[0]||null;
  for(const p of result.played.values()){
   const c=country(p);
   if(!historyBefore.has(p.key)&&!ambiguous.has(p.key))result.newCourses.set(p.key,p);
   if(c&&!countriesBefore.has(c)&&!ambiguousCountries.has(c))result.newCountries.set(c,p);
  }
  for(const key of Object.keys(before)){
   const candidate=result[key],benchmark=before[key];
   if(candidate&&(!benchmark||(/^net/.test(key)?candidate.value>benchmark.value:candidate.value<benchmark.value))){
    result.records.push({key,...candidate,first:!benchmark});
   }
  }
  if(root.GolfMissions?.progress){
   const evidence=root.GolfMissions.makeEvidence(state);
   for(const m of state.missions||[]){
    const p=root.GolfMissions.progress(m,state,evidence);
    const created=span(m.created), completed=span(p.completedDate);
    if(p.completed&&inPeriod(completed,period)){
     result.missions.push({title:m.title,date:p.completedDate});
     details.missions.push({title:m.title,date:p.completedDate,completed:true});
    }else if(created&&created[1]<=period.to&&(!p.completed||completed&&completed[0]>period.to)){
     details.missions.push({title:m.title,date:m.created,completed:false});
    }
   }
  }
  if(root.GolfTravelDiary?.visits){
   for(const v of root.GolfTravelDiary.visits(roster)){
    if(!inPeriod(span(v.date),period))continue;
    for(const image of state.diary?.notes?.[v.id]?.photos||[]){
     if(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(image)&&!result.photos.some(x=>x.image===image))
      result.photos.push({image,name:v.name});
    }
   }
  }
  return result;
 }
 function years(state){
  const dateList=[...(state.whs?.rounds||[]).map(r=>r.date),...(state.life||[]).map(a=>a.travelWhen?.value||a.date),
   ...(state.whs?.official||[]).map(x=>x.date),...(state.whs?.state?.history||[]).map(x=>x.date),
   ...(state.missions||[]).map(m=>m.completed||m.created)];
  const current=new Date().getFullYear();return [...new Set([current,...dateList.map(v=>span(v)?.[0]?.slice(0,4)).filter(Boolean).map(Number)])]
   .filter(y=>y>=1001&&y<=9999).sort((a,b)=>b-a);
 }
 const metricLabels={
  rounds:['Runden','Rounds'],holes:['Erfasste Löcher','Recorded holes'],strokes:['Erfasste Schläge','Recorded strokes'],
  played:['Bespielte Plätze','Courses played'],visited:['Plätze mit Besuchseintrag','Courses with a visit entry'],
  newCourses:['Erstmals bespielte Plätze','New courses played'],newCountries:['Erstmals bespielte Länder & Gebiete','New countries & territories played'],
  countries:['Länder & Spielgebiete','Countries & territories'],architects:['Golfplatzarchitekten','Golf course architects'],
  gross9:['Bestes Brutto · 9 Loch','Best gross · 9 holes'],gross18:['Bestes Brutto · 18 Loch','Best gross · 18 holes'],
  net9:['Beste Nettopunkte · 9 Loch','Best net points · 9 holes'],net18:['Beste Nettopunkte · 18 Loch','Best net points · 18 holes'],
  sd:['Bestes Score Differential','Best Score Differential']
 };
 const awardsLabels={Par:['Pars','Pars'],Birdie:['Birdies','Birdies'],Eagle:['Eagles','Eagles'],Albatross:['Albatrosse','Albatrosses'],
  'Hole-in-One':['Hole-in-Ones','Holes-in-one'],Bogey:['Bogeys','Bogeys'],'Double bogey+':['Doppelbogey oder schlechter','Double bogey or worse']};
 const value=v=>v instanceof Map?v.size:typeof v==='object'&&v!==null?v.value:v;
 const flag=id=>root.GolfbagTravelStats?.countryFlag?.(id)||'';
 const rgb=(id,set)=>set.has(id)?'#88d6c7':'#51656a';
 function canvasPdf(jpeg,w,h){
  const pixels=atob(jpeg.split(',')[1]),img='Image';
  const pageW=595,pageH=Math.round(pageW*h/w);
  const cmd='q\n'+pageW+' 0 0 '+pageH+' 0 0 cm\n/X0 Do\nQ\n';
  const items=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
   '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pageW+' '+pageH+'] /Resources << /XObject << /X0 4 0 R >> >> /Contents 5 0 R >>',
   '<< /Type /XObject /Subtype /'+img+' /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+pixels.length+' >>\nstream\n'+pixels+'\nendstream',
   '<< /Length '+cmd.length+' >>\nstream\n'+cmd+'endstream'];
  let binary='%PDF-1.4\n%\xD3\xEB\xE9\xE1\n',positions=[];
  items.forEach((item,i)=>{positions.push(binary.length);binary+=(i+1)+' 0 obj\n'+item+'\nendobj\n';});
  const xref=binary.length;
  binary+='xref\n0 6\n0000000000 65535 f \n'+positions.map(p=>String(p).padStart(10,'0')+' 00000 n \n').join('')+
   'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  return new Blob([Uint8Array.from(binary,x=>x.charCodeAt(0))],{type:'application/pdf'});
 }
 async function exportCanvas(r, prev, maps, {doc, t, lang, fmt, label, date, photo=false}){
  const el=doc.createElement('canvas');el.width=1200;el.height=photo&&r.photos.length?1960:1660;
  const g=el.getContext('2d');if(!g)throw Error('canvas');
  const ln=(text,x,y,width,s=27,color='#e9ffff',bold=false)=>{
   g.fillStyle=color;g.font=(bold?'bold ':'')+s+'px system-ui,sans-serif';g.textBaseline='top';
   text=String(text);while(text.length>2&&g.measureText(text).width>width)text=text.replace(/…$/,'').slice(0,-1)+'…';
   g.fillText(text,x,y,width);
  };
  g.fillStyle='#102a35';g.fillRect(0,0,el.width,el.height);
  g.fillStyle='#88d6c7';g.fillRect(60,68,72,7);
  ln(t('MEINE GOLFWELT','MY GOLF WORLD'),60,90,1080,22,'#88d6c7',true);
  ln(t('Mein Golfjahr','My golf year'),60,130,1080,66,'#fff',true);
  ln(label,60,221,1080,28,'#acd5d1');
  const keys=['rounds','holes','played','visited','countries','architects','newCourses','newCountries','strokes'];
  keys.forEach((k,i)=>{
   const x=60+i%3*365,y=285+Math.floor(i/3)*112;
   g.fillStyle='#214654';g.fillRect(x,y,350,100);
   ln(fmt(value(r[k])),x+16,y+12,320,40,'#b8f9e4',true);
   ln(metricLabels[k][+lang],x+16,y+67,320,20);
  });
  const items=[['gross18',r.gross18?.value],['net18',r.net18?.value],['sd',r.sd?.value],['gross9',r.gross9?.value],['net9',r.net9?.value]];
  items.forEach(([k,v],i)=>{
   ln(metricLabels[k][+lang]+': '+fmt(v),60+(i%2)*560,650+Math.floor(i/2)*42,535,26);
  });
  ln(t('Besonders in Erinnerung','Highlights'),60,799,1080,32,'#88d6c7',true);
  ln((r.top?r.top.name+' · '+fmt(r.top.frequency)+' '+t('Runden','rounds'):t('Kein meistgespielter Platz im Zeitraum','No most-played course this period')),60,847,1080,27);
  ln(`${r.awards.Birdie} Birdies   ·   ${r.awards.Eagle} Eagles   ·   ${r.awards['Hole-in-One']} Hole-in-One   ·   ${r.missions.length} ${t('Missionen','missions')}`,60,888,1080,25);
  ln(t('Golfbag-Handicap (inoffiziell)','Golfbag handicap (unofficial)')+': '+fmt(r.handicap.golfbag.start?.hi)+' → '+fmt(r.handicap.golfbag.end?.hi),60,925,550,20);
  ln(t('Offizieller DGV-Verlauf','Official DGV history')+': '+fmt(r.handicap.official.start?.hi)+' → '+fmt(r.handicap.official.end?.hi),640,925,510,20);
  ln(t('Reisekarte','Travel map'),60,974,1080,30,'#88d6c7',true);
  const world=maps?.world;
  if(world&&typeof Path2D!=='undefined'){
   const [x,y,w,h]=world.viewBox.split(/\s+/).map(Number);
   const scale=Math.min(1080/w,385/h);
   g.save();g.translate(60+(1080-w*scale)/2,1021+(370-h*scale)/2);g.scale(scale,scale);g.translate(-x,-y);
   for(const c of world.regions){if(!c.path)continue;g.fillStyle=rgb(c.id,r.geo);g.fill(new Path2D(c.path),'evenodd');}
   g.restore();
  }
  ln(t('Vorjahr → ausgewählter Zeitraum','Previous year → selected period'),60,1405,1080,26,'#88d6c7',true);
  ln(t('Runden','Rounds')+': '+fmt(prev.rounds)+' → '+fmt(r.rounds)+'   ·   '+t('Erfasste Löcher','Recorded holes')+': '+fmt(prev.holes)+' → '+fmt(r.holes)+'   ·   '+t('Bespielte Plätze','Courses played')+': '+fmt(prev.played.size)+' → '+fmt(r.played.size),60,1448,1080,22);
  ln(t('Persönliche Bestmarken','Personal records')+': '+fmt(r.records.length)+'   ·   '+t('Abgeschlossene Missionen','Completed missions')+': '+fmt(r.missions.length),60,1484,1080,22);
  if(photo&&r.photos[0]){
   const img=doc.createElement('img');img.src=r.photos[0].image;await img.decode();
   const w=1080,h=249,res=Math.max(w/img.naturalWidth,h/img.naturalHeight),iw=w/res,ih=h/res;
   g.drawImage(img,(img.naturalWidth-iw)/2,(img.naturalHeight-ih)/2,iw,ih,60,1570,w,h);
   ln(r.photos[0].name,60,1829,1080,21);
  }
  ln(t('Die Welt im Golfbag · Persönliche Statistik','The World in My Golf Bag · Personal statistics'),60,el.height-67,1080,22,'#acd5d1');
  ln(t('Karte: Natural Earth, gemeinfrei','Map: Natural Earth, public domain'),60,el.height-36,1080,16,'#acd5d1');
  return el;
 }
 function mount(host,{getState,language,openScorecard,resume}){
  const state=getState(),doc=host.ownerDocument,lang=(typeof language==='function'?language():language||doc.documentElement.lang)==='en';
  const t=(de,en)=>lang?en:de,loc=lang?'en-GB':'de-DE';
  const fmt=n=>n==null?'–':new Intl.NumberFormat(loc,{maximumFractionDigits:1}).format(n);
  const date=d=>day(d)?new Intl.DateTimeFormat(loc,{dateStyle:'medium',timeZone:'UTC'}).format(new Date(day(d)+'T00:00:00Z')):'–';
  const title=y=>String(y)+' · '+t('Mein Golfjahr','My golf year');
  const e=(tag,text,css)=>{const n=doc.createElement(tag);if(text!=null)n.textContent=text;if(css)n.className=css;return n;};
  const button=(name,fn)=>{const b=e('button',name);b.type='button';b.onclick=fn;return b;};
  const label=(s,input)=>{const x=e('label',s);x.append(input);return x;};
  const SVG='http://www.w3.org/2000/svg';
  const svg=(name,attrs)=>{const x=doc.createElementNS(SVG,name);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);return x;};
  const countryName=(id,p)=>{
   if(id.includes('-'))return ({'GB-ENG':t('England','England'),'GB-NIR':t('Nordirland','Northern Ireland'),'GB-SCT':t('Schottland','Scotland'),'GB-WLS':t('Wales','Wales')})[id]||id;
   return state.maps?.world?.regions?.find(x=>x.id===id)?.[lang?'en':'de']||p?.rawCountry||id;
  };
  const block=e('section',null,'gy-root'),bar=e('div',null,'gy-controls'),results=e('div'),status=e('p');
  status.setAttribute('role','status');block.append(bar,status,results);host.replaceChildren(block);
  if(!state.ownerId){results.append(e('p',t('Richte zuerst dein Profil ein.','Set up your profile first.')));return;}
  const select=e('select'),options=years(state);
  for(const y of options){const o=e('option',String(y));o.value=String(y);select.append(o);}
  const custom=e('option',t('Eigener Zeitraum','Custom period'));custom.value='custom';select.append(custom);
  const range=e('form',null,'gy-controls');range.hidden=true;
  const from=e('input'),to=e('input');
  from.type=to.type='date';from.min=to.min='1001-01-01';from.max=to.max='9999-12-31';from.required=to.required=true;
  from.value=yr(options[0]).from;to.value=yr(options[0]).to;
  const apply=e('button',t('Zeitraum anzeigen','Show period'));apply.type='submit';
  range.append(label(t('Von','From'),from),label(t('Bis','To'),to),apply);
  bar.append(label(t('Zeitraum auswählen','Select period'),select),range);
  select.onchange=()=>{
   range.hidden=select.value!=='custom';
   if(!range.hidden)from.focus();else draw(yr(Number(select.value)),title(select.value));
  };
  range.onsubmit=event=>{
   event.preventDefault();
   if(!day(from.value)||!day(to.value)||from.value>to.value){status.textContent=t('Wähle ein gültiges Enddatum ab dem Startdatum.','Choose an end date on or after the starting date.');return;}
   draw({from:from.value,to:to.value},date(from.value)+' – '+date(to.value));
  };
  const card=(key,caption,v,desc='',direct=null)=>{
   const canOpen=v!=null&&v!==0||Boolean(direct?.original);
   const n=e(canOpen?'button':'article',null,'gy-card');
   n.dataset.gyMetric=key;
   if(canOpen){
    n.type='button';n.classList.add('gy-card-link');
    n.onclick=()=>direct?.original&&openScorecard
     ?openScorecard(direct.original,{period:shownPeriod,mode:select.value,detailKey:''}):drill(key);
    const arrow=e('span','›','gy-arrow');arrow.setAttribute('aria-hidden','true');n.append(arrow);
   }
   n.append(e('small',caption),e('strong',fmt(v)));
   if(desc)n.append(e('span',desc));return n;
  };
  const heading=(title,css='gy-block')=>{const n=e('section',null,css);n.append(e('h3',title));return n;};
  const items=(title,data,text)=>{
   const d=e('details',null,'gy-details');d.append(e('summary',title+' · '+data.length));
   if(data.length){const l=e('ul');for(const x of data){const li=e('li',text(x)),link=scorecardLink(x);if(link)li.append(' ',link);l.append(li);}d.append(l);}
   else d.append(e('p',t('Keine Einträge im Zeitraum.','No entries in this period.')));
   return d;
  };
  let detailKey='', shownPeriod, shownReport, overview;
  const captions={...metricLabels,missions:['Golfmissionen','My golf missions']};
  const caption=k=>k.startsWith('award:')?awardsLabels[k.slice(6)]?.[+lang]:captions[k]?.[+lang];
  const storedDate=d=>{
   if(day(d))return date(d);
   if(/^\d{4}-\d{2}$/.test(d||'')&&span(d))return new Intl.DateTimeFormat(loc,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(d+'-01T00:00:00Z'));
   return span(d)?d:t('Datum unbekannt','Date not known');
  };
  const courseLabel=p=>[flag(state.countryKey?.(p)||p.country),p.name].filter(Boolean).join(' ');
  const sortDate=(a,b)=>String(b.date||'').localeCompare(String(a.date||''))||
     (a.course?.name||a.title||'').localeCompare(b.course?.name||b.title||'',loc)||(a.hole||0)-(b.hole||0);
  const sortCourse=(a,b)=>a.name.localeCompare(b.name,loc);
  function scorecardLink(row, label){
   if(!row?.original||!openScorecard)return null;
   const b=button(label||t('Scorecard öffnen','Open scorecard'),()=>{
    openScorecard(row.original,{period:shownPeriod,mode:select.value,detailKey});
   });
   b.className='gy-score-link';
   return b;
  }
  function addList(out, rows, render){
   if(!rows.length){out.append(e('p',t('Keine Einträge im Zeitraum.','No entries in this period.')));return;}
   const list=e('ul',null,'gy-breakdown-list');
   let offset=0;
   const more=button(t('Weitere Einträge anzeigen','Show more entries'),append);
   more.className='gy-score-link';
   function append(){
    const start=offset;
    for(const x of rows.slice(start,start+40)){const li=e('li');render(li,x);list.append(li);offset++;}
    if(start&&list.children[start]){list.children[start].tabIndex=-1;list.children[start].focus();}
    more.hidden=offset>=rows.length;
   }
   append();out.append(list,more);
  }
  function courseRow(li,p,extra){
   li.append(e('strong',courseLabel(p)));
   if(extra)li.append(e('small',extra));
  }
  function drill(key,{focus=true}={}){
   const r=shownReport,d=r.detail;
   if(!caption(key))return;
   detailKey=key;
   const back=button(t('‹ Zurück zur Übersicht','‹ Back to overview'),()=>{
    results.replaceChildren(overview);
    detailKey='';
    results.querySelector('[data-gy-metric="'+CSS.escape(key)+'"]')?.focus();
   });
   back.className='gy-score-link gy-detail-back';
   const out=heading(caption(key),'gy-block gy-breakdown');
   const h=out.firstChild;h.tabIndex=-1;
   out.append(e('p',storedDate(r.period.from)+' – '+storedDate(r.period.to),'gy-date-range'));
   const sep=t(' · ',' · ');
   if(['rounds','holes','strokes'].includes(key)){
    addList(out,[...d.rounds].sort(sortDate),(li,x)=>{
     const holes=fmt(x.holes)+' / '+fmt(x.n)+' '+t('erfasste Löcher','recorded holes');
     const strokes=x.numericHoles?fmt(x.strokes)+' '+t('erfasste Schläge','recorded strokes'):t('Keine Schlagzahl erfasst','No stroke counts recorded');
     courseRow(li,x.course,[storedDate(x.date),holes,strokes].join(sep));
     if(x.numericHoles!==x.holes)li.append(e('small',fmt(x.numericHoles)+' / '+fmt(x.holes)+' '+t('Löcher mit Schlagzahl','holes with a stroke count')));
     const button=scorecardLink(x);if(button)li.append(button);
    });
   }else if(key==='played'){
    addList(out,[...r.played.values()].sort(sortCourse),(li,p)=>courseRow(li,p,fmt(p.frequency)+' '+(p.frequency===1?t('Runde','round'):t('Runden','rounds'))+
     (p.frequency?'':t(' · historischer Eintrag',' · historical entry'))));
   }else if(key==='visited'){
    addList(out,[...d.visits].sort(sortDate),(li,v)=>courseRow(li,v.course,[storedDate(v.date),v.region,t('Besuch ohne Scorecard','Visit without scorecard')].filter(Boolean).join(sep)));
   }else if(key==='countries'||key==='architects'){
    const all=new Map([...r.played,...r.visited]);
    const entries=key==='countries'?r.countries:r.architects;
    const headingOf=([id,p])=>key==='countries'?[flag(id),countryName(id,p)].filter(Boolean).join(' '):p;
    addList(out,[...entries].sort((a,b)=>headingOf(a).localeCompare(headingOf(b),loc)),(li,[id,p])=>{
     li.append(e('strong',headingOf([id,p])));
     const list=e('ul');
     for(const place of [...all.values()].filter(x=>key==='countries'?(state.countryKey?.(x)||x.country)===id:x.architects?.has(id)).sort(sortCourse)){
      const extras=[];if(r.played.has(place.key))extras.push(t('gespielt','played'));if(r.visited.has(place.key))extras.push(t('besucht','visited'));
      list.append(e('li',courseLabel(place)+(extras.length?sep+extras.join(', '):'')));
     }
     li.append(list);
    });
   }else if(key==='newCourses'||key==='newCountries'){
    const dates=key==='newCourses'?d.firstPlayed:d.firstCountry;
    addList(out,[...r[key]].map(([id,course])=>({id,course,...dates.get(id)})).sort(sortDate).reverse(),(li,x)=>{
     if(key==='newCourses')courseRow(li,x.course,storedDate(x.date));
     else {li.append(e('strong',[flag(x.id),countryName(x.id,x.course)].filter(Boolean).join(' ')),e('small',storedDate(x.date)+sep+x.course.name));}
    });
   }else if(key==='missions'){
    for(const done of [true,false]){
     out.append(e('h4',done?t('Im Zeitraum erreicht','Completed in this period'):t('Am Ende des Zeitraums offen','Open at the end of this period')));
     addList(out,d.missions.filter(m=>m.completed===done).sort(sortDate),(li,m)=>{
      li.append(e('strong',m.title));if(m.date)li.append(e('small',(done?'':t('Erstellt: ','Created: '))+storedDate(m.date)));
     });
    }
   }else if(key.startsWith('award:')){
    addList(out,d.awards.filter(x=>x.kind===key.slice(6)).sort(sortDate),(li,x)=>{
     const hole=x.hole?t('Bahn ','Hole ')+x.hole:t('Bahn unbekannt','Hole not recorded');
     const shots=Number.isInteger(x.strokes)?fmt(x.strokes)+' '+(x.strokes===1?t('Schlag','stroke'):t('Schläge','strokes')):'';
     courseRow(li,x.course,[storedDate(x.date),hole,shots,x.par!=null?'Par '+x.par:''].filter(Boolean).join(sep));
     const link=scorecardLink(x);if(link)li.append(link);else li.append(e('small',t('Historischer Eintrag ohne Scorecard','Historical entry without scorecard')));
    });
   }else if(r[key]){
    addList(out,[r[key]],(li,x)=>{
     courseRow(li,x.course,[storedDate(x.date),fmt(x.value)].join(sep));
     const link=scorecardLink(x);if(link)li.append(link);
    });
   }
   results.replaceChildren(back,out);
   if(focus)back.focus();
   host.closest('dialog')?.scrollTo({top:0});
  }
  function monthChart(r){
   const out=heading(t('Runden im Verlauf','Rounds over time'));
   const rows=[...r.monthly].sort((a,b)=>a[0].localeCompare(b[0]));
   if(!rows.length){out.append(e('p',t('Keine datierten Runden im Zeitraum.','No dated rounds in the period.')));return out;}
   const bars=e('ol',null,'gy-months'),max=Math.max(...rows.map(a=>a[1]));
   for(const [m,v] of rows){
    const row=e('li'),text=new Intl.DateTimeFormat(loc,{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z'));
    const meter=e('meter');meter.min=0;meter.max=max;meter.value=v;meter.setAttribute('aria-label',text);
    row.append(e('span',text),meter,e('strong',String(v)));bars.append(row);
   }
   out.append(bars);return out;
  }
  function hcpChart(r){
   const out=heading(t('Handicap im Verlauf','Handicap history'));
   const lists=[r.handicap.official,r.handicap.golfbag],pts=lists.flatMap(s=>s.points);
   if(!pts.length){out.append(e('p',t('Keine datierten Handicap-Werte im Zeitraum.','No dated handicap values in this period.')));return out;}
   const x0=Math.min(...pts.map(p=>Date.parse(p.date))),x1=Math.max(...pts.map(p=>Date.parse(p.date)));
   const lo=Math.floor(Math.min(...pts.map(p=>p.hi))),hi=Math.ceil(Math.max(...pts.map(p=>p.hi)));
   const x=p=>16+288*(x1===x0?.5:(Date.parse(p.date)-x0)/(x1-x0)),y=p=>12+78*(hi===lo?.5:(p.hi-lo)/(hi-lo));
   const view=svg('svg',{viewBox:'0 0 320 104',role:'img','aria-label':t('Handicap-Verlauf; kleinere Werte oben','Handicap history, lower values are higher on the chart'),class:'gy-trend'});
   view.append(svg('path',{d:'M16 12H304 M16 51H304 M16 90H304',stroke:'#bad0d6','stroke-dasharray':'3 4',fill:'none'}));
   lists.forEach(({points},i)=>{
    const stroke=i?'#08776d':'#3857a2';
    if(points.length>1)view.append(svg('polyline',{points:points.map(p=>x(p)+','+y(p)).join(' '),stroke,'stroke-width':2.5,fill:'none','stroke-dasharray':i?'none':'5 3'}));
    for(const p of points)view.append(svg('circle',{cx:x(p),cy:y(p),r:3,fill:stroke}));
   });
   out.append(view);
   for(const [i,s] of lists.entries()){
    const name=i?t('Golfbag-Handicap (inoffiziell)','Golfbag handicap (unofficial)'):t('Offizieller DGV-Handicap-Verlauf','Official DGV handicap history');
    const p=e('p',name+': '+(s.end?fmt(s.start?.hi)+' → '+fmt(s.end.hi)+(s.delta==null?'':' ('+(s.delta>0?'+':'')+fmt(s.delta)+')'):'–'));
    p.className=i?'gy-golfbag':'gy-dgv';out.append(p);
   }
   return out;
  }
  function mapBlock(r){
   const out=heading(t('Deine Reisekarte','Your travel map'));
   const w=state.maps?.world;
   if(w){
    const view=svg('svg',{viewBox:w.viewBox,role:'img','aria-label':t('Länder mit bespielten oder besuchten Golfplätzen','Countries with played courses or recorded visits'),class:'gy-map'});
    for(const c of w.regions){
     if(!c.path)continue;
     const path=svg('path',{d:c.path,fill:rgb(c.id,r.geo),'fill-rule':'evenodd','data-region':c.id});
     if(r.geo.has(c.id)){const name=svg('title',{});name.textContent=c[lang?'en':'de'];path.append(name);}
     view.append(path);
    }
    out.append(view,e('small',t('Kartendaten: Natural Earth, gemeinfrei. Grün: gespielt oder besucht.','Map: Natural Earth, public domain. Green: played or visited.')));
   }
   const sort=m=>[...m].sort((a,b)=>countryName(...a).localeCompare(countryName(...b),loc));
   out.append(items(t('Länder und Spielgebiete','Countries and territories'),sort(r.countries),([id,p])=>flag(id)+' '+countryName(id,p)));
   out.append(items(t('Erstmals bespielte Länder und Spielgebiete','New countries and territories played'),sort(r.newCountries),([id,p])=>flag(id)+' '+countryName(id,p)));
   const courses=m=>[...m.values()].sort((a,b)=>a.name.localeCompare(b.name,loc));
   const c=p=>(p.country?flag(p.country)+' ':'')+p.name;
   out.append(items(t('Bespielte Plätze','Courses played'),courses(r.played),c),
    items(t('Plätze mit Besuchseintrag','Courses with a visit entry'),courses(r.visited),c),
    items(t('Erstmals bespielte Plätze','New courses played'),courses(r.newCourses),c),
    items(t('Golfplatzarchitekten','Golf course architects'),[...r.architects.values()].sort((a,b)=>a.localeCompare(b,loc)),x=>x));
   return out;
  }
  function compare(r,p){
   const out=heading(t('Vergleich zum Vorjahr','Previous-year comparison'));
   const rows=['rounds','holes','played','visited','countries','architects','strokes','gross18','net18','sd'];
   out.append(e('p',date(p.period.from)+' – '+date(p.period.to)));
   const l=e('dl',null,'gy-compare');
   for(const k of rows){
    const a=value(r[k]),b=value(p[k]);
    l.append(e('dt',metricLabels[k][+lang]),e('dd',fmt(b)+' → '+fmt(a)));
   }
   out.append(l);return out;
  }
  function exports(r,p,rangeLabel,prev){
   const out=heading(t('Rückblick exportieren','Export recap'));
   const controls=e('div',null,'gy-actions'),photo=e('input'),feedback=e('p');
   feedback.setAttribute('role','status');photo.type='checkbox';
   if(r.photos.length)out.append(label(t('Persönliches Foto in den Export aufnehmen','Include a personal photo in the export'),photo));
   out.append(e('p',t('Der Export bleibt auf deinem Gerät. Du entscheidest, ob und mit wem du ihn teilst.','The export stays on your device. You decide whether and with whom to share it.')),controls,feedback);
   for(const [ext,text] of [['pdf',t('PDF herunterladen','Download PDF')],['png',t('Bild herunterladen','Download image')]]){
    controls.append(button(text,async()=>{
     for(const b of controls.children)b.disabled=true;
     feedback.textContent=t('Export wird erstellt …','Creating export …');
     try{
      const cv=await exportCanvas(r,prev,state.maps,{doc,t,lang,fmt,label:rangeLabel,date,photo:photo.checked});
      const blob=ext==='pdf'?canvasPdf(cv.toDataURL('image/jpeg',.93),cv.width,cv.height):await new Promise(res=>cv.toBlob(res,'image/png'));
      if(!blob)throw Error('blob');
      const link=e('a'),url=URL.createObjectURL(blob);
      link.href=url;link.download='golfbag-'+p.from+'-'+p.to+'.'+ext;doc.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);feedback.textContent=t('Export erstellt.','Export created.');
     }catch{feedback.textContent=t('Der Export konnte nicht erstellt werden.','Could not create the export.');}
     finally{for(const b of controls.children)b.disabled=false;}
    }));
   }
   return out;
  }
  function draw(period,name){
   status.textContent='';
   const r=report(state,period), prev=report(state,previous(period));
   shownPeriod=period;shownReport=r;
   overview=e('div');
   const hero=e('header',null,'gy-hero');
   hero.append(e('small',t('DEIN PERSÖNLICHER RÜCKBLICK','YOUR PERSONAL RECAP')),e('h3',name),e('p',date(period.from)+' – '+date(period.to)));
   overview.append(hero);
   const grid=e('div',null,'gy-grid');
   for(const key of ['rounds','holes','strokes','played','visited','countries','newCourses','newCountries','architects'])
    grid.append(card(key,metricLabels[key][+lang],value(r[key]),key==='strokes'&&r.numericHoles!==r.holes?
     fmt(r.numericHoles)+' / '+fmt(r.holes)+' '+t('Löcher mit Schlagzahl','holes with a stroke count'):''));
   overview.append(grid);
   const b=heading(t('Deine Bestleistungen','Your best results')),scores=e('div',null,'gy-grid');
   for(const key of ['gross18','gross9','net18','net9','sd']){
    const x=r[key];scores.append(card(key,metricLabels[key][+lang],x?.value,x?x.name+' · '+date(x.date):'',x));
   }
   b.append(scores);
   if(r.top)b.append(e('p',t('Meistgespielter Platz: ','Most-played course: ')+r.top.name+' · '+r.top.frequency+' '+t('Runden','rounds')));
   b.append(items(t('Neue persönliche Bestmarken','New personal records'),r.records,x=>metricLabels[x.key][+lang]+': '+fmt(x.value)+' · '+date(x.date)),
    card('missions',t('Golfmissionen','My golf missions'),r.detail.missions.length,fmt(r.missions.length)+' '+t('im Zeitraum erreicht','completed in this period')));
   overview.append(b);
   const a=heading(t('Erfolge auf dem Platz','On-course achievements')),badges=e('div',null,'gy-grid');
   for(const [k,v] of Object.entries(r.awards))badges.append(card('award:'+k,awardsLabels[k][+lang],v));
   a.append(badges);
   overview.append(a,monthChart(r),hcpChart(r),mapBlock(r),compare(r,prev));
   if(r.photos.length){
    const photo=heading(t('Persönliche Erinnerungen','Personal memories')),pictures=e('div',null,'gy-pictures');
    for(const p of r.photos.slice(0,6)){const f=e('figure'),i=e('img');i.src=p.image;i.alt=p.name;i.loading='lazy';f.append(i,e('figcaption',p.name));pictures.append(f);}
    photo.append(pictures);overview.append(photo);
   }
   const note=e('p',t('Ausgewertet werden datierte eigene Ergebnisse und Besuche. Runde und Besuch werden getrennt gezählt und können denselben Platz betreffen. Ungeklärte oder nicht eindeutig im Zeitraum liegende Daten werden nicht geschätzt. „Erstmals“ bezieht sich auf dein bisheriges Archiv.','Only dated personal results and visits are included. Rounds and visits are counted separately and may refer to the same course. Missing or ambiguous dates are not estimated. “New” is relative to your recorded history.'));
   overview.append(note,exports(r,period,name,prev));
   results.replaceChildren(overview);
   if(detailKey)drill(detailKey,{focus:false});
  }
  if(resume?.mode&&Array.from(select.options).some(o=>o.value===resume.mode)&&day(resume.period?.from)&&day(resume.period?.to)){
   select.value=resume.mode;detailKey=resume.detailKey||'';
   range.hidden=select.value!=='custom';from.value=resume.period.from;to.value=resume.period.to;
   draw(resume.period,range.hidden?title(select.value):date(from.value)+' – '+date(to.value));
  }else draw(yr(options[0]),title(options[0]));
 }
 return {report,years,span,previous,inPeriod,day,canvasPdf,mount};
});
