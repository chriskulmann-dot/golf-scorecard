#!/usr/bin/env node
/* Local monthly OpenGC refresh, from a reviewed, authorized complete export. */
const fs=require('node:fs'),{gunzipSync,gzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const G=require('./opengc-core.js');
const [input,output,previous]=process.argv.slice(2);
function load(path){
 if(fs.statSync(path).size>100e6)throw Error('Input exceeds 100 MB');
 const bytes=fs.readFileSync(path);
 const raw=bytes[0]===31&&bytes[1]===139?gunzipSync(bytes,{maxOutputLength:180e6}):bytes;
 return {bytes,value:JSON.parse(raw.toString('utf8'))};
}
try{
 if(!input||!output||!output.endsWith('.json.gz'))throw Error('Usage: node opengc-prepare.cjs SOURCE OUTPUT.json.gz [PREVIOUS.json.gz]');
 const {bytes,value}=load(input);
 if(value.schema===G.schema)throw Error('Provide the original complete upstream export');
 const catalog=G.build(value);
 if(!G.validate(catalog))throw Error('Invalid normalized catalog');
 let previousCount=null;
 if(previous){
  const old=load(previous).value;
  if(!G.validate(old)||Date.parse(catalog.exportedAt)<=Date.parse(old.exportedAt))throw Error('Previous catalog invalid or source export not newer');
  previousCount=old.courses.length;
 }
 const out={...catalog,courses:catalog.courses.map(c=>({...c,attribution:catalog.credits[c.credit]}))};
 const gz=gzipSync(JSON.stringify(out));
 fs.writeFileSync(output,gz,{flag:'wx'});
 console.log(JSON.stringify({exportedAt:catalog.exportedAt,previousCount,courses:catalog.courses.length,sources:catalog.credits.length,licenseUrl:G.license,sourceSHA256:createHash('sha256').update(bytes).digest('hex'),catalogSHA256:createHash('sha256').update(gz).digest('hex')},null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
