/* Display-only handicap report shared by the round, archive and PDF views.
   The only write is an explicitly toggled first-score flag. */
(()=>{
'use strict';
const L=(de,en)=>document.documentElement.lang==='en'?en:de;
const playedLabel=()=>L('Gespieltes HCP (Score Differential)','Played HCP (Score Differential)');
const hNumber=n=>Number.isFinite(n)?new Intl.NumberFormat(L('de-DE','en-GB'),{minimumFractionDigits:1,maximumFractionDigits:1}).format(n):'–';
const reasons=()=>({
 rating:L('Platz-Rating, Par oder Stroke Index fehlt.','Course rating, par or stroke index is missing.'),
 par:L('Par-Daten fehlen.','Par data is missing.'),
 holes:L('Lochzahl nicht unterstützt.','Hole count not supported.'),
 hi:L('Handicap-Index vom Spieltag fehlt.','Playing-day handicap index is missing.'),
 scores:L('Offene Bahnen fehlen in der Berechnung.','Unrecorded holes are not included.')
});
const regular=()=>L('GBE begrenzt jede Bahn auf Netto-Doppelbogey. Erfasste Schläge bleiben unverändert.',
                      'Adjusted gross caps each hole at net double bogey. Recorded strokes stay unchanged.');
const first=()=>L('Ohne etablierten Index: höchstens Par + 5 pro Bahn. Erfasste Schläge bleiben unverändert.',
                    'Before an index is established: cap each hole at par + 5. Recorded strokes stay unchanged.');
function content(r,live){
 const x=globalThis.golfbagScorecardWHS(r);
 const total=Number.isFinite(x.gbe),adjusted=total?x.gbe:x.partial??null;
 const pending=live||(!total&&adjusted!=null);
 const strokes=x.count?String(x.shots)+(x.x?' + '+x.x+' X':''):'–';
 const sd=hNumber(x.sd);
 const notes=[];
 if(!live&&Number.isInteger(r.dgvCardImport?.gbe))notes.push(L('GBE laut geprüfter Datei (separat): ','Adjusted gross on reviewed file (separate): ')+r.dgvCardImport.gbe);
 if(pending)notes.push(L('Vorläufig','Provisional')+' · '+x.count+'/'+x.n+' '+L('Bahnen erfasst','holes recorded'));
 else if(total)notes.push(L('Rundenergebnis','Round result'));
 if(!total&&x.gbeReason)notes.push(reasons()[x.gbeReason]);
 if(!total&&!x.gbeReason&&x.count<x.n&&x.reason!=='holes'&&!pending)notes.push(reasons().scores);
 if(x.importedGBE)notes.push(L('GBE aus DGV-Import','Adjusted gross from DGV import'));
 if(x.fromHistory)notes.push(L('Index aus Handicap-Verlauf','Index from dated history'));
 if(Number.isFinite(x.sd)&&x.pccAssumed)notes.push(L('SD mit PCC 0 angenommen','SD assumes PCC 0'));
 if(x.historicalDgvSD)notes.push(L('Historischer SD aus DGV-Import','Historical SD from DGV import'));
 else if(Number.isFinite(x.sd)&&x.nine)notes.push(L('SD auf 18 Loch ergänzt (DGV-Formel)','SD extended to 18 holes (DGV formula)'));
 if(x.nine&&total&&!Number.isFinite(x.sd)&&x.reason==='hi')notes.push(L('Für 9-Loch-SD fehlt der Index vom Spieltag.','Nine-hole SD requires the playing-day index.'));
 else if(!Number.isFinite(x.sd)&&x.reason&&x.reason!=='scores'&&x.reason!==x.gbeReason)
   notes.push(L('Kein SD: ','No SD: ')+reasons()[x.reason]);
 return {strokes,adjusted:adjusted??'–',sd,pending,notes,explain:x.noHI?first():regular()};
}
globalThis.golfbagWHSCardText=(r,live)=>{
 const v=content(r,live);
 return {strokes:v.strokes,headline:'GBE / '+L('Gewertetes Brutto','Adjusted Gross Score')+': '+v.adjusted+'   ·   '+playedLabel()+': '+v.sd,
         note:v.notes.join(' · '),explain:v.explain};
};
function flag(r,onChange){
 const l=document.createElement('label');l.className='whs-no-index';l.setAttribute('translate','no');
 const i=document.createElement('input');i.type='checkbox';i.checked=r.noEstablishedHandicap===true;
 i.onchange=()=>{if(i.checked)r.noEstablishedHandicap=true;else delete r.noEstablishedHandicap;onChange();};
 l.append(i,document.createTextNode(L('Kein etablierter Handicap-Index am Spieltag','No established Handicap Index on playing day')));
 return l;
}
function card(parent,live,editable=false){
 const el=document.createElement('section');el.className='whs-scorecard';el.setAttribute('translate','no');el.dataset.whsScorecard=live?'provisional':'final';
 const h=document.createElement('h3');h.textContent=L('Handicap-Gesamtauswertung','Handicap round summary');el.append(h);
 const players=[parent,...(Array.isArray(parent.guests)?parent.guests:[])];
 for(const p of players){
  if(!p?.c||!Array.isArray(p.scores))continue;
  const v=content(p,live),row=document.createElement('div');row.className='whs-scorecard-player';
  const labels=[
   [L('Erfasste Schläge','Recorded strokes'),v.strokes],
   [v.pending?L('GBE vorläufig','Adjusted gross (provisional)'):L('GBE','Adjusted Gross Score'),v.adjusted],
   [playedLabel(),v.sd]
  ];
  row.innerHTML='<h4>'+esc(p.player||L('Spieler','Player'))+'</h4><dl>'+labels.map(([k,value])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>'+
    (v.notes.length?'<p class="whs-scorecard-note">'+esc(v.notes.join(' · '))+'</p>':'');
  if(editable&&!p.dgvRound)row.append(flag(p,()=>{persist();updateLive();}));
  const msg=document.createElement('p');msg.className='muted';msg.textContent=v.explain;row.append(msg);
  el.append(row);
 }
 return el;
}
function insert(host,el){
 const near=host.querySelector('#flightPanel');
 if(near?.parentElement===host)near.before(el);else host.append(el);
}
function updateLive(){
 const r=data.round,host=$('roundBody');
 if(!r||!host||!Array.isArray(r.scores))return;
 const prior=host.querySelector('#whsLiveScorecard'),el=card(r,!r.flightCompleted,true);
 el.id='whsLiveScorecard';
 if(prior){
  // Ordinary score changes should not disturb focus on the separate
  // hole controls. A metadata checkbox may be focused inside the report.
  const checked=[...prior.querySelectorAll('input')].indexOf(document.activeElement);
  prior.replaceWith(el);
  if(checked>=0)el.querySelectorAll('input')[checked]?.focus({preventScroll:true});
 }else insert(host,el);
}
const originalRender=render;
render=function(){originalRender();updateLive();};
let frame=0;
for(const type of ['click','change'])document.addEventListener(type,event=>{
 if(!(event.target instanceof Element)||!event.target.closest('#roundBody')||event.target.closest('#whsLiveScorecard'))return;
 if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(!$('round').hidden)updateLive();});
},true);
const originalView=viewRound;
viewRound=function(i,selected){
 originalView(i,selected);
 const r=selected||data.archive[i],host=$('archiveViewBody');
 if(r?.c&&Array.isArray(r.scores)&&host)insert(host,card(r,false));
};
const originalReopen=reopen;
reopen=function(i){
 originalReopen(i);
 const r=archiveDraft;
 if(!r||archiveIndex!==i||r.dgvRound)return;
 const control=flag(r,()=>{});
 const input=$('aeHcp');
 if(input)input.closest('.grid')?.after(control);
};
updateLive();
})();
