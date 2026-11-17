import {PLANETS,BY_ID,fmt} from './data.js';
import {$,showInfo,status} from './common.js';
import {store} from './store.js';
import {THREE,createWorld,createPlanet,disposeObject} from './space.js';
let world,current,selected,request=0,paused=window.matchMedia('(prefers-reduced-motion: reduce)').matches,speed=1,infoOpened=false;
const load=$('#load-status');
$('#body-picker').innerHTML=PLANETS.map((p,i)=>`<button data-body="${p.id}" aria-pressed="false"><span class="catalogue-number">${String(i+1).padStart(2,'0')}</span><img class="body-thumbnail" src="${p.texture}" alt="" width="56" height="56" loading="lazy"><span>${p.name}${p.id==='pluto'?'<small>Ергежейлі планета</small>':''}</span></button>`).join('');
function syncSpin(){$('#spin-toggle').textContent=paused?'Айналуды жалғастыру':'Айналуды тоқтату';$('#spin-toggle').setAttribute('aria-pressed',String(paused));}
function fitView(){
 if(!world||!current)return;
 const radius=selected.id==='saturn'?2.325:1;
 const distance=radius/(Math.tan(THREE.MathUtils.degToRad(world.camera.fov/2))*Math.min(world.camera.aspect,1))*1.08;
 const offset=world.camera.position.clone().sub(world.controls.target);
 if(offset.length()<distance)world.camera.position.copy(world.controls.target).add(offset.setLength(distance));
 world.controls.update();
}
function reset(ring=false){if(!world)return;world.camera.position.set(ring?3.5:0,ring?3.1:0.45,ring?4.7:4.8);world.controls.target.set(0,0,0);fitView();world.controls.update();if(current)current.scale.setScalar(1);}
function observe(ring=false){store.dispatch({type:'inspect',body:selected.id,mode:'3d',modelReady:current?.userData.ready===true,infoOpened,ringViewed:ring&&current?.userData.ringReady===true});status($('#observation-status'),ring?'Сатурн сақинасы зерттелді · 3D':selected.id==='earth'?'Жер туралы ақпарат ашылды · 3D':'Ақпарат ашылды · 3D');}
async function select(id){
 const p=BY_ID[id];if(!p||!world)return;const ticket=++request;selected=p;infoOpened=false;
 disposeObject(current);current=null;
 document.body.dataset.ready='loading';
 $('#scene').setAttribute('aria-busy','true');$('#scene-placeholder').hidden=false;
 $('#body-number').textContent=`${String(PLANETS.indexOf(p)+1).padStart(2,'0')} / 09 · Күн жүйесінің атласы`;
 $('#object-title').textContent=p.name;$('#object-description').textContent=p.fact.split('. ')[0].replace(/\.$/,'')+'.';
 $('#info-intro').innerHTML=`<span class="eyebrow">${p.type}</span><h2 id="intro-name">${p.name} туралы</h2><p>${p.fact}</p><dl class="facts preview-facts"><div><dt>Экваторлық диаметрі</dt><dd>${fmt(p.diameterKm)} <span>км</span></dd></div><div><dt>Күннен орташа қашықтығы</dt><dd>${fmt(p.distanceMillionKm)} <span>млн км</span></dd></div><div><dt>Жыл ұзақтығы</dt><dd>${fmt(p.orbitalDays)} <span>Жер тәулігі</span></dd></div></dl>`;
 const qa=new URLSearchParams(location.search).get('qa')==='1'?'&qa=1':'';
 $('#open-ar').href=`ar.html?body=${p.id}${qa}`;$('#add-compare').href=`compare.html?left=${p.id}${qa}`;
 $('#body-name').textContent=p.name;$('#body-type').textContent=p.type;
 $('#planet-info').hidden=true;$('#info-intro').hidden=false;$('#open-info').disabled=true;$('#open-info').hidden=false;
 $('#inspect-ring').hidden=p.id!=='saturn';$('#inspect-ring').disabled=true;status($('#observation-status'),'');
 document.querySelectorAll('[data-body]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.body===id)));
 status(load,`${p.name}: модель жүктелуде…`);
 try{
  const obj=await createPlanet(p);if(ticket!==request){disposeObject(obj);return;}
  current=obj;world.scene.add(obj);reset();$('#open-info').disabled=false;$('#inspect-ring').disabled=false;
  $('#scene-placeholder').hidden=true;$('#scene').setAttribute('aria-busy','false');
  status(load,`${p.name} дайын · ${p.id==='pluto'?'Ергежейлі планета':'Шартты масштаб'}`);
  const url=new URL(location.href);url.searchParams.set('body',p.id);history.replaceState(null,'',url.search);document.body.dataset.ready=p.id;
 }catch(e){if(ticket!==request)return;$('#scene-placeholder').hidden=true;$('#scene').setAttribute('aria-busy','false');status(load,`${p.name} моделін жүктеу мүмкін болмады. Ресурс файлын тексеріп, нысанды қайта таңда.`,true);console.error(e);document.body.dataset.ready='error';}
}
try{
 world=createWorld($('#scene'));const clock=new THREE.Clock();
 const fitObserver=new ResizeObserver(()=>{world.resize();fitView();});fitObserver.observe($('#scene'));
 world.renderer.setAnimationLoop(()=>{const dt=Math.min(clock.getDelta(),0.05);if(current&&!paused)current.userData.spin.rotation.y+=dt*0.2*speed*(selected.rotationHours<0?-1:1);world.controls.update();world.renderer.render(world.scene,world.camera);});
 $('#body-picker').addEventListener('click',e=>{const b=e.target.closest('[data-body]');if(b)select(b.dataset.body);});
 $('#spin-toggle').addEventListener('click',()=>{paused=!paused;syncSpin();});syncSpin();
 $('#spin-speed').addEventListener('input',e=>{speed=Number(e.target.value);$('#speed-value').textContent=`${speed}×`;});
 $('#reset-view').addEventListener('click',()=>reset());
 const zoom=factor=>{world.camera.position.sub(world.controls.target).multiplyScalar(factor).add(world.controls.target);const distance=world.camera.position.distanceTo(world.controls.target);if(distance<world.controls.minDistance||distance>world.controls.maxDistance)world.camera.position.sub(world.controls.target).setLength(THREE.MathUtils.clamp(distance,world.controls.minDistance,world.controls.maxDistance)).add(world.controls.target);world.controls.update();};
 $('#zoom-in').addEventListener('click',()=>zoom(.8));$('#zoom-out').addEventListener('click',()=>zoom(1.25));
 $('#open-info').addEventListener('click',()=>{if(!current)return;infoOpened=true;showInfo(selected);$('#planet-info').hidden=false;$('#info-intro').hidden=true;$('#open-info').hidden=true;observe();});
 $('#inspect-ring').addEventListener('click',()=>{if(selected.id!=='saturn'||!current?.userData.ringReady)return;reset(true);infoOpened=true;showInfo(selected);$('#planet-info').hidden=false;$('#info-intro').hidden=true;$('#open-info').hidden=true;observe(true);});
 $('#scene').addEventListener('rendererror',e=>status(load,e.detail,true));
 window.addEventListener('pagehide',()=>{request++;fitObserver.disconnect();world.dispose();},{once:true});
 window.planetaryXR=Object.freeze({snapshot});
 const fromUrl=new URLSearchParams(location.search).get('body');await select(BY_ID[fromUrl]?fromUrl:store.state.lastBody);
}catch(e){$('#scene-placeholder').hidden=true;$('#scene').setAttribute('aria-busy','false');status(load,'Бұл браузерде 3D көрініс ашылмады. WebGL қолдауын тексер немесе басқа браузермен аш.',true);console.error(e);}
// Read-only diagnostics used by the browser integration suite.
export function snapshot(){
 const textures=[],ringBounds=[],ring=current?.getObjectByName('saturn-ring');
 current?.traverse(o=>{const map=o.material?.map;if(map)textures.push({url:map.image?.currentSrc||map.image?.src,width:map.image?.width,height:map.image?.height});});
 if(ring){world.scene.updateMatrixWorld(true);world.camera.updateMatrixWorld(true);for(let i=0;i<64;i++){const a=i/64*Math.PI*2;ringBounds.push(new THREE.Vector3(Math.cos(a)*2.325,Math.sin(a)*2.325,0).applyMatrix4(ring.matrixWorld).project(world.camera).toArray());}}
 return {body:selected?.id,ready:!!current,paused,speed,ring:!!current?.userData.ringReady,ringDoubleSided:ring?.material.side===THREE.DoubleSide,camera:world?.camera.position.toArray(),rotation:current?.userData.spin.rotation.y,infoOpened,textures,ringBounds,rendererRevision:THREE.REVISION};
}
