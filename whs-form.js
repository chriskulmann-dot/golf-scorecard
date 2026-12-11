/* Read-only statistics, using the same chronological, deduplicated WHS rows. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.GolfbagForm=api;
})(globalThis,()=>{
  const average=rows=>rows.reduce((sum,row)=>sum+row.result.sd,0)/rows.length;
  const rounded=value=>Math.round(Math.abs(value)*10+1e-9)/10*Math.sign(value)||0;
  function analyze(group){
    // The original SD remains on result.sd; ESR applies to the index, not the played result.
    const rows=group.rounds.filter(x=>!x.result.reason&&Number.isFinite(x.result.sd));
    const n=rows.length;
    const windows=[5,10,20].map(size=>{
      const current=n>=size?average(rows.slice(-size)):null;
      const previous=n>=2*size?average(rows.slice(-2*size,-size)):null;
      return {size,current,previous,delta:previous==null?null:rounded(current-previous)};
    });
    const best=rows.reduce((b,r)=>!b||r.result.sd<b.result.sd?r:b,null);
    const known=rows.filter(x=>Number.isFinite(x.result.playHI));
    const below=known.filter(x=>x.result.sd<x.result.playHI).length;
    const rolling=rows.map((_,i)=>i<4?null:average(rows.slice(i-4,i+1)));
    return {rows,windows,best,known:known.length,below,rolling};
  }
  return {analyze};
});
