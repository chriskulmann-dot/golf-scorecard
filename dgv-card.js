/* Scorecard recognition and conservative, read-only archive planning. */
(function(root,f){const v=f();if(typeof module==='object'&&module.exports)module.exports=v;else root.GolfbagDGVCard=v})(globalThis,()=>{
'use strict';
const canon=s=>String(s??'').normalize('NFKD').replace(/\p{M}+/gu,'').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
const club=s=>canon(s).replace(/\b(e v|gmbh)\b/g,'').replace(/\s+/g,' ').trim();
const missing=v=>v==null||v==='';
function date(v){
  const s=String(v??'').trim(),m=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  const d=m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):s;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return '';
  const time=Date.parse(d+'T00:00:00Z');
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===d?d:'';
}
function num(v,lo,hi,integer=false){
  if(missing(v)||!/^[-+]?\d+(?:[.,]\d+)?$/.test(String(v).trim()))return null;
  const n=Number(String(v).trim().replace(',','.'));
  return n>=lo&&n<=hi&&(!integer||Number.isInteger(n))?n:null;
}
const score=v=>String(v??'').trim().toUpperCase()==='X'?'X':num(v,1,99,true);
const hcp=v=>/^\s*\+/.test(String(v))?num(String(v).replace('+','-'),-10,54):num(v,-10,54);
const labels={
  no:/^(loch(?:nummer)?|bahn(?:nummer)?|hole(?: no)?|locher)$/,
  par:/^par$/,
  si:/^(?:si|hci|hcp|stroke index|handicap(?: index)?|vorgabe|vorgaben|schwierigkeitsgrad)$/,
  strokes:/^(?:score|scores|mein score|schlage|schlagzahl|gespielte schlage|tatsachliche schlage|actual strokes|gross strokes|strokes)$/,
  allowance:/^(?:vorgabeschlage|vorgaben schlage|vorgabenschlage|erhaltene schlage|handicapschlage|handicap strokes|strokes received)$/,
  adjusted:/^(?:gbe|gewertetes brutto(?:ergebnis)?|adjusted gross(?: score)?)$/
};
const field=s=>Object.keys(labels).find(k=>labels[k].test(canon(s)))??'';
const read=(k,v)=>k==='strokes'?score(v):k==='par'?num(v,3,6,true):k==='si'?num(v,1,18,true):
  k==='allowance'?num(v,-6,12,true):k==='adjusted'?num(v,1,99,true):num(v,1,18,true);
const newHole=no=>({no,par:null,si:null,strokes:null,allowance:null,adjusted:null});
function fields(line){
  // Keep totals out of the per-hole columns. Never infer a number for a blank or dash.
  const s=line.trim().replace(/\s*[:：|]\s*/g,' | '),m=s.match(/^(.*?)(?=\s*(?:\|\s*)?\s(?:[-+]?\d+|[xX—–-])(?:\s|\||$))/);
  if(!m)return null;
  const label=field(m[1].replace(/\|/g,'').trim());
  const values=s.slice(m[1].length).trim().split(/[\s|]+/).filter(Boolean);
  return label&&values.every(v=>/^[-+]?\d+$|^[Xx–—-]$/.test(v))?{label,values}:null;
}
function hole19Header(lines){
  if(!lines.some(l=>/^hole\s*19(?:\s*[®™])?$/i.test(l)))return null;
  const found=[];
  for(let i=1;i<lines.length;i++){
    const m=lines[i].match(/^(9|18)\s+(?:holes?|löcher|loecher|loch)\s+par\s*[:|]\s*(\d{2,3})\s+tee\s*[:|]\s*(.+)$/i);
    if(!m)continue;
    const count=Number(m[1]),par=num(m[2],count*3,count*6,true);
    const preceding=lines[i-1],name=preceding.match(/^(.+?)\s*\((9|18)\)(?:\s+\d{1,3}[^\p{L}\d]*)?\s*$/u);
    const tee=m[3].split(/\s+\d{3,5}(?:[.,]\d+)?(?:\s|$)/)[0].trim();
    if(!name||Number(name[2])!==count||par==null||!/[\p{L}]{2}/u.test(tee))continue;
    found.push({club:name[1].trim(),tee,count,par});
  }
  return new Set(found.map(v=>JSON.stringify(v))).size===1?found[0]:null;
}
function courseSuggestions(name,courses,key=club){
  const q=key(name),tokens=v=>club(v).split(' ').filter(x=>x&&!['golf','golfclub','club','golfplatz','golfpark','course'].includes(x));
  const terms=tokens(name),exact=courses.filter(c=>[c.name,...(c.aliases||[])].some(n=>key(n)===q));
  if(!q)return courses.slice();
  if(exact.length)return exact;
  if(!terms.length)return [];
  return courses.filter(c=>[c.name,...(c.aliases||[])].some(n=>{
    const words=tokens(n);
    return terms.every(term=>words.some(word=>word===term||(term.length>=4&&word.startsWith(term))));
  }));
}
function decode(text,history=[]){
  const lines=String(text??'').slice(0,150000).split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
  const res={club:'',event:'',date:'',tee:'',country:'',city:'',architect:'',hcp:'',cr:'',slope:'',ph:'',gbe:'',roundType:'',holes:[]};
  const tag=(re)=>{
    const found=lines.map(l=>l.match(re)?.[1]?.trim()).filter(Boolean);
    return new Set(found).size===1?found[0]:'';
  };
  res.club=tag(/^(?:Golfplatz|Golfclub|Anlage|Course)\s*[:|]\s*(.+)$/i);
  res.event=tag(/^(?:Turnier(?:name)?|Wettspiel|Veranstaltung|Tournament|Event)\s*[:|]\s*(.+)$/i);
  res.date=date(tag(/^(?:Datum|Spieldatum|Date|Gespielt am)\s*[:|]?\s*((?:\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d\d-\d\d))$/i))
    ||date(tag(/^(\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d\d-\d\d)$/));
  const summary=hole19Header(lines);
  if(summary){res.club=summary.club;res.hole19=summary;}
  res.tee=tag(/^(?:Abschlag|Tee(?:s)?)\s*[:|]\s*(.+)$/i);
  if(summary)res.tee=summary.tee;
  res.country=tag(/^(?:Land|Country)\s*[:|]\s*(.+)$/i);
  res.city=tag(/^(?:Ort|Location|City)\s*[:|]\s*(.+)$/i);
  res.architect=tag(/^(?:Architekt(?:en)?|Golfplatzarchitekt|Course Architect|Architect(?:s)?)\s*[:|]\s*(.+)$/i);
  for(const [key,re] of Object.entries({
    hcp:/\b(?:HCPI|Handicap-Index|Handicap Index)\s*[:=]?\s*([+-]?\d{1,2}(?:[.,]\d)?)(?=\s|$)/i,
    cr:/\b(?:CR|Course Rating)\s*[:=]?\s*(\d{2}(?:[.,]\d)?)(?=\s|$)/i,
    slope:/\bSlope(?: Rating)?\s*[:=]?\s*(\d{2,3})(?=\s|$)/i,
    ph:/\b(?:PH|Playing Handicap|Spielhandicap)\s*[:=]?\s*(-?\d{1,3})(?=\s|$)/i,
    gbe:/^(?:GBE|Gewertetes Brutto(?:ergebnis)?|Adjusted Gross(?: Score)?)\s*[:=]?\s*(\d{1,3})\s*$/i
  }))res[key]=tag(re);
  const exact=new Set(lines.map(canon));
  const recognizeName=(key,project,keyfn=canon)=>{
    if(res[key])return;
    const names=new Map(history.map(project).filter(Boolean).map(s=>[keyfn(s),s]));
    const matches=[...names].filter(([key])=>key&&[...exact].some(line=>keyfn(line)===key));
    if(matches.length===1)res[key]=matches[0][1];
  };
  recognizeName('club',r=>r.club,club);recognizeName('event',r=>r.event);
  const rows=new Map();let horizontal=null,vertical=null,ambiguous=false;
  function apply(n,k,value){
    if(value==null)return;
    if(!rows.has(n))rows.set(n,newHole(n));
    const row=rows.get(n);
    if(!missing(row[k])&&row[k]!==value){ambiguous=true;return;}
    row[k]=value;
  }
  for(const line of lines){
    const parts=line.split(/\s*\|\s*|\s{2,}|\t+/).filter(Boolean);
    const schema=parts.map(field);
    if(schema[0]==='no'&&schema.includes('par')&&(schema.includes('strokes')||schema.includes('adjusted')||schema.includes('si'))&&new Set(schema.filter(Boolean)).size===schema.filter(Boolean).length){
      vertical=schema;horizontal=null;continue;
    }
    if(vertical&&parts.length===vertical.length&&num(parts[0],1,18,true)!=null){
      const n=Number(parts[0]);for(let i=1;i<parts.length;i++)if(vertical[i])apply(n,vertical[i],read(vertical[i],parts[i]));continue;
    }
    // Single-space vertical OCR only when the entire heading is explicit and unambiguous.
    const vh=line.match(/^(?:Loch|Bahn|Hole)\s+Par\s+(?:(?:SI|HCP|Vorgabe|Stroke Index)\s+)?(?:Score|Schläge|Schlagzahl|Strokes)(?:\s+(?:GBE|Adjusted Gross))?$/i);
    if(vh){
      vertical=['no','par',...(/\b(?:SI|HCP|Vorgabe|Stroke Index)\b/i.test(line)?['si']:[]),'strokes',...(/GBE|Adjusted Gross/i.test(line)?['adjusted']:[])];
      horizontal=null;continue;
    }
    if(vertical){
      const tokens=line.split(/\s+/);
      if(tokens.length===vertical.length&&num(tokens[0],1,18,true)!=null&&tokens.slice(1).every(t=>/^[-+]?\d+$|^[Xx–—-]$/.test(t))){
        for(let i=1;i<tokens.length;i++)if(vertical[i])apply(+tokens[0],vertical[i],read(vertical[i],tokens[i]));continue;
      }
      vertical=null;
    }
    const f=fields(line);if(!f)continue;
    if(f.label==='no'){
      horizontal=f.values.map(v=>read('no',v));
      if(![9,18].includes(horizontal.length)||horizontal.some((n,i)=>n==null||n!==horizontal[0]+i)||![1,10].includes(horizontal[0]))horizontal=null;
      continue;
    }
    if(horizontal&&[horizontal.length,horizontal.length+1].includes(f.values.length)){
      for(let i=0;i<horizontal.length;i++)apply(horizontal[i],f.label,read(f.label,f.values[i]));
      if(f.label==='adjusted'&&f.values.length===horizontal.length+1&&!res.gbe)res.gbe=num(f.values.at(-1),9,999,true)??'';
    }
  }
  // The Golf.de live scoring screen labels one hole and its own score separately.
  // Never read the playing allowance or SI as the score.
  if(!rows.size){
    const headers=lines.map(canon);
    const foot=headers.findIndex(l=>/^(loch|bahn) par chcp hcp$/.test(l));
    const own=headers.findIndex(l=>/^mein score(?: |$)/.test(l));
    if(foot>own&&own>=0){
      const values=lines[foot+1]?.match(/^\s*(\d{1,2})\s+([3-6])\s+(-?\d)\s+(\d{1,2})\s*$/);
      const standalone=lines.slice(own+1,foot).filter(l=>/^\d{1,2}$|^X$/i.test(l));
      if(values&&standalone.length===1){
        const n=read('no',values[1]);
        if(n!=null)for(const [k,v] of Object.entries({par:values[2],allowance:values[3],si:values[4],strokes:standalone[0]}))apply(n,k,read(k,v));
      }
    }
  }
  if(!ambiguous)res.holes=[...rows.values()].sort((a,b)=>a.no-b.no);
  return {draft:res,ambiguous};
}
// Layout-aware OCR/PDF: a missing cell must not shift all later scores.
function layoutText(lines){
  let anchors=null,total=null;
  return lines.map(line=>{
    const sorted=[...line].sort((a,b)=>a.x-b.x),cells=sorted.flatMap(item=>{
      const words=[...item.text.matchAll(/[^\s|]+/g)];
      return words.map(m=>({text:m[0],x:item.x+item.w*(m.index+m[0].length*.5)/item.text.length}));
    });
    if(!cells.length)return '';
    const compact=sorted.map(v=>v.text).join(' ').trim();
    const padded=sorted.map((v,i)=>i&&v.x-sorted[i-1].x-sorted[i-1].w>Math.max(5,(v.h||10)*.65)?'  '+v.text:(i?' ':'')+v.text).join('').trim();
    const start=cells.findIndex(c=>/^(?:\d{1,2})$/.test(c.text));
    const prefix=end=>cells.slice(0,end).map(c=>c.text).join(' ');
    if(start>0&&field(prefix(start))==='no'){
      const nums=cells.slice(start).filter(c=>/^\d{1,2}$/.test(c.text));
      if([9,18].includes(nums.length)&&[1,10].includes(+nums[0].text)&&nums.every((c,i)=>+c.text===+nums[0].text+i)){
        anchors=nums;const end=cells.at(-1);
        total=/^(?:gesamt|total|summe)$/i.test(end.text)?end.x:null;
        return 'Loch '+nums.map(c=>c.text).join(' ');
      }
      anchors=null;
    }
    const i=cells.findIndex(c=>/^[-+]?\d+$|^[Xx–—-]$/.test(c.text));
    const label=i>0?field(prefix(i)):'';
    if(!anchors||!label||label==='no')return padded||compact;
    const limit=Math.min(...anchors.slice(1).map((a,j)=>a.x-anchors[j].x))*.48;
    if(!(limit>0))return padded;
    const hits=anchors.map(()=>[]),last=[];
    for(const c of cells.slice(i)){
      if(!/^[-+]?\d+$|^[Xx–—-]$/.test(c.text))continue;
      const closest=anchors.reduce((j,a,k)=>Math.abs(a.x-c.x)<Math.abs(anchors[j].x-c.x)?k:j,0);
      if(Math.abs(anchors[closest].x-c.x)<=limit)hits[closest].push(c.text);
      else if(total!=null&&Math.abs(total-c.x)<=limit)last.push(c.text);
    }
    if(!hits.some(h=>h.length===1))return padded;
    return prefix(i)+' '+hits.map(h=>h.length===1?h[0]:'–').join(' ')+(label==='adjusted'&&last.length===1?' '+last[0]:'');
  }).join('\n');
}
function historyFor(data,owner){
  const rows=[],meta=r=>r.dgvRound||{};
  for(const a of data.archive||[])if(a.ownerId===owner&&a.c?.name){
    const d=meta(a);rows.push({kind:'archive',a,club:a.c.name,date:date(a.date),event:d.eventName||d.tournamentName||a.dgvCardImport?.event||a.eventName||a.tournamentName||'',
      tee:a.c.tee,cr:a.c.cr,slope:a.c.slope,hcp:a.hcp,ph:a.ph,gbe:d.scorecardTotals?.adjustedGross??a.dgvCardImport?.gbe,
      country:a.c.country,roundType:a.roundType});
  }
  for(const h of data.dgvHistory||[])if(h.ownerId===owner&&h.club)rows.push({...h,date:date(h.date),kind:'sheet',roundType:h.format==='RPR'?'rpr':'tournament',gbe:h.holes===18?h.gbe:null});
  for(const h of data.dgvExchangeHistory||[])if(h.ownerId===owner&&h.courseName)rows.push({kind:'history',club:h.courseName,date:date(h.date),event:h.eventName,hcp:h.handicapIndex});
  return rows;
}
function candidate(d,rows){
  if(!d.club||!d.date&&!d.event)return null;
  const same=rows.filter(r=>club(r.club)===club(d.club)&&(!d.date||r.date===d.date)&&
    (!d.event||canon(r.event)===canon(d.event))&&(!d.tee||!r.tee||canon(r.tee)===canon(d.tee)));
  // Sources may describe the same round. More than one row in any source is ambiguous.
  if(!same.length||new Set(same.map(r=>r.date)).size!==1||['archive','sheet','history'].some(k=>same.filter(r=>r.kind===k).length>1))return null;
  const identityEvents=new Set(same.map(r=>canon(r.event)).filter(Boolean));
  if(identityEvents.size>1)return null;
  const fill={};
  for(const k of ['date','event','tee','cr','slope','hcp','ph','gbe','country','roundType']){
    const values=same.map(r=>r[k]).filter(v=>!missing(v));
    if(missing(d[k])&&values.length&&new Set(values.map(String)).size===1)fill[k]=values[0];
  }
  return fill;
}
function plan(d,data,owner){
  if(!owner||owner!==data.profile?.id)return {code:'profile'};
  const cd=date(d.date),name=String(d.club||'').trim();
  if(!name||!cd)return {code:'required'};
  const n=d.holes.length,offset=n===9&&d.holes[0]?.no===10?9:0;
  if(![9,18].includes(n)||d.holes.some((h,i)=>h.no!==i+1+offset))return {code:'layout'};
  for(const [key,validate] of Object.entries({hcp,cr:v=>num(v,20,90),slope:v=>num(v,55,155,true),ph:v=>num(v,-20,100,true),gbe:v=>num(v,9,999,true)})){
    if(!missing(d[key])&&validate(d[key])==null)return {code:'number'};
  }
  if(d.holes.some(h=>['par','si','strokes','allowance','adjusted'].some(k=>!missing(h[k])&&read(k,h[k])==null)))return {code:'number'};
  if(!d.holes.some(h=>score(h.strokes)!=null))return {code:'scores'};
  const indices=d.holes.map(h=>read('si',h.si)).filter(v=>v!=null);
  if(new Set(indices).size!==indices.length)return {code:'indices'};
  const similar=(data.archive||[]).filter(a=>a.ownerId===owner&&date(String(a.date||'').slice(0,10))===cd&&club(a.c?.name)===club(name));
  if(similar.length>1)return {code:'conflict'};
  if(similar.length){
    const a=similar[0],stored=historyFor({archive:[a]},owner)[0],m=a.dgvRound?.holeCount??a.holeCount??(a.scores.length===9?9:18);
    const side=a.nineSide==='back'||m===9&&a.dgvRound?.holes?.[0]?.number===10?9:0;
    if(m!==n||side!==offset||
      d.event&&stored.event&&canon(d.event)!==canon(stored.event)||d.tee&&stored.tee&&canon(d.tee)!==canon(stored.tee)||
      ['cr','slope'].some(k=>!missing(d[k])&&!missing(stored[k])&&Number(String(d[k]).replace(',','.'))!==Number(stored[k])))return {code:'conflict'};
    const scores=[...a.scores];let count=0;
    for(const h of d.holes){
      const i=scores.length===9?h.no-1-offset:h.no-1,given=score(h.strokes);
      const prev=score(scores[i]),j=a.c.pars?.length===n?h.no-1-offset:h.no-1;
      if(!missing(h.par)&&a.c.pars?.[j]!=null&&Number(h.par)!==Number(a.c.pars[j]))return {code:'conflict'};
      if(!missing(h.si)&&a.c.idx?.[j]!=null&&Number(h.si)!==Number(a.c.idx[j]))return {code:'conflict'};
      if(given==null)continue;
      const officialHole=a.dgvRound?.holes?.find(x=>x.number===h.no),official=score(officialHole?.strokes??(officialHole?.scoreStatus==='picked_up_or_struck'?'X':null));
      if(official!=null&&official!==given)return {code:'conflict'};
      if(prev!=null&&prev!==given)return {code:'conflict'};
      if(prev==null){if(!missing(scores[i]))return {code:'conflict'};scores[i]=given;count++;}
    }
    return count?{code:'merge',count,target:a,row:{...a,scores}}:{code:'duplicate'};
  }
  const meta={source:'Golf.de · reviewed file',event:d.event||'',gbe:num(d.gbe,9,999,true),
    ...(d.placeQid?{placeSource:'https://www.wikidata.org/wiki/'+d.placeQid}:{}),
    holeGBE:d.holes.map(h=>read('adjusted',h.adjusted)),strokesReceived:d.holes.map(h=>read('allowance',h.allowance))};
  const arr=(k,empty,fn)=>Array.from({length:18},(_,i)=>{const h=d.holes[i-offset];return h?(fn(h[k])??empty):empty;});
  return {code:'add',row:{ownerId:owner,player:data.profile.name,date:cd,holeCount:n,nineSide:offset?'back':'front',
    c:{name,tee:d.tee||'',country:d.country||'',location:d.city||'',architect:d.architect||'',cr:num(d.cr,20,90),slope:num(d.slope,55,155,true),pars:arr('par',null,v=>read('par',v)),idx:arr('si',null,v=>read('si',v))},
    hcp:hcp(d.hcp),ph:num(d.ph,-20,100,true),scores:arr('strokes','',score),dgvCardImport:meta,
    ...(['tournament','rpr','casual'].includes(d.roundType)?{roundType:d.roundType}:{})}};
}
const trim=v=>String(v??'').trim();
const placeName=v=>canon(v).replace(/\b(e v|gmbh)\b/g,'').replace(/\s+/g,' ').trim();
function matchingCourses(d,courses,key=placeName){
  const k=key(d.club);return k?courses.filter(c=>key(c.name)===k):[];
}
function coursePlan(d,courses,key=placeName,sameTee=(a,b)=>canon(a)===canon(b),countryKey=canon){
  const name=trim(d.club),tee=trim(d.tee),country=trim(d.country);
  if(!name||!tee)return {code:'courseRequired'};
  if(d.holes.length!==18||d.holes.some((h,i)=>h.no!==i+1))return {code:'courseLayout'};
  const pars=d.holes.map(h=>read('par',h.par)),idx=d.holes.map(h=>read('si',h.si));
  const cr=num(d.cr,20,90),slope=num(d.slope,55,155,true);
  if(cr==null||slope==null||pars.some(v=>v==null)||idx.some(v=>v==null)||new Set(idx).size!==18)return {code:'courseIncomplete'};
  const same=matchingCourses(d,courses,key);
  const knownCountries=new Set(same.map(c=>countryKey(c.country)).filter(Boolean));
  if(knownCountries.size>1&&!country)return {code:'courseAmbiguous'};
  const matches=same.filter(c=>(!country||!countryKey(c.country)||countryKey(c.country)===countryKey(country))&&sameTee(c.tee,tee));
  if(matches.some(c=>num(c.cr,20,90)!==cr||num(c.slope,55,155,true)!==slope||
    JSON.stringify(c.pars)!==JSON.stringify(pars)||JSON.stringify(c.idx)!==JSON.stringify(idx)))return {code:'courseConflict'};
  if(matches.length)return {code:'courseExists',course:matches[0]};
  return {code:'courseAdd',course:{name,tee,country,location:trim(d.city),architect:trim(d.architect),pars,idx,cr,slope,
    ...(d.placeQid?{placeSource:'https://www.wikidata.org/wiki/'+d.placeQid}:{})}};
}
function applyTee(d,c){
  const out={...d,holes:d.holes.map(h=>({...h}))};
  // Selection is explicit. Prefer reviewed/recognized readings; fill only blank cells.
  for(const [k,v] of Object.entries({country:c.country,city:c.location||c.city,architect:c.architect,tee:c.tee,cr:c.cr,slope:c.slope})){
    if(missing(out[k])&&!missing(v))out[k]=v;
  }
  for(const h of out.holes){
    if(missing(h.par)&&read('par',c.pars?.[h.no-1])!=null)h.par=c.pars[h.no-1];
    if(missing(h.si)&&read('si',c.idx?.[h.no-1])!=null)h.si=c.idx[h.no-1];
  }
  return out;
}
function achievements(d){
  const totals={played:0,pars:0,birdies:0,eagles:0,albatrosses:0,hio:0,strokes:0,complete:true};
  for(const h of d.holes){
    const v=score(h.strokes),p=read('par',h.par);
    if(!Number.isInteger(v)){totals.complete=false;continue;}
    totals.played++;totals.strokes+=v;
    if(v===1)totals.hio++;
    if(p!=null){const k=({0:'pars',1:'birdies',2:'eagles',3:'albatrosses'})[p-v];if(k)totals[k]++;}
  }
  return totals;
}
return {decode,layoutText,historyFor,candidate,plan,newHole,num,date,club,coursePlan,matchingCourses,courseSuggestions,applyTee,achievements};
});
