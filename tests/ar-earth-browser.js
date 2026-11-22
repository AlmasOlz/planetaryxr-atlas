const button=document.querySelector('#run'),results=document.querySelector('#results'),frame=document.querySelector('#test-frame');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function until(predicate,label,timeout=15000){
 const deadline=performance.now()+timeout;
 while(performance.now()<deadline){
  const value=predicate();
  if(value)return value;
  await delay(100);
 }
 throw Error(label);
}

button.addEventListener('click',async()=>{
 button.disabled=true;
 results.textContent='';
 let passed=0,failed=0,paint,track,restore,w,d;
 const assert=(ok,label)=>{
  if(!ok)throw Error(label);
  results.textContent+=`✓ ${label}\n`;
  passed++;
 };
 try{
  frame.src='../ar.html?body=earth&qa=1';
  await until(()=>frame.contentDocument?.body?.dataset.page==='ar'&&frame.contentWindow.planetaryXR,'AR беті ашылмады');
  w=frame.contentWindow;d=frame.contentDocument;
  const snapshot=w.planetaryXR.snapshot,media=w.navigator.mediaDevices;
  assert(!!media?.getUserMedia&&!snapshot().active,'AR беті ашылды және камера өшірулі');
  const marker=new w.Image();
  marker.src=new URL('../assets/marker-images/earth.png',import.meta.url).href;
  await marker.decode();
  const canvas=d.createElement('canvas');canvas.width=640;canvas.height=480;
  const context=canvas.getContext('2d');
  const started=performance.now();
  let frames=0;
  const draw=()=>{
   const size=[280,320,360][Math.floor((performance.now()-started)/6000)%3];
   context.fillStyle='white';context.fillRect(0,0,640,480);
   context.drawImage(marker,(640-size)/2,(480-size)/2,size,size);
   context.fillStyle=frames++%2?'white':'#fafafa';context.fillRect(0,0,4,4);
  };
  draw();paint=w.setInterval(draw,80);
  const original=media.getUserMedia;
  restore=()=>{media.getUserMedia=original;};
  let requests=0;
  media.getUserMedia=async()=>{
   requests++;
   const stream=canvas.captureStream(12);[track]=stream.getVideoTracks();
   return stream;
  };
  d.querySelector('#start-camera').click();
  await until(()=>snapshot().active&&d.querySelector('#arjs-video')?.videoWidth===640,'Жасанды бейне іске қосылмады',25000);
  assert(requests===1&&snapshot().streamTracks===1,'AR камера көзі бір бейне ағынын алды');
  await until(()=>snapshot().objects.some(item=>item.id==='earth'&&item.ready&&item.visible),'AR.js Жер маркерін дайын үлгімен көрсете алмады',30000);
  const recognized=snapshot();
  assert(recognized.selected==='earth'&&recognized.visible.length===1&&d.querySelector('#marker-status').textContent.includes('Маркер табылды · Жер'),'AR.js бейнедегі жалғыз Жер маркерін дұрыс таныды');
  const scene=d.querySelector('#marker-scene'),anchor=d.querySelector('#marker-earth');
  const cluster=anchor.getObject3D('planet');
  const order=[...cluster.children].sort((a,b)=>a.position.x-b.position.x);
  assert(order.map(model=>model.name).join()===['venus','earth','mars'].join()&&order[1].position.x===0,'3D модельдер реті: Шолпан → Жер → Марс');
  assert(order.every(model=>{
   const sphere=model.getObjectByProperty('isMesh',true);
   return sphere?.material.map.image.width>0;
  }),'Үш планетаның текстурасы жүктелді');
  assert(!d.querySelector('#ar-neighbors').hidden&&d.querySelector('#ar-neighbors').textContent.includes('Шолпан → Жер → Марс'),'Ақпарат панелі Шолпан → Жер → Марс қатарын көрсетті');
  const projected=await until(()=>{
   if(!anchor.object3D.visible||!scene.renderer.info.render.calls)return null;
   scene.object3D.updateMatrixWorld(true);scene.camera.updateMatrixWorld(true);
   const points=order.map(model=>model.getWorldPosition(new w.AFRAME.THREE.Vector3()).project(scene.camera));
   return points.every(p=>Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1)?points:null;
  },'Үш модельдің орталығы кадрға сыймады');
  assert(projected[0].x<projected[1].x&&projected[1].x<projected[2].x,'Үш модель кадрда солдан оңға қарай дұрыс тұр');
  d.querySelector('#stop-camera').click();
  assert(track?.readyState==='ended'&&!snapshot().active,'Камераны тоқтату сынақ ағынын жапты');
 }catch(error){
  failed++;
  results.textContent+=`✕ ${error.message}\n`;
  if(w?.planetaryXR&&d){
   const {visible,active,streamTracks}=w.planetaryXR.snapshot();
   results.textContent+=`${d.querySelector('#ar-status').textContent}\nБелсенді: ${active}, ағын: ${streamTracks}, маркерлер: ${visible.join(', ')}\n`;
  }
 }finally{
  w?.clearInterval(paint);
  restore?.();
  track?.stop();
  frame.src='about:blank';
  button.disabled=false;
  results.textContent+=`Нәтиже: ${passed} өтті, ${failed} сәтсіз.\n`;
  results.textContent+='Физикалық камера мен басылған маркер пайдаланылған жоқ.';
 }
});
