(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports) module.exports=api;else root.GolfFormats=api;
})(globalThis,function(){
 'use strict';
 const TYPES=Object.freeze({
  match:['Matchplay (Brutto)','Match play (gross)'],
  fourball:['Vierball (Brutto-Zählspiel)','Four-ball (gross stroke play)'],
  scramble:['Scramble (Team-Zählspiel)','Scramble (team stroke play)'],
  texas:['Texas Scramble (Team-Zählspiel)','Texas Scramble (team stroke play)'],
  tournament:['Privates Brutto-Zählspiel','Private gross stroke play']
 });
 const sources={match:'https://www.randa.org/en/rog/the-rules-of-golf/rule-3',fourball:'https://www.randa.org/rog/the-rules-of-golf/rule-23',scramble:'https://www.randa.org/en/rog/committee-procedures/9',texas:'https://www.randa.org/en/rog/committee-procedures/9',tournament:'https://www.randa.org/en/rog/the-rules-of-golf/rule-3'};
 const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k), plain=v=>v!=null&&typeof v==='object'&&!Array.isArray(v);
 const norm=v=>v.trim().toLocaleLowerCase('en').replace(/\s+/g,' ');
 const str=(s,max,req=false)=>typeof s==='string'&&s.length<=max&&(!req||s.trim()!=='');
 const strokes=v=>Number.isInteger(v)&&v>=1&&v<=99;
 const listOf=(arr,n,fn)=>Array.isArray(arr)&&arr.length===n&&arr.every(fn);
 const validType=k=>has(TYPES,k);
 const dateValid=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 const teamType=k=>['fourball','scramble','texas'].includes(k);
 const drivers=k=>k==='texas'?4:0;
 function eventValid(e){
  if(!plain(e)||!str(e.id,80,true)||!validType(e.type)||!str(e.name,100,true)||!str(e.course,220,true)||!dateValid(e.date)||
     !str(e.league,100)||![9,18].includes(e.holes)||!Number.isInteger(e.n)||!Array.isArray(e.sides)||e.n!==e.sides.length||
     !(e.type==='match'?e.n===2:e.n>=2&&e.n<=8)||!['default','a','b','tie'].includes(e.matchEnd))return false;
  if(e.type==='texas' ? !(Number.isInteger(e.minDrives)&&e.minDrives>=0&&e.minDrives*4<=e.holes) : e.minDrives!==0) return false;
  if(new Set(e.sides.map(s=>typeof s?.name==='string'?norm(s.name):'')).size!==e.n) return false;
  const allPartners=new Set();
  return e.sides.every(s=>{
   if(!plain(s)||!str(s.name,100,true))return false;
   const partners=e.type==='fourball'?2:e.type==='texas'?4:e.type==='scramble'?4:0;
   const columns=e.type==='fourball'?2:1;
   if(!listOf(s.members,partners,(member,i)=>{
     if(!str(member,100,e.type!=='scramble'||i<2))return false;
     const key=norm(member);
     if(key&&allPartners.has(key))return false;
     if(key)allPartners.add(key);
     return true;
   })||!listOf(s.scores,e.holes,row=>listOf(row,columns,x=>x===null||strokes(x)||e.type==='fourball'&&x==='X'))) return false;
   if(e.type==='texas')return listOf(s.tee,e.holes,x=>x===null||Number.isInteger(x)&&x>=0&&x<4);
   return listOf(s.tee,e.holes,x=>x===null);
  })&&listOf(e.holeResults,e.holes,x=>x===null||e.type==='match'&&['a','b','tie'].includes(x));
 }
 function validate(entries){
  return Array.isArray(entries)&&entries.length<=500&&new Set(entries.map(e=>e?.id)).size===entries.length&&entries.every(eventValid);
 }
 function sideScore(e,row) {
  if (!row || row.some(v=>v===null)) return null;
  if (e.type==='fourball') {
   const scores=row.filter(strokes);
   return scores.length?Math.min(...scores):null;
  }
  return row[0]??null;
 }
 function result(e) {
  if(e.type==='match'){
   let diff=0,count=0,state='playing',winner=null,remaining=e.holes;
   for(let h=0;h<e.holes;h++){
    const override=e.holeResults[h],a=sideScore(e,e.sides[0].scores[h]),b=sideScore(e,e.sides[1].scores[h]);
    if(!override&&(a===null||b===null))break;
    diff+=override?(override==='tie'?0:override==='a'?1:-1):Math.sign(b-a);
    count++;
    remaining=e.holes-count;
    if(Math.abs(diff)>remaining){state='won';winner=diff>0?0:1;break;}
    if(!remaining)state=e.matchEnd==='tie'?'draw':'playoff';
   }
   if(state!=='won'&&((e.matchEnd==='a'||e.matchEnd==='b')||(e.matchEnd==='tie'&&count===e.holes))){
    state=e.matchEnd==='tie'?'draw':'decided';winner=e.matchEnd==='tie'?null:e.matchEnd==='a'?0:1;
   }
   return {match:true,diff,count,remaining,winner,state,complete:['won','decided','draw'].includes(state)};
  }
  const rows=e.sides.map((s,index)=>{
   const cells=s.scores.map(row=>sideScore(e,row));
   const n=cells.filter(strokes).length,total=cells.filter(strokes).reduce((a,b)=>a+b,0);
   const drives=Array.from({length:drivers(e.type)},(_,i)=>s.tee.filter(x=>x===i).length);
   const due=e.type==='texas'&&e.minDrives>0&&drives.some(n=>n<e.minDrives);
   const status=n<e.holes?'partial':due?'drives':'valid';
   return {name:s.name,index,n,total,drives,status,rank:null};
  });
  const complete=rows.every(r=>r.status==='valid');
  rows.sort((a,b)=>(a.status==='valid'?0:1)-(b.status==='valid'?0:1)||a.total-b.total||a.index-b.index);
  if(complete) rows.forEach((r,i)=>r.rank=i&&rows[i-1].total===r.total?rows[i-1].rank:i+1);
  return {match:false,complete,rows};
 }
 function leagueTable(entries,name,competitionType){
  const league=norm(name), players=new Map();
  if(!league)return [];
  for(const e of entries){
   if(e.type!==competitionType||norm(e.league)!==league) continue;
   const r=result(e);if(!r.complete)continue;
   let leaders;
   if(r.match)leaders=r.winner===null?[0,1]:[r.winner];
   else leaders=r.rows.filter(row=>row.rank===1).map(row=>row.index);
   for(const [i,s] of e.sides.entries()){
    const key=norm(s.name);
    const row=players.get(key)||{name:s.name,played:0,won:0,tied:0,points:0};
    row.played++;
    if(leaders.includes(i)){
     if(leaders.length===1){row.won++;row.points+=3;}
     else {row.tied++;row.points++;}
    }
    players.set(key,row);
   }
  }
  const rows=[...players.values()].sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
  rows.forEach((row,i)=>row.rank=i&&rows[i-1].points===row.points?rows[i-1].rank:i+1);
  return rows;
 }
 function blank(type,holes,n=2){
  return {
   type,holes,n,minDrives:type==='texas'?Math.min(3,Math.floor(holes/4)):0,matchEnd:'default',holeResults:Array(holes).fill(null),
   sides:Array.from({length:n},()=>({name:'',members:Array(type==='fourball'?2:type==='texas'||type==='scramble'?4:0).fill(''),
    scores:Array.from({length:holes},()=>Array(type==='fourball'?2:1).fill(null)),tee:Array(holes).fill(null)}))
  };
 }
 const clone=v=>JSON.parse(JSON.stringify(v));
 function mount(host,opts){
  const en=(opts.language?.()||document.documentElement.lang)==='en', t=(d,e)=>en?e:d;
  const localized=k=>TYPES[k][en?1:0];
  const read=()=>opts.getEntries?.()||[];
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  const btn=(text,fn,cls='secondary')=>{const n=el('button',text,cls);n.type='button';n.onclick=fn;return n;};
  const labeled=(text,field)=>{const n=el('label',text);field.setAttribute('aria-label',text);n.append(field);return n;};
  const option=(text,val)=>{const o=el('option',text);o.value=val;return o;};
  const typelist=(selected)=>{const s=el('select');for(const k of Object.keys(TYPES))s.append(option(localized(k),k));s.value=selected;return s;};
  const root=el('div',null,'golf-formats'),body=el('section'),status=el('p');status.setAttribute('role','status');
  root.append(el('p',t('Private Brutto-Wertungen. Nichts davon wird ins persönliche Handicap oder in deine normalen Scorekarten übernommen.','Private gross scoring. No results are added to your personal handicap or regular scorecards.')),body,status);
  host.replaceChildren(root);
  let current=null,dirty=false,busy=false,hole=0;
  const canClose=()=>!busy&&(!dirty||confirm(t('Nicht gespeicherte Änderungen verwerfen?','Discard unsaved changes?')));
  function setStatus(text){status.textContent=text;}
  async function write(entries){
   try{
    if(!validate(entries)||await opts.saveEntries(entries)===false)throw Error();
    return true;
   } catch {setStatus(t('Ergebnis konnte nicht gespeichert werden.','Could not save the result.'));return false;}
  }
  function renderList(){
   current=null;dirty=false;
   body.replaceChildren(btn(t('+ Wettbewerb anlegen','+ Add competition'),()=>{
    setStatus('');
    const now=new Date(), date=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
    current={id:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random(),date,name:'',league:'',course:'',...blank('match',18)};
    hole=0; renderEditor();
   }));
   const own=read();
   const league=el('details');league.append(el('summary',t('Private Liga · Tabelle','Private league · standings')));
   const keys=[...new Map(own.filter(e=>e.league.trim()).map(e=>[JSON.stringify([e.type,norm(e.league)]),e.league])).entries()];
   if(!keys.length)league.append(el('p',t('Gib mehreren Wettbewerben denselben Liganamen. Tabellen werden je Spielform berechnet.','Give several competitions the same league name. Standings are separate for each format.')));
   else {
    const choices=el('select'),board=el('div');
    for(const [key,name] of keys){
     const [type]=JSON.parse(key);choices.append(option(name+' · '+localized(type),key));
    }
    const render=()=>{
     const [type,name]=JSON.parse(choices.value), rows=leagueTable(own,name,type);
     board.replaceChildren();
     if(!rows.length)board.append(el('p',t('Noch keine vollständigen Ergebnisse.','No completed results yet.')));
     const list=el('ol');
     for(const r of rows)list.append(el('li',r.rank+'. '+r.name+' · '+r.points+t(' Punkte',' points')+' · '+r.played+t(' gespielt',' played')));
     board.append(list);
    };
    choices.onchange=render;
    league.append(labeled(t('Liga wählen','Choose a league'),choices),
      el('small',t('Erster Platz: 3 Punkte; geteilter erster Platz: 1 Punkt. Nutze in derselben Liga einheitliche Team- und Spielernamen.','First place: 3 points; shared first: 1 point. Use consistent player and team names in each league.')),board);
    render();
   }
   body.append(league);
   const sorted=[...own].sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name));
   if(!sorted.length)body.append(el('p',t('Noch keine privaten Wettbewerbe.','No private competitions yet.')));
   for(const e of sorted){
    const card=el('details');card.append(el('summary',e.name+' · '+e.date),el('p',localized(e.type)+' · '+e.course+' · '+e.holes+t(' Loch',' holes')),resultNode(e));
    card.append(btn(t('Ergebnis bearbeiten','Edit result'),()=>{current=clone(e);hole=0;setStatus('');renderEditor();}));
    card.append(btn(t('Wettbewerb löschen','Delete competition'),async ()=>{
     if(busy||!confirm(t('Diesen privaten Wettbewerb dauerhaft löschen?','Permanently delete this private competition?')))return;
     busy=true; if(await write(read().filter(x=>x.id!==e.id))){setStatus(t('Wettbewerb gelöscht.','Competition deleted.'));renderList();}busy=false;
    }));
    body.append(card);
   }
  }
  function resultNode(e){
   const report=result(e),view=el('section',null,'gf-result');
   view.append(el('h4',t('Wertung','Results')));
   if(report.match){
    const {winner,state,diff,remaining,count}=report;
    const name=i=>e.sides[i]?.name||t('Seite ','Side ')+(i+1);
    const trail=count+' / '+e.holes+t(' Bahnen gewertet',' holes decided');
    let text=state==='won'?name(winner)+' · '+Math.abs(diff)+(remaining?' & '+remaining:t(' auf',' up')):
     state==='draw'?t('Geteilt','Halved'):
     state==='decided'?t('Sieg laut Matchentscheidung: ','Winner by match decision: ')+name(winner):
     state==='playoff'?t('Gleichstand: Stechen oder ein laut Spielbedingungen geteiltes Match erfassen.','Tied: record a playoff winner or a halved match if allowed by the Terms.'):
     diff?name(diff>0?0:1)+' · '+Math.abs(diff)+t(' auf',' up'):t('Gleichstand','All square');
    view.append(el('strong',text),el('p',trail));
   }else{
    if(!report.complete)view.append(el('small',t('Rangliste erst nach vollständigen gültigen Ergebnissen.','Rankings appear after all valid scores are complete.')));
    const scores=el('ul');
    for(const r of report.rows){
     const side=e.sides[r.index], name=side.name||t('Seite ','Side ')+(r.index+1);
     const line=el('li',(r.rank?r.rank+'. ':'')+name+' · '+r.total+t(' Schläge',' strokes')+' · '+r.n+'/'+e.holes);
     if(r.status==='drives')line.append(el('span',t(' · Mindestanzahl Abschläge fehlt',' · Minimum drives not met')));
     if(r.drives.length)line.append(el('small',' · '+r.drives.map((n,i)=>(side.members[i]||String(i+1))+': '+n).join(' / ')));
     scores.append(line);
    }
    view.append(scores);
   }
   return view;
  }
  function renderEditor(){
   const e=current;
   body.replaceChildren(btn(t('‹ Zur Übersicht','‹ Back to overview'),()=>{if(canClose()){renderList();setStatus('');}}));
   const mark=()=>{dirty=true;};
   const textField=(label,value,fn,max=100)=>{
    const f=el('input');f.value=value;f.maxLength=max;f.oninput=()=>{fn(f.value);mark();};
    return [labeled(label,f),f];
   };
   const hold=el('details');hold.open=true;hold.append(el('summary',t('Wettbewerb & Teilnehmer','Competition & participants')));
   const type=typelist(e.type),n=el('select'),holes=el('select');
   holes.append(option('9',9),option('18',18));holes.value=e.holes;
   for(let i=2;i<=8;i++)n.append(option(String(i),i));n.value=e.n;
   const filled=()=>e.sides.some(s=>s.scores.some(row=>row.some(x=>x!==null))||s.members.some(Boolean)||s.name)||e.holeResults.some(Boolean);
   const reconfigure=(next,size,num)=>{
    if(filled()&&!confirm(t('Spielform, Lochzahl oder Teilnehmerzahl ändern? Das leert die Teilnehmerliste und alle Eingaben pro Bahn.','Change format, hole count or participant count? This clears names and all score entries.'))){type.value=e.type;holes.value=e.holes;n.value=e.n;return;}
    Object.assign(e,blank(next,size,next==='match'?2:num));hole=0;mark();renderEditor();
   };
   type.onchange=()=>reconfigure(type.value,e.holes,e.n);
   holes.onchange=()=>reconfigure(e.type,+holes.value,e.n);
   n.onchange=()=>reconfigure(e.type,e.holes,+n.value);
   const date=el('input');date.type='date';date.value=e.date;date.oninput=()=>{e.date=date.value;mark();};
   const [courseLabel,courseField]=textField(t('Golfplatz','Golf course'),e.course,v=>{e.course=v;},220);
   const matches=el('div',null,'gf-matches');
   courseField.type='search';
   const suggest=()=>{
    const raw=e.course.trim();
    const list=opts.searchCourses?.(raw)||[];
    matches.replaceChildren(...list.slice(0,6).map(c=>btn([c.name,c.location,c.country].filter(Boolean).join(' · '),()=>{
     e.course=c.name;courseField.value=c.name;matches.replaceChildren();mark();
    })));
   };
   courseField.addEventListener('input',suggest);courseField.addEventListener('focus',suggest);
   hold.append(textField(t('Name des Wettbewerbs','Competition name'),e.name,v=>{e.name=v;})[0],labeled(t('Spielform','Format'),type),
    courseLabel,matches,labeled(t('Datum','Date'),date),labeled(t('Lochzahl','Number of holes'),holes),
    textField(t('Liganame (optional)','League name (optional)'),e.league,v=>{e.league=v;})[0]);
   if(e.type!=='match')hold.append(labeled(teamType(e.type)?t('Anzahl der Teams','Number of teams'):t('Anzahl der Spieler','Number of players'),n));
   if(e.type==='texas'){
    const min=el('select');for(let i=0;i<=Math.floor(e.holes/4);i++)min.append(option(String(i),i));
    min.value=e.minDrives;min.onchange=()=>{e.minDrives=+min.value;mark();entry();};
    hold.append(labeled(t('Mindestzahl gewählter Abschläge je Spieler (nach euren Spielbedingungen)','Minimum selected tee shots per player (according to your Terms)'),min));
   }
   const participants=el('div',null,'gf-participants');
   for(const [i,s] of e.sides.entries()){
    const group=el('fieldset'),sideTitle=teamType(e.type)?t('Team ','Team '):t('Spieler ','Player ');
    group.append(el('legend',sideTitle+(i+1)));
    group.append(textField(teamType(e.type)?t('Teamname','Team name'):t('Name','Name'),s.name,v=>{s.name=v;update();},100)[0]);
    for(const [j,name] of s.members.entries()){
     const which=t('Spieler ','Player ')+(j+1)+(e.type==='scramble'&&j>=2?t(' (optional)',' (optional)'):'');
     group.append(textField(which,name,v=>{s.members[j]=v;update();},100)[0]);
    }
    participants.append(group);
   }
   const source=el('a',t('Spielregeln bei The R&A','Rules at The R&A'));source.href=sources[e.type];source.target='_blank';source.rel='noopener noreferrer';
   const hints={
    match:t('Pro Bahn gewinnt die niedrigere Bruttozahl. Ein Lochgewinn oder eine Teilung kann bei Schenkung/Regelentscheidung direkt gewählt werden.','Lower gross wins the hole. Use an explicit result for a concession or ruling.'),
    fourball:t('Jeder spielt seinen eigenen Ball; der niedrigere gültige Score zählt fürs Team. X = nicht eingelocht; mindestens ein Partner muss einen gültigen Score haben.','Each partner plays their own ball; the lower valid score counts. X = did not hole out; at least one partner needs a valid score.'),
    scramble:t('Das Team wählt nach jedem Schlag einen Ball und spielt von seiner Position weiter. Trage nur die gemeinsamen Schläge inkl. Strafschlägen ein.','The team selects a ball after each shot and continues from that position. Enter only team strokes including penalties.'),
    texas:t('Vier Spieler pro Team. Wählt je Bahn den verwendeten Abschlag. Andere Sonderregeln bleiben bei eurer Spielleitung.','Four players per team. Choose whose tee shot was used on each hole. Your committee handles other special terms.'),
    tournament:t('Rangfolge nach Bruttosumme inklusive Strafschlägen. Gleiche Ergebnisse teilen den Platz.','Ranked by total gross strokes including penalties. Equal scores share the rank.')
   };
   hold.append(participants,el('p',hints[e.type]),source);
   const holeHost=el('section'),resultHost=el('div');
   const update=()=>resultHost.replaceChildren(resultNode(e));
   const entry=()=>{
    const picker=el('select');for(let i=0;i<e.holes;i++)picker.append(option(String(i+1),i));picker.value=hole;
    picker.onchange=()=>{hole=+picker.value;entry();holeHost.querySelector('select')?.focus();};
    const nav=el('div',null,'gf-nav');
    const prev=btn('‹',()=>{hole--;entry();holeHost.querySelector('select')?.focus();}),next=btn('›',()=>{hole++;entry();holeHost.querySelector('select')?.focus();});
    prev.disabled=hole<=0;next.disabled=hole>=e.holes-1;
    prev.setAttribute('aria-label',t('Vorherige Bahn','Previous hole'));next.setAttribute('aria-label',t('Nächste Bahn','Next hole'));
    nav.append(prev,labeled(t('Bahn','Hole'),picker),next);
    const h=hole;holeHost.replaceChildren(nav);
    const inputs=el('div',null,'gf-inputs');
    if(e.type==='match'){
     const manual=el('select');
     for(const [v,d,eng] of [['','Nach Schlägen','By strokes'],['a','Bahn für Spieler 1','Hole to player 1'],['b','Bahn für Spieler 2','Hole to player 2'],['tie','Geteilt','Halved']])manual.append(option(t(d,eng),v));
     manual.value=e.holeResults[h]||'';manual.onchange=()=>{e.holeResults[h]=manual.value||null;mark();update();};
     holeHost.append(labeled(t('Bahnergebnis','Hole result'),manual));
    }
    for(const [i,s] of e.sides.entries()){
     const group=el('fieldset'), name=s.name.trim()||(teamType(e.type)?t('Team ','Team '):t('Spieler ','Player '))+(i+1);
     group.append(el('legend',name));
     for(const [j,value] of s.scores[h].entries()){
      const input=el('input');input.inputMode=e.type==='fourball'?'text':'numeric';input.maxLength=2;input.value=value??'';
      input.placeholder='–';input.autocomplete='off';
      input.oninput=()=>{
       const raw=input.value.trim().toUpperCase(),v=raw==='X'&&e.type==='fourball'?'X':/^\d{1,2}$/.test(raw)&&+raw>0?+raw:null;
       input.setCustomValidity(!raw||v!==null?'':t('Bitte gib eine gültige Schlagzahl ein.','Enter a valid stroke count.'));
       s.scores[h][j]=v;mark();update();
      };
      group.append(labeled(e.type==='fourball'?(s.members[j]||t('Partner ','Partner ')+(j+1))+t(' · Schläge',' · Strokes'):t('Schläge','Strokes'),input));
     }
     if(e.type==='texas'){
      const tee=el('select');tee.append(option('–',''));
      s.members.forEach((name,j)=>tee.append(option(name||t('Spieler ','Player ')+(j+1),j)));
      tee.value=s.tee[h]??'';tee.onchange=()=>{s.tee[h]=tee.value===''?null:+tee.value;mark();update();};
      group.append(labeled(t('Gewählter Abschlag','Selected tee shot'),tee));
     }
     inputs.append(group);
    }
    holeHost.append(inputs); update();
   };
   const scoreTitle=el('h3',t('Schläge pro Bahn','Hole-by-hole scores'));
   const matchSettings=el('details');matchSettings.hidden=e.type!=='match';
   matchSettings.append(el('summary',t('Matchentscheidung','Match decision')));
   const decision=el('select');
   for(const [v,d,eng] of [['default','Nach Bahnergebnissen','By hole results'],['a','Spieler 1 gewinnt durch Aufgabe oder Stechen','Player 1 wins by concession or playoff'],['b','Spieler 2 gewinnt durch Aufgabe oder Stechen','Player 2 wins by concession or playoff'],['tie','Geteilt nach Spielbedingungen','Halved under the Terms']])decision.append(option(t(d,eng),v));
   decision.value=e.matchEnd;decision.onchange=()=>{e.matchEnd=decision.value;mark();update();};matchSettings.append(labeled(t('Entscheidung','Decision'),decision));
   const save=btn(t('Wettbewerb speichern','Save competition'),async ()=>{
    if(busy)return;
    const bad=[...body.querySelectorAll('input')].find(input=>!input.validity.valid);
    if(bad){bad.reportValidity();return;}
    const e2=clone(e);for(const k of ['name','league','course'])e2[k]=e2[k].trim();
    for(const s of e2.sides){s.name=s.name.trim();s.members=s.members.map(m=>m.trim());}
    if(!eventValid(e2)){
     setStatus(t('Fülle zuerst Name, Golfplatz, Datum und alle notwendigen Teilnehmernamen aus. Namen müssen eindeutig sein.','Enter the competition name, course, date and required participant names. Names must be unique.'));hold.open=true;return;
    }
    busy=true;save.disabled=true;
    if(await write([...read().filter(x=>x.id!==e2.id),e2])){renderList();setStatus(t('Privater Wettbewerb gespeichert.','Private competition saved.'));}
    busy=false;save.disabled=false;
   },'');
   body.append(hold,scoreTitle,holeHost,matchSettings,resultHost,save);
   entry();
  }
  renderList();
  return {canClose};
 }
 return {mount,validate,eventValid,result,leagueTable,blank};
});
