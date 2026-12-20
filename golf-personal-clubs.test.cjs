'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const app=require('./golf-personal-clubs.js');
const now=Date.UTC(2026,11,20), day=86400000;
const club=(shots=[],over={})=>({id:'driver',type:'driver',brand:'Test',model:'Model',loft:10.5,reference:220,shots,...over});
const gps=(d,i,over={})=>({id:'shot-'+i,source:'gps',time:now-i*day,meters:d,startAccuracy:4,endAccuracy:4,...over});
const manual=(d,i)=>({id:'manual-'+i,source:'manual',time:now+i*day,meters:d});
test('club backup validates constraints, identity and duplicate shot evidence',()=>{
  assert.equal(app.validateClubs([club([manual(224,0)])]),true);
  assert.equal(app.validateClubs([club(),club()]),false);
  assert.equal(app.validateClubs([club([gps(220,0),gps(221,0)])]),false);
  assert.equal(app.validateClubs([club([], {type:'__proto__'})]),false);
  assert.equal(app.validateClubs([club([], {model:''})]),false);
  assert.equal(app.validateClubs([club([], {reference:'220'})]),false);
  assert.equal(app.validateClubs([club([gps(10,0,{startAccuracy:9})])]),false);
  assert.equal(app.validateClubs([club([gps(230,0,{position:[18,-69]})])]),false);
});
test('club metrics are based on evidence, not the personal estimate',()=>{
  const c=club([manual(90,0),manual(100,1),gps(170,2)]);
  const {count,average,typical,max,trend}=app.statistics(c);
  assert.deepEqual({count,average,typical,max,trend},{count:3,average:120,typical:100,max:170,trend:null});
  assert.equal(app.statistics(club()).typical,null);
});
test('trend compares last 5 with previous 5',()=>{
  const c=club(Array.from({length:10},(_,i)=>manual(i<5?100:120,i)));
  const st=app.statistics(c);
  assert.equal(st.trend,20);
  assert.equal(st.timeline.at(-1).mean5,120);
  assert.equal(st.timeline[3].mean5,null);
});
test('caddie suggests a club only for a nearby target with enough accurate real GPS shots',()=>{
  const shots=[221,232,227,225,225].map((d,i)=>gps(d,i+1));
  assert.equal(app.recommendation([club(shots)],230,now).club.id,'driver');
  assert.equal(app.recommendation([club(shots.slice(0,4))],225,now),null);
  assert.equal(app.recommendation([club(shots)],180,now),null);
  assert.equal(app.recommendation([club(shots)],null,now),null);
  assert.equal(app.recommendation([club(shots,{type:'putter'})],225,now),null);
  assert.equal(app.recommendation([club(shots.map(s=>({...s,startAccuracy:12})))],225,now),null);
  assert.equal(app.recommendation([club(shots.map(s=>({...s,time:s.time-365*day})))],225,now),null);
  assert.equal(app.recommendation([club(shots.map((s,i)=>manual(s.meters,i)))],225,now),null);
  assert.equal(app.recommendation([club([110,160,225,270,310].map((d,i)=>gps(d,i+1)))],225,now),null);
});
test('shot logging is immutable and rejects insufficient measurement confidence',()=>{
  const c=club(), a=[c];
  const s=app.gpsShot({distance:230,startAccuracy:8,endAccuracy:9},now,'valid-shot');
  const b=app.addShot(a,'driver',s);
  assert.equal(a[0].shots.length,0);
  assert.equal(b[0].shots.length,1);
  assert.equal(app.addShot(b,'driver',s),null);
  assert.equal(app.addShot(a,'other',s),null);
  assert.equal(app.gpsShot({distance:7,startAccuracy:4,endAccuracy:4},now),null);
  assert.equal(app.gpsShot({distance:230,startAccuracy:4,endAccuracy:24},now),null);
});
