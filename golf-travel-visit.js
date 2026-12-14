/* Manual visits are personal history, not scorecards. Dates retain their entered precision. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.GolfTravelVisit=api;
})(globalThis,function(){
'use strict';
const parse=(precision,value)=>{
 const s=String(value??'').trim();
 if(precision==='unknown')return {precision,value:''};
 if(precision==='year'&&/^[1-9]\d{3}$/.test(s))return {precision,value:s};
 if(precision==='month'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(s))return {precision,value:s};
 if(precision==='day'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(s)){
  const date=new Date(s+'T00:00Z');
  if(Number.isFinite(+date)&&date.toISOString().slice(0,10)===s)return {precision,value:s};
 }
 return null;
};
function when(row,W){
 const explicit=row?.travelWhen;
 if(explicit){const valid=parse(explicit.precision,explicit.value);if(valid)return valid;}
 return parse('day',W.date(row?.date))||parse('unknown');
}
function dateText(when,locale){
 if(!when?.value)return '';
 if(when.precision==='year')return when.value;
 const month=when.precision==='month';
 // The anchor is for formatting the recorded month, never a recorded day.
 const date=new Date(when.value+(month?'-01':'')+'T00:00Z');
 return new Intl.DateTimeFormat(locale,month?{year:'numeric',month:'long',timeZone:'UTC'}:{dateStyle:'medium',timeZone:'UTC'}).format(date);
}
function change(rows,owner,old,next){
 if(!owner||!Array.isArray(rows)||old&&(!rows.includes(old)||old.ownerId!==owner||old.kind!=='visit'))return null;
 if(next&&(next.ownerId!==owner||next.kind!=='visit'||!next.club?.trim()))return null;
 if(old)return rows.flatMap(r=>r===old?(next?[next]:[]):[r]);
 return next?[...rows,next]:null;
}
return {parse,when,dateText,change};
});
