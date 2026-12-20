/* Intentionally fictional fixture. No user backups, accounts or personal records are used. */
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports) module.exports=api;else root.GolfDemoSeed=api;
})(globalThis,function(root){
 'use strict';
 const OWNER='demo-rheini-v1', PERSON='Rheini';
 const clone=x=>JSON.parse(JSON.stringify(x));
 const INDEX=[7,1,15,11,3,13,9,17,5,8,2,16,12,4,14,10,18,6];
 const ratings='DEMO · Gelb / Yellow';
 const photo=(k)=>root.GolfDemoPhotos?.[k]||'';
 const iso=(year,month,date)=>new Date(Date.UTC(year,month-1,date)).toISOString().slice(0,10);
 const tees=[
   ['GolfPark Leipzig','Leipzig','Deutschland','Sachsen','',71.4,128,[4,4,5,3,4,4,3,5,4,4,5,3,4,4,4,3,5,4]],
   ['La Estancia Golf Resort','La Romana','Dominikanische Republik','','P. B. Dye',71.6,120,[4,5,3,4,4,4,3,5,4,4,4,5,3,4,3,5,4,4]],
   ['Tierra del Sol','Noord','Aruba','','Robert Trent Jones Jr.',70.7,119,[5,4,3,4,4,4,3,5,4,4,4,5,3,5,3,4,3,4]],
   ['Royal Blue Golf Club','Nassau','Bahamas','','Jack Nicklaus',72.1,132,[4,4,5,3,4,4,5,3,4,4,3,5,4,3,4,5,4,4]],
   ['Cinnamon Hill Golf Club','Rose Hall','Jamaika','','Robert von Hagge, Rick Baril',71.3,126,[4,5,4,3,4,4,3,5,4,5,3,4,4,4,5,4,3,4]],
   ['Kebo Valley Golf Club','Bar Harbor','Vereinigte Staaten','Maine','',69.4,117,[4,3,4,5,4,4,4,3,4,4,4,3,4,5,3,4,4,4]],
   ['Royal Liverpool Golf Club','Hoylake','England','','',71.7,125,[4,4,4,4,5,3,4,5,3,4,3,4,3,4,5,4,4,5]],
   ['Old Quarry','Willemstad','Curaçao','','Pete Dye',72.2,131,[4,4,5,3,4,4,3,5,4,4,4,5,3,4,4,3,5,4]]
 ];
 const travel=[
   ['Belvedere Golf Club','Charlottetown','Kanada','Prince Edward Island','2024-07-09'],
   ['Golfclub Rhein-Main e.V.','Wiesbaden','Deutschland','Hessen','2024-08-30'],
   ['Artland Golfclub','Ankum','Deutschland','Niedersachsen','2024-09-14'],
   ['Barbados Golf Club','Christ Church','Barbados','','2025-01-17','Ron Kirby'],
   ['Tobago Plantations Golf Club','Lowlands','Trinidad und Tobago','','2025-01-24'],
   ['Golf International de Saint-François','Saint-François','Guadeloupe','','2025-02-01','Robert Trent Jones Sr.'],
   ['Sherry Golf Jerez','Jerez de la Frontera','Spanien','Andalusien','2025-03-05'],
   ['Tain Golf Club','Tain','Schottland','','2025-07-05','Old Tom Morris'],
   ['Royal Dornoch Golf Club','Dornoch','Schottland','','2025-07-06','Old Tom Morris'],
   ['Blue Bay Beach Resort','Sint Michiel','Curaçao','','2026-01-23'],
   ['Royal St. Kitts','Frigate Bay','St. Kitts und Nevis','','2026-01-28'],
   ['Mullet Bay – Sint Maarten','Lowlands','Sint Maarten','','2026-02-01'],
   ['GolfPark Leipzig','Leipzig','Deutschland','Sachsen','2026-04-18']
 ];
 const dates=Array.from({length:38},(_,i)=>i<30?iso(2024+(i>=20?2:i>=10?1:0),1+(i%10),10+(i%8)):iso(2026,10+Math.floor((i-30)/3),16+((i-30)%3)*3));
 function makeCourse(spec){
  const [name,location,country,region,architect,cr,slope,pars]=spec;
  return {name,tee:ratings,location,country,region,architect,cr,slope,pars:pars.slice(),idx:INDEX.slice(),demoFixture:true};
 }
 function roundScores(c,i){
  // Varied, reproducible results, improving over the three calendar years.
  return c.pars.map((p,h)=>{
   const a=(i*i+17*h+3*i*h+23*i+7*h*h)%100;
   const improving=i>=20?13:i>=10?7:0;
   const delta=a<5? -1 : a<23+improving ? 0 : a<65+improving/2 ? 1 : a<86+improving/2 ? 2 : 3;
   return Math.max(1,p+delta);
  });
 }
 function perHole(round,i){
  return Object.fromEntries(round.scores.map((strokes,h)=>{
   const par=round.c.pars[h], putts=strokes===1?0:strokes<=par-1?1:h%8===3&&strokes>par+1?3:2;
   const gir=(strokes-putts)<=par-2;
   const bunker=!gir&&(h+2*i)%7===0?1:0,penalty=strokes>=par+2&&(h+i)%8===0?1:0;
   const notes={gir,putts,bunker,penalty};
   if(par>3)notes.fairway=(h*3+i)%9<5?'hit':(h+i)%2===0?'left':'right';
   if(!gir){notes.upDown=strokes<=par;if(bunker)notes.sandSave=strokes<=par;}
   return [h,notes];
  }));
 }
 function round(c,day,i){
  const hcp=Math.round((23-i*.23)*10)/10, par=c.pars.reduce((a,b)=>a+b),ph=Math.round(hcp*c.slope/113+c.cr-par);
  return {ownerId:OWNER,player:PERSON,roundId:'demo-rheini-round-'+i,c:clone(c),date:day,hcp,ph,
   scores:roundScores(c,i),roundType:i%6===2?'rpr':i%5===0?'tournament':'casual',pcc:0};
 }
 function diagNote(name,date,index){
  const memories=[
   'Demo: Auf der letzten Bahn zog der Nebel auf. Beste Entscheidung: noch kurz am Grün bleiben.',
   'Demo: Erst stand der Wind quer, dann gab es einen Bilderbuch-Sonnenuntergang.',
   'Demo: Kleines Fairway, große Freude. Hier probiere ich beim nächsten Mal eine andere Linie.',
   'Demo: Die Grüns waren schnell. Mein Highlight war der lange Putt auf Bahn 7.'
  ];
  return {name,date,memory:memories[index%memories.length],ratings:{overall:4+index%2,greens:3+index%3,fairways:4,layout:5,service:4},
   fee:{amount:[55,75,95,110][index%4],currency:index%2?'USD':'EUR'},hole:[7,12,5,17][index%4],photos:photo('diary')&&index<2?[photo('diary')]:[]};
 }
 function bag(){
  return [
   ['driver','Fairway Studio','Demo Driver',10.5,216,[211,220,217,210,224,220,223,218,216,226,219]],
   ['wood','Fairway Studio','Demo Holz 5',18,184,[180,184,186,182,187,188,182,184]],
   ['iron','Fairway Studio','Demo Eisen 7',31,144,[139,145,143,144,148,142,146,148,144,145]],
   ['iron','Fairway Studio','Demo Eisen 9',41,119,[112,121,119,117,123,117]],
   ['wedge','Fairway Studio','Demo Pitching Wedge',47,102,[106,101,99,104,103,101]],
   ['wedge','Fairway Studio','Demo Sand Wedge',56,74,[72,78,69,75,76,73]],
   ['putter','Fairway Studio','Demo Putter',null,null,[]]
  ].map(([type,brand,model,loft,reference,values],i)=>({id:'demo-club-'+i,type,brand,model,loft,reference,
    shots:values.map((meters,j)=>j%6===0?{id:'demo-shot-'+i+'-'+j,source:'manual',time:Date.parse(iso(2026,9,j+1)),meters}
                        :{id:'demo-shot-'+i+'-'+j,source:'gps',time:Date.parse(iso(2026,9,j+1)),meters,startAccuracy:3,endAccuracy:4})
  }));
 }
 function missions(){
  return [
   ['sub100','gross','Unter 100 Schläge','2024-01-01',100],
   ['sub90','gross','Unter 90 Schläge','2024-01-01',90],
   ['sub80','gross','Unter 80 Schläge','2024-01-01',80],
   ['single','official','Auf Single-HCP hinarbeiten','2024-01-01',9.9],
   ['diff','differential','Gespieltes HCP unter 20','2024-01-01',19.9],
   ['countries','countries','15 Länder oder Spielgebiete','2024-01-01',15],
   ['architects','architects','10 Golfplatzarchitekten entdecken','2024-01-01',10]
  ].map(([id,kind,title,created,target])=>({id:'demo-'+id,kind,title,created,target}));
 }
 function formats(){
  const e={id:'demo-match',name:'Rheinis Freundschaftsmatch',type:'match',holes:9,n:2,minDrives:0,matchEnd:'default',holeResults:Array(9).fill(null),
   league:'Demo-Liga',course:'GolfPark Leipzig',date:'2026-08-14'};
  e.sides=[[4,5,3,4,5,5,4,4,5],[5,5,4,5,5,4,4,5,5]].map((s,i)=>({name:i===0?PERSON:'Mika',members:[],scores:s.map(x=>[x]),tee:Array(9).fill(null)}));
  return [e];
 }
 function create(){
  const courses=tees.map(makeCourse);
  const rounds=dates.map((day,i)=>round(courses[i>=30||i%5<=1?0:1+(i*5)%7],day,i));
  // Two featured round milestones plus a series of complete Dream Round examples.
  const best=rounds.at(-1); best.scores=best.c.pars.map((p,i)=>p+(i%2===0?1:0)+(i%5===0?1:0)-(i===8||i===16?1:0));
  const ace=rounds[8], aceIndex=ace.c.pars.findIndex(p=>p===3);ace.scores[aceIndex]=1;
  const eagle=rounds[12],eagleIndex=eagle.c.pars.findIndex(p=>p===5);eagle.scores[eagleIndex]=3;
  // Each hole on the main layout records an actual par in at least one fictional round.
  rounds.filter(r=>r.c.name===courses[0].name).forEach((r,i)=>r.scores=r.scores.map((n,h)=>(h+i)%4===0?r.c.pars[h]:n));
  ace.scores[aceIndex]=1;eagle.scores[eagleIndex]=3;
  for(const [i,r] of rounds.entries()) if(i%4===0||i===rounds.length-1)r.shotStatsV1=perHole(r,i);
  const life=travel.map(([club,city,country,region,date,architect],i)=>({club,city,country,region,date,architect:architect||'',player:PERSON,kind:'visit',
   ownerId:OWNER,note:'Demo · fiktiver Besuch',travelVisitId:'demo-travel-'+i,travelWhen:{precision:'day',value:date}}));
  life.push({club:'Cedar Valley Golf Club',city:"St. John’s",country:'Antigua und Barbuda',date:'2025-01-14',architect:'',player:PERSON,
   ownerId:OWNER,kind:'Birdie',hole:'6',stick:'Eisen 8, Putter',note:'Fiktives Reise-Birdie außerhalb des Scorekartenarchivs.'});
  const hcpHistory=[['2024-01-02',23.4],['2024-09-20',21.2],['2025-04-19',19.8],['2025-08-15',18.5],
   ['2026-02-19',17.3],['2026-07-19',15.8],['2026-10-21',14.6]].map(([date,hcp])=>({date,hcp}));
  const diary={notes:{},wishes:[
   {id:'demo-wish-1',name:'Pebble Beach Golf Links',location:'Pebble Beach',country:'Vereinigte Staaten',point:null,pointSource:null,courseKey:''},
   {id:'demo-wish-2',name:'St Andrews Links',location:'St Andrews',country:'Schottland',point:null,pointSource:null,courseKey:''},
   {id:'demo-wish-3',name:'Teeth of the Dog',location:'La Romana',country:'Dominikanische Republik',point:null,pointSource:null,courseKey:''}
  ]};
  life.filter(x=>x.kind==='visit').slice(0,9).forEach((r,i)=>{diary.notes[JSON.stringify(['visit',r.travelVisitId])+':1']=diagNote(r.club,r.date,i);});
  rounds.slice(-4).forEach((r,i)=>{diary.notes[JSON.stringify(['round',r.roundId])+':1']=diagNote(r.c.name,r.date,i+10);});
  return {courses,archive:rounds.reverse(),life,round:null,avatarPhoto:photo('avatar'),heroPhoto:photo('cover'),
   profile:{id:OWNER,name:PERSON,hcp:14.6,hcpHistory,shotStatsEnabled:true,demoFixture:true},demoFixture:true,
   dgvExchangeHistory:hcpHistory.map(({date,hcp})=>({ownerId:OWNER,date,handicapIndex:hcp,demoFixture:true})),
   golfPersonalV1:{[OWNER]:{birdiebook:[],clubs:bag(),missions:missions(),diary,formats:formats()}}
  };
 }
 function finish(snapshot,{placeKey,whs,dreams=[]}={}){
  if(snapshot?.profile?.id!==OWNER||!snapshot?.demoFixture) return snapshot;
  const dest=snapshot.golfPersonalV1[OWNER];
  if(root.GolfBirdiebook?.collect&&placeKey&&whs&&!dest.birdiebook.length) {
   const layouts=root.GolfBirdiebook.collect(snapshot.courses,snapshot.archive,{placeKey,whs});
   for(const d of layouts.filter(l=>snapshot.courses.slice(0,3).some(c=>c.name===l.name))){
    for(const n of [1,5,12].filter(x=>d.numbers.includes(x))){
     dest.birdiebook.push({key:d.key,hole:n,name:d.name,numbers:d.numbers,label:d.label,country:d.country,location:d.location,
      notes:n===1?'Demo: Erst einmal sicher ins Spiel kommen.':'Demo: Der Wind dreht am Nachmittag.',
      clubs:n===5?'Eisen 7, Pitching Wedge':'Holz 5, Eisen 9',strategy:'Meine Demo-Linie: breit spielen, Mitte Grün anvisieren.',
      hazards:'Demo-Notiz – kein vermessenes Hindernis.',landing:'Beispiel: Mitte des Fairways.',
      photos:photo('diary')&&n===1?[photo('diary')]:[]});
    }
   }
  }
  const dream=dreams.find(d=>d.name===snapshot.courses[0]?.name&&!d.unclear);
  if(dream?.key && !dest.missions.some(m=>m.id==='demo-course-dream')) {
   for(const [id,kind,title] of [['demo-course-dream','dream','Traumrunde Leipzig vervollständigen'],
     ['demo-course-pars','pars','Jede Bahn in Leipzig einmal Par'],['demo-course-birdies','birdies','Jede Bahn in Leipzig einmal Birdie']]){
    dest.missions.push({id,kind,title,created:'2024-01-01',layout:dream.key,layoutName:dream.name});
   }
  }
  return snapshot;
 }
 return {OWNER,create,finish};
});
