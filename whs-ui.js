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
const playedLabel=()=>L('Gespieltes HCP (Score Differential)','Played HCP (Score Differential)');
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
function indexSources(){
  const o=official(),manual=hHistory().filter(x=>W.date(x.date)).map(x=>({date:x.date,hi:x.hcp}));
  const dated=[...o,...manual].sort((a,b)=>b.date.localeCompare(a.date));
  const lookup=date=>dated.find(x=>x.date<date||x.date===date&&!x.source)?.hi??null;
  return {o,manual,lookup};
}
globalThis.golfbagScorecardWHS=r=>{
  const own=r?.ownerId&&r.ownerId===data.profile?.id;
  const date=W.date(r?.date);
  const prior=own&&date&&W.index(r.hcp)==null&&W.index(r.dgvRound?.handicapIndex)==null?indexSources().lookup(date):null;
  return W.scorecard(r,prior);
};
function compute(){
  const {o,manual,lookup}=indexSources();
  return {...W.build(data.archive,data.profile?.id,lookup,(name)=>geoKey(name).replace(/\b(gmbh|e v)\b/g,'').replace(/\s+/g,' ').trim().replace(/^(golfclub markkleeberg am see|markkleeberger golfclub)$/,'markkleeberg')),official:o,manual};
}
globalThis.golfbagWHSData=compute;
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
      const tags=[used?L('Gewertet','Counted'):'',last?L('Fällt als Nächstes raus','Drops next'):'',r.pccAssumed?'PCC = 0 ('+L('angenommen','assumed')+')':'PCC '+(r.pcc9??r.pcc),r.importedGBE?L('GBE aus DGV-Import','Imported DGV adjusted gross'):'',r.historicalDgvSD?L('Historischer SD aus DGV-Import','Historical SD from DGV import'):r.nine?L('9 Loch · 18-Loch-SD nach DGV-Formel','9 holes · 18-hole SD via DGV formula'):'',r.fromHistory?L('HCPI aus Verlauf','HI from history'):'',r.esr?'ESR '+r.esr:''].filter(Boolean);
      const dataText=L('Brutto','Gross')+' '+(r.gross??'–')+' · '+L('GBE','Adjusted')+' '+r.gbe+' · CR '+decimal(r.tee.cr)+' / Slope '+r.tee.slope+' · '+playedLabel()+' '+decimal(r.sd)+(r.esr?' → '+decimal(r.sd+r.esr):'');
      return '<article class="wh-round'+(used?' wh-counted':'')+'"><b>'+regionFlag(r.r.c)+safe(r.r.c.name)+'</b><div>'+safe(day(r.date)+' · '+(r.r.c.tee||'–'))+'</div><div>'+safe(dataText)+'</div><small>'+safe(tags.join(' · '))+'</small>'+originButton(r,L('Scorecard öffnen','Open scorecard'))+'</article>';
    }).join('')+'</div>';
}
const categoryNames=()=>({
  all:L('Alle Runden','All rounds'),
  qualifying:L('Vorgabewirksame Runden (inkl. RPR)','Handicap-qualifying rounds (incl. RPR)'),
  nonqualifying:L('Nicht vorgabewirksame Runden','Non-handicap-qualifying rounds'),
  best:L('Bester Score Differential','Best Score Differential')
});
const categoryKeys=['all','qualifying','nonqualifying','best'];
let categoryView=null,bestFilter='all',allSort='date';
function categorySection(){
  return '<section class="wh-section" aria-labelledby="whCategoriesTitle"><h3 id="whCategoriesTitle">'+safe(L('Handicap-Analyse','Handicap analysis'))+'</h3>'+
    '<div class="wh-category-grid" id="whCategoryTiles"></div>'+
    '<p class="muted">'+safe(L('„Nicht vorgabewirksam“ enthält für diese Auswertung auch Runden ohne Kennzeichnung. RPR zählen zu den vorgabewirksamen Runden. Für das Handicap zählen nur geeignete Ergebnisse.', 'For this analysis, “Non-handicap-qualifying” also includes unclassified rounds. Qualifying rounds, including registered private rounds, stay separate. Only eligible results enter the handicap calculation.'))+'</p>'+
    '<button type="button" class="stat-tile wh-form-tile" id="whFormTile" aria-expanded="false" aria-controls="whCategoryDetail">'+
    '<span aria-hidden="true">📈</span><span>'+safe(formTitle())+'</span></button>'+
    '<div id="whCategoryDetail" hidden></div></section>';
}
function categoryRound(x,windowRows,chosen,rank=null){
  const r=x.result,played=windowRows.get(x.key),used=chosen.has(x.key),labels=[];
  if(used)labels.push(L('Für dieses Handicap gewertet','Counted for this handicap'));
  else if(r.reason)labels.push((reasons()[r.reason]||r.reason));
  else if(!played)labels.push(L('Außerhalb der letzten 20 gültigen Ergebnisse','Outside the latest 20 eligible results'));
  if(x.roundCategory==='unknown')labels.push(L('Ohne Kennzeichnung · in dieser Auswertung nicht vorgabewirksam','Unclassified · treated as non-qualifying in this analysis'));
  if(r.netPoints==null)labels.push(L('Nettopunkte nicht verfügbar','Net points unavailable'));
  else if(r.netImported)labels.push(L('Nettopunkte aus DGV-Import','Net points from DGV import'));
  if(r.importedGBE)labels.push(L('GBE aus DGV-Import','Adjusted gross from DGV import'));
  if(r.historicalDgvSD)labels.push(L('Historischer SD aus DGV-Import','Historical SD from DGV import'));
  if(r.sd!=null&&r.pccAssumed&&!r.reason)labels.push(L('PCC 0 angenommen','PCC 0 assumed'));
  if(played?.esr)labels.push('ESR '+played.esr);
  const values=[
    [L('Nettopunkte','Net points'),r.netPoints??'–'],
    [L('GBE','Adjusted gross'),r.gbe??'–'],
    [playedLabel(),r.reason?'–':decimal(r.sd)+(played?.esr?' → '+decimal(r.sd+played.esr):'')]
  ];
  const rankLabel=rank==null?'':'<span class="wh-rank">'+safe(L('Rang ','Rank ')+rank)+'</span> ';
  return '<article class="wh-round wh-category-round'+(used?' wh-counted':'')+'"><b>'+rankLabel+regionFlag(x.r.c)+safe(x.r.c.name||'Golf')+'</b>'+
    '<div>'+safe(day(x.date)+(x.r.c.tee?' · '+x.r.c.tee:''))+'</div>'+
    '<dl>'+values.map(([k,v])=>'<div><dt>'+safe(k)+'</dt><dd>'+safe(v)+'</dd></div>').join('')+'</dl>'+
    '<small>'+safe(labels.join(' · '))+'</small>'+originButton(x,L('Scorecard öffnen','Open scorecard'))+'</article>';
}
function rankedRound(row){
  const {entry:x,rank}=row,{r:crow,result:r}=x,c=crow.c;
  const notes=[
    r.historicalDgvSD?L('Historischer Wert aus DGV-Import','Historical score from DGV import'):
      r.nine?L('9 Loch · Ergänzung nach DGV-Formel','9 holes · extended using DGV formula'):'',
    r.pccAssumed?L('PCC 0 angenommen','PCC 0 assumed'):''
  ].filter(Boolean);
  const values=[[L('Nettopunkte','Net points'),r.netPoints??'–'],[L('GBE','Adjusted gross'),r.gbe??'–'],[playedLabel(),decimal(r.sd)]];
  return '<article class="wh-round wh-category-round wh-ranked-round"><b><span class="wh-rank">'+safe(L('Rang ','Rank ')+rank)+'</span> '+
    (regionFlag(c)||'<span aria-hidden="true">🌐</span> ')+safe(c.name||'Golf')+'</b>'+
    '<div>'+safe(day(x.date)+' · '+L('Abschlag: ','Tee: ')+(c.tee||'–'))+'</div>'+
    '<dl>'+values.map(([k,v])=>'<div><dt>'+safe(k)+'</dt><dd>'+safe(v)+'</dd></div>').join('')+'</dl>'+
    (notes.length?'<small>'+safe(notes.join(' · '))+'</small>':'')+originButton(x,L('Scorecard öffnen','Open scorecard'))+'</article>';
}
function renderCategories(bundle,onOrigin){
  const groups=W.handicapCategories(bundle),ranked=W.rankedDifferentials(bundle);
  const names=categoryNames(),tiles=$('whCategoryTiles'),panel=$('whCategoryDetail');
  tiles.innerHTML=categoryKeys.map((key,i)=>{
    const best=key==='best',group=groups[key];
    const count=best?ranked.length:group.rounds.length;
    const value=best?decimal(ranked[0]?.entry.result.sd):hc(group.state.hi);
    return '<button type="button" class="stat-tile wh-category-tile" data-wh-category="'+key+'" aria-expanded="false" aria-controls="whCategoryDetail">'+
      '<span class="stat-top"><span aria-hidden="true">'+['📋','🏅','⛳','🏆'][i]+'</span><strong>'+safe(value)+'</strong></span>'+
      '<span class="stat-bottom">'+safe(names[key]).replace(/vorgabewirksame/gi,w=>w.slice(0,7)+'&shy;'+w.slice(7))+'</span>'+
      '<small>'+safe(count+' '+(count===1?L('Runde','round'):L('Runden','rounds')))+'</small>'+
      '<small>'+safe(best?L('Alle geeigneten Runden','All eligible rounds'):L('Inoffizielles Golfbag-Handicap','Unofficial Golfbag handicap'))+'</small></button>';
  }).join('');
  const formTile=$('whFormTile');
  const open=(announce=false)=>{
    formTile.setAttribute('aria-expanded',String(categoryView==='form'));
    for(const b of tiles.children)b.setAttribute('aria-expanded',String(b.dataset.whCategory===categoryView));
    panel.hidden=!categoryView;
    if(!categoryView){panel.replaceChildren();return;}
    if(categoryView==='form'){
      renderForm(panel,groups,onOrigin);
      if(announce)panel.querySelector('h4').focus({preventScroll:true});
      return;
    }
    const head='<h4 tabindex="-1">'+safe(names[categoryView])+'</h4>';
    if(categoryView==='best'){
      panel.innerHTML=head+'<p class="muted">'+safe(L(
        'Deine geeigneten Runden aus dem gesamten Archiv. Sortiert nach dem ursprünglich gespielten Score Differential, vor späteren Handicap-Anpassungen. Niedriger ist besser.',
        'Your eligible rounds from the entire archive, ordered by the original Score Differential before later handicap adjustments. Lower is better.'
      ))+'</p>';
      const filters={all:L('Alle','All'),qualifying:L('Vorgabewirksam','Qualifying'),nonqualifying:L('Nicht vorgabewirksam','Non-qualifying')};
      panel.innerHTML+='<div id="whBestFilter" class="wh-best-filter" role="group" aria-label="'+safe(L('Bestenliste nach Rundenart filtern','Filter leaderboard by round type'))+'">'+
        Object.entries(filters).map(([key,label])=>'<button type="button" class="secondary" data-wh-filter="'+key+
          '" aria-pressed="false" aria-controls="whBestList">'+safe(label).replace(/vorgabewirksam/gi,w=>w.slice(0,7)+'&shy;'+w.slice(7))+'</button>').join('')+
        '</div><p class="muted" id="whBestFilterSummary" role="status"></p><div class="wh-results" id="whBestList"></div>';
      const paint=()=>{
        for(const b of panel.querySelectorAll('[data-wh-filter]'))b.setAttribute('aria-pressed',String(b.dataset.whFilter===bestFilter));
        const rows=bestFilter==='all'?ranked:W.rankedDifferentials(groups[bestFilter]);
        $('whBestFilterSummary').textContent=rows.length
          ? rows.length+' '+(rows.length===1?L('Runde','round'):L('Runden','rounds'))+' · '+
            L('Bester Wert: ','Best: ')+decimal(rows[0].entry.result.sd)+(bestFilter==='qualifying'?L(' · inkl. RPR',' · incl. RPR'):'')
          : L('Keine gültigen Ergebnisse für diesen Filter.','No eligible results for this filter.');
        const list=$('whBestList');
        list.innerHTML=rows.map(rankedRound).join('');
        for(const b of list.querySelectorAll('[data-wh-origin]'))b.onclick=onOrigin;
      };
      for(const b of panel.querySelectorAll('[data-wh-filter]'))b.onclick=()=>{bestFilter=b.dataset.whFilter;paint();};
      paint();
    }else{
      const all=categoryView==='all';
      const {rounds,state}=groups[categoryView],chosen=new Set(state.used),windowRows=new Map(state.window.map(r=>[r.key,r]));
      panel.innerHTML=head+'<p class="muted">'+
        safe(L('Gültige Ergebnisse: ','Eligible results: ')+state.count+' · '+L('Davon im aktuellen Fenster: ','In the current window: ')+state.window.length+' · '+L('Grün: für dieses Handicap gewertet.','Green: counted for this handicap.'))+'</p>'+
        (all?'<div id="whAllSort" class="wh-best-filter wh-all-sort" role="group" aria-label="'+safe(L('Alle Runden sortieren','Sort all rounds'))+'">'+
          '<button type="button" class="secondary" data-wh-sort="date" aria-controls="whCategoryRounds">'+safe(L('Nach Datum','By date'))+'</button>'+
          '<button type="button" class="secondary" data-wh-sort="best" aria-controls="whCategoryRounds">'+safe(L('Beste Ergebnisse','Best results'))+'</button></div>'+
          '<p class="muted" id="whAllSortHint" role="status"></p>':'')+
        '<div class="wh-results" id="whCategoryRounds"></div>';
      const paint=()=>{
        const best=all&&allSort==='best';
        let rows=[...rounds].reverse().map(entry=>({entry,rank:null}));
        if(best){
          const keys=new Set(ranked.map(x=>x.entry.key));
          rows=[...ranked,...rows.filter(x=>!keys.has(x.entry.key))];
        }
        const list=$('whCategoryRounds');
        list.innerHTML=rows.length?rows.map(({entry,rank})=>categoryRound(entry,windowRows,chosen,rank)).join(''):
          '<p>'+safe(L('Keine Runden in dieser Kategorie.','No rounds in this category.'))+'</p>';
        for(const b of list.querySelectorAll('[data-wh-origin]'))b.onclick=onOrigin;
        if(!all)return;
        for(const b of panel.querySelectorAll('[data-wh-sort]'))b.setAttribute('aria-pressed',String(b.dataset.whSort===allSort));
        $('whAllSortHint').textContent=best?L(
          'Niedrigster ursprünglicher Score Differential zuerst. Runden ohne gültigen Wert stehen am Ende.',
          'Lowest original Score Differential first. Rounds without a valid result appear last.'
        ):L('Neueste Runden zuerst.','Most recent rounds first.');
      };
      for(const b of panel.querySelectorAll('[data-wh-sort]'))b.onclick=()=>{allSort=b.dataset.whSort;paint();};
      paint();
    }
    for(const b of panel.querySelectorAll('[data-wh-origin]'))b.onclick=onOrigin;
    if(announce)panel.querySelector('h4').focus({preventScroll:true});
  };
  for(const b of tiles.children)b.onclick=()=>{categoryView=categoryView===b.dataset.whCategory?null:b.dataset.whCategory;open(true);};
  formTile.onclick=()=>{categoryView=categoryView==='form'?null:'form';open(true);};
  open();
}
const formTitle=()=>L('Meine Spielform','My playing form');
let formFilter='all',formSelected=null;
function formChart({rows,rolling}){
  // Uniform spacing by round (not by calendar day), keeping each point tappable.
  const width=Math.max(244,56+rows.length*44),height=178,left=24,top=27,bottom=151;
  let lo=Infinity,hi=-Infinity;
  for(const row of rows){lo=Math.min(lo,row.result.sd);hi=Math.max(hi,row.result.sd);}
  lo=Math.floor(lo)-1;hi=Math.ceil(hi)+1;
  const x=i=>rows.length===1?width/2:left+i*(width-left-33)/(rows.length-1);
  const y=v=>top+(v-lo)/(hi-lo)*(bottom-top);
  const points=values=>values.map((v,i)=>v==null?'':x(i)+','+y(v)).filter(Boolean).join(' ');
  const series=(v,c,d)=>'<polyline fill="none" stroke="'+c+'" stroke-width="2" '+(d?'stroke-dasharray="6 4" ':'')+'points="'+points(v)+'"/>';
  const grid=[lo,(lo+hi)/2,hi].map(v=>'<path d="M'+left+' '+y(v)+'H'+(width-20)+'" stroke="#c4d7dd"/>').join('');
  const numberStyle=(i,v)=>'left:'+x(i)+'px;top:'+y(v)+'px';
  const axis='<svg class="wh-form-axis" viewBox="0 0 45 '+height+'" aria-hidden="true">'+
    [lo,(lo+hi)/2,hi].map(v=>'<text x="40" y="'+(y(v)+4)+'" text-anchor="end">'+safe(decimal(v))+'</text>').join('')+'</svg>';
  return '<div class="wh-form-plot">'+axis+'<div class="wh-form-scroll" id="whFormScroll"><div class="wh-form-chart" style="width:'+width+'px;height:'+height+'px">'+
    '<svg viewBox="0 0 '+width+' '+height+'" aria-hidden="true">'+grid+series(rows.map(r=>r.result.sd),'#007d70',false)+series(rolling,'#784a9a',true)+
    rolling.map((v,i)=>v==null?'':'<circle cx="'+x(i)+'" cy="'+y(v)+'" r="2.5" fill="#784a9a"/>').join('')+'</svg>'+
    rows.map((r,i)=>'<button type="button" data-wh-form-point="'+i+'" aria-pressed="false" aria-controls="whFormPointDetail" style="'+numberStyle(i,r.result.sd)+'" aria-label="'+
      safe(day(r.date)+' · '+(r.r.c.name||'Golf')+' · '+decimal(r.result.sd))+'"><span aria-hidden="true"></span></button>').join('')+'</div></div></div>'+
    '<div class="wh-form-dates"><span>'+safe(day(rows[0].date))+'</span><span>'+safe(day(rows.at(-1).date))+'</span></div>';
}
function renderForm(panel,groups,onOrigin){
  const names=categoryNames(),filters=['all','qualifying','nonqualifying'];
  panel.innerHTML='<h4 tabindex="-1">📈 '+safe(formTitle())+'</h4><p class="muted">'+safe(L(
    'So hast du tatsächlich gespielt: ursprüngliche Score Differentials vor späteren ESR-Anpassungen. Niedriger ist besser. Die Spielform ändert dein Handicap nicht.',
    'How you played: original Score Differentials before later ESR adjustments. Lower is better. Playing form does not change your handicap.'))+'</p>'+
    '<div class="wh-best-filter" role="group" aria-label="'+safe(L('Spielform nach Rundenart filtern','Filter playing form by round type'))+'">'+
    filters.map(k=>'<button type="button" class="secondary" data-wh-form-filter="'+k+'" aria-controls="whFormBody">'+safe(names[k]).replace(/vorgabewirksame/gi,w=>w.slice(0,7)+'&shy;'+w.slice(7))+'</button>').join('')+
    '</div><div id="whFormBody"></div>';
  const paint=()=>{
    for(const b of panel.querySelectorAll('[data-wh-form-filter]'))b.setAttribute('aria-pressed',String(b.dataset.whFormFilter===formFilter));
    const body=$('whFormBody'),form=GolfbagForm.analyze(groups[formFilter]),{rows,windows,best,known,below}=form;
    if(!rows.length){body.innerHTML='<p role="status">'+safe(L('Keine gültigen Ergebnisse für diesen Filter.','No eligible results for this filter.'))+'</p>';return;}
    const summary=(known?new Intl.NumberFormat(en()?'en-GB':'de-DE',{style:'percent',maximumFractionDigits:1}).format(below/known):'–');
    body.innerHTML='<div class="wh-metrics wh-form-metrics">'+metric(L('Persönlicher Bestwert','Personal best'),decimal(best.result.sd),best.r.c.name||'')+
      metric(L('Besser als Spieltags-Handicap','Better than playing-day handicap'),summary,known?L(below+' von '+known+' mit bekanntem HCP',below+' of '+known+' with known handicap'):L('Kein Spieltags-Handicap bekannt','No playing-day handicap known'))+'</div>'+
      '<table class="wh-form-table"><caption>'+safe(L('Durchschnittliches gespieltes HCP','Average played HCP'))+'</caption><thead><tr>'+
      [L('Runden','Rounds'),L('Letzte','Latest'),L('Davor','Previous'),L('Tendenz','Trend')].map(v=>'<th scope="col">'+safe(v)+'</th>').join('')+
      '</tr></thead><tbody>'+windows.map(({size,current,previous,delta})=>{
        const dir=delta==null?'':delta<0?'wh-form-better':delta>0?'wh-form-worse':'';
        const arrow=delta==null?'':delta<0?'↓ ':delta>0?'↑ ':'→ ';
        const desc=delta==null?L('Noch kein Vergleich','Not enough rounds to compare'):delta<0?L('Verbessert','Improved'):delta>0?L('Verschlechtert','Declined'):L('Unverändert','Unchanged');
        return '<tr><th scope="row">'+size+'</th><td>'+safe(decimal(current))+'</td><td>'+safe(decimal(previous))+'</td><td class="'+dir+'"><span aria-label="'+safe(desc+(delta==null?'':': '+difference(delta)+' HCP'))+'">'+safe(arrow+difference(delta))+'</span></td></tr>';
      }).join('')+'</tbody></table>'+
      '<p class="muted">'+safe(L('Tendenz in HCP-Punkten gegenüber den gleich vielen Runden davor. Ein Strich bedeutet: noch nicht genug Runden.', 'Trend in handicap points versus the preceding block of the same size. A dash means there are not enough rounds yet.'))+'</p>'+
      '<h5>'+safe(L('Gespieltes HCP im Verlauf','Played HCP over time'))+'</h5>'+
      '<p class="muted">'+safe(L('Niedrigere Werte stehen oben. Jeder Punkt ist eine Runde. Zum Blättern seitlich wischen, für die Scorecard einen Punkt antippen.',
      'Lower values are at the top. Each dot is one round. Swipe sideways to browse and tap a dot for its scorecard.'))+'</p>'+
      '<p class="wh-form-legend"><span>━ '+safe(L('Gespieltes HCP','Played HCP'))+'</span><span>┅ '+safe(L('Ø 5 Runden','5-round average'))+'</span></p>'+
      formChart(form)+'<div id="whFormPointDetail" class="wh-round" aria-live="polite"></div>';
    const buttons=[...body.querySelectorAll('[data-wh-form-point]')];
    const select=i=>{
      const row=rows[i];formSelected=row.key;
      for(const b of buttons)b.setAttribute('aria-pressed',String(Number(b.dataset.whFormPoint)===i));
      const card=$('whFormPointDetail'),c=row.r.c;
      card.innerHTML='<b>'+(regionFlag(c)||'<span aria-hidden="true">🌐</span> ')+safe(c.name||'Golf')+'</b><div>'+safe(day(row.date)+' · '+playedLabel()+': '+decimal(row.result.sd))+'</div>'+
        (form.rolling[i]==null?'':'<small>'+safe(L('Ø 5 Runden: ','5-round average: ')+decimal(form.rolling[i]))+'</small>')+
        originButton(row,L('Scorecard öffnen','Open scorecard'));
      card.querySelector('[data-wh-origin]').onclick=onOrigin;
    };
    buttons.forEach((b,i)=>{b.onclick=()=>select(i);});
    const selected=rows.findIndex(r=>r.key===formSelected),idx=selected<0?rows.length-1:selected;
    select(idx);
    const scroll=$('whFormScroll');
    scroll.scrollLeft=buttons[idx].offsetLeft-scroll.clientWidth/2;
  };
  for(const b of panel.querySelectorAll('[data-wh-form-filter]'))b.onclick=()=>{formFilter=b.dataset.whFormFilter;formSelected=null;paint();};
  paint();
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
let picked={course:'',tee:'',holes:'18'}, linked=null, mode='card';
const drafts=new Map();
function simulator(bundle){
  const {state,official:o,manual}=bundle,tees=teeCatalog(bundle.rated,linked?.course);
  const holes=$('whHoles'),courses=$('whCourse'),choices=$('whTee'),gross=$('whGross'),net=$('whNetPoints'),goal=$('whGoal'),out=$('whForecast'),selection=$('whInputMode');
  const lookupCurrentHcp=()=>state.hi??o.at(-1)?.hi??manual.find(x=>x.date<=hToday())?.hi??W.index(data.profile?.hcp);
  const current=linked?.hi??lookupCurrentHcp(),now=hToday();
  let active=null,draft=null,projection=null;
  let thresholdKey='',bound=null,targetScore=null;
  if(linked?.pending){
    const c=linked.course,n=c.pars?.length===9||W.number(c.holeCount)===9?9:18;
    const rating=W.rating(c,n);
    const exact=rating&&tees.find(x=>x.key===geoKey(c.name)&&W.teeKey(x.tee)===W.teeKey(c.tee)&&JSON.stringify(x.rating)===JSON.stringify(rating));
    if(exact)picked={course:exact.key,tee:exact.variant,holes:String(n)};
    mode='card';
    linked.pending=false;
  }
  function update(){
    const rating=active?.rating,range=projection?.range,ch=projection?.ch,target=readGoal();
    const gap=target!=null&&state.hi!=null?Math.max(0,W.round(state.hi-target)):null;
    $('whGoalGap').textContent=target==null?L('Kein Ziel gespeichert.','No target set.'):
      gap==null?L('Abstand noch nicht berechenbar.','Not enough data to calculate a gap.'):
      gap===0?L('Du hast dein Ziel erreicht.','You have reached your target.'):L('Abstand zum Ziel: ','Gap to target: ')+decimal(gap);
    const quick=$('whSimQuick');quick.hidden=!rating||current==null;
    if(!rating||current==null){
      out.textContent=!rating?L('Keine passenden Abschläge mit vollständigem Rating. Für 9 Loch brauchst du ein separates 9-Loch-Rating.','No tees with a complete rating for this choice. Nine holes require a separate nine-hole rating.'):
        L('Für die Simulation fehlt ein Handicap als Ausgangswert. Eine geeignete archivierte Runde oder ein datierter Handicap-Eintrag hilft.','The simulator needs a starting handicap. Add an eligible archived round or a dated handicap entry.');
      return;
    }
    const card=mode==='card'?W.planCard(rating,ch,draft.holes):null;
    const nets=mode==='net'?W.number(net.value):null;
    const entered=mode==='card'?card.adjusted:mode==='net'?W.adjustedFromPoints(rating,ch,nets):W.number(gross.value);
    const points=card?.pts??(mode==='net'&&entered!=null?nets:mode==='gross'&&range&&Number.isInteger(entered)&&entered>=rating.holes&&entered<=range.zero?range.zero-entered:null);
    const result=W.simulate(state,rating,entered,current,now);
    const complete=card?card.filled===rating.holes:!!result;
    if(card){
      $('whCardProgress').textContent=card.filled+'/'+rating.holes+' '+L('Bahnen ausgefüllt','holes filled');
      for(const [i,row] of card.rows.entries()){
        $('whHolePts'+i).textContent=row.pts??'–';
        $('whPick'+i).setAttribute('aria-pressed',String(row.gross==='X'));
        $('whShot'+i).placeholder=row.gross==='X'?'X':'–';
      }
    }
    $('whQuickPoints').textContent=points==null?'–':String(points)+(card&&!complete?' · '+card.filled+'/'+rating.holes:'');
    $('whQuickIndex').textContent=result?hc(result.hi):'–';
    const limit=W.sum(W.ceilings(rating,ch));
    const cacheKey=active.variant+'|'+target;
    if(cacheKey!==thresholdKey){
      bound=W.threshold(state,rating,current,now,hi=>state.hi!=null&&hi<state.hi);
      targetScore=target==null?null:W.threshold(state,rating,current,now,hi=>hi<=target);
      thresholdKey=cacheKey;
    }
    const oldest=state.window.length===20?state.window[0]:null;
    let future=null;
    if(target!=null&&result){
      let model=state;
      for(let k=0;k<3;k++){
        // A what-if series repeats the same gross target; each new round
        // uses the new index and the full recomputed scoring window.
        const r=W.simulate(model,rating,entered,model.hi??current,now,true);
        if(!r){model=null;break;}model=r;
      }
      future=model?.hi??null;
    }
    const missing=card&&!complete?L('Trage alle Bahnen ein oder fülle den Rest ausdrücklich mit Netto-Par. Bis dahin gibt es noch kein neues Handicap.','Enter each hole or explicitly fill the rest with net par. A new handicap is shown only once all holes are filled.'):
      mode==='net'&&net.value!==''&&!result?L('Gib ganze Netto-Punkte ein: ','Enter whole net points: ')+'0–'+(range?.max??'–'):
      mode==='gross'&&gross.value!==''&&!result?L('Gib ein ganzzahliges GBE ein: ','Enter a whole-number adjusted gross score: ')+rating.holes+'–'+limit:'';
    const thresholdLabel=range?L('Netto-Punkte für eine Verbesserung: ','Net points needed to improve: '):L('Höchstes GBE für eine Verbesserung: ','Highest adjusted gross that improves your index: ');
    const thresholdValue=bound==null?L('in diesem Szenario nicht verfügbar','not available in this scenario'):(range?'≥ '+(range.zero-bound):String(bound));
    const targetText=targetScore==null?L('mit diesem Abschlag nicht erreichbar','not reachable on this tee'):range?L('mindestens ','at least ')+(range.zero-targetScore)+L(' Netto-Punkte',' net points'):'GBE ≤ '+targetScore;
    out.innerHTML='<div class="wh-metrics">'+metric('Course Handicap',hc(ch,false))+metric(playedLabel(),decimal(result?.sd))+
      metric(L('Neues Golfbag-Handicap','New Golfbag handicap'),hc(result?.hi))+metric(L('Veränderung','Change'),difference(result&&state.hi!=null?W.round(result.hi-state.hi):null))+'</div>'+
      (linked?.hi!=null?'<p>'+safe(L('HCPI aus der Rundenauswahl: ','Handicap index from round setup: ')+hc(linked.hi))+'</p>':'')+
      (state.hi==null?'<p>'+safe(L('Noch kein Golfbag-Vergleichswert; die Berechnung verwendet den vorhandenen Profil- oder Verlaufswert.','No Golfbag baseline yet; the simulation uses the available profile or history value.'))+'</p>':'')+
      (missing?'<p>'+safe(missing)+'</p>':'')+
      '<p><b>'+safe(thresholdLabel)+'</b>'+safe(thresholdValue)+'</p>'+
      '<p>'+safe(oldest?L('Fällt raus: ','Drops out: ')+day(oldest.date)+' · '+oldest.r.c.name+' · SD '+decimal(oldest.sd)+' ('+(state.used.includes(oldest.key)?L('bisher gewertet','currently counted'):L('bisher nicht gewertet','not currently counted'))+')':L('Es fällt noch kein Ergebnis heraus.','No score drops out yet.'))+'</p>'+
      (target==null?'':'<p>'+safe(L('Ziel in einer Runde: ','Target in one round: ')+targetText+(future==null?'':' · '+L('Beispiel: 3 Runden mit demselben gewerteten Ergebnis → ','Example: 3 rounds with the same adjusted score → ')+hc(future)))+'</p>')+
      (result?'<details><summary>'+safe(L('Berechnungsdetails','Calculation details'))+'</summary><p>'+safe(L('Gewertetes Brutto (GBE): ','Adjusted gross score: ')+entered)+'</p></details>':'')+
      '<p class="muted">'+safe(L('Nur Simulation. Nichts wird als Runde gespeichert. PCC = 0 angenommen.','Simulation only. No round is saved. PCC assumed to be 0.')+(rating.holes===9?L(' 9-Loch-Ergänzung nach DGV-Formel.',' Nine-hole adjustment uses the DGV formula.') : ''))+'</p>';
  }
  function renderInput(){
    const rating=active?.rating,box=$('whCard'),netWrap=$('whNetWrap'),grossWrap=$('whGrossWrap');
    projection=rating&&current!=null?{ch:W.courseHandicap(current,rating)}:null;
    if(projection)projection.range=W.stablefordRange(rating,projection.ch);
    const allowNet=!!projection?.range;
    selection.querySelector('[value="net"]').disabled=!allowNet;
    if(mode==='net'&&!allowNet)mode='card';
    selection.value=mode;
    box.hidden=mode!=='card'||!projection;netWrap.hidden=mode!=='net'||!projection;grossWrap.hidden=mode!=='gross'||!projection;
    if(!projection){box.replaceChildren();update();return;}
    net.value=draft.net;gross.value=draft.gross;
    if(allowNet){net.max=projection.range.max;net.placeholder=String(projection.range.zero-rating.par);}
    if(mode==='card'){
      const {rows}=W.planCard(rating,projection.ch,draft.holes),offset=active.label==='Back 9'&&rating.holes===9?9:0;
      box.innerHTML='<p id="whCardProgress"></p><table class="wh-shot-table"><thead><tr>'+
       '<th scope="col">'+safe(L('Bahn / Par','Hole / par'))+'</th><th scope="col">'+safe(L('Vorgabe','HCP strokes'))+'</th><th scope="col">'+safe(L('Schläge','Shots'))+'</th><th scope="col">'+safe(L('Netto','Net'))+'</th></tr></thead><tbody>'+
       rows.map((r,i)=>{
        const hole=i+offset+1,n=r.strokesGiven>0?'+'+r.strokesGiven:r.strokesGiven;
        return '<tr><th scope="row">'+hole+' <small> / '+r.par+'</small></th><td>'+n+'</td><td><div class="wh-shot-entry"><input id="whShot'+i+'" inputmode="numeric" type="number" min="1" max="99" step="1" aria-label="'+safe(L('Schläge Bahn ','Shots on hole ')+hole)+'" value="'+safe(r.gross==='X'?'':draft.holes[i]??'')+'"><button type="button" id="whPick'+i+'" class="secondary" aria-label="'+safe(L('Bahn streichen: ','Pick up on hole ')+hole)+'">X</button></div></td><td id="whHolePts'+i+'">–</td></tr>';
       }).join('')+'</tbody></table><p class="muted">'+safe(L('X = gestrichen, null Punkte. Leere Felder zählen noch nicht.','X = picked up, zero points. Empty cells are not scored.'))+'</p><div class="wh-shot-actions"><button class="secondary" type="button" id="whFill">'+safe(L('Offene Bahnen mit Netto-Par füllen','Fill open holes with net par'))+'</button><button class="secondary" type="button" id="whReset">'+safe(L('Probe-Scorecard leeren','Clear practice scorecard'))+'</button></div>';
      rows.forEach((r,i)=>{
        const input=$('whShot'+i),x=$('whPick'+i);
        input.oninput=()=>{draft.holes[i]=input.value;update();};
        x.onclick=()=>{
          draft.holes[i]=draft.holes[i]==='X'?'':'X';
          input.value='';update();
        };
      });
      $('whFill').onclick=()=>{
        rows.forEach((r,i)=>{
          if(W.score(draft.holes[i])==null&&r.netPar>=1&&r.netPar<=99)draft.holes[i]=String(r.netPar);
        });
        renderInput();
        $('whFill')?.focus();
      };
      $('whReset').onclick=()=>{
        draft.holes=Array(rating.holes).fill('');renderInput();$('whReset')?.focus();
      };
    }else box.replaceChildren();
    update();
  }
  function changeTee(){
    active=tees.find(c=>c.variant===choices.value);
    picked={holes:holes.value,course:courses.value,tee:choices.value};
    const key=active?JSON.stringify([data.profile?.id??null,active.variant]):'';
    if(active&&!drafts.has(key))drafts.set(key,{holes:Array(active.rating.holes).fill(''),net:'',gross:''});
    draft=active?drafts.get(key):null;
    renderInput();
  }
  function refreshTees(){
    const options=tees.filter(t=>t.key===courses.value&&t.rating.holes===+holes.value);
    choices.innerHTML=options.map(x=>opt(x.variant,[x.tee,x.label,'CR '+decimal(x.rating.cr),'Slope '+x.rating.slope,'Par '+x.rating.par].filter(Boolean).join(' · '))).join('');
    if(options.some(x=>x.variant===picked.tee))choices.value=picked.tee;
    changeTee();
  }
  function refreshCourses(){
    const matching=tees.filter(x=>x.rating.holes===+holes.value),names=new Map(matching.map(x=>[x.key,x.name]));
    courses.innerHTML=[...names].map(x=>opt(x[0],x[1])).join('');
    if(names.has(picked.course))courses.value=picked.course;
    refreshTees();
  }
  holes.value=picked.holes;
  const userGoal=readGoal();goal.value=userGoal==null?'':hc(userGoal);
  holes.onchange=refreshCourses;courses.onchange=refreshTees;choices.onchange=changeTee;
  selection.onchange=()=>{mode=selection.value;renderInput();};
  gross.oninput=()=>{if(draft){draft.gross=gross.value;update();}};
  net.oninput=()=>{if(draft){draft.net=net.value;update();}};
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
    [L('Golfbag wertet auch geeignete private Runden aus; keine Anmeldung beim DGV, keine Verbandsprüfung. Die heutige Methode gilt rückwirkend, außer wenn ein historischer 9-Loch-DGV-Wert bestätigt werden kann. Der letzte importierte DGV-Wert kann der Index beim Spiel sein und ist kein Live-Abruf.','Golfbag includes eligible private rounds; it does not post scores or verify official eligibility. Current calculations are used retrospectively unless a historical nine-hole DGV result can be verified. The last imported DGV value can be the playing-day index, not a live lookup.'),
     L('Historische Ratings kommen aus der gespeicherten Scorecard. Ein X wird nur als begonnenes, gestrichenes Loch gewertet. Unbekannte oder nicht gespielte Löcher werden nicht aufgefüllt; 10–17 Loch werden ohne offizielle Ergänzungsdaten nicht hochgerechnet.','Historical ratings come from saved scorecards. X is treated as a started, picked-up hole. Missing or unplayed holes are not filled in; 10–17 holes are not extended without official expected-score data.'),
     L('Bei 9 Loch: DGV-Ergänzungswert (1,04 × damaliger HCPI + 2,4) / 2. Kein Halbieren eines 18-Loch-Ratings. Rundungsabweichungen zum Verbandsserver sind möglich.','For nine holes: DGV expected differential (1.04 × playing-day HI + 2.4) / 2. Eighteen-hole ratings are not halved. Official server rounding may differ.'),
     L('Fehlender PCC = 0, ausdrücklich markiert. Nachgewiesene amtliche GBE können bei unveränderten, unvollständigen DGV-Karten übernommen werden. Bei unveränderten 9-Loch-DGV-Karten vor April 2024 kann der damalige Score Differential übernommen werden, wenn das importierte GBE ihn bestätigt.','Missing PCC is explicitly marked as 0. Verified adjusted gross can be used for unchanged incomplete DGV scorecards. On unchanged DGV nine-hole cards from before April 2024, the original score differential can be used if the imported adjusted gross corroborates it.'),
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
  detail.innerHTML='<div id="whsPanel" translate="no"><button type="button" id="whBack" class="secondary stat-back">'+safe(L('‹ Zurück zur Statistik','‹ Back to statistics'))+'</button><div class="stats-hero"><h2>📈 '+safe(title())+'</h2><p>'+safe(L('Der DGV-Index bleibt getrennt von den inoffiziellen Golfbag-Handicaps. Deine Spielvorgabe ändert sich nicht.','The DGV index is separate from the unofficial Golfbag handicaps. Your playing handicap stays unchanged.'))+'</p></div>'+
    '<section class="wh-section"><div class="wh-metrics">'+metric(L('Offizieller DGV-Handicap-Index','Official DGV handicap index'),hc(last?.hi),last?L('Importierter Stand vom ','Imported snapshot from ')+day(last.date):manual?L('Kein DGV-Import. Manuell: ','No DGV import. Manual entry: ')+hc(manual.hi):L('Kein DGV-Import','No DGV import'))+
      metric(L('Golfbag-Handicap','Golfbag handicap'),hc(state.hi),L('Inoffiziell','Unofficial'))+metric(L('Golfbag minus DGV','Golfbag minus DGV'),difference(compare))+metric(L('Geeignete Runden','Eligible rounds'),String(state.count),state.count?L('Davon im aktuellen Fenster: ','In the current window: ')+state.window.length:'')+'</div></section>'+categorySection()+
      '<section class="wh-section">'+(state.cap||state.low!=null?'<p>'+safe('Low Handicap Index: '+hc(state.low)+(state.cap?' · '+(state.cap==='hard'?'Hard Cap':'Soft Cap'):''))+'</p>':'')+
      '<h3>'+safe(L('Handicap-Verlauf','Handicap history'))+'</h3>'+(globalThis.GolfbagHcpTrend?'<div id="whTrend"></div>':chart(o,state.history))+(openLegacy?'<button id="whLegacy" type="button" class="secondary">'+safe(L('Manuelle Handicap-Einträge und Importverlauf','Manual handicap entries and import history'))+'</button>':'')+'</section>'+
    '<section class="wh-section"><h3>'+safe(L('Die letzten 20 Ergebnisse','The last 20 results'))+'</h3>'+last20(state)+'</section>'+
    '<details class="wh-section"><summary>'+safe(L('Nicht berücksichtigt','Not included')+' · '+(rejected.length+duplicates.length))+'</summary>'+
      (rejected.length+duplicates.length?[...rejected,...duplicates].map(r=>'<p>'+safe(day(r.date)+' · '+r.r.c.name+' · '+(duplicates.includes(r)?L('Doppelte Runde','Duplicate round'):reasons()[r.result.reason]))+' '+originButton(r,L('Scorecard öffnen','Open scorecard'))+'</p>').join(''):'<p>'+safe(L('Keine ausgeschlossenen eigenen Runden.','No excluded personal rounds.'))+'</p>')+'</details>'+
    '<section class="wh-section" id="whSim"><h3>'+safe(L('Was muss ich heute spielen, um mein Handicap zu verbessern?','What do I need to score today to improve my handicap?'))+'</h3>'+
      '<div class="wh-fields"><label>'+safe(L('Anzahl Löcher','Number of holes'))+'<select id="whHoles"><option value="18">18</option><option value="9">9</option></select></label>'+
      '<label>'+safe(L('Golfplatz','Course'))+'<select id="whCourse"></select></label><label>'+safe(L('Abschlag','Tee'))+'<select id="whTee"></select></label>'+
      '<label>'+safe(L('Eingabe','Input method'))+'<select id="whInputMode">'+opt('card',L('Probe-Scorecard','Practice scorecard'))+opt('net',L('Netto-Punkte gesamt','Total net points'))+opt('gross',L('Gewertetes Brutto (erweitert)','Adjusted gross (advanced)'))+'</select></label></div>'+
      '<div id="whSimQuick" class="wh-sim-quick" aria-live="polite"><span>'+safe(L('Netto-Punkte','Net points'))+' <b id="whQuickPoints">–</b></span><span>'+safe(L('Golfbag-Handicap danach','Golfbag handicap after'))+' <b id="whQuickIndex">–</b></span></div>'+
      '<div id="whCard"></div><div id="whNetWrap" hidden><label>'+safe(L('Erwartete Netto-Stablefordpunkte','Expected net Stableford points'))+'<input type="number" min="0" step="1" id="whNetPoints" inputmode="numeric"></label></div>'+
      '<div id="whGrossWrap" hidden><label>'+safe(L('Erwartetes gewertetes Brutto (GBE)','Expected adjusted gross score'))+'<input type="number" min="9" max="300" step="1" id="whGross" inputmode="numeric"></label></div>'+
      '<details class="wh-goal"><summary>'+safe(L('Mein Handicap-Ziel','My handicap target'))+'</summary><label>'+safe(L('Zielwert (optional)','Target index (optional)'))+
      '<input id="whGoal" type="text" maxlength="8" inputmode="decimal" placeholder="20 / 15 / 10"></label><button id="whGoalSave" type="button" class="secondary">'+safe(L('Ziel speichern','Save target'))+'</button>'+
      '<p id="whGoalFeedback" role="status"></p><p id="whGoalGap"></p></details><div id="whForecast" aria-live="polite"></div></section>'+notes()+'</div>';
  if($('statsDetailPage').hidden)show('statsDetailPage');
  if(linked?.back)$('whBack').textContent=L('‹ Zurück zur Rundenauswahl','‹ Back to round setup');
  $('whBack').onclick=()=>{const back=linked?.back;linked=null;if(back){back();return;}show('stats');$('handicapHistoryTile')?.focus();};
  if($('whLegacy'))$('whLegacy').onclick=()=>openLegacy();
  const origins=new Map([...bundle.rounds,...duplicates].map(x=>[x.key,x]));
  function onOrigin(){
    const x=origins.get(this.dataset.whOrigin),parent=data.archive[x?.i],r=x?.slot?parent?.guests?.[x.slot-1]:parent;
    if(!x||r!==x.r){showHandicap();return;}
    archiveReturn={stat:'whs'};viewRound(x.i,r);
  }
  for(const b of detail.querySelectorAll('[data-wh-origin]'))b.onclick=onOrigin;
  renderCategories(bundle,onOrigin);
  globalThis.GolfbagHcpTrend?.mount($('whTrend'),bundle,{open:key=>onOrigin.call({dataset:{whOrigin:key}}),flag:regionFlag});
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
  $('whInputMode')?.focus({preventScroll:true});
};
})();
