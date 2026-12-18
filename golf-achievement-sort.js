/* Chronological presentation of personal achievements. Never modifies stored dates. */
(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('./whs-engine.js'):root.GolfbagWHS);
 if(typeof module==='object'&&module.exports)module.exports=api;else root.GolfAchievementSort=api;
})(globalThis,function(W){
 'use strict';
 const dateKey=value=>{
  const s=String(value??'').trim();
  return W.date(s)||(/^[1-9]\d{3}(?:-(?:0[1-9]|1[0-2]))?$/.test(s)?s:'');
 };
 const compareRows=(a,b)=>dateKey(b.date).localeCompare(dateKey(a.date))||
  (Number(a.hole)||0)-(Number(b.hole)||0);
 const ordered=rows=>rows.slice().sort(compareRows);
 function groups(rows,byDate=false){
  const sorted=rows.map(g=>({...g,rows:ordered(g.rows)}));
  return sorted.sort((a,b)=>(byDate?
   dateKey(b.rows[0]?.date).localeCompare(dateKey(a.rows[0]?.date)):
   b.rows.length-a.rows.length)||a.name.localeCompare(b.name));
 }
 return {dateKey,compareRows,ordered,groups};
});
