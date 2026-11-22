import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../vendor/three.module.js';
import {BY_ID} from '../js/data.js';
import {PLANET_ORDER,SOLAR_PLANETS,SYSTEM_MARKER,ORBIT_RADII,orderFromSun,orderLabel,positionFor,simulationStep} from '../js/solar-data.js';
import {AR_TARGETS,markerTitle} from '../js/ar-targets.js';
import {buildSolarSystem} from '../js/solar-model.js';
import {fullSystemPose,selectionGesture} from '../js/solar-view.js';
function adapter(fail){
 const textures=[];
 class TextureLoader{load(url,done,_progress,error){queueMicrotask(()=>{if(url===fail){error();return;}const t=new THREE.Texture();let count=0;t.addEventListener('dispose',()=>count++);t.userData.disposalCount=()=>count;textures.push(t);done(t);});}}
 return {library:{...THREE,TextureLoader},textures};
}
test('Solar System uses the existing eight planets in the exact order, without making Pluto ninth',()=>{
 assert.deepEqual(PLANET_ORDER,['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune']);assert.equal(SOLAR_PLANETS.length,8);
 for(const [i,p] of SOLAR_PLANETS.entries()){assert.equal(p,BY_ID[p.id]);assert.equal(orderFromSun(p.id),i+1);}
 assert.equal(orderLabel('earth'),'Жер · Күннен 3-планета');assert.equal(orderFromSun('pluto'),null);assert.match(orderLabel('pluto'),/Ергежейлі планета/);assert.equal(orderLabel('missing'),'');
});
test('full-system tilted camera frames every planet and the Sun at phone and desktop aspect ratios',async()=>{
 const a=adapter(),system=await buildSolarSystem(a.library,{labels:false});
 try{for(const mode of ['orbits','order']){system.setMode(mode);for(const [width,height]of [[320,390],[390,430],[820,540],[1280,560]]){
  const pose=fullSystemPose({width,height,radius:system.bounds().radius,mode}),camera=new THREE.PerspectiveCamera(42,width/height,.05,pose.far);camera.position.set(pose.x,pose.y,pose.z);camera.lookAt(0,0,0);camera.updateMatrixWorld();assert.ok(camera.position.y>0);
  const s=system.snapshot();for(const xyz of [s.sun,...s.planets.map(p=>p.position)]){const v=new THREE.Vector3(...xyz).project(camera);assert.ok(Math.abs(v.x)<1&&Math.abs(v.y)<1&&v.z>-1&&v.z<1,`${width}x${height} ${mode} stays in frame`);}
 }}}finally{system.dispose();}
});
test('pointer selection accepts a tap, but suppresses drag, pinch, right-click and cancelled gestures',()=>{
 const gesture=selectionGesture(),point=(pointerId,x,y,button=0)=>({pointerId,clientX:x,clientY:y,button});
 gesture.begin(point(1,10,10));assert.equal(gesture.end(point(1,11,11)),true);
 gesture.begin(point(1,10,10));gesture.move(point(1,80,20));assert.equal(gesture.end(point(1,10,10)),false);
 gesture.begin(point(1,10,10));gesture.begin(point(2,30,10));assert.equal(gesture.end(point(2,30,10)),false);assert.equal(gesture.end(point(1,10,10)),false);
 gesture.begin(point(1,10,10,2));assert.equal(gesture.end(point(1,10,10,2)),false);
 gesture.begin(point(1,10,10));gesture.cancel();assert.equal(gesture.end(point(1,10,10)),false);
 gesture.begin(point(1,10,10));assert.equal(gesture.end(point(1,10,10)),true);
});
test('each orbit is centered on the Sun and circles increase outward',()=>{
 for(let i=0;i<8;i++){if(i)assert.ok(ORBIT_RADII[i]>ORBIT_RADII[i-1]);for(const time of [0,1,100]){const p=positionFor(i,time);assert.ok(Math.abs(Math.hypot(p.x,p.z)-ORBIT_RADII[i])<1e-10);assert.equal(p.y,0);}}
});
test('row is an ordered educational diagram, with no orbital displacement',()=>{
 let previous=-Infinity;for(let i=0;i<8;i++){const a=positionFor(i,0,'order'),b=positionFor(i,50,'order');assert.deepEqual(a,b);assert.ok(a.x>previous);assert.equal(a.y,0);assert.equal(a.z,0);previous=a.x;}
 assert.throws(()=>positionFor(8,0));assert.throws(()=>positionFor(1,0,'moving-sun'));
});
test('animation step respects pause, speed, invalid input and background-tab time caps',()=>{
 assert.equal(simulationStep(.05,2),.1);assert.equal(simulationStep(.05,2,true),0);assert.equal(simulationStep(500),.1);assert.equal(simulationStep(NaN),0);assert.equal(simulationStep(-1),0);assert.equal(simulationStep(.1,100),.5);
});
test('complete model has the Sun, eight selectable planets and the original Saturn ring builder',async()=>{
 const a=adapter(),progress=[],system=await buildSolarSystem(a.library,{labels:false,onProgress:n=>progress.push(n)});
 try{assert.equal(system.sun.name,'sun');assert.equal(system.bodies.size,8);assert.equal(system.pickables.length,8);assert.deepEqual(progress,[1,2,3,4,5,6,7,8]);assert.equal(system.snapshot().mode,'orbits');assert.deepEqual(system.snapshot().sun,[0,0,0]);const ring=system.bodies.get('saturn').getObjectByName('saturn-ring');assert.ok(ring);assert.equal(ring.material.side,THREE.DoubleSide);assert.equal(ring.material.transparent,true);}finally{system.dispose();}
 assert.ok(a.textures.every(t=>t.userData.disposalCount()===1));
});
test('all eight selections highlight only their own orbit and unknown ids are rejected',async()=>{
 const a=adapter(),system=await buildSolarSystem(a.library,{labels:false});
 try{for(const id of PLANET_ORDER){assert.equal(system.select(id),true);const s=system.snapshot();assert.equal(s.selected,id);assert.deepEqual(s.planets.filter(p=>p.orbitSelected).map(p=>p.id),[id]);}assert.equal(system.select('pluto'),false);assert.equal(system.select('sun'),false);}finally{system.dispose();}
});
test('all planets move around a stationary Sun, pause freezes both orbit and spin, speed changes time',async()=>{
 const a=adapter(),system=await buildSolarSystem(a.library,{labels:false});
 try{const before=system.snapshot();system.update(.1);const after=system.snapshot();assert.deepEqual(after.sun,before.sun);for(let i=0;i<8;i++){assert.notDeepEqual(after.planets[i].position,before.planets[i].position);assert.notEqual(after.planets[i].rotation,before.planets[i].rotation);}system.setPaused(true);const frozen=system.snapshot();system.update(.1);assert.deepEqual(system.snapshot(),frozen);system.setPaused(false);system.setSpeed(3);const time=system.snapshot().time;system.update(.1);assert.ok(Math.abs(system.snapshot().time-time-.3)<1e-12);}finally{system.dispose();}
});
test('mode switching preserves selection, pause and speed while showing a labeled row from the Sun',async()=>{
 const a=adapter(),system=await buildSolarSystem(a.library,{labels:false});
 try{system.select('saturn');system.setPaused(true);system.setSpeed(2);system.setMode('order');const s=system.snapshot();assert.equal(s.selected,'saturn');assert.equal(s.paused,true);assert.equal(s.speed,2);assert.ok(s.sun[0]<s.planets[0].position[0]);assert.ok(s.planets.every(p=>!p.orbitVisible&&!p.trailVisible));assert.ok(s.planets.every((p,i)=>!i||p.position[0]>s.planets[i-1].position[0]));system.setMode('orbits');assert.equal(system.snapshot().selected,'saturn');assert.deepEqual(system.snapshot().sun,[0,0,0]);assert.ok(system.snapshot().planets[5].orbitSelected);assert.throws(()=>system.setMode('spiral'));}finally{system.dispose();}
});
test('trails are optional; updates and mode changes do not allocate new scene objects',async()=>{
 const a=adapter(),system=await buildSolarSystem(a.library,{labels:false});
 try{const objects=[];system.group.traverse(o=>objects.push(o.uuid));system.setTrails(false);assert.ok(system.snapshot().planets.every(p=>!p.trailVisible));system.setTrails(true);assert.ok(system.snapshot().planets.every(p=>p.trailVisible));for(let i=0;i<30;i++)system.update(.016);system.setMode('order');system.setMode('orbits');const after=[];system.group.traverse(o=>after.push(o.uuid));assert.deepEqual(after,objects);}finally{system.dispose();}
});
test('failed system texture rejects the whole model and releases all other loaded textures',async()=>{
 const a=adapter(BY_ID.mars.texture);await assert.rejects(()=>buildSolarSystem(a.library,{labels:false}),AggregateError);assert.ok(a.textures.length>0);assert.ok(a.textures.every(t=>t.userData.disposalCount()===1));
});
test('one additional AR target preserves every original individual marker and has a unique pattern',async()=>{
 assert.equal(AR_TARGETS.length,10);assert.equal(AR_TARGETS[0],SYSTEM_MARKER);assert.equal(new Set(AR_TARGETS.map(p=>p.id)).size,10);assert.equal(new Set(AR_TARGETS.map(p=>p.marker)).size,10);assert.equal(markerTitle('earth'),'Жер · Күннен 3-планета');assert.match(markerTitle('pluto'),/Ергежейлі планета/);
 const values=(await readFile(SYSTEM_MARKER.marker,'utf8')).trim().split(/\s+/).map(Number);assert.equal(values.length,3072);assert.ok(values.every(x=>x===0||x===255));
 const blocks=Array.from({length:4},(_,i)=>values.slice(i*768,i*768+256).join(','));assert.equal(new Set(blocks).size,4,'Pattern is asymmetric across all four orientations');
 for(let rotation=1;rotation<4;rotation++)for(let y=0;y<16;y++)for(let x=0;x<16;x++)assert.equal(values[rotation*768+y*16+x],values[(rotation-1)*768+x*16+(15-y)],'Correct counter-clockwise ARToolKit rotation');
 for(const p of AR_TARGETS.slice(1)){assert.equal(p.marker,BY_ID[p.id].marker);const other=(await readFile(p.marker,'utf8')).trim().split(/\s+/).map(Number).slice(0,256).join(',');assert.ok(!blocks.includes(other));}
 const png=await readFile(SYSTEM_MARKER.preview);assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png.readUInt32BE(16),640);
});
