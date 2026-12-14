/* Read-only history views; Handicap Engine remains the source of index calculations. */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./whs-engine.js'));
  else if (root.GolfbagWHS) root.GolfbagHcpTrend = factory(root.GolfbagWHS);
})(globalThis, function(W) {
  'use strict';
  const eligible = x => !x.result?.reason && Number.isFinite(x.result?.sd) && !!W.date(x.date);
  function series(bundle) {
    const groups = W.handicapCategories(bundle), rounds = groups.all.rounds.filter(eligible);
    const entries = rows => rows.filter(eligible).map(x => ({date:x.date, value:x.result.sd, round:x}));
    const indexes = group => {
      const valid = group.rounds.filter(eligible);
      return group.state.history.map((p,i) => ({date:p.date,value:p.hi,round:p.date===valid[i]?.date?valid[i]:undefined}))
        .filter(p => W.date(p.date) && Number.isFinite(p.value));
    };
    const rolling = n => {
      let sum=0;
      return rounds.flatMap((r,i) => {
        sum+=r.result.sd;
        if(i>=n) sum-=rounds[i-n].result.sd;
        return i+1<n?[]:[{date:r.date,value:W.round(sum/n),round:r}];
      });
    };
    let best;
    const bestHistory = rounds.map(r=>{
      if (!best || r.result.sd < best.result.sd) best=r;
      return {date:r.date,value:best.result.sd,round:best};
    });
    const official=(bundle.official||[]).filter(r=>W.date(r.date)&&Number.isFinite(r.hi))
      .map(r=>({date:W.date(r.date),value:r.hi,source:r.source})).sort((a,b)=>a.date.localeCompare(b.date));
    return {
      official,
      all:indexes(groups.all),
      qualifying:indexes(groups.qualifying),
      nonqualifying:indexes(groups.nonqualifying),
      avg5:rolling(5),
      avg10:rolling(10),
      best:bestHistory,
      sd:entries(rounds)
    };
  }
  const inPeriod=(points,from,to)=>points.filter(p=>(!from||p.date>=from)&&(!to||p.date<=to));
  function summary(points, scores) {
    return {
      current:points.at(-1)?.value ?? null,
      change:points.length<2 ? null : W.round(points.at(-1).value-points[0].value),
      best:scores.reduce((acc,p)=>!acc||p.value<acc.value?p:acc,null)
    };
  }
  const names={
    official:['Offizieller DGV-Handicap-Verlauf','Official DGV handicap history'],
    all:['Golfbag-Handicap · Alle Runden','Golfbag handicap · All rounds'],
    qualifying:['Golfbag-Handicap · Vorgabewirksam (inkl. RPR)','Golfbag handicap · Handicap-qualifying (incl. RPR)'],
    nonqualifying:['Golfbag-Handicap · Nicht vorgabewirksam','Golfbag handicap · Non-handicap-qualifying'],
    avg5:['Ø Score Differential · 5 Runden','Average Score Differential · 5 rounds'],
    avg10:['Ø Score Differential · 10 Runden','Average Score Differential · 10 rounds'],
    best:['Persönlicher Bestwert (Score Differential)','Personal best (Score Differential)']
  };
  let viewPreferences={key:null,from:"",to:"",point:null};
  function mount(host,bundle,actions={}) {
    if (!host) return;
    const en=document.documentElement.lang==='en';
    const L=(de,gb)=>en?gb:de;
    const label=key=>names[key][en?1:0];
    const locale=en?'en-GB':'de-DE';
    const dateLabel=iso=>new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'UTC'}).format(new Date(iso+'T00:00:00Z'));
    const numeric=(v,digits=1)=>v==null?'–':new Intl.NumberFormat(locale,{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(v);
    const valueLabel=(v,digits=1)=>v==null?'–':(v<0?'+':'')+numeric(Math.abs(v),digits);
    const sets=series(bundle);
    const text=(tag,value,cn='')=>{
      const node=document.createElement(tag);
      if(cn)node.className=cn;
      if(value!=null)node.textContent=value;
      return node;
    };
    const button=(s,f)=>{
      const n=text('button',s,'secondary hcp-trend-button');n.type='button';n.onclick=f;return n;
    };
    const sel=document.createElement('select');
    for (const key of Object.keys(names)) {
      const n=text('option',label(key));n.value=key;sel.append(n);
    }
    sel.value=viewPreferences.key??(sets.official.length?'official':'all');
    const field=(caption,child)=>{
      const n=text('label',caption);n.append(child);return n;
    };
    const input=type=>{const n=document.createElement('input');n.type=type;return n;};
    const from=input('date'),to=input('date'),updates=text('p',null,'hcp-trend-copy');
    from.value=viewPreferences.from;to.value=viewPreferences.to;
    updates.setAttribute('role','status');
    const dateFields=text('div',null,'hcp-trend-fields');
    dateFields.append(field(L('Von','From'),from),field(L('Bis','To'),to));
    const controls=text('div',null,'hcp-trend-controls');
    controls.append(field(L('Ansicht','View'),sel),dateFields,button(L('Gesamter Zeitraum','All dates'),()=>{from.value='';to.value='';render();}));
    const metrics=text('dl',null,'hcp-trend-metrics');
    const plot=text('div',null,'hcp-trend-plot'), inspector=text('div',null,'hcp-trend-inspector');
    const details=text('div',null,'hcp-trend-point');details.setAttribute('aria-live','polite');
    const position=input('range');position.min='0';position.step='1';
    const stepper=text('div',null,'hcp-trend-scrub');
    const prev=button('‹',()=>pick(selected-1)),next=button('›',()=>pick(selected+1));
    prev.setAttribute('aria-label',L('Vorheriger Datenpunkt','Previous data point'));
    next.setAttribute('aria-label',L('Nächster Datenpunkt','Next data point'));
    stepper.append(prev,field(L('Datenpunkt auswählen','Select data point'),position),next);
    inspector.append(stepper,details);
    const help=text('p',L('Niedriger ist besser. Tippe in die Grafik oder nutze den Regler. Die Tendenz vergleicht den ersten und letzten Wert im gewählten Zeitraum; sie ist keine Prognose.','Lower is better. Tap the chart or use the slider. Trend compares the first and last value in the selected date range; it is not a forecast.'),'hcp-trend-copy');
    host.classList.add('hcp-trend');host.replaceChildren(controls,updates,metrics,plot,inspector,help);
    let selected=0,visible=[],cursor=null,band=null,coordinates=[];
    const metric=(heading,value,cls='')=>{
      const block=text('div');
      block.append(text('dt',heading),text('dd',value,cls));
      return block;
    };
    function pick(i) {
      selected=Math.max(0,Math.min(i,visible.length-1));
      const p=visible[selected];
      if(!p)return;
      viewPreferences.point=p.date+'|'+(p.round?.key||'');
      position.value=String(selected);
      const point=dateLabel(p.date)+' · '+valueLabel(p.value);
      position.setAttribute('aria-valuetext',point);
      prev.disabled=selected===0;next.disabled=selected===visible.length-1;
      const [x,y]=coordinates[selected];
      cursor?.setAttribute('cx',x);cursor?.setAttribute('cy',y);
      band?.setAttribute('x1',x);band?.setAttribute('x2',x);
      const round=p.round;
      const source=p.source?L('Quelle: ','Source: ')+p.source:'';
      details.replaceChildren(text('strong',point));
      if(source)details.append(text('span',source));
      if(round) {
        const c=round.r?.c;
        const flag=c ? actions.flag?.(c)||'' : '';
        const name=[flag.startsWith('<')?'':flag,c?.name||''].join(' ').trim();
        const bestDate=round.date!==p.date?' · '+dateLabel(round.date):'';
        if(name)details.append(text('span',name+bestDate));
        if(typeof actions.open==='function')details.append(button(L('Scorecard öffnen','Open scorecard'),()=>actions.open(round.key)));
      }
    }
    const node=(tag,attrs={},content='')=>{
      const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [a,v] of Object.entries(attrs))n.setAttribute(a,v);
      if(content)n.textContent=content;
      return n;
    };
    function draw(key) {
      const left=40,right=348,top=17,bottom=141;
      const time=p=>Date.parse(p.date),start=time(visible[0]),end=time(visible.at(-1));
      let low=visible[0].value,high=low;
      for(const p of visible){low=Math.min(low,p.value);high=Math.max(high,p.value);}
      low=Math.floor(low)-1;high=Math.ceil(high)+1;
      const x=p=>left+(right-left)*(start===end?.5:(time(p)-start)/(end-start));
      const y=v=>top+(bottom-top)*(v-low)/(high-low);
      coordinates=visible.map(p=>[x(p).toFixed(2),y(p.value).toFixed(2)]);
      const svg=node('svg',{viewBox:'0 0 360 172',role:'img','aria-label':label(key)+'. '+L('Niedrigere Werte oben.','Lower values at the top.'),
        class:key==='official'?'hcp-line-official':key==='all'||key==='qualifying'||key==='nonqualifying'?'hcp-line-index':'hcp-line-play'});
      for(const v of [low,(low+high)/2,high]){
        const yy=y(v);
        svg.append(node('line',{x1:left,x2:right,y1:yy,y2:yy,class:'hcp-guide'}),node('text',{x:left-5,y:yy+4,'text-anchor':'end'},valueLabel(v)));
      }
      svg.append(node('text',{x:start===end?(left+right)/2:left,y:161,'text-anchor':start===end?'middle':'start'},dateLabel(visible[0].date)));
      if(start!==end)svg.append(node('text',{x:right,y:161,'text-anchor':'end'},dateLabel(visible.at(-1).date)));
      let outline='';
      for(const [i,[xx,yy]] of coordinates.entries())outline+=i===0?'M'+xx+' '+yy:key==='best'?'H'+xx+'V'+yy:'L'+xx+' '+yy;
      if(coordinates.length>1)svg.append(node('path',{d:outline,class:'hcp-curve'}));
      band=node('line',{y1:top,y2:bottom,class:'hcp-band'});svg.append(band);
      // Keep a very large archive responsive: all points remain selectable via
      // the slider, while tiny markers are omitted if too dense to see.
      if(coordinates.length<=180)for(const [xx,yy] of coordinates)svg.append(node('circle',{cx:xx,cy:yy,r:2.4,class:'hcp-dot'}));
      cursor=node('circle',{r:5.6,class:'hcp-cursor'});svg.append(cursor);
      svg.addEventListener('click',e=>{
        const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
        const matrix=svg.getScreenCTM();if(!matrix)return;
        const pos=p.matrixTransform(matrix.inverse());
        let hit=0,min=Infinity;
        for(const [i,[xx,yy]] of coordinates.entries()){
          const dist=(pos.x-Number(xx))**2+(pos.y-Number(yy))**2;
          if(dist<=min){hit=i;min=dist;}
        }
        pick(hit);
      });
      plot.replaceChildren(svg);
    }
    function render(restorePoint=false) {
      const key=sel.value,official=key==='official',index=['all','qualifying','nonqualifying'].includes(key);
      const rangeFrom=from.value,rangeTo=to.value,reversed=rangeFrom&&rangeTo&&rangeFrom>rangeTo;
      const prior=restorePoint?viewPreferences.point:null;
      viewPreferences={key,from:rangeFrom,to:rangeTo,point:null};
      const rows=reversed?[]:inPeriod(sets[key],rangeFrom,rangeTo);
      const scores=reversed?[]:inPeriod(sets.sd,rangeFrom,rangeTo);
      visible=rows;
      updates.textContent=reversed?L('Das Startdatum liegt nach dem Enddatum.','The start date is after the end date.'):
        official?L('Offiziell · Aus deinem DGV-Import, keine Live-Abfrage.','Official · From your DGV import, not fetched live.'):
        index?L('Inoffiziell · Golfbag berechnet jeden Stand chronologisch mit der bestehenden Handicap-Engine.','Unofficial · Golfbag calculates each value in date order using the existing handicap engine.'):
        L('Spielstatistik · Ursprüngliche Score Differentials vor späteren ESR-Anpassungen, kein Handicap-Index.','Playing statistics · Original Score Differentials before later ESR adjustments, not a handicap index.');
      if(!reversed&&key==='nonqualifying')updates.textContent+=' '+L('In dieser Ansicht zählen auch Runden ohne Kennzeichnung.','This view also includes rounds without a category.');
      if(!reversed&&['avg5','avg10'].includes(key))updates.textContent+=' '+L('Frühere Runden können zum gleitenden Mittel beitragen.','Earlier rounds may contribute to the rolling average.');
      if(!reversed&&key==='best')updates.textContent+=' '+L('Die Linie zeigt den bis dahin erreichten persönlichen Bestwert.','The line shows the personal best achieved by that date.');
      const s=summary(rows,scores);
      const trend=s.change==null?'–':s.change<0?'↓ −'+numeric(-s.change):s.change>0?'↑ +'+numeric(s.change):'→ '+numeric(0);
      metrics.replaceChildren(metric(L('Letzter Wert','Last value'),valueLabel(s.current)),metric(L('Tendenz · Punkte','Trend · points'),trend,s.change<0?'hcp-trend-better':s.change>0?'hcp-trend-worse':''),metric(L('Bester SD im Zeitraum','Best SD in period'),valueLabel(s.best?.value)));
      inspector.hidden=!rows.length;
      help.hidden=!rows.length;
      if(!rows.length) {
        plot.replaceChildren(text('p',reversed?L('Bitte korrigiere den Zeitraum.','Please correct the date range.'):
          L('Keine Werte für diese Ansicht im gewählten Zeitraum.','No values for this view in the selected date range.')));
        return;
      }
      position.max=String(rows.length-1);
      position.disabled=rows.length===1;
      draw(key);
      const remembered=prior?rows.findIndex(p=>p.date+'|'+(p.round?.key||'')===prior):-1;
      pick(remembered<0?rows.length-1:remembered);
    }
    sel.onchange=from.onchange=to.onchange=()=>render();
    position.oninput=()=>pick(Number(position.value));
    render(true);
  }
  return {series,inPeriod,summary,mount};
});
