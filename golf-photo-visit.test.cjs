const {test}=require('node:test');
const a=require('node:assert/strict'),P=require('./golf-photo-visit');
function fixture(little=true,{date='2026:02:20 10:15:00',coords=true}={}){
 const b=Buffer.alloc(270),u16=(i,n)=>little?b.writeUInt16LE(n,i):b.writeUInt16BE(n,i),u32=(i,n)=>little?b.writeUInt32LE(n,i):b.writeUInt32BE(n,i);
 b.write(little?'II':'MM');u16(2,42);u32(4,8);u16(8,coords?2:1);
 function entry(i,tag,type,count,value){u16(i,tag);u16(i+2,type);u32(i+4,count);if(typeof value==='string')b.write(value,i+8);else u32(i+8,value);}
 entry(10,0x8769,4,1,40);if(coords)entry(22,0x8825,4,1,62);
 u16(40,1);entry(42,0x9003,2,20,124);b.write(date,124);
 u16(62,4);entry(64,1,2,2,'N');entry(76,2,5,3,150);entry(88,3,2,2,'W');entry(100,4,5,3,180);
 const rat=(i,v,den=1)=>{u32(i,v);u32(i+4,den);};
 rat(150,25);rat(158,48);rat(166,0);
 rat(180,80);rat(188,12);rat(196,0);
 return b;
}
function jpeg(b){const head=Buffer.from([255,216,255,225,0,0]);head.writeUInt16BE(8+b.length,4);return Buffer.concat([head,Buffer.from('Exif\0\0'),b,Buffer.from([255,217])]);}
function png(b){const chunk=Buffer.alloc(8);chunk.writeUInt32BE(b.length,0);chunk.write('eXIf',4);return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk,b,Buffer.alloc(4)]);}
function webp(b){const head=Buffer.alloc(20);head.write('RIFF');head.writeUInt32LE(12+b.length,4);head.write('WEBPEXIF',8);head.writeUInt32LE(b.length,16);return Buffer.concat([head,b]);}
test('reads original camera date and GPS from both TIFF byte orders in JPEG/PNG/WebP',()=>{
 for(const f of [jpeg,png,webp])for(const endian of [true,false])a.deepEqual(P.exif(f(fixture(endian))),{date:'2026-02-20',point:[25.8,-80.2]});
});
test('malformed, unrecognized, or missing fields never produce fake positions or dates',()=>{
 a.deepEqual(P.exif(jpeg(fixture(false,{date:'2026:02:30 10:15:00',coords:false}))),{date:'',point:null});
 a.deepEqual(P.exif(Buffer.from('Exif\0\0 not an image')),{date:'',point:null});
 a.deepEqual(P.exif(jpeg(fixture()).subarray(0,84)),{date:'',point:null});
 a.deepEqual(P.exif(jpeg(fixture(true,{coords:false}))),{date:'2026-02-20',point:null});
 const broken=fixture();broken.writeUInt32LE(0xffffffff,24+6);a.equal(P.exif(jpeg(broken)).point,null);
 assertFuzz();
});
function assertFuzz(){
 const b=jpeg(fixture());
 for(let i=0;i<b.length;i++) {const copy=Buffer.from(b);copy[i]^=255;a.doesNotThrow(()=>P.exif(copy));}
}
test('nearby candidates only, with safe coordinate and duplicate handling',()=>{
 const list=[
 {name:'Open A',coords:[25.81,-80.2],city:'X',country:'USA'},
 {name:'Open A',coords:[25.811,-80.2],city:'X',country:'USA',personal:true},
 {name:'Open B',coords:[25.819,-80.2],city:'Y',country:'USA'},
 {name:'Far',coords:[50,-80.2]},
 {name:'Fake',coords:[null,null]}];
 const out=P.candidates([25.8,-80.2],list);
 a.deepEqual(out.map(x=>x.name),['Open A','Open B']);a.equal(out[0].personal,true);
 a.ok(P.distance([2,179.99],[2,-179.99])<3);
 a.equal(list[0].distanceKm,undefined);
});
test('only exact known dates block photo duplicates; earlier and partial history is visible',()=>{
 const prior=[{name:'Tierra del Sol',country:'Aruba',date:'2026-04-05'},{name:'Tierra del Sol',country:'Aruba',date:'2025'}];
 const plan={name:'Tierra Del Sol',country:'Aruba',date:'2026-04-05'};
 a.equal(P.matchingHistory(prior,plan).length,2);a.equal(P.duplicate(prior,plan),prior[0]);a.equal(P.duplicate(prior,{...plan,date:''}),null);
});
module.exports={fixture,jpeg};
