/* Small deterministic offline writers. Intentionally no formula or macro support. */
(function(root,make){const api=make();if(typeof module==='object'&&module.exports)module.exports=api;else root.GolfTabular=api;})(globalThis,function(){
'use strict';
const encoder=new TextEncoder();
const limit=96*1024*1024;
const bytes=v=>typeof v==='string'?encoder.encode(v):v;
const str=v=>['string','number','boolean'].includes(typeof v)?String(v):'';
const clean=s=>String(s).replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,'');
const xml=s=>clean(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
function csv(table,{locale='de'}={}){
 const sep=locale==='en'?',':';';
 function cell(v){
  if(finite(v))return (locale==='en'?String(v):String(v).replace('.',','));
  if(v===null||v===undefined||typeof v==='number')return '';
  const s=clean(str(v));
  // Do not let spreadsheet import interpret user-entered text as formulas.
  // Quoting by itself does not protect against that behavior.
  const safe=/^[\t\r\n]|^[\s\uFEFF]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/u.test(s)?"'"+s:s;
  return '"'+safe.replace(/"/g,'""')+'"';
 }
 return '\ufeff'+[table.headers,...table.rows].map(row=>row.map(cell).join(sep)).join('\r\n')+'\r\n';
}
const crcTable=Uint32Array.from({length:256},(_,i)=>{
 let v=i;
 for(let j=0;j<8;j++)v=v&1?0xedb88320^(v>>>1):v>>>1;
 return v>>>0;
});
function zip(entries){
 if(!Array.isArray(entries)||entries.length>65535)throw Error('Too many files');
 const parts=[],directory=[],names=new Set();let offset=0,centralSize=0;
 for(const [path,data] of entries){
  if(typeof path!=='string'||!path||names.has(path))throw Error('Invalid ZIP path');
  names.add(path);
  const name=bytes(path),body=bytes(data);
  if(!(body instanceof Uint8Array)||name.length>65535||offset+body.length>limit)throw Error('File too large');
  let c=0xffffffff;
  for(const b of body)c=crcTable[(c^b)&255]^(c>>>8);
  c=(c^0xffffffff)>>>0;
  const local=new Uint8Array(30+name.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x0800,true);l.setUint16(12,33,true);
  l.setUint32(14,c,true);l.setUint32(18,body.length,true);l.setUint32(22,body.length,true);l.setUint16(26,name.length,true);
  local.set(name,30);
  const central=new Uint8Array(46+name.length),d=new DataView(central.buffer);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x0800,true);d.setUint16(14,33,true);
  d.setUint32(16,c,true);d.setUint32(20,body.length,true);d.setUint32(24,body.length,true);
  d.setUint16(28,name.length,true);d.setUint32(42,offset,true);central.set(name,46);
  parts.push(local,body);directory.push(central);offset+=local.length+body.length;centralSize+=central.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);
 e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 if(offset+centralSize+22>limit)throw Error('File too large');
 const archive=new Uint8Array(offset+centralSize+22);let i=0;
 for(const part of [...parts,...directory,end]){archive.set(part,i);i+=part.length;}
 return archive;
}
const sheetNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageNS='http://schemas.openxmlformats.org/package/2006/relationships';
const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function col(n){let s='';for(n++;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+((n-1)%26))+s;return s;}
function xlsx(tables){
 if(!Array.isArray(tables)||!tables.length||tables.length>50)throw Error('Unsupported sheet count');
 const assigned=new Set(),names=tables.map((s,i)=>{
  const base=String(s.title??'Sheet').replace(/[\x00-\x1f\\/?*\[\]:']/g,' ').trim().slice(0,25)||'Sheet';
  let name=base,n=1;
  while(assigned.has(name.toLowerCase()))name=base+' '+(++n);
  assigned.add(name.toLowerCase());return name;
 });
 const path=i=>'worksheets/sheet'+(i+1)+'.xml';
 const types=header+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
  +'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
  +'<Default Extension="xml" ContentType="application/xml"/>'
  +'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
  +tables.map((_,i)=>'<Override PartName="/xl/'+path(i)+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>';
 const main=header+'<Relationships xmlns="'+packageNS+'"><Relationship Id="rId1" Type="'+relNS+'/officeDocument" Target="xl/workbook.xml"/></Relationships>';
 const workbook=header+'<workbook xmlns="'+sheetNS+'" xmlns:r="'+relNS+'"><sheets>'
  +names.map((name,i)=>'<sheet name="'+xml(name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
 const links=header+'<Relationships xmlns="'+packageNS+'">'
  +tables.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+relNS+'/worksheet" Target="'+path(i)+'"/>').join('')+'</Relationships>';
 const sheets=tables.map((t,i)=>{
  if(t.rows.length>=1048576||t.headers.length>16384)throw Error('Spreadsheet is too large');
  const body=[t.headers,...t.rows].map((values,j)=>{
   if(values.length>t.headers.length)throw Error('Invalid spreadsheet row');
   const cells=values.map((v,k)=>{
    const r=col(k)+(j+1);
    if(finite(v))return '<c r="'+r+'"><v>'+v+'</v></c>';
    if(typeof v==='boolean')return '<c r="'+r+'" t="b"><v>'+Number(v)+'</v></c>';
    if(typeof v!=='string')return '';
    const text=xml(v.slice(0,32767).replace(/_x[\da-fA-F]{4}_/g,m=>'_x005F_'+m.slice(1)));
    return '<c r="'+r+'" t="inlineStr"><is><t xml:space="preserve">'+text+'</t></is></c>';
   }).join('');
   return '<row r="'+(j+1)+'">'+cells+'</row>';
  }).join('');
  return ['xl/'+path(i),header+'<worksheet xmlns="'+sheetNS+'"><sheetData>'+body+'</sheetData></worksheet>'];
 });
 return zip([['[Content_Types].xml',types],['_rels/.rels',main],['xl/workbook.xml',workbook],['xl/_rels/workbook.xml.rels',links],...sheets]);
}
return Object.freeze({csv,zip,xlsx});
});
