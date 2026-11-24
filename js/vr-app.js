import {PLANETS,BY_ID,fmt} from './data.js';
import {$,options,showInfo,status} from './common.js';
import {vrCapability} from './capabilities.js';
import {THREE,createWorld,createPlanet,disposeObject,canvasPanel} from './space.js';
let world,gallery,session=null,transitioning=false,selected='earth',paused=window.matchMedia('(prefers-reduced-motion: reduce)').matches,disposed=false,infoPanel,ringButton;
const objects=new Map(),pickables=[],labels=[],controllers=[],controllerHandlers=[];
const raycaster=new THREE.Raycaster(),rotationMatrix=new THREE.Matrix4(),origin=new THREE.Vector3(),direction=new THREE.Vector3();
let gazeObject=null,gazeSince=0,gazeDone=false,supported=false;
$('#vr-body').innerHTML=options('earth');
function updateEntry(){const btn=$('#enter-vr');btn.hidden=!supported;btn.disabled=!objects.size||disposed||transitioning;btn.textContent=session?'VR-дан шығу':'VR режиміне кіру';}
function showSelection(id,ringViewed=false){
 const obj=objects.get(id);if(!obj)return;selected=id;const p=BY_ID[id];$('#vr-body').value=id;$('#vr-selection').textContent=p.name;showInfo(p,$('#vr-info'));
 const canViewRing=id==='saturn'&&!!obj.userData.ringReady;
 ringButton.visible=canViewRing;$('#vr-ring').hidden=!canViewRing;
 disposeObject(infoPanel);
 infoPanel=canvasPanel([ringViewed?'Сатурн сақинасы':`${p.name} · ${p.type}`,`Диаметрі: ${fmt(p.diameterKm)} км`,`Күннен: ${fmt(p.distanceMillionKm)} млн км`,p.fact,'Шартты масштаб · нақты сандар: NASA']);
 infoPanel.position.set(0,1.5,-3.5);gallery.add(infoPanel);
 for(const [body,group] of objects)group.scale.setScalar(body===id?1.13:1);
 const saturn=objects.get('saturn');if(saturn)saturn.rotation.x=ringViewed?-Math.PI/5:0;
 status($('#vr-load-status'),`${ringViewed?'Сатурн сақинасы зерттелді':p.name+' таңдалды'} · ${world.renderer.xr.isPresenting?'VR':'3D қарау'} · Шартты масштаб`);
}
function inspectRing(){if(selected==='saturn'&&objects.get('saturn')?.userData.ringReady)showSelection('saturn',true);}
function nextBody(step){const i=PLANETS.findIndex(p=>p.id===selected);for(let n=1;n<=PLANETS.length;n++){const id=PLANETS[(i+step*n+PLANETS.length*2)%PLANETS.length].id;if(objects.has(id)){showSelection(id);break;}}}
function perform(object){if(object?.userData.body)showSelection(object.userData.body);else if(object?.userData.action==='prev')nextBody(-1);else if(object?.userData.action==='next')nextBody(1);else if(object?.userData.action==='ring')inspectRing();else if(object?.userData.action==='spin'){paused=!paused;status($('#vr-load-status'),paused?'Айналу тоқтатылды':'Айналу жалғасуда');}else if(object?.userData.action==='exit'&&session)void enter();}
function firstHit(){return raycaster.intersectObjects(pickables,false).find(hit=>hit.object.visible);}
function controllerHit(controller){rotationMatrix.identity().extractRotation(controller.matrixWorld);raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);raycaster.ray.direction.set(0,0,-1).applyMatrix4(rotationMatrix);return firstHit();}
async function enter(){
 if(!supported||disposed||transitioning||!objects.size)return;
 transitioning=true;updateEntry();
 try{
  if(session){await session.end();return;}
  const active=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor']});
  if(disposed){await active.end();return;}
  session=active;const previewPose={position:world.camera.position.clone(),quaternion:world.camera.quaternion.clone()},previewTarget=world.controls.target.clone();world.controls.enabled=false;
  active.addEventListener('end',()=>{session=null;if(disposed)return;gallery.position.y=0;world.controls.enabled=true;world.camera.position.copy(previewPose.position);world.camera.quaternion.copy(previewPose.quaternion);world.controls.target.copy(previewTarget);world.controls.update();gazeObject=null;gazeDone=false;updateEntry();status($('#xr-status'),'VR сессиясы аяқталды. Қайта кіруге болады.');},{once:true});
  const floor=await active.requestReferenceSpace('local-floor').then(()=>true,()=>false);
  if(disposed||session!==active)return;
  world.renderer.xr.setReferenceSpaceType(floor?'local-floor':'local');gallery.position.y=floor?0:-1.6;
  await world.renderer.xr.setSession(active);
  if(!disposed&&session===active)status($('#xr-status'),'VR іске қосылды. Кеңістіктегі батырмалармен басқарылады.');
 }catch(e){
  if(disposed)return;
  if(session&&!world.renderer.xr.isPresenting)await session.end().catch(()=>{});
  status($('#xr-status'),e.name==='NotAllowedError'?'VR сессиясына рұқсат берілмеді. Шлем мен браузер рұқсатын тексер.':'VR сессиясын өзгерту мүмкін болмады. Шлемді тексеріп, қайта көр.',true);
 }finally{transitioning=false;updateEntry();}
}
try{
 world=createWorld($('#vr-scene'),{vr:true});world.scene.add(world.camera);gallery=new THREE.Group();world.scene.add(gallery);
 window.addEventListener('pagehide',()=>{disposed=true;if(session)session.end().catch(()=>{});controllers.forEach((c,i)=>c.removeEventListener('selectstart',controllerHandlers[i]));world.dispose();},{once:true});
 world.camera.position.set(0,3.1,9);world.controls.target.set(0,2.3,-3);world.controls.maxDistance=18;world.controls.minDistance=2;world.controls.update();
 world.renderer.xr.enabled=true;world.renderer.xr.setReferenceSpaceType('local-floor');
 const cursor=new THREE.Mesh(new THREE.RingGeometry(.012,.019,24),new THREE.MeshBasicMaterial({color:0xd9956e,depthTest:false,transparent:true,opacity:.9}));cursor.position.set(0,0,-1);cursor.renderOrder=100;world.camera.add(cursor);
 const header=canvasPanel(['Күн жүйесін зерттеу','Шартты масштаб · нысанға сәулені бағытта'],{height:200});header.position.set(0,5.6,-8);gallery.add(header);
 const buttons=[['prev','Алдыңғы'],['next','Келесі'],['spin','Айналу'],['exit','VR-дан шығу']];
 buttons.forEach(([action,text],i)=>{const b=canvasPanel([text],{width:512,height:128,color:action==='exit'?'#f3d292':'#d9956e'});b.scale.setScalar(.68);b.position.set((i-1.5)*.94,.52,-3.5);b.userData.action=action;gallery.add(b);pickables.push(b);});
 ringButton=canvasPanel(['Сақинаны зерттеу'],{width:512,height:128});ringButton.scale.setScalar(.68);ringButton.position.set(0,.748,-3.5);ringButton.userData.action='ring';ringButton.visible=false;gallery.add(ringButton);pickables.push(ringButton);
 for(let i=0;i<2;i++){
  const controller=world.renderer.xr.getController(i);
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-1)]),new THREE.LineBasicMaterial({color:0xd9956e}));line.name='controller-ray';line.scale.z=12;controller.add(line);
  const handler=()=>{const hit=controllerHit(controller);if(hit)perform(hit.object);};controller.addEventListener('selectstart',handler);controllerHandlers.push(handler);world.scene.add(controller);controllers.push(controller);
 }
 const clock=new THREE.Clock();
 world.renderer.setAnimationLoop(()=>{
  const dt=Math.min(clock.getDelta(),.05);if(!session)world.controls.update();
  for(const [id,obj] of objects)if(!paused)obj.userData.spin.rotation.y+=dt*.14*(BY_ID[id].rotationHours<0?-1:1);
  const head=session?world.renderer.xr.getCamera():world.camera;head.getWorldPosition(origin);
  for(const label of labels)label.lookAt(origin);
  cursor.visible=!!session&&$('#gaze-enabled').checked;
  if(session){
   for(const controller of controllers){const hit=controllerHit(controller);controller.getObjectByName('controller-ray').scale.z=hit?hit.distance:12;}
   if(cursor.visible){head.getWorldDirection(direction);raycaster.set(origin,direction);const object=firstHit()?.object||null;
    if(object!==gazeObject){gazeObject=object;gazeSince=performance.now();gazeDone=false;}
    const elapsed=performance.now()-gazeSince;cursor.material.color.set(object?0xf3d292:0xd9956e);cursor.scale.setScalar(object?1+Math.min(elapsed/2000,1)*.5:1);
    if(object&&!gazeDone&&elapsed>=2000){gazeDone=true;perform(object);}
   }
  }
  world.renderer.render(world.scene,world.camera);
 });
 let down=null;world.renderer.domElement.addEventListener('pointerdown',e=>down={x:e.clientX,y:e.clientY});
 world.renderer.domElement.addEventListener('pointerup',e=>{if(session||!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>7)return;const rect=world.renderer.domElement.getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),world.camera);const hit=firstHit();if(hit)perform(hit.object);down=null;});
 $('#enter-vr').addEventListener('click',enter);$('#vr-select').addEventListener('click',()=>showSelection($('#vr-body').value));
 $('#vr-ring').addEventListener('click',inspectRing);
 $('#vr-reset').addEventListener('click',()=>{if(session)return;world.camera.position.set(0,3.1,9);world.controls.target.set(0,2.3,-3);world.controls.update();});
 const capability=await vrCapability();supported=capability.supported;status($('#xr-status'),capability.message);$('#xr-fallback').hidden=supported;updateEntry();
 let loaded=0;
 await Promise.all((disposed?[]:PLANETS).map(async(p,i)=>{try{
  const radius=.25+Math.cbrt(p.diameterKm/BY_ID.jupiter.diameterKm)*.45;const obj=await createPlanet(p,{radius,segments:36});if(disposed){disposeObject(obj);return;}
  const angle=(i-4)*.29;obj.position.set(Math.sin(angle)*7.7,3.4+Math.cos(angle)*.4,-Math.cos(angle)*7.7);gallery.add(obj);objects.set(p.id,obj);
  obj.traverse(mesh=>{if(mesh.isMesh)pickables.push(mesh);});
  const label=canvasPanel([p.name],{width:512,height:128,color:p.color});label.scale.setScalar(.7);label.position.copy(obj.position);label.position.y-=radius+.35;gallery.add(label);labels.push(label);
  loaded++;status($('#vr-load-status'),`Нысандар жүктелді: ${loaded} / ${PLANETS.length}`);updateEntry();
 }catch(e){status($('#vr-load-status'),`${p.name} ресурсын жүктеу мүмкін болмады. Қалған нысандарды зерттей аласың.`,true);console.error(e);}}));
 if(!disposed&&objects.size){showSelection(objects.has(selected)?selected:objects.keys().next().value);document.body.dataset.ready='vr';}
 else if(!disposed){document.body.dataset.ready='error';$('#xr-fallback').hidden=false;}
 window.planetaryXR=Object.freeze({snapshot:()=>({mode:world.renderer.xr.isPresenting?'vr':'3d',selected,ready:objects.size,supported,controllers:controllers.length,gazeEnabled:$('#gaze-enabled').checked,rendererRevision:THREE.REVISION})});
}catch(e){document.body.dataset.ready='error';$('#xr-fallback').hidden=false;status($('#vr-load-status'),'3D ғарыш көрінісі ашылмады. WebGL қолдайтын браузерді пайдалан.',true);status($('#xr-status'),'VR үшін жұмыс істейтін 3D көрініс қажет.',true);world?.dispose();console.error(e);}
