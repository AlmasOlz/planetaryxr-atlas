import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateObserver,wrap360,angleDelta,moonDetails,moonPosition,moonPath,riseSet,phaseName} from '../js/moon-astronomy.js';
import {zonedParts,parseZoned,dayInterval,createTimeline,formatTime} from '../js/moon-time.js';
import {skyVector,manualFrame,sensorFrame,frameHeading,moonAlignment,rotateHeading,calibrationOffset,effectiveFov,projectMoon,pathSegments,mapPoint} from '../js/moon-projection.js';
import {createDevices} from '../js/moon-devices.js';
const near=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,`${a} ≈ ${b}`);
test('observer validates blanks, nonfinite and bounds; optional elevation defaults to sea level',()=>{
 assert.deepEqual(validateObserver('43.2','76.8',''),{latitude:43.2,longitude:76.8,elevation:0});
 for(const args of [['',0],[0,''],[91,0],[-91,0],[0,181],[0,-181],['x',0],[0,0,Infinity],[0,0,-501],[0,0,10001]])assert.throws(()=>validateObserver(...args));
 assert.equal(validateObserver(-90,-180,-500).latitude,-90);
});
test('azimuth wraps clockwise N/E/S/W and uses shortest signed angle',()=>{
 assert.deepEqual([0,90,180,270,360,-90,721].map(wrap360),[0,90,180,270,0,270,1]);
 assert.equal(angleDelta(1,359),2);assert.equal(angleDelta(359,1),-2);
 for(const [az,want]of [[0,[0,1,0]],[90,[1,0,0]],[180,[0,-1,0]],[270,[-1,0,0]]])skyVector(az,0).forEach((v,i)=>near(v,want[i]));
});
test('Moon airless topocentric coordinates and illuminated fraction agree with 15 saved NASA/JPL Horizons samples',async()=>{
 const data=JSON.parse(await readFile(new URL('./fixtures/moon-horizons/reference.json',import.meta.url),'utf8'));
 assert.equal(data.cases.length,15);let above=0,below=0;
 for(const c of data.cases){const actual=moonDetails(Date.parse(c.timestamp),c.observer);near(angleDelta(actual.azimuth,c.expected.azimuth),0,.002);near(actual.altitude,c.expected.altitude,.002);near(actual.illuminated,c.expected.illuminated,.0001);actual.aboveHorizon?above++:below++;}
 assert.ok(above&&below);
});
test('elevation and observer parallax affect position; lunar phases retain documented meanings',()=>{
 const t=Date.parse('2026-11-17T12:00:00Z'),a=moonPosition(t,validateObserver(43,77,0)),b=moonPosition(t,validateObserver(43,77,5000));
 assert.notEqual(a.altitude,b.altitude);assert.notEqual(a.azimuth,moonPosition(t,validateObserver(-33,151)).azimuth);
 assert.equal(phaseName(0),'Жаңа Ай');assert.equal(phaseName(90),'Бірінші ширек');assert.equal(phaseName(180),'Толған Ай');assert.equal(phaseName(270),'Соңғы ширек');
});
test('rise/set excludes next local day and preserves genuine missing events',()=>{
 const start=Date.parse('2026-11-17T00:00Z'),end=start+86400000,o=validateObserver(89,0);
 assert.deepEqual(riseSet(o,start,end,()=>null),{rise:null,set:null});
 assert.deepEqual(riseSet(o,start,end,()=>({date:new Date(end)})),{rise:null,set:null});
 assert.deepEqual(riseSet(o,start,end,(_body,_observer,direction)=>direction===1?{date:new Date(start+3600000)}:null),{rise:start+3600000,set:null});
 const actual=riseSet(o,start,end);assert.equal(actual.rise,null);assert.equal(actual.set,null);
});
test('trajectory samples actual inclusive timestamps and does not bridge panoramic seam',()=>{
 const p=moonPath(validateObserver(43,77),0,86400000,96);assert.equal(p.length,97);assert.equal(p[96].timestamp,86400000);assert.ok(p.every((v,i)=>v.timestamp===i*900000));
 const seam=[{azimuth:179,altitude:20,aboveHorizon:true},{azimuth:181,altitude:20,aboveHorizon:true},{azimuth:190,altitude:21,aboveHorizon:true}];
 const lines=pathSegments(seam,0,1000,400);assert.equal(lines.length,1);assert.ok(lines.every(([a,b])=>Math.abs(a.x-b.x)<500));
});
test('panorama plots the marker and path on the same altitude grid from zenith to nadir',()=>{
 const points=[90,80,0,-60,-90].map(altitude=>({azimuth:32,altitude,aboveHorizon:altitude>=0}));
 for(const [width,height] of [[320,390],[900,470]]){
  const grid=points.map(p=>mapPoint(p,32,width,height));
  assert.ok(grid[0].y>0&&grid.at(-1).y<height);
  for(const [i,[a,b]] of pathSegments(points,32,width,height).entries()){
   near(a.x,width/2);near(a.y,grid[i].y);near(b.y,grid[i+1].y);
   assert.ok(a.y<b.y);
  }
  near(grid[2].y,(grid[0].y+grid.at(-1).y)/2);
 }
});
test('UTC instant round trips in Kazakhstan and across midnight without double offset',()=>{
 const parsed=parseZoned('2026-11-18','00:30','Asia/Qyzylorda');assert.equal(new Date(parsed.timestamp).toISOString(),'2026-11-17T19:30:00.000Z');
 assert.equal(zonedParts(parsed.timestamp,'Asia/Qyzylorda').date,'2026-11-18');assert.equal(zonedParts(parsed.timestamp,'UTC').time,'19:30');assert.ok(formatTime(parsed.timestamp,'Asia/Qyzylorda').includes('00:30'));
 assert.equal(parseZoned('2026-11-17','19:30','UTC').timestamp,parsed.timestamp);
 for(const args of [['2026-02-30','12:00'],['2026-01-01','25:00'],['2026-01-01','12:80']])assert.throws(()=>parseZoned(...args,'UTC'));
});
test('local days follow DST, missing local times reject and folds are explicit',()=>{
 const spring=dayInterval('2026-03-08','America/New_York'),fall=dayInterval('2026-11-01','America/New_York');assert.equal(spring.end-spring.start,23*3600000);assert.equal(fall.end-fall.start,25*3600000);
 assert.throws(()=>parseZoned('2026-03-08','02:30','America/New_York'),/жоқ/);
 const folded=parseZoned('2026-11-01','01:30','America/New_York');assert.ok(folded.ambiguous);assert.equal(new Date(folded.timestamp).toISOString(),'2026-11-01T05:30:00.000Z');
 const midnightGap=dayInterval('2026-09-06','America/Santiago');assert.equal(zonedParts(midnightGap.start,'America/Santiago').time,'01:00');assert.equal(midnightGap.end-midnightGap.start,23*3600000);
 const lastDay=dayInterval('2100-12-31','UTC');assert.equal(new Date(lastDay.end).toISOString(),'2101-01-01T00:00:00.000Z');
 assert.equal(dayInterval(zonedParts(lastDay.end,'UTC').date,'UTC').start,lastDay.end);
 assert.equal(dayInterval('1899-12-31','UTC').end,Date.parse('1900-01-01T00:00Z'));
});
test('timeline separates current/simulation, keeps interval stable at midnight and stops playback at end',()=>{
 const t=createTimeline(Date.parse('2026-11-17T12:00Z'),'UTC'),initial=t.state.interval;
 t.tick(1000,Date.parse('2026-11-17T12:01Z'));assert.equal(t.state.mode,'now');assert.equal(t.state.timestamp,Date.parse('2026-11-17T12:01Z'));
 t.slide(1);assert.equal(t.state.mode,'simulation');assert.equal(zonedParts(t.state.timestamp,'UTC').date,'2026-11-18');assert.deepEqual(t.state.interval,initial);
 t.tick(1000,Date.now());assert.equal(t.state.timestamp,initial.end);t.slide(.99);t.setSpeed(1800);t.play();t.tick(100000);assert.equal(t.state.timestamp,initial.end);assert.equal(t.state.playing,false);assert.deepEqual(t.state.interval,initial);
 const instant=t.state.timestamp;t.setZone('Asia/Qyzylorda');assert.equal(t.state.timestamp,instant);t.now(Date.parse('2026-11-18T04:00Z'));assert.equal(t.state.mode,'now');assert.equal(t.state.playing,false);
});
test('rear camera W3C matrix uses full alpha/beta/gamma, screen rotation changes right/up but not rear axis',()=>{
 const portrait=sensorFrame({alpha:0,beta:90,gamma:0},0),landscape=sensorFrame({alpha:0,beta:90,gamma:0},90);
 near(frameHeading(portrait),0);portrait.forward.forEach((v,i)=>near(v,[0,1,0][i]));landscape.forward.forEach((v,i)=>near(v,portrait.forward[i]));
 landscape.right.forEach((v,i)=>near(v,[0,0,-1][i]));landscape.up.forEach((v,i)=>near(v,[1,0,0][i]));
 const east=sensorFrame({alpha:270,beta:90,gamma:0});near(frameHeading(east),90);assert.notEqual(frameHeading(east),270);
 assert.equal(sensorFrame({alpha:null,beta:90,gamma:0}),null);
});
test('calibration rotates a relative reference to known true bearing with wrap',()=>{
 const raw=manualFrame(359,30),correction=calibrationOffset(raw,1);near(correction,2);const calibrated=rotateHeading(raw,correction);near(frameHeading(calibrated),1);near(calibrated.forward[2],.5);
});
test('sighting the Moon corrects yaw and elevation, preserves camera roll and follows later turns',()=>{
 const target={azimuth:190.8,altitude:43.1,aboveHorizon:true},fov=effectiveFov(65,400,800);
 const raw=manualFrame(179.1,38.9),rolled={forward:raw.forward,right:raw.up,up:raw.right.map(v=>-v)};
 const align=moonAlignment(rolled,target),corrected=align(rolled),p=projectMoon(target,corrected,fov);
 near(p.x,0);near(p.y,0);
 corrected.right.forEach((v,i)=>near(v,manualFrame(target.azimuth,target.altitude).up[i]));
 const turned=projectMoon(target,align(manualFrame(200,38.9)),fov);
 assert.ok(turned.x<0);
 near(projectMoon(target,align(rolled),fov).x,0);
});
test('the lens spans the same long edge when a camera rotates between portrait and landscape',()=>{
 const landscape=effectiveFov(65,800,450,1920,1080);
 const portrait=effectiveFov(65,450,800,1080,1920);
 near(landscape.tanH,portrait.tanV);near(landscape.tanV,portrait.tanH);
 const pos={azimuth:30,altitude:0,aboveHorizon:true};
 assert.equal(projectMoon(pos,manualFrame(),landscape).kind,'inside');
 assert.equal(projectMoon({...pos,azimuth:33},manualFrame(),landscape).kind,'edge');
});
test('off-centre sighting at a measured pixel calibrates the projected ray through a cropped, rolled view',()=>{
 const target={azimuth:1.2,altitude:43,aboveHorizon:true};
 const lens=effectiveFov(65,395,440,1080,1920),measured=sensorFrame({alpha:20,beta:130,gamma:25},90);
 for(const spot of [{x:-.42,y:.29},{x:.89,y:-.72},{x:0,y:0}]){
  const aligned=moonAlignment(measured,target,spot,lens);
  const pixel=projectMoon(target,aligned(measured),lens);
  assert.equal(pixel.kind,'inside');near(pixel.x,spot.x);near(pixel.y,spot.y);
 }
});
test('camera perspective handles roll, cover crop, edge, behind and below without false marker',()=>{
 const frame=manualFrame(0,20),fov=effectiveFov(65,400,800,1920,1080),pos={azimuth:0,altitude:20,aboveHorizon:true};
 const inside=projectMoon(pos,frame,fov);assert.equal(inside.kind,'inside');near(inside.x,0);near(inside.y,0);
 assert.equal(projectMoon({...pos,azimuth:50},frame,fov).kind,'edge');assert.equal(projectMoon({...pos,azimuth:180},frame,fov).kind,'behind');
 assert.deepEqual(projectMoon({...pos,aboveHorizon:false,altitude:-1},frame,fov),{kind:'below',message:'Ай көкжиектен төмен'});
 assert.ok(fov.tanH<effectiveFov(65,1920,1080).tanH);near(fov.tanH/fov.tanV,.5);
 const rolled={...frame,right:frame.up,up:frame.right.map(x=>-x)};assert.equal(projectMoon(pos,rolled,fov).kind,'inside');
});

