/* Classify scorecards locally. Missing round types in old backups stay unknown. */
(()=>{
'use strict';
const t=(de,en)=>document.documentElement.lang==='en'?en:de;
const classify=r=>{
 if(r?.dgvRound){
  if(r.dgvRound.handicapRelevant===false)return 'casual';
  if(String(r.dgvRound.dgvFormatCode??'').toUpperCase()==='RPR')return 'rpr';
  return r.dgvRound.handicapRelevant===true?'tournament':'unknown';
 }
 return ['tournament','casual','rpr'].includes(r?.roundType)?r.roundType:'unknown';
};
const label=k=>({all:t('Alle','All'),tournament:t('Vorgabewirksam','Handicap qualifying'),casual:t('Nicht vorgabewirksam','Non-handicap qualifying'),rpr:t('Vorgabewirksam (RPR)','Handicap qualifying (RPR)'),unknown:t('Nicht zugeordnet','Unclassified')})[k];
function setRoundType(r,k){
 if(!r||r.dgvRound)return;
 if(['tournament','casual','rpr'].includes(k))r.roundType=k;else delete r.roundType;
 persist();
}
function button(text,fn,style='secondary'){
 const b=document.createElement('button');b.type='button';b.className=style;b.textContent=text;b.onclick=fn;return b;
}
function block(){const el=document.createElement('div');el.className='round-type-controls';el.setAttribute('translate','no');return el;}
function picker(id,available,selected,onChange){
 const l=document.createElement('label');l.htmlFor=id;l.textContent=t('Rundenart','Round type');
 const s=document.createElement('select');s.id=id;
 for(const k of available)s.add(new Option(label(k),k));
 s.value=selected;s.onchange=()=>onChange(s.value);l.append(s);return l;
}
function typeText(r){
 const p=document.createElement('p');p.className='round-type-tag';p.textContent=t('Rundenart: ','Round type: ')+label(classify(r));
 return p;
}
const setup=block();
const startAnchor=$('preview');
startAnchor.before(setup);
setup.append(picker('roundTypeSetup',['casual','tournament','rpr'],'casual',()=>{}));
const classificationNote=document.createElement('small');
classificationNote.textContent=t('Die Auswahl sortiert dein Archiv; sie meldet nichts beim DGV.','This label sorts your archive; it does not submit anything to the DGV.');
setup.append(classificationNote);
const info=document.createElement('p');info.className='muted';info.setAttribute('role','status');
const whatIf=t('Handicap-Rechner: Was wäre, wenn?','Handicap calculator: What if?');
setup.append(button(whatIf,()=>{
 const course=roundSetupTee($('course').value);
 if(!course||typeof globalThis.openGolfbagHandicapSimulator!=='function'){
  info.textContent=t('Wähle zuerst Golfplatz und Abschlag.','Choose a course and tee first.');return;
 }
 info.textContent='';
 const input=$('hcp').value.trim();
 globalThis.openGolfbagHandicapSimulator(course,input===''?null:Number(input),()=>{show('setup');setup.querySelector('button').focus();});
}),info);
const previousStart=start;
start=function(){
 const before=data.round,kind=$('roundTypeSetup').value;
 previousStart();
 if(data.round&&data.round!==before){
  setRoundType(data.round,kind);
  $('roundTypeSetup').value='casual';
  render();
 }
};
const active=block();$('roundBody').before(active);
const previousRender=render;
render=function(){
 previousRender();
 const r=data.round;
 active.hidden=!r;active.replaceChildren();
 if(!r)return;
 const k=classify(r);
 if(r.dgvRound){active.append(typeText(r));return;}
 active.append(picker('roundTypeActive',['casual','tournament','rpr',...(k==='unknown'?['unknown']:[])],k,newType=>{setRoundType(r,newType);}));
};
render();
let filter='all';
const archiveStyles=document.createElement('link');
archiveStyles.rel='stylesheet';
archiveStyles.href='./round-archive.css';
document.head.append(archiveStyles);
const archiveTools=block(),hist=$('history');
hist.before(archiveTools);
const openFilters=button(t('Runden nach Spielart','Rounds by type'),()=>setFilters(filters.hidden));
openFilters.id='roundTypesButton';openFilters.setAttribute('aria-controls','roundTypeFilters');
const filters=document.createElement('div');filters.id='roundTypeFilters';filters.className='round-type-filters';filters.hidden=true;
const summary=document.createElement('p');summary.className='muted';summary.setAttribute('aria-live','polite');
archiveTools.append(openFilters,filters,summary);
function setFilters(open){
 filters.hidden=!open;openFilters.setAttribute('aria-expanded',String(open));
 if(!open){filter='all';renderArchive();}
}
setFilters(false);
function recordedStrokes(r){
 const declared=Number(r.dgvRound?.holeCount??r.holeCount??r.c?.holeCount);
 const expected=declared===9||declared===18?declared:r.c?.pars?.length===9||r.scores.length===9?9:18;
 let sum=0,count=0;
 for(const value of r.scores){
  const n=typeof value==='number'?value:typeof value==='string'&&/^\d+$/.test(value.trim())?Number(value):NaN;
  if(Number.isSafeInteger(n)&&n>0){sum+=n;count++;}
 }
 return {sum:count?sum:null,partial:count!==expected};
}
function archiveMetric(value,label){
 const chip=document.createElement('span'),number=document.createElement('strong');
 chip.className='archive-metric';number.textContent=Number.isFinite(value)?String(value):'–';
 chip.append(number,' '+label);return chip;
}
function decorateArchiveRow(row,r){
 const header=row.firstElementChild,course=header?.querySelector('b'),actions=row.querySelector('.archive-actions');
 if(!course||!actions)return;
 header.className='archive-heading';
 const info=document.createElement('span');info.className='archive-meta';
 info.textContent=[r.player,displayGolfDate(r.date)].filter(Boolean).join(' · ');
 header.replaceChildren(course,info);
 const [gross,net]=totals(r),strokes=recordedStrokes(r);
 const metrics=document.createElement('p');metrics.className='archive-metrics';metrics.setAttribute('translate','no');
 const total=archiveMetric(strokes.sum,strokes.sum===null||!strokes.partial?t('Schläge','Strokes'):t('erfasste Schläge','recorded strokes'));
 total.classList.add('archive-metric-strokes');
 if(strokes.sum===null)total.title=t('Keine tatsächlichen Schlagzahlen hinterlegt','No actual strokes recorded');
 else if(strokes.partial)total.title=t('Summe der erfassten Schläge. Fehlende Schlagzahlen und gestrichene Löcher sind nicht enthalten.','Sum of recorded strokes. Missing scores and picked-up holes are not included.');
 metrics.append(archiveMetric(gross,t('Brutto','Gross')),archiveMetric(net,t('Netto','Net')),total);
 header.after(metrics);
}
const oldArchive=renderArchive;
renderArchive=function(){
 oldArchive();
 const keys=['all','tournament','casual','rpr','unknown'],counts=Object.fromEntries(keys.map(k=>[k,0]));
 counts.all=data.archive.length;let visible=0;
 data.archive.forEach((r,i)=>{
  const k=classify(r);counts[k]++;
  const row=hist.children[i];if(!row)return;
  decorateArchiveRow(row,r);
  const tag=typeText(r);tag.setAttribute('translate','no');row.insertBefore(tag,row.querySelector('.archive-actions'));
  row.hidden=filter!=='all'&&filter!==k;
  if(!row.hidden)visible++;
 });
 filters.replaceChildren(...keys.filter(k=>['all','tournament','casual'].includes(k)||counts[k]||k===filter).map(k=>{
  const b=button(label(k)+' ('+counts[k]+')',()=>{filter=k;renderArchive();filters.querySelector('[aria-pressed="true"]')?.focus();});
  b.dataset.roundFilter=k;b.setAttribute('aria-pressed',String(filter===k));return b;
 }));
 summary.textContent=filters.hidden?'':visible+' / '+counts.all+' '+t('Runden','rounds');
};
const oldView=viewRound;
viewRound=function(i,selected){
 oldView(i,selected);
 const r=selected||data.archive[i],host=$('archiveViewBody');
 if(!r||!host)return;
 const el=block(),k=classify(r);
 if(r===data.archive[i]&&!r.dgvRound&&r.ownerId&&r.ownerId===data.profile?.id){
  el.append(picker('roundTypeArchive',['unknown','casual','tournament','rpr'],k,newType=>setRoundType(r,newType)));
 }else el.append(typeText(r));
 host.querySelector('h2')?.after(el);
};
const priorLife=renderLifeMenu;
renderLifeMenu=function(){
 priorLife();
 const grid=document.querySelector('#stats-history .stat-grid');
 if(!grid||$('roundTypesTile'))return;
 const b=button('',()=>{setFilters(true);show('archive');},'stat-tile');b.id='roundTypesTile';b.setAttribute('translate','no');
 b.innerHTML='<span class="stat-top"><span aria-hidden="true">📋</span></span><span class="stat-bottom">'+esc(t('Runden nach Spielart','Rounds by type'))+'<span aria-hidden="true">›</span></span>';
 grid.append(b);
};
})();
