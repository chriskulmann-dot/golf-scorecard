/* Golfbag handicap views. The engine reads snapshots; only the explicit target
   preference writes to a separate localStorage key. */
(()=>{
'use strict';
const W=globalThis.GolfbagWHS;
if(!W)return;
const en=()=>document.documentElement.lang==='en';
const L=(de,gb)=>en()?gb:de;
const safe=esc;
const valid=v=>v!=null&&Number.isFinite(v);
const decimal=v=>valid(v)?new Intl.NumberFormat(en()?'en-GB':'de-DE',{minimumFractionDigits:1,maximumFractionDigits:1}).format(v):'–';
const hc=(v,digits=true)=>!valid(v)?'–':(v<0?'+':'')+(digits?decimal(Math.abs(v)):String(Math.abs(v)));
const difference=v=>!valid(v)?'–':(v>0?'+':v<0?'−':'')+decimal(Math.abs(v));
const day=v=>W.date(v)?new Intl.DateTimeFormat(en()?'en-GB':'de-DE',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(W.date(v)+'T00:00:00Z')):'–';
const title=()=>L('Handicap und Simulator','Handicap and Simulator');
const regionFlag=c=>{const land=countryOf(c);return land?architectFlag(land):'';};
const goalsKey=()=>data.profile?.id?'golfbag-whs-goal:'+encodeURIComponent(data.profile.id):'';
function readGoal(){try{return goalsKey()?W.index(localStorage.getItem(goalsKey())):null;}catch{return null;}}
function official(){
  const own=data.profile?.id,byDate=new Map();
  const add=(row,raw,source)=>{
    if(!own||row.ownerId!==own)return;
    const date=W.date(row.date),hi=W.index(raw);
    if(date&&hi!=null&&date<=hToday())byDate.set(date,{date,hi,source});
  };
  for(const r of data.dgvHistory||[])add(r,r.hcp,'PDF');
  for(const r of data.dgvExchangeHistory||[])add(r,r.handicapIndex,'JSON');
  // A portal-provided current snapshot, when present, takes precedence on its date.
  const r=data.dgvCurrentIndex;
  if(r)add(r,r.handicapIndex,'DGV');
  return [...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
function compute(){
  const o=official(),manual=hHistory().filter(x=>W.date(x.date)).map(x=>({date:x.date,hi:x.hcp}));
  const dated=[...o,...manual].sort((a,b)=>b.date.localeCompare(a.date));
  const lookup=(date,r)=>dated.find(x=>x.date<date||x.date===date&&!x.source)?.hi??null;
  return {...W.build(data.archive,data.profile?.id,lookup,(name)=>geoKey(name).replace(/\b(gmbh|e v)\b/g,'').replace(/\s+/g,' ').trim().replace(/^(golfclub markkleeberg am see|markkleeberger golfclub)$/,'markkleeberg')),official:o,manual};
}
const metric=(name,value,caption='')=>'<div class="wh-metric"><span>'+safe(name)+'</span><strong>'+safe(value)+'</strong>'+(caption?'<small>'+safe(caption)+'</small>':'')+'</div>';
function chart(a,b){
  const points=[...a,...b];
  if(!points.length)return '<p>'+safe(L('Noch keine berechneten oder importierten Werte.','No calculated or imported values yet.'))+'</p>';
  const times=points.map(x=>Date.parse(x.date)),values=points.map(x=>x.hi);
  const left=Math.min(...times),right=Math.max(...times),lo=Math.floor(Math.min(...values))-1,hi=Math.ceil(Math.max(...values))+1;
  const x=p=>44+535*(right===left?.5:(Date.parse(p.date)-left)/(right-left)),y=p=>20+144*(p.hi-lo)/(hi-lo);
  const draw=(series,color,dash)=>'<polyline fill="none" stroke="'+color+'" stroke-width="3" '+(dash?'stroke-dasharray="8 5" ':'')+'points="'+series.map(p=>x(p).toFixed(2)+','+y(p).toFixed(2)).join(' ')+'"/>'+series.map(p=>'<circle cx="'+x(p).toFixed(2)+'" cy="'+y(p).toFixed(2)+'" r="3" fill="'+color+'"><title>'+safe(day(p.date)+': '+hc(p.hi))+'</title></circle>').join('');
  const rows=[...a.map(x=>({...x,type:'DGV'})),...b.map(x=>({...x,type:'Golfbag'}))].sort((x,y)=>y.date.localeCompare(x.date));
  return '<svg class="wh-chart" viewBox="0 0 604 200" role="img" aria-label="'+safe(L('Zeitlicher Verlauf, niedrige Handicap-Werte oben','History over time, with lower handicap values at the top'))+'"><path d="M44 20H579 M44 92H579 M44 164H579" fill="none" stroke="#b9ccd5"/><text x="4" y="24">'+safe(hc(lo,false))+'</text><text x="4" y="168">'+safe(hc(hi,false))+'</text>'+draw(a,'#1f448d',true)+draw(b,'#007d70',false)+'<text x="44" y="188">'+safe(day(new Date(left).toISOString()))+'</text>'+(left!==right?'<text x="579" y="188" text-anchor="end">'+safe(day(new Date(right).toISOString()))+'</text>':'')+'</svg>'+
    '<p><span class="wh-dgv">┅ DGV</span> · <span class="wh-golfbag">━ Golfbag</span></p>'+
    '<details><summary>'+safe(L('Verlauf als Liste','History as a list'))+'</summary><ul class="wh-history">'+rows.map(x=>'<li>'+safe(day(x.date)+' · '+x.type+' · '+hc(x.hi))+'</li>').join('')+'</ul></details>';
}
const reasons=()=>({date:L('Kein gültiges Spieldatum','No valid playing date'),holes:L('Keine eindeutig bewertete 9- oder 18-Loch-Runde','Not a clearly rated 9- or 18-hole round'),rating:L('CR, Slope, Par oder Stroke Index fehlt oder passt nicht zur Lochzahl','CR, Slope, par or stroke index is missing or does not match the hole count'),scores:L('Nicht alle Bahnen dokumentiert; kein passendes gewertetes Import-Ergebnis','Incomplete hole scores; no matching imported adjusted gross'),hi:L('Kein Handicap vom Spieltag für Netto-Doppelbogey oder 9-Loch-Ergänzung','No playing-day handicap for net double bogey or the nine-hole adjustment')});
function originButton(r,label){
  return '<button type="button" class="secondary wh-origin" data-wh-origin="'+safe(r.key)+'">'+safe(label)+'</button>';
}
function last20(state){
  if(!state.window.length)return '<p>'+safe(L('Keine geeigneten persönlichen Runden.','No eligible personal rounds.'))+'</p>';
  return '<p class="muted">'+safe(L('Grün: gewertet. „Fällt als Nächstes raus“ gilt erst beim nächsten geeigneten Ergebnis.','Green: counted. “Drops next” applies when another eligible score is added.'))+'</p>'+
    '<div class="wh-results">'+[...state.window].reverse().map(r=>{
      const used=state.used.includes(r.key),last=state.window.length===20&&state.window[0]===r;
      const tags=[used?L('Gewertet','Counted'):'',last?L('Fällt als Nächstes raus','Drops next'):'',r.pccAssumed?'PCC = 0 ('+L('angenommen','assumed')+')':'PCC '+(r.pcc9??r.pcc),r.importedGBE?L('GBE aus DGV-Import','Imported DGV adjusted gross'):'',r.nine?L('9 Loch · 18-Loch-SD nach DGV-Formel','9 holes · 18-hole SD via DGV formula'):'',r.fromHistory?L('HCPI aus Verlauf','HI from history'):'',r.esr?'ESR '+r.esr:''].filter(Boolean);
      const dataText=L('Brutto','Gross')+' '+(r.gross??'–')+' · '+L('GBE','Adjusted')+' '+r.gbe+' · CR '+decimal(r.tee.cr)+' / Slope '+r.tee.slope+' · SD '+decimal(r.sd)+(r.esr?' → '+decimal(r.sd+r.esr):'');
      return '<article class="wh-round'+(used?' wh-counted':'')+'"><b>'+regionFlag(r.r.c)+safe(r.r.c.name)+'</b><div>'+safe(day(r.date)+' · '+(r.r.c.tee||'–'))+'</div><div>'+safe(dataText)+'</div><small>'+safe(tags.join(' · '))+'</small>'+originButton(r,L('Scorecard öffnen','Open scorecard'))+'</article>';
    }).join('')+'</div>';
}
function teeCatalog(rated,selected){
  const by=new Map();
  function add(c,holes,offset=0,label=''){
    const rating=W.rating(c,holes,offset);if(!rating||!c.name||!c.tee)return;
    const key=geoKey(c.name),variant=JSON.stringify([key,W.teeKey(c.tee),holes,offset,rating.cr,rating.slope,rating.par,rating.pars,rating.si]);
    if(!by.has(variant))by.set(variant,{variant,key,name:preferredGolfName(c.name),tee:c.tee,label,rating});
  }
  if(selected)add(selected,selected.pars?.length===9||W.number(selected.holeCount)===9?9:18);
  for(const c of data.courses){
    add(c,c.pars?.length===9||W.number(c.holeCount)===9?9:18);
    for(const side of ['front','back']){
      const rating=c.nineRatings?.[side];
      if(rating?.cr!=null&&rating?.slope!=null)
        add({...c,cr:rating.cr,slope:rating.slope,pars:rating.pars||c.pars,idx:rating.idx||c.idx},9,side==='back'?9:0,side==='back'?'Back 9':'Front 9');
    }
  }
  for(const e of rated)add(e.r.c,e.n,e.offset,e.n===9&&e.offset?'Back 9':'');
  return [...by.values()].sort((a,b)=>a.name.localeCompare(b.name)||String(a.tee).localeCompare(String(b.tee))||b.rating.holes-a.rating.holes||a.rating.cr-b.rating.cr);
}
const opt=(value,label)=>'<option value="'+safe(value)+'">'+safe(label)+'</option>';
let picked={course:'',tee:'',holes:'18',gross:''}, linked=null;
function simulator(bundle){
  const {state,official:o,manual}=bundle,tees=teeCatalog(bundle.rated,linked?.course);
  const holes=$('whHoles'),courses=$('whCourse'),choices=$('whTee'),gross=$('whGross'),goal=$('whGoal'),out=$('whForecast');
  const lookupCurrentHcp=()=>state.hi??o.at(-1)?.hi??manual.find(x=>x.date<=hToday())?.hi??W.index(data.profile?.hcp);
  const current=linked?.hi??lookupCurrentHcp(),now=hToday();
  if(linked?.pending){
    const c=linked.course,n=c.pars?.length===9||W.number(c.holeCount)===9?9:18;
    const rating=W.rating(c,n);
    const exact=rating&&tees.find(x=>x.key===geoKey(c.name)&&W.teeKey(x.tee)===W.teeKey(c.tee)&&JSON.stringify(x.rating)===JSON.stringify(rating));
    if(exact)picked={course:exact.key,tee:exact.variant,holes:String(n),gross:''};
    linked.pending=false;
  }
  function update(){
    const v=tees.find(c=>c.variant===choices.value),rating=v?.rating,raw=gross.value.trim();
    const target=readGoal();
    picked={holes:holes.value,course:courses.value,tee:choices.value,gross:gross.value};
    const gap=target!=null&&state.hi!=null?Math.max(0,W.round(state.hi-target)):null;
    $('whGoalGap').textContent=target==null?L('Kein Ziel gespeichert.','No target set.'):
      gap==null?L('Abstand noch nicht berechenbar.','Not enough data to calculate a gap.'):
      gap===0?L('Du hast dein Ziel erreicht.','You have reached your target.'):L('Abstand zum Ziel: ','Gap to target: ')+decimal(gap);
    if(!rating){out.textContent=L('Keine passenden Abschläge mit vollständigem Rating. Für 9 Loch wird ein separates 9-Loch-Rating benötigt.','No tees with a complete rating for this choice. Nine holes require a separate nine-hole rating.');return;}
    if(current==null){out.textContent=L('Für die Simulation fehlt ein Handicap als Ausgangswert. Eine geeignete archivierte Runde oder ein datierter Handicap-Eintrag hilft.','The simulator needs a starting handicap. Add an eligible archived round or a dated handicap entry.');return;}
    const result=W.simulate(state,rating,W.number(raw),current,now);
    const bound=W.threshold(state,rating,current,now,hi=>state.hi!=null&&hi<state.hi);
    const targetScore=target==null?null:W.threshold(state,rating,current,now,hi=>hi<=target);
    const ch=W.courseHandicap(current,rating),limit=W.sum(W.ceilings(rating,ch));
    const oldest=state.window.length===20?state.window[0]:null;
    let future=null;
    if(target!=null&&result){
      let model=state;
      for(let k=0;k<3;k++){
        const r=W.simulate(model,rating,W.number(raw),model.hi??current,now,true);
        if(!r){model=null;break;}model=r;
      }
      future=model?.hi??null;
    }
    out.innerHTML='<div class="wh-metrics">'+metric('Course Handicap',hc(ch,false))+metric('Score Differential',decimal(result?.sd))+
      metric(L('Neues Golfbag-Handicap','New Golfbag handicap'),hc(result?.hi))+metric(L('Veränderung','Change'),difference(result&&state.hi!=null?W.round(result.hi-state.hi):null))+'</div>'+
      (linked?.hi!=null?'<p>'+safe(L('HCPI aus der Rundenauswahl: ','Handicap index from round setup: ')+hc(linked.hi))+'</p>':'')+
      (state.hi==null?'<p>'+safe(L('Ausgangswert für Course Handicap aus dem vorhandenen Profil oder Verlauf; noch kein Golfbag-Vergleichswert.','Course Handicap uses the available profile or history value; no Golfbag baseline yet.'))+'</p>':'')+
      (raw&&!result?'<p>'+safe(L('GBE muss eine ganze Zahl sein. Möglich: ','Adjusted gross must be an integer. Range: ')+rating.holes+'–'+limit)+'</p>':'')+
      '<p><b>'+safe(L('Höchstes GBE für eine Verbesserung: ','Highest adjusted gross that improves your index: '))+'</b>'+safe(bound??L('in diesem Szenario nicht verfügbar','not available in this scenario'))+'</p>'+
      '<p>'+safe(oldest?L('Fällt raus: ','Drops out: ')+day(oldest.date)+' · '+oldest.r.c.name+' · SD '+decimal(oldest.sd)+' ('+(state.used.includes(oldest.key)?L('bisher gewertet','currently counted'):L('bisher nicht gewertet','not currently counted'))+')':L('Es fällt noch kein Ergebnis heraus.','No score drops out yet.'))+'</p>'+
      (target==null?'':'<p>'+safe(L('Ziel in einer Runde: ','Target in one round: ')+(targetScore!=null?'GBE ≤ '+targetScore:L('mit diesem Abschlag nicht erreichbar','not reachable on this tee'))+(future==null?'':' · '+L('Beispiel: 3 Runden mit deinem eingetragenen GBE → ','Example: 3 rounds at your entered adjusted gross → ')+hc(future)))+'</p>')+
      '<p class="muted">'+safe(L('Was-wäre-wenn, keine Prognose. PCC = 0 angenommen.','What-if only, not a forecast. PCC assumed to be 0.')+(rating.holes===9?L(' 9-Loch-Ergänzung nach DGV-Formel.',' Nine-hole adjustment uses the DGV formula.') : ''))+'</p>';
  }
  function refreshTees(){
    const options=tees.filter(t=>t.key===courses.value&&t.rating.holes===+holes.value);
    choices.innerHTML=options.map(x=>opt(x.variant,[x.tee,x.label,'CR '+decimal(x.rating.cr),'Slope '+x.rating.slope,'Par '+x.rating.par].filter(Boolean).join(' · '))).join('');
    if(options.some(x=>x.variant===picked.tee))choices.value=picked.tee;
    update();
  }
  function refreshCourses(){
    const matching=tees.filter(x=>x.rating.holes===+holes.value),names=new Map(matching.map(x=>[x.key,x.name]));
    courses.innerHTML=[...names].map(x=>opt(x[0],x[1])).join('');
    if(names.has(picked.course))courses.value=picked.course;
    refreshTees();
  }
  holes.value=picked.holes;gross.value=picked.gross;
  const userGoal=readGoal();goal.value=userGoal==null?'':hc(userGoal);
  holes.onchange=refreshCourses;courses.onchange=refreshTees;choices.onchange=update;gross.oninput=update;
  $('whGoalSave').onclick=()=>{
    const k=goalsKey(),v=W.index(goal.value);
    if(!k){$('whGoalFeedback').textContent=L('Richte zuerst dein Profil ein.','Set up your profile first.');return;}
    if(goal.value.trim()&&v==null){$('whGoalFeedback').textContent=L('Gib ein Handicap bis 54,0 ein; ein Plus-Handicap z. B. als +2,0.','Enter a handicap up to 54.0; use e.g. +2.0 for a plus handicap.');return;}
    try{
      if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,String(v));
      $('whGoalFeedback').textContent=v==null?L('Ziel entfernt.','Target removed.'):L('Ziel gespeichert.','Target saved.');
      update();
    }catch{$('whGoalFeedback').textContent=L('Ziel konnte nicht gespeichert werden.','Could not save the target.');}
  };
  refreshCourses();
}
function notes(){
  return '<details class="wh-section"><summary>'+safe(L('Regeln, Annahmen und Grenzen','Rules, assumptions and limits'))+'</summary><ul>'+
    [L('Golfbag wertet auch geeignete private Runden aus; keine Anmeldung beim DGV, keine Verbandsprüfung. Die heutige Methode gilt auch rückwirkend, nicht die damaligen Regeln. Der letzte importierte DGV-Wert kann der Index beim Spiel sein und ist kein Live-Abruf.','Golfbag includes eligible private rounds; it does not post scores or verify official eligibility. Current calculations are applied retrospectively, not the historical rules. The last imported DGV value can be the playing-day index, not a live lookup.'),
     L('Historische Ratings kommen aus der gespeicherten Scorecard. Ein X wird nur als begonnenes, gestrichenes Loch gewertet. Unbekannte oder nicht gespielte Löcher werden nicht aufgefüllt; 10–17 Loch werden ohne offizielle Ergänzungsdaten nicht hochgerechnet.','Historical ratings come from saved scorecards. X is treated as a started, picked-up hole. Missing or unplayed holes are not filled in; 10–17 holes are not extended without official expected-score data.'),
     L('Bei 9 Loch: DGV-Ergänzungswert (1,04 × damaliger HCPI + 2,4) / 2. Kein Halbieren eines 18-Loch-Ratings. Rundungsabweichungen zum Verbandsserver sind möglich.','For nine holes: DGV expected differential (1.04 × playing-day HI + 2.4) / 2. Eighteen-hole ratings are not halved. Official server rounding may differ.'),
     L('Fehlender PCC = 0, ausdrücklich markiert. Nachgewiesene amtliche GBE können bei unveränderten, unvollständigen DGV-Karten übernommen werden. Importierte Score Differentials werden nicht als bereits korrigierte Eingabe übernommen.','Missing PCC is explicitly marked as 0. Verified adjusted gross can be used for unchanged incomplete DGV scorecards. Imported score differentials are not reused as pre-adjusted inputs.'),
     L('Kappung bis 54,0, DGV-Starttabelle und WHS-Caps ab 20 gewerteten Datensätzen, sofern der eigene 365-Tage-Verlauf vorhanden ist. DGV-Serverfilter für SD über 56, die 26,5-Bremse und Entscheidungen der Handicap-Ausschüsse werden im persönlichen Wert nicht nachgebildet.','Maximum 54.0, DGV initial table and WHS caps once 20 eligible records are available, where supported by the local 365-day history. The personal model does not reproduce the DGV server filter above SD 56, the 26.5 brake, or committee rulings.'),
     L('Außergewöhnliche Ergebnisse verwenden den bekannten Index am Spieltag. Bei Gleichstand zählt im Fenster das jüngere Ergebnis zuerst. Bei mehreren Runden ohne Uhrzeit gelten DGV-Rundennummer und Archiv-Reihenfolge. Das Ziel wird separat lokal gespeichert, nicht im Backup.','Exceptional scores use the known index at the time of play. Ties favour the most recent result. Same-day rounds without a time use DGV round number and archive order. Your target is saved separately on this device, not in the backup.')].map(x=>'<li>'+safe(x)+'</li>').join('')+
    '</ul><p><a href="https://www.randa.org/roh/the-rules-of-handicapping/rule-5" target="_blank" rel="noopener noreferrer">R&amp;A · Rule 5</a> · <a href="https://www.golf.de/fileadmin/user_upload/Handicap-Regeln_auf_einen_Blick.pdf" target="_blank" rel="noopener noreferrer">DGV · '+safe(L('Regeln und 9-Loch-Formel','Rules and nine-hole formula'))+'</a></p></details>';
}
let openLegacy;
function showHandicap(){
  const detail=$('statsDetailContent'),bundle=compute(),{state,official:o,rejected,duplicates}=bundle;
  const last=o.at(-1),manual=bundle.manual.find(x=>x.date<=hToday());
  const compare=last&&state.hi!=null?W.round(state.hi-last.hi):null;
  detail.dataset.stat='whs';
  detail.innerHTML='<div id="whsPanel" translate="no"><button type="button" id="whBack" class="secondary stat-back">'+safe(L('‹ Zurück zur Statistik','‹ Back to statistics'))+'</button><div class="stats-hero"><h2>📈 '+safe(title())+'</h2><p>'+safe(L('Zwei getrennte Werte. Golfbag ändert weder den offiziellen Index noch deine Spielvorgabe.','Two independent values. Golfbag does not change your official index or playing handicap.'))+'</p></div>'+
    '<section class="wh-section"><div class="wh-metrics">'+metric(L('Offizieller DGV-Handicap-Index','Official DGV handicap index'),hc(last?.hi),last?L('Importierter Stand vom ','Imported snapshot from ')+day(last.date):manual?L('Kein DGV-Import. Manuell: ','No DGV import. Manual entry: ')+hc(manual.hi):L('Kein DGV-Import','No DGV import'))+
      metric(L('Golfbag-Handicap','Golfbag handicap'),hc(state.hi),L('Inoffiziell','Unofficial'))+metric(L('Golfbag minus DGV','Golfbag minus DGV'),difference(compare))+metric(L('Geeignete Runden','Eligible rounds'),String(state.count),state.count?L('Davon im aktuellen Fenster: ','In the current window: ')+state.window.length:'')+'</div>'+
      (state.cap||state.low!=null?'<p>'+safe('Low Handicap Index: '+hc(state.low)+(state.cap?' · '+(state.cap==='hard'?'Hard Cap':'Soft Cap'):''))+'</p>':'')+
      '<h3>'+safe(L('Handicap-Verlauf','Handicap history'))+'</h3>'+chart(o,state.history)+(openLegacy?'<button id="whLegacy" type="button" class="secondary">'+safe(L('Manuelle Handicap-Einträge und Importverlauf','Manual handicap entries and import history'))+'</button>':'')+'</section>'+
    '<section class="wh-section"><h3>'+safe(L('Die letzten 20 Ergebnisse','The last 20 results'))+'</h3>'+last20(state)+'</section>'+
    '<details class="wh-section"><summary>'+safe(L('Nicht berücksichtigt','Not included')+' · '+(rejected.length+duplicates.length))+'</summary>'+
      (rejected.length+duplicates.length?[...rejected,...duplicates].map(r=>'<p>'+safe(day(r.date)+' · '+r.r.c.name+' · '+(duplicates.includes(r)?L('Doppelte Runde','Duplicate round'):reasons()[r.result.reason]))+' '+originButton(r,L('Scorecard öffnen','Open scorecard'))+'</p>').join(''):'<p>'+safe(L('Keine ausgeschlossenen eigenen Runden.','No excluded personal rounds.'))+'</p>')+'</details>'+
    '<section class="wh-section" id="whSim"><h3>'+safe(L('Was muss ich heute spielen, um mein Handicap zu verbessern?','What do I need to score today to improve my handicap?'))+'</h3>'+
      '<div class="wh-fields"><label>'+safe(L('Anzahl Löcher','Number of holes'))+'<select id="whHoles"><option value="18">18</option><option value="9">9</option></select></label>'+
      '<label>'+safe(L('Golfplatz','Course'))+'<select id="whCourse"></select></label><label>'+safe(L('Abschlag','Tee'))+'<select id="whTee"></select></label>'+
      '<label>'+safe(L('Erwartetes gewertetes Brutto (GBE)','Expected adjusted gross score'))+'<input type="number" min="9" max="300" step="1" id="whGross" inputmode="numeric"></label></div>'+
      '<details class="wh-goal"><summary>'+safe(L('Mein Handicap-Ziel','My handicap target'))+'</summary><label>'+safe(L('Zielwert (optional)','Target index (optional)'))+
      '<input id="whGoal" type="text" maxlength="8" inputmode="decimal" placeholder="20 / 15 / 10"></label><button id="whGoalSave" type="button" class="secondary">'+safe(L('Ziel speichern','Save target'))+'</button>'+
      '<p id="whGoalFeedback" role="status"></p><p id="whGoalGap"></p></details><div id="whForecast" aria-live="polite"></div></section>'+notes()+'</div>';
  if($('statsDetailPage').hidden)show('statsDetailPage');
  if(linked?.back)$('whBack').textContent=L('‹ Zurück zur Rundenauswahl','‹ Back to round setup');
  $('whBack').onclick=()=>{const back=linked?.back;linked=null;if(back){back();return;}show('stats');$('handicapHistoryTile')?.focus();};
  if($('whLegacy'))$('whLegacy').onclick=()=>openLegacy();
  const origins=new Map([...state.window,...rejected,...duplicates].map(x=>[x.key,x]));
  for(const b of detail.querySelectorAll('[data-wh-origin]'))b.onclick=()=>{
    const x=origins.get(b.dataset.whOrigin),parent=data.archive[x?.i],r=x?.slot?parent?.guests?.[x.slot-1]:parent;
    if(!x||r!==x.r){showHandicap();return;}
    archiveReturn={stat:'whs'};viewRound(x.i,r);
  };
  simulator(bundle);
}
const wasRender=renderLifeMenu;
renderLifeMenu=function(){
  wasRender();
  const tile=$('handicapHistoryTile');if(!tile)return;
  openLegacy=tile.onclick;
  tile.dataset.stat='whs';
  tile.setAttribute('aria-controls','statsDetailContent');
  const label=tile.querySelector('.stat-bottom');
  if(label?.firstChild)label.firstChild.nodeValue='Handicap';
  const last=official().at(-1);
  const value=tile.querySelector('strong');if(value)value.textContent=last?hc(last.hi):'–';
  tile.onclick=()=>{linked=null;showHandicap();};
};
globalThis.openGolfbagHandicapSimulator=(course,hi,back)=>{
  linked={course,hi:W.index(hi),back,pending:true};
  showHandicap();
  $('whSim')?.scrollIntoView({block:'start'});
  $('whGross')?.focus({preventScroll:true});
};
})();