class TrackedTarget extends EventTarget {
 listeners=new Map();
 addEventListener(type,fn){super.addEventListener(type,fn);if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
 removeEventListener(type,fn){super.removeEventListener(type,fn);this.listeners.get(type)?.delete(fn);}
 get count(){return [...this.listeners.values()].reduce((n,s)=>n+s.size,0);}
}
function rig(media){
 const host=new TrackedTarget(),screen=new TrackedTarget(),timers=new Map(),messages=[],readings=[];let timerId=0;
 host.screen={orientation:screen};screen.angle=0;host.isSecureContext=true;host.DeviceOrientationEvent=class {};
 host.setTimeout=fn=>{timers.set(++timerId,fn);return timerId;};host.clearTimeout=id=>timers.delete(id);
 const video={srcObject:null,pause(){},async play(){}};
 const devices=createDevices({host,media,video,onChange:(...args)=>messages.push(args),onOrientation:v=>readings.push(v)});
 return {host,screen,timers,messages,readings,video,devices};
}
const makeStream=()=>{const track=new TrackedTarget();track.stops=0;track.stop=()=>track.stops++;track.getSettings=()=>({facingMode:'environment'});return {track,getTracks:()=>[track],getVideoTracks:()=>[track]};};
test('camera activation is opt-in, repeated calls share stream and cleanup stops every track',async()=>{
 const stream=makeStream();let calls=0;const r=rig({getUserMedia:async constraints=>{calls++;assert.equal(constraints.audio,false);assert.equal(constraints.video.facingMode.ideal,'environment');return stream;}});
 assert.equal(calls,0);await Promise.all([r.devices.startCamera(),r.devices.startCamera()]);assert.equal(calls,1);assert.equal(r.video.srcObject,stream);assert.equal(stream.track.count,1);
 r.devices.dispose();assert.equal(stream.track.stops,1);assert.equal(stream.track.count,0);assert.equal(r.video.srcObject,null);await r.devices.startCamera();assert.equal(calls,1);
});
test('late camera permission after disable/page exit immediately closes stream',async()=>{
 let finish;const r=rig({getUserMedia:()=>new Promise(resolve=>finish=resolve)}),promise=r.devices.startCamera();r.devices.stop();const stream=makeStream();finish(stream);await promise;assert.equal(stream.track.stops,1);assert.equal(r.video.srcObject,null);assert.equal(r.devices.state.camera,false);
});
test('denied/missing/front camera and play failures keep manual map fallback',async()=>{
 for(const name of ['NotAllowedError','NotFoundError','NotReadableError']){const r=rig({getUserMedia:async()=>{throw Object.assign(Error(),{name});}});await r.devices.startCamera();assert.equal(r.devices.state.camera,false);assert.ok(r.messages.at(-1)[0].includes('Аспан картасы'));}
 const absent=rig(undefined);await absent.devices.startCamera();assert.ok(absent.messages.at(-1)[0].includes('API'));
 const stream=makeStream();stream.track.getSettings=()=>({facingMode:'user'});const front=rig({getUserMedia:async()=>stream});await front.devices.startCamera();assert.equal(stream.track.stops,1);assert.ok(front.messages.at(-1)[0].includes('Алдыңғы'));
 const failed=makeStream(),r=rig({getUserMedia:async()=>failed});r.video.play=async()=>{throw Error('play');};await r.devices.startCamera();assert.equal(failed.track.stops,1);assert.equal(r.video.srcObject,null);
});
test('orientation listener lifecycle: one set, screen transforms, relative flag, timeout and cleanup',async()=>{
 const r=rig();await r.devices.startOrientation();await r.devices.startOrientation();assert.equal(r.host.count,3);assert.equal(r.screen.count,1);
 const event=new Event('deviceorientation');Object.assign(event,{alpha:270,beta:90,gamma:0,absolute:false});r.host.dispatchEvent(event);assert.equal(r.readings.length,1);assert.equal(r.readings[0].absolute,false);near(frameHeading(r.readings[0].frame),90);assert.equal(r.timers.size,0);
 r.screen.angle=90;r.screen.dispatchEvent(new Event('change'));assert.equal(r.readings.at(-1).screenAngle,90);
 r.devices.stopOrientation();assert.equal(r.host.count,0);assert.equal(r.screen.count,0);r.host.dispatchEvent(event);assert.equal(r.readings.length,2);
 await r.devices.startOrientation();const timeout=[...r.timers.values()][0];timeout();assert.equal(r.host.count,0);assert.equal(r.devices.state.listening,false);assert.ok(r.messages.at(-1)[0].includes('дерек келмеді'));
});
test('an explicit loss of angles invalidates only the active orientation source',async()=>{
 const r=rig();await r.devices.startOrientation();
 const event=(type,angles)=>Object.assign(new Event(type),angles);
 r.host.dispatchEvent(event('deviceorientationabsolute',{alpha:0,beta:90,gamma:0,absolute:true}));
 const missing={alpha:null,beta:null,gamma:null};
 r.host.dispatchEvent(event('deviceorientation',missing));assert.ok(r.devices.state.listening);
 r.host.dispatchEvent(event('deviceorientationabsolute',missing));assert.equal(r.devices.state.listening,false);
 assert.equal(r.host.count,0);assert.equal(r.devices.state.lastReading,0);
});
test('sensor permission requires activation, deduplicates pending requests and cannot attach after disposal',async()=>{
 const r=rig();let finish,calls=0;r.host.DeviceOrientationEvent.requestPermission=()=>{calls++;return new Promise(resolve=>finish=resolve);};
 assert.equal(calls,0);const pending=r.devices.startOrientation();await r.devices.startOrientation();assert.equal(calls,1);r.devices.dispose();finish('granted');await pending;assert.equal(r.host.count,0);
 const denied=rig();denied.host.DeviceOrientationEvent.requestPermission=async()=> 'denied';await denied.devices.startOrientation();assert.equal(denied.host.count,0);assert.ok(denied.messages.at(-1)[0].includes('рұқсат берілмеді'));
});
