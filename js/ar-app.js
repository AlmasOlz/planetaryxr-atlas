import {BY_ID,fmt} from './data.js';
import {$,showInfo,status} from './common.js';
import {cameraErrorMessage} from './capabilities.js';
import {disposeObject} from './model.js';
import {buildSolarSystem} from './solar-model.js';
import {SYSTEM_MARKER,SOLAR_PLANETS,orderFromSun} from './solar-data.js';
import {AR_TARGETS,AR_BY_ID,markerTitle,markerHeight} from './ar-targets.js';
import {buildMarkerPlanets,markerNeighbors} from './ar-planets.js';

const MARS='mars';
let scene=null,sceneReady=null,selected=null,stream=null,active=false,starting=false,closed=false,run=0,libraries=null,everFound=false,manualSelection=false;
const slots=new Map(),host=$('#ar-host'),abort=new AbortController(),signal=abort.signal;
const requestedBody=new URLSearchParams(location.search).get('body'),reduceMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;
if(AR_BY_ID[requestedBody]){
 $('#ar-info').innerHTML=`<span class="eyebrow">Таңдалған нысан</span><h2>${markerTitle(requestedBody)} маркері</h2><p>Камераны қосып, осы нысанның маркерін көрсет. Модель маркер танылғанда ғана ашылады.</p>`;
 $('#ar-welcome a').href=requestedBody===SYSTEM_MARKER.id?'solar.html':`explore.html?body=${requestedBody}${new URLSearchParams(location.search).get('qa')==='1'?'&qa=1':''}`;
}
const activeSystem=slot=>slot?.model&&slot.model===slot.systemModel?slot.system:null;
const selectedBody=slot=>activeSystem(slot)?.snapshot().selected||selected;
const selectedModel=slot=>activeSystem(slot)?.bodies.get(selectedBody(slot))||slot?.planet;
const isPaused=slot=>activeSystem(slot)?slot.systemPaused:slot?.paused;
function setPaused(slot,paused){
 const system=activeSystem(slot);
 if(system){slot.systemPaused=paused;system.setPaused(paused);}
 else slot.paused=paused;
}
function placeModel(id,slot){
 slot.model.scale.setScalar(slot.scale);
 slot.model.position.y=markerHeight(activeSystem(slot)?SYSTEM_MARKER.id:id,slot.scale);
}
function mountModel(id,slot,model){
 if(slot.model===model)return;
 slot.model=model;
 placeModel(id,slot);
 slot.marker.setObject3D('planet',model);
}
function cameraSource(){return scene?.systems?.arjs?._arSession?.arSource;}
function stopTracks(value){value?.getTracks?.().forEach(t=>t.stop());}
function resizeVideo(){
 const video=cameraSource()?.domElement;if(!video||!scene?.renderer||!stream)return;
 const w=host.clientWidth,h=host.clientHeight,vw=video.videoWidth||640,vh=video.videoHeight||480,factor=Math.max(w/vw,h/vh),width=vw*factor,height=vh*factor;
 if(!w||!h)return;
 Object.assign(video.style,{position:'absolute',width:`${width}px`,height:`${height}px`,left:`${(w-width)/2}px`,top:`${(h-height)/2}px`,margin:'0',zIndex:'0'});
 const canvas=scene.renderer.domElement,ratio=scene.renderer.getPixelRatio();
 if(canvas.width!==Math.floor(width*ratio)||canvas.height!==Math.floor(height*ratio))scene.renderer.setSize(width,height,false);
 Object.assign(canvas.style,{position:'absolute',width:`${width}px`,height:`${height}px`,left:`${(w-width)/2}px`,top:`${(h-height)/2}px`,margin:'0'});
}
const resizeObserver=new ResizeObserver(resizeVideo);resizeObserver.observe(host);
// A-Frame also resizes its canvas on window resize. Apply the embedded crop last.
window.addEventListener('resize',()=>requestAnimationFrame(resizeVideo),{signal});
function update(){
 const slot=slots.get(selected),usable=active&&slot?.visible&&!!slot.model,system=activeSystem(slot);
 const marsView=usable&&selected===MARS;
 $('#ar-mars-view').hidden=!marsView;
 $('#ar-mars-neighbors').disabled=!marsView;
 $('#ar-mars-system').disabled=!marsView||!!slot?.systemLoading;
 $('#ar-mars-neighbors').setAttribute('aria-pressed',String(marsView&&!system));
 $('#ar-mars-system').setAttribute('aria-pressed',String(marsView&&!!system));
 for(const button of $('#visible-markers').children){
  button.hidden=!slots.get(button.dataset.marker)?.visible;
  button.setAttribute('aria-pressed',String(selected===button.dataset.marker));
 }
 for(const id of ['#ar-spin','#ar-reset','#ar-scale','#ar-open-info','#ar-rotate-left','#ar-rotate-right'])if($(id))$(id).disabled=!usable;
 for(const id of ['#ar-system-body','#ar-system-mode'])if($(id))$(id).disabled=!usable;
 $('#ar-ring').hidden=selectedBody(slot)!=='saturn';$('#ar-ring').disabled=!usable||!selectedModel(slot)?.userData.ringReady;
 const neighborhood=$('#ar-neighbors');
 const {previous,next}=markerNeighbors(selected);
 neighborhood.hidden=!usable||!!system||(!previous&&!next);
 if(!neighborhood.hidden){
  const order=[previous,AR_BY_ID[selected],next].filter(Boolean).map(planet=>planet.name);
  neighborhood.textContent=`Күннен орналасу реті · ${order.join(' → ')}`;
 }
 const paused=isPaused(slot);
 $('#ar-spin').textContent=paused?'Айналуды жалғастыру':'Айналуды тоқтату';$('#ar-spin').setAttribute('aria-pressed',String(!!paused));
 if(slot){$('#ar-scale').value=slot.scale;$('#ar-scale-value').textContent=`${fmt(slot.scale)}×`;}
 if(!active)status($('#marker-status'),'Камера өшірулі');
 else if(slot?.visible)status($('#marker-status'),`Маркер табылды · ${AR_BY_ID[selected].name}`);
 else if(everFound)status($('#marker-status'),'Маркер көрінбей қалды');
 else status($('#marker-status'),'Маркер ізделуде');
 $('#stop-camera').disabled=!active&&!starting;$('#start-camera').disabled=starting;
}
function choose(id){
 if(!slots.has(id))return;selected=id;const p=AR_BY_ID[id];
 $('#ar-info').innerHTML=`<span class="eyebrow">${p.type}</span><h2>${markerTitle(id)}</h2><p>${slots.get(id).model?'Модель дайын. Ақпаратын ашып зертте.':'Модель жүктелуде…'}</p>`;
 const system=activeSystem(slots.get(id));
 if(system)fullSystemInfo(system,id===SYSTEM_MARKER.id);
 status($('#ar-observation-status'),'');update();
}
function fullSystemInfo(system,showOrderMode){
 const snapshot=system.snapshot();
 const modePicker=showOrderMode?`<label class="field ar-system-picker">Көрініс<select id="ar-system-mode"><option value="orbits" ${snapshot.mode==='orbits'?'selected':''}>Орбиталар</option><option value="order" ${snapshot.mode==='order'?'selected':''}>Реті — көрнекі сызба</option></select></label>`:'';
 $('#ar-info').innerHTML=`<div class="ar-system-summary"><span class="eyebrow">Толық жүйе · шартты масштаб</span><h2>Күн және 8 планета</h2><p>Өлшемдер, қашықтықтар мен периодтар көрнекілік үшін ықшамдалған. Планетаны таңдасаң, оның орбитасы белгіленеді.</p></div>${modePicker}<label class="field ar-system-picker">Планета<select id="ar-system-body">${SOLAR_PLANETS.map(p=>`<option value="${p.id}" ${p.id===snapshot.selected?'selected':''}>${orderFromSun(p.id)} · ${p.name}</option>`).join('')}</select></label><div id="ar-system-facts"></div>`;
 const facts=()=>{const id=system.snapshot().selected;showInfo(BY_ID[id],$('#ar-system-facts'));$('#ar-system-facts h2').textContent=markerTitle(id);};facts();
}
$('#ar-info').addEventListener('change',event=>{
 const slot=slots.get(selected),system=activeSystem(slot);
 if(!active||!slot?.visible||!system)return;
 if(event.target.id==='ar-system-mode')system.setMode(event.target.value);
 if(event.target.id==='ar-system-body'&&system.select(event.target.value)){
  const id=system.snapshot().selected;
  showInfo(BY_ID[id],$('#ar-system-facts'));$('#ar-system-facts h2').textContent=markerTitle(id);
  status($('#ar-observation-status'),'');update();
 }
},{signal});
function observe(ring=false){
 const slot=slots.get(selected);if(!active||!slot?.visible||!slot.model)return;
 const body=selectedBody(slot),model=selectedModel(slot);
 if(!activeSystem(slot)){showInfo(BY_ID[body],$('#ar-info'));$('#ar-info h2').textContent=markerTitle(body);}
 if(ring&&model?.userData.ringReady)model.rotation.x=-Math.PI/5;

 status($('#ar-observation-status'),ring?'Сақина зерттелді · AR · маркер танылды':'Ақпарат ашылды · AR · маркер танылды');
}
async function prepareSystem(id,slot){
 const compact=id===MARS;
 const system=await buildSolarSystem(window.AFRAME.THREE,{
  segments:24,allOrbitLabels:!compact,lightFromSun:!compact,
  onProgress:(count,total)=>{if(active&&selected===id&&slot.visible&&(!compact||slot.showSystem))status($('#ar-status'),`Күн жүйесі: ${count} / ${total} планета`);}
 });
 if(closed){system.dispose();return null;}
 if(compact){system.select(MARS);system.setTrails(false);}
 system.setPaused(slot.systemPaused);
 system.group.scale.setScalar(.05);
 const model=new window.AFRAME.THREE.Group();
 model.add(system.group);
 model.userData.spin=system.group;
 slot.system=system;slot.systemModel=model;
 return model;
}
function showMarsModel(slot,model){
 mountModel(MARS,slot,model);
 if(!active||selected!==MARS||!slot.visible)return;
 choose(MARS);
 status($('#ar-status'),activeSystem(slot)?'Марс маркері · Күн және 8 планета':'Марс маркері · Көрші планеталар');
}
async function switchMarsView(showSystem){
 const slot=slots.get(MARS);
 if(!active||selected!==MARS||!slot?.visible||!slot.neighborsModel)return;
 slot.showSystem=showSystem;
 const cached=showSystem?slot.systemModel:slot.neighborsModel;
 if(cached){showMarsModel(slot,cached);return;}
 if(slot.systemLoading)return;
 slot.systemLoading=true;update();status($('#ar-status'),'Күн жүйесі жүктелуде…');
 try{
  const model=await prepareSystem(MARS,slot);
  if(model&&slot.showSystem)showMarsModel(slot,model);
 }catch(error){
  if(active&&selected===MARS&&slot.visible&&slot.showSystem)status($('#ar-status'),'Күн жүйесін жүктеу мүмкін болмады. Қайта таңда.',true);
  console.error(error);
 }finally{
  slot.systemLoading=false;
  if(!closed)update();
 }
}
async function found(id){
 const slot=slots.get(id);if(!active||!slot)return;slot.visible=true;everFound=true;
 if(!slots.get(selected)?.visible||(!manualSelection&&selected!==id&&requestedBody===id))choose(id);update();
 if(slot.model||slot.loading)return;
 slot.loading=true;status($('#ar-status'),`${AR_BY_ID[id].name}: модель жүктелуде…`);
 try{
  let model;
  if(id===SYSTEM_MARKER.id){
   model=await prepareSystem(id,slot);
  }else{
   const cluster=await buildMarkerPlanets(window.AFRAME.THREE,BY_ID[id]);
   model=cluster.group;
   slot.planet=cluster.center;
   slot.missingNeighbors=cluster.missing;
   slot.neighborsModel=model;
  }
  if(closed){disposeObject(model);return;}
  mountModel(id,slot,model);
  if(active&&slot.visible){
   if(selected===id)choose(id);
   const missing=slot.missingNeighbors;
   status($('#ar-status'),missing?.length?`Маркердегі нысан дайын. ${missing.join(', ')} моделі жүктелмеді. Қайта жүктеу үшін бетті жаңарт.`:`${AR_BY_ID[id].name} дайын. Маркерді камерада ұстап тұр.`,!!missing?.length);
  }
 }catch(e){if(active&&slot.visible)status($('#ar-status'),`${AR_BY_ID[id].name} моделін жүктеу мүмкін болмады. Маркерді алып, қайта көрсет.`,true);console.error(e);}finally{slot.loading=false;if(!closed)update();}
}
function loadScript(src){return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.onload=resolve;script.onerror=()=>{script.remove();reject(new Error(`Кітапхана жүктелмеді: ${src}`));};document.head.append(script);});}
async function loadLibraries(){
 if(!libraries)libraries=(async()=>{
  if(!window.AFRAME)await loadScript('vendor/aframe-1.6.0.min.js');
  if(!window.ARjs)await loadScript('vendor/ar-3.4.7.js');
  // AR.js uses the same THREE instance exported by A-Frame. No ESM Three on this page.
  if(window.AFRAME.version!=='1.6.0'||window.THREE!==window.AFRAME.THREE)throw new Error('A-Frame / Three үйлесімділігі бұзылған');
 })().catch(e=>{libraries=null;throw e;});return libraries;
}
function createScene(){
 if(!window.AFRAME.components['planetary-models'])window.AFRAME.registerComponent('planetary-models',{tick(_time,delta){if(!active)return;for(const [id,slot] of slots)if(slot.visible&&slot.model){const system=activeSystem(slot);if(system)system.update(Math.min(delta,50)/1000);else if(!slot.paused)slot.model.userData.spin.rotation.y+=Math.min(delta,50)/1000*.2*(BY_ID[id].rotationHours<0?-1:1);}}});
 scene=document.createElement('a-scene');scene.id='marker-scene';scene.setAttribute('embedded','');scene.setAttribute('vr-mode-ui','enabled:false');scene.setAttribute('loading-screen','enabled:false');scene.setAttribute('device-orientation-permission-ui','enabled:false');
 // A-Frame appends "p" for Three.js: medium becomes mediump, not mediumpp.
 scene.setAttribute('renderer','antialias:true; alpha:true; precision:medium');
 // Attach the stream we already obtained to AR.js's video source. Webcam mode would request a second stream.
 scene.setAttribute('arjs','sourceType:video; sourceUrl:data:,; debugUIEnabled:false; detectionMode:mono; patternRatio:0.5; cameraParametersUrl:vendor/camera_para.dat; sourceWidth:640; sourceHeight:480; maxDetectionRate:30');scene.setAttribute('planetary-models','');
 $('#visible-markers').innerHTML=AR_TARGETS.map(p=>`<button class="small" data-marker="${p.id}" aria-pressed="false" hidden>${p.name}</button>`).join('');
 for(const p of AR_TARGETS){
  const marker=document.createElement('a-marker');marker.id=`marker-${p.id}`;marker.setAttribute('type','pattern');marker.setAttribute('url',p.marker);marker.setAttribute('emitevents','true');
  slots.set(p.id,{marker,model:null,planet:null,system:null,loading:false,visible:false,paused:reduceMotion,systemPaused:reduceMotion,scale:.5});
  marker.addEventListener('markerFound',()=>found(p.id),{signal});marker.addEventListener('markerLost',()=>{if(!active)return;const slot=slots.get(p.id);slot.visible=false;if(selected===p.id)status($('#ar-status'),`${p.name} маркері көрінбей қалды. Қайта көрсет немесе танылған басқа нысанды таңда.`);update();},{signal});
  scene.append(marker);
 }
 const light=document.createElement('a-entity');light.setAttribute('light','type:ambient; color:#d4e3ff; intensity:1.8');scene.append(light);
 const directional=document.createElement('a-entity');directional.setAttribute('light','type:directional; color:#fff4dd; intensity:2.2');directional.setAttribute('position','-3 5 4');scene.append(directional);
 const camera=document.createElement('a-entity');camera.id='marker-camera';camera.setAttribute('camera','');camera.setAttribute('look-controls','enabled:false');camera.setAttribute('wasd-controls','enabled:false');scene.append(camera);
 sceneReady=new Promise(resolve=>{
  scene.addEventListener('renderstart',()=>queueMicrotask(()=>{
   const source=cameraSource();
   if(source){
    // AR.js resizes every tick and uses the page as a copy target. Size the embedded view from its host instead.
    source.onResizeElement=()=>{};
    source.copyElementSizeTo=element=>{if(element===document.body||!source.domElement)return;for(const property of ['width','height','marginLeft','marginTop'])element.style[property]=source.domElement.style[property];};
   }
   if(!starting&&!active&&!closed){scene.pause();scene.renderer?.setAnimationLoop(null);}
   resolve(source);
  }),{once:true,signal});
  signal.addEventListener('abort',()=>resolve(null),{once:true});
 });
 host.append(scene);
}
async function waitForMarkerPatterns(ticket){
 // The pinned AR.js registers patterns asynchronously. A partial set can misidentify a marker.
 while(ticket===run&&!closed){
  const controller=scene?.systems?.arjs?._arSession?.arContext?.arController;
  if(Object.keys(controller?.patternMarkers??{}).length>=AR_TARGETS.length)return;
  await new Promise(resolve=>setTimeout(resolve,30));
 }
}
async function start(){
 if(starting||active||closed)return;
 if(!window.isSecureContext){status($('#ar-status'),'Камера үшін сенімді HTTPS немесе осы компьютердегі localhost қажет. Телефондағы HTTP LAN адресі қауіпсіз емес.',true);return;}
 if(!navigator.mediaDevices?.getUserMedia){status($('#ar-status'),'Бұл браузерде камера API қолжетімсіз. Басқа браузерді немесе 3D режимін пайдалан.',true);return;}
 const ticket=++run;starting=true;update();status($('#ar-status'),'Камера рұқсаты күтілуде…');
 let startupTimer;
 try{
  const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:640},height:{ideal:480}},audio:false});
  if(ticket!==run||closed){stopTracks(acquired);return;}
  stream=acquired;
  status($('#ar-status'),'Камера қосылуда. Маркерді дайында.');
  const deadline=new Promise((_,reject)=>{startupTimer=setTimeout(()=>reject(new Error('AR дайындығын күту уақыты аяқталды')),15000);});
  await Promise.race([loadLibraries(),deadline]);if(ticket!==run||closed)return;
  if(!scene)createScene();
  const source=await Promise.race([sceneReady,deadline]);if(ticket!==run||closed)return;
  const video=source?.domElement;if(!video)throw new Error('Камера көзі дайын емес');
  video.removeAttribute('src');video.loop=false;video.muted=true;video.playsInline=true;video.srcObject=stream;
  // The first playable frame initializes the pinned AR.js tracking context.
  await Promise.race([video.play(),deadline]);if(ticket!==run||closed)return;
  video.onloadeddata?.();
  source.ready=false;
  status($('#ar-status'),'Маркер үлгілері жүктелуде…');
  await Promise.race([waitForMarkerPatterns(ticket),deadline]);if(ticket!==run||closed)return;
  source.ready=true;active=true;$('#ar-welcome').hidden=true;scene.play();scene.renderer.setAnimationLoop(scene.render.bind(scene));resizeVideo();
  status($('#ar-status'),'Камера дайын. Маркер ізделуде…');
 }catch(error){if(ticket===run&&!closed){stop();status($('#ar-status'),cameraErrorMessage(error),true);}}
 finally{clearTimeout(startupTimer);if(ticket===run){starting=false;update();}}
}
function stop(){
 run++;active=false;starting=false;everFound=false;manualSelection=false;stopTracks(stream);stream=null;
 const source=cameraSource();if(source){source.ready=false;if(source.domElement){source.domElement.pause();source.domElement.srcObject=null;}}
 for(const slot of slots.values()){slot.visible=false;slot.marker.object3D.visible=false;}
 scene?.pause();scene?.renderer?.setAnimationLoop(null);$('#ar-welcome').hidden=false;status($('#ar-status'),'Камера өшірілді.');update();
}
window.addEventListener('arjs-video-loaded',e=>{
 const source=cameraSource(),video=e.detail?.component;if(!video||source?.domElement!==video)return;
 host.prepend(video);
 // AR.js dispatches this event to initialize tracking. Keep one context across camera restarts.
 video.onloadeddata=null;
 // The vendor sets ready after dispatch. Hold it until all registered patterns can be matched.
 queueMicrotask(()=>{if(!active)source.ready=false;});
 document.body.removeEventListener('click',source.onInitialClick);
 video.addEventListener('resize',resizeVideo,{signal});resizeVideo();
},{signal});
$('#start-camera').addEventListener('click',start,{signal});$('#stop-camera').addEventListener('click',stop,{signal});
$('#visible-markers').addEventListener('click',e=>{const b=e.target.closest('[data-marker]');if(b&&!b.hidden){manualSelection=true;choose(b.dataset.marker);}},{signal});
$('#ar-mars-neighbors').addEventListener('click',()=>switchMarsView(false),{signal});
$('#ar-mars-system').addEventListener('click',()=>switchMarsView(true),{signal});
$('#ar-scale').addEventListener('input',e=>{const slot=slots.get(selected);if(!active||!slot?.visible||!slot.model)return;slot.scale=Number(e.target.value);placeModel(selected,slot);$('#ar-scale-value').textContent=`${fmt(slot.scale)}×`;},{signal});
$('#ar-spin').addEventListener('click',()=>{const slot=slots.get(selected);if(slot?.visible&&slot.model){setPaused(slot,!isPaused(slot));update();}},{signal});
$('#ar-reset').addEventListener('click',()=>{const slot=slots.get(selected);if(slot?.visible&&slot.model){slot.scale=.5;setPaused(slot,reduceMotion);placeModel(selected,slot);slot.model.userData.spin.rotation.y=0;selectedModel(slot).rotation.x=0;update();}},{signal});
$('#ar-open-info').addEventListener('click',()=>observe(),{signal});$('#ar-ring').addEventListener('click',()=>observe(true),{signal});
for(const [id,label,angle] of [['ar-rotate-left','↶',-.35],['ar-rotate-right','↷',.35]]){const b=document.createElement('button');b.id=id;b.className='small';b.disabled=true;b.textContent=label;b.setAttribute('aria-label',angle<0?'Модельді солға бұру':'Модельді оңға бұру');$('#ar-reset').after(b);b.addEventListener('click',()=>{const slot=slots.get(selected);if(slot?.visible&&slot.model)slot.model.userData.spin.rotation.y+=angle;},{signal});}
window.addEventListener('pagehide',()=>{closed=true;stop();abort.abort();resizeObserver.disconnect();for(const slot of slots.values()){slot.system?.dispose();disposeObject(slot.systemModel);disposeObject(slot.neighborsModel);}const source=cameraSource();if(source){source.domElement.onloadeddata=null;source.dispose();}scene?.systems?.arjs?._arSession?.arContext?.arController?.dispose?.();scene?.renderer?.dispose();scene?.renderer?.forceContextLoss();scene?.remove();},{once:true});
window.planetaryXR=Object.freeze({snapshot:()=>({active,starting,selected,targets:[...slots.keys()],objects:[...slots].map(([id,s])=>({id,scale:s.scale,ready:!!s.model,visible:s.visible})),system:(activeSystem(slots.get(selected))||slots.get(SYSTEM_MARKER.id)?.system)?.snapshot()||null,visible:[...slots].filter(([,s])=>s.visible).map(([id])=>id),streamTracks:stream?.getTracks().filter(t=>t.readyState==='live').length||0,aframe:window.AFRAME?.version,three:window.AFRAME?.THREE.REVISION})});
update();
