import {SOLAR_PLANETS} from './solar-data.js';
import {$,status} from './common.js';
import {createSolarControls} from './solar-controls.js';
import {THREE,createWorld} from './space.js';
import {buildSolarSystem} from './solar-model.js';
import {fullSystemPose,ORBIT_VIEW_TILT,selectionGesture} from './solar-view.js';

const host=$('#solar-scene'),loading=$('#solar-status'),abort=new AbortController(),signal=abort.signal;
const requestedBody=new URLSearchParams(location.search).get('body');
let world,system,observer,closed=false;
let ready=false;const gesture=selectionGesture();
const ui=createSolarControls({onReset:fitView,onZoom:zoom});
function fail(error){
 const selected=system?.snapshot().selected||requestedBody;
 host.setAttribute('aria-busy','false');$('#solar-placeholder').hidden=true;
 document.body.dataset.ready='solar-fallback';
 status(loading,'3D көрінісі қолжетімсіз. Планеталарды 2D сызбадан немесе тізімнен таңда.');
 ready=false;closed=true;abort.abort();observer?.disconnect();system?.dispose();world?.dispose();
 system=world=null;
 $('#solar-3d-controls').hidden=$('#solar-3d-options').hidden=$('#solar-scene-help').hidden=true;
 ui.fallback(selected);
 console.warn('PlanetaryXR Solar 3D:',error);
}
window.addEventListener('pagehide',()=>{closed=true;abort.abort();observer?.disconnect();ui.dispose();system?.dispose();world?.dispose();},{once:true});
function fitView(){
 if(!world||!system)return;
 const {mode}=system.snapshot();
 system.group.rotation.z=mode==='orbits'?ORBIT_VIEW_TILT:0;
 const pose=fullSystemPose({width:host.clientWidth,height:host.clientHeight,mode,fov:world.camera.fov});
 world.camera.position.set(pose.x,pose.y,pose.z);world.controls.target.set(0,0,0);world.controls.maxDistance=Math.max(pose.distance*2.5,130);world.controls.minDistance=4;world.camera.far=pose.far;world.camera.updateProjectionMatrix();world.controls.update();world.camera.updateMatrixWorld();
}
function zoom(factor){const offset=world.camera.position.clone().sub(world.controls.target);offset.setLength(THREE.MathUtils.clamp(offset.length()*factor,world.controls.minDistance,world.controls.maxDistance));world.camera.position.copy(world.controls.target).add(offset);world.controls.update();}
const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();
function pick(event){
 if(!ready)return;
 const rect=world.renderer.domElement.getBoundingClientRect();ndc.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
 world.scene.updateMatrixWorld(true);world.camera.updateMatrixWorld();raycaster.setFromCamera(ndc,world.camera);
 const hit=raycaster.intersectObjects(system.pickables,false)[0];if(hit){ui.select(hit.object.userData.body);return;}
 // Small planets remain tappable: use a 20px target around the projected center.
 let nearest=null,distance=20;
 for(const [id,body] of system.bodies){const v=body.getWorldPosition(new THREE.Vector3()).project(world.camera);if(v.z<-1||v.z>1)continue;const d=Math.hypot((v.x+1)*rect.width/2-(event.clientX-rect.left),(1-v.y)*rect.height/2-(event.clientY-rect.top));if(d<distance){nearest=id;distance=d;}}
 if(nearest)ui.select(nearest);
}
try{
 world=createWorld(host,{solar:true});world.controls.maxPolarAngle=Math.PI*.49;world.controls.enablePan=true;world.controls.screenSpacePanning=false;
 world.renderer.domElement.setAttribute('aria-label','Күн мен сегіз планета. Таңдау үшін модельді немесе планеталар тізімін қолдан.');
 const clock=new THREE.Clock();world.renderer.setAnimationLoop(()=>{const delta=clock.getDelta();system?.update(delta);world.controls.update();world.renderer.render(world.scene,world.camera);});
 observer=new ResizeObserver(()=>{if(ready)fitView();});observer.observe(host);
 const canvas=world.renderer.domElement;
 canvas.addEventListener('pointerdown',e=>gesture.begin(e),{signal});
 canvas.addEventListener('pointermove',e=>gesture.move(e),{signal});
 canvas.addEventListener('pointerup',e=>{if(gesture.end(e))pick(e);},{signal});
 canvas.addEventListener('pointercancel',()=>gesture.cancel(),{signal});
 host.addEventListener('rendererror',e=>fail(new Error(e.detail)),{signal});
 const loaded=await buildSolarSystem(THREE,{allOrbitLabels:false,onProgress:(count,total)=>{if(!closed)status(loading,`Планеталар жүктелді: ${count} / ${total}`);}});
 if(closed){loaded.dispose();}else{
  system=loaded;
  world.scene.add(system.group);
  ready=true;ui.connect(system,{body:requestedBody});
  $('#solar-placeholder').hidden=true;host.setAttribute('aria-busy','false');document.body.dataset.ready='solar';status(loading,'Күн және 8 планета дайын · Шартты масштаб');
  window.planetaryXR=Object.freeze({snapshot:()=>({...(system?.snapshot()||{}),camera:world?.camera.position.toArray(),controls:{touchRotate:world?.controls.touches.ONE===THREE.TOUCH.ROTATE,touchZoom:world?.controls.touches.TWO===THREE.TOUCH.DOLLY_PAN},projected:system?SOLAR_PLANETS.map(p=>{const v=system.bodies.get(p.id).getWorldPosition(new THREE.Vector3()).project(world.camera),r=canvas.getBoundingClientRect();return {id:p.id,x:r.left+(v.x+1)*r.width/2,y:r.top+(1-v.y)*r.height/2,z:v.z};}):[]})});
 }
}catch(error){if(!closed)fail(error);}
