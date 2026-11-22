import {PLANETS,QUIZ,BY_ID,fmt} from '../js/data.js';
import {vrCapability} from '../js/capabilities.js';
import {STORAGE_KEY} from '../js/learning.js';
import {SOLAR_PLANETS,orderLabel} from '../js/solar-data.js';
import {AR_TARGETS} from '../js/ar-targets.js';
const QA_KEY=STORAGE_KEY+'.qa';
const frame=document.querySelector('#test-frame'),output=document.querySelector('#results'),button=document.querySelector('#run');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let passed=0,failed=0,errors=[],resources=[];
function assert(ok,label){if(!ok)throw Error(label);passed++;output.textContent+=`✓ ${label}\n`;}
async function until(fn,timeout=15000){const start=performance.now();while(performance.now()-start<timeout){const value=fn();if(value)return value;await delay(80);}throw Error('Күту уақыты аяқталды');}
function collect(){const w=frame.contentWindow;if(w?.planetaryDiagnostics)errors.push(...w.planetaryDiagnostics.errors);for(const r of w?.performance?.getEntriesByType('resource')||[])resources.push({page:w.location.pathname,url:r.name,status:r.responseStatus,bytes:r.transferSize});}
async function load(path){collect();await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Бет ашылмады: '+path)),15000);frame.onload=()=>{clearTimeout(timer);resolve();};frame.src='../'+path+(path.includes('?')?'&':'?')+'qa=1';});frame.scrollIntoView({block:'start'});return frame.contentDocument;}
async function reload(){collect();await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Жаңарту уақыты аяқталды')),15000);frame.onload=()=>{clearTimeout(timer);resolve();};frame.contentWindow.location.reload();});frame.scrollIntoView({block:'start'});return frame.contentDocument;}
const click=(doc,selector)=>{const el=doc.querySelector(selector);if(!el)throw Error('Элемент жоқ: '+selector);el.click();};
const state=()=>JSON.parse(localStorage.getItem(QA_KEY)||'{}');
async function check(name,fn){output.textContent+=`\n${name}\n`;try{await fn();}catch(e){failed++;output.textContent+=`✕ ${e.message}\n`;}}
button.addEventListener('click',async()=>{
 button.disabled=true;output.textContent='';passed=0;failed=0;errors=[];resources=[];document.querySelector('#resource-log').textContent='';const backup=localStorage.getItem(QA_KEY);localStorage.removeItem(QA_KEY);
 try{
  await check('Күн жүйесі: орбиталар, реті және басқару',async()=>{
   const d=await load('solar.html');await until(()=>d.body.dataset.ready==='solar',30000);const snap=()=>frame.contentWindow.planetaryXR.snapshot();
   assert(snap().ready&&snap().planets.length===8&&snap().mode==='orbits','Күн және сегіз планета · әдепкі орбиталар');
   assert(snap().controls.touchRotate&&snap().controls.touchZoom,'Бір саусақпен бұру және екі саусақпен масштабтау конфигурациясы');
   for(const p of SOLAR_PLANETS){click(d,`[data-solar-body="${p.id}"]`);assert(snap().selected===p.id&&d.querySelector('#solar-info h2').textContent===orderLabel(p.id),p.name+' таңдауы және Күннен реті');assert(snap().planets.filter(x=>x.orbitSelected).length===1&&snap().planets.find(x=>x.id===p.id).orbitSelected,p.name+' орбитасы белгіленді');assert(d.querySelector('#solar-open-individual').getAttribute('href').includes('body='+p.id),'Жеке зерттеу сілтемесі '+p.name);}
   if(!snap().paused)click(d,'#solar-play');const before=snap();await delay(180);assert(snap().time===before.time,'Қозғалыс тоқтады');click(d,'#solar-play');
   const moving=await until(()=>{const current=snap();return current.time>before.time&&current;});
   assert(moving.planets.every((p,i)=>JSON.stringify(p.position)!==JSON.stringify(before.planets[i].position)),'Сегіз планета қозғалады');assert(JSON.stringify(moving.sun)===JSON.stringify(before.sun),'Күн орталықта қалады');click(d,'#solar-play');
   click(d,'#mode-order');assert(snap().sun[0]<snap().planets[0].position[0]&&snap().planets.every((p,i)=>!i||p.position[0]>snap().planets[i-1].position[0]),'Қатар Күннен Нептунға дейін');assert(d.querySelector('#solar-mode-description').textContent.includes('Оқу сызбасы'),'Жеңілдетілген оқу сызбасы деп белгіленген');
   click(d,'#mode-orbits');const trails=d.querySelector('#solar-trails');trails.checked=false;trails.dispatchEvent(new frame.contentWindow.Event('change'));assert(snap().planets.every(p=>!p.trailVisible),'Жарық іздері өшіріледі');
   const range=d.querySelector('#solar-speed');range.value='2';range.dispatchEvent(new frame.contentWindow.Event('input'));assert(snap().speed===2,'Жылдамдық өзгерді');click(d,'#solar-reset');const distance=()=>Math.hypot(...snap().camera),full=distance();click(d,'#solar-zoom-in');assert(distance()<full,'Жақындату');click(d,'#solar-reset');assert(Math.abs(distance()-full)<.01,'Бүкіл жүйені көрсету');
  });
  await check('Навигация және басты бет',async()=>{const d=await load('index.html');await until(()=>d.querySelector('nav a'));for(const href of ['explore.html','ar.html','vr.html','compare.html','learn.html','guide.html'])assert(!!d.querySelector(`a[href="${href}"]`),href+' сілтемесі');const resources=frame.contentWindow.performance.getEntriesByType('resource');assert(!resources.some(r=>/aframe|three\.module|ar-3\.4/.test(r.name)),'Басты бет ауыр кітапханаларды жүктемейді');});
  await check('Барлық 3D нысандар, Сатурн сақинасы және басқару',async()=>{
   const d=await load('explore.html?body=earth');await until(()=>frame.contentWindow.planetaryXR?.snapshot().ready);const snap=()=>frame.contentWindow.planetaryXR.snapshot();
   for(const p of PLANETS){
    click(d,`[data-body="${p.id}"]`);await until(()=>d.body.dataset.ready===p.id);assert(d.querySelector('#body-name').textContent===p.name,p.name+' атауы мен моделі');
    assert(snap().textures.some(t=>t.url.endsWith('/'+p.texture)&&t.width>0&&t.height>0),p.name+' текстурасы декодталды');
    assert(d.querySelector('#object-title').textContent===p.name&&d.querySelector('#info-intro').textContent.includes(fmt(p.diameterKm)),p.name+' тақырыбы мен ғылыми деректері сәйкес');
    assert(d.querySelector('#open-ar').getAttribute('href').includes('body='+p.id)&&d.querySelector('#add-compare').getAttribute('href').includes('left='+p.id),p.name+' AR және салыстыру сілтемелері сәйкес');
    assert(d.querySelector('#scene-placeholder').hidden&&d.querySelector('#scene').getAttribute('aria-busy')==='false',p.name+' дайын болғанда жүктелу күйі өшеді');
    if(!snap().paused)click(d,'#spin-toggle');const stopped=snap().rotation;await delay(120);assert(snap().rotation===stopped,p.name+' айналуын тоқтату');
    click(d,'#spin-toggle');await until(()=>snap().rotation!==stopped);assert((snap().rotation-stopped)*(p.rotationHours<0?-1:1)>0,p.name+' айналу бағыты');click(d,'#spin-toggle');
    const before=snap().camera[2];click(d,'#zoom-in');await delay(100);const near=snap().camera[2];assert(near<before,p.name+' жақындату');click(d,'#zoom-out');await delay(100);assert(snap().camera[2]>near,p.name+' алыстату');click(d,'#reset-view');
   }
   click(d,'[data-body="saturn"]');await until(()=>d.body.dataset.ready==='saturn');assert(snap().ring&&snap().ringDoubleSided,'Сатурн сақинасы: текстура және екі жақ');click(d,'#inspect-ring');assert(state().tasks.saturn.mode==='3d','Сақина тапсырмасы 3D деп сақталды');
   click(d,'[data-body="earth"]');await until(()=>d.body.dataset.ready==='earth');click(d,'#open-info');assert(state().tasks.earth.mode==='3d','Жер ақпараты нақты әрекетпен белгіленді');
   if(!snap().paused)click(d,'#spin-toggle');const stopped=snap().rotation;await delay(200);assert(Math.abs(stopped-snap().rotation)<1e-7,'Айналуды тоқтату');click(d,'#spin-toggle');await until(()=>snap().rotation!==stopped);assert(snap().rotation!==stopped,'Айналуды жалғастыру');
   const before=snap().camera;click(d,'#zoom-in');await delay(120);assert(JSON.stringify(snap().camera)!==JSON.stringify(before),'Жақындату');click(d,'#reset-view');assert(snap().camera.every((x,i)=>Math.abs(x-before[i])<.01),'Көріністі бастапқы камераға қалпына келтіру');
   const range=d.querySelector('#spin-speed');range.value='2';range.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));assert(snap().speed===2,'Жылдамдықты өзгерту');
  });
  await check('Салыстыру және оқу барысы',async()=>{const d=await load('compare.html');await until(()=>d.querySelector('#compare-table table'));click(d,'#compare-form button');assert(state().tasks.compare.mode==='compare','Жер–Марс тапсырмасы');assert(d.querySelector('#compare-ratio').textContent.includes(fmt(BY_ID.earth.diameterKm/BY_ID.mars.diameterKm)),'Диаметр қатынасы');d.querySelector('#compare-right').value='earth';click(d,'#compare-form button');assert(d.querySelector('#compare-status').classList.contains('error'),'Бір нысанды өзімен салыстыруға болмайды');});
  await check('Нысанды басқа режимге өткізу',async()=>{
   let d=await load('explore.html?body=neptune');await until(()=>d.body.dataset.ready==='neptune');click(d,'#add-compare');await until(()=>frame.contentDocument?.querySelector('#compare-left')?.value==='neptune'&&frame.contentDocument.querySelector('#compare-table table'));d=frame.contentDocument;assert(d.querySelector('#compare-right').value==='mars'&&d.querySelector('#compare-table').textContent.includes('Нептун'),'Нептун салыстыруға нақты берілді');
   d=await load('explore.html?body=saturn');await until(()=>d.body.dataset.ready==='saturn');click(d,'#open-ar');await until(()=>frame.contentDocument?.body?.dataset.page==='ar'&&frame.contentWindow.planetaryXR);d=frame.contentDocument;assert(d.querySelector('#ar-info').textContent.includes('Сатурн маркері'),'AR ішінде Сатурн маркері сұралады');assert(!frame.contentWindow.planetaryXR.snapshot().active,'AR-ға ауысу камераны өздігінен қоспайды');
  });
  await check('Тапсырмалар, тест, қайта тапсыру және сақтау',async()=>{
   let d=await load('learn.html');await until(()=>d.querySelector('[data-answer]'));
   for(const id of ['jupiter','saturn'])d.querySelector(`input[value="${id}"]`).checked=true;click(d,'#giants-form button');d.querySelector('#pluto-category').value='dwarf';click(d,'#pluto-form button');assert(Object.keys(state().tasks).length===5,'Бес тапсырма орындалды');
   for(let i=0;i<10;i++){click(d,`[data-answer="${QUIZ[i].correct}"]`);assert(!!d.querySelector('.quiz-explanation'),'Жауап түсіндірмесі '+(i+1));click(d,'#next-question');}
   assert(d.querySelector('.score').textContent==='10 / 10','Тест нәтижесі 10/10');assert(d.querySelector('#quiz-content').textContent.includes('100%'),'Нәтиже 100%');
   d=await reload();await until(()=>d.querySelector('.score'));assert(d.querySelector('.score').textContent==='10 / 10','Бетті жаңартқандағы нәтиже');assert(d.querySelectorAll('.task.done').length===5,'Жаңартқаннан кейін бес тапсырма сақталды');click(d,'#retry-quiz');assert(Object.keys(state().answers).length===0&&state().attempts.length===1,'Қайта тапсыру тарихты сақтайды');
   click(d,`[data-answer="${(QUIZ[0].correct+1)%4}"]`);assert(!!d.querySelector('.quiz-option.wrong'),'Қате жауап белгіленді');assert(d.querySelectorAll('.quiz-option:disabled').length===4,'Берілген жауапты өзгерту мүмкін емес');d=await reload();await until(()=>d.querySelector('[data-answer]'));assert(Object.keys(state().answers).length===1,'Жартылай тест жауабы сақталды');assert(d.body.dataset.quiz==='1','Жаңартқанда келесі жауапсыз сұрақ ашылды');
   for(let i=1;i<10;i++){click(d,`[data-answer="${QUIZ[i].correct}"]`);click(d,'#next-question');}
   assert(d.querySelector('.score').textContent==='9 / 10'&&d.querySelector('#quiz-content').textContent.includes('90%'),'Қайта тапсырған тест: 9/10 және 90%');assert(state().attempts.length===2,'Екі талпыныстың тарихы сақталды');
   d=await reload();await until(()=>d.querySelector('.score'));assert(d.querySelector('.score').textContent==='9 / 10','Жаңартқанда қайта тапсырған нәтиже сақталды');
   click(d,'#reset-progress');click(d,'#confirm-reset');assert(!localStorage.getItem(QA_KEY),'Оқу нәтижелерін тазалау');
  });
  await check('AR камера қателері (жасанды API жауаптары)',async()=>{
   const d=await load('ar.html');await until(()=>frame.contentWindow.planetaryXR);const w=frame.contentWindow,media=w.navigator.mediaDevices;if(!media)throw Error('Қауіпсіз localhost/HTTPS қажет');const original=media.getUserMedia;
   try{for(const [name,message] of [['NotAllowedError','рұқсат берілмеді'],['NotFoundError','Камера табылмады'],['NotReadableError','Камера ашылмады']]){
    media.getUserMedia=()=>Promise.reject(new w.DOMException('Simulated by browser QA',name));click(d,'#start-camera');await until(()=>d.querySelector('#ar-status').textContent.includes(message));assert(!w.planetaryXR.snapshot().active&&!w.planetaryXR.snapshot().streamTracks,name+': қазақша қате, ағын жоқ');assert(!d.querySelector('#start-camera').disabled,name+': қайта қосуға болады');
   }assert(!Object.values(state().tasks||{}).some(x=>x.mode==='ar'),'Жасанды қате AR тапсырмасын орындамады');assert(!!d.querySelector('a[href="explore.html"]'),'AR балама 3D сілтемесі');}finally{media.getUserMedia=original;}
  });
  await check('AR камерасының өлшемі (жасанды бейне, нақты AR.js)',async()=>{
   const d=await load('ar.html');await until(()=>frame.contentWindow.planetaryXR);const w=frame.contentWindow,media=w.navigator.mediaDevices,original=media.getUserMedia,enumerate=media.enumerateDevices;
   const source=d.createElement('canvas');source.width=640;source.height=480;const context=source.getContext('2d'),streams=[];let markerImage=null;const paint=w.setInterval(()=>{context.fillStyle='white';context.fillRect(0,0,640,480);if(markerImage)context.drawImage(markerImage,140,60,360,360);},100);
   media.enumerateDevices=async()=>[{kind:'videoinput',deviceId:'layout-test',label:'Layout test camera'}];
   media.getUserMedia=async()=>{const stream=source.captureStream(5);streams.push(stream);return stream;};
   try{
    click(d,'#start-camera');await until(()=>d.querySelector('#arjs-video')?.videoWidth>0&&w.planetaryXR.snapshot().streamTracks===1,30000);
    for(const target of AR_TARGETS){
     const img=new w.Image();img.src=target.preview;await img.decode();markerImage=img;
     await until(()=>w.planetaryXR.snapshot().objects.some(x=>x.id===target.id&&x.ready&&x.visible),30000);click(d,`[data-marker="${target.id}"]`);assert(w.planetaryXR.snapshot().selected===target.id,target.name+' маркері жасанды бейнеден танылды');
     if(target.id==='solar-system'){assert(w.planetaryXR.snapshot().system.planets.length===8,'Жаңа маркер толық жүйені көрсетеді');const select=d.querySelector('#ar-system-body');for(const p of SOLAR_PLANETS){select.value=p.id;select.dispatchEvent(new w.Event('change'));assert(d.querySelector('#ar-system-facts h2').textContent===orderLabel(p.id),p.name+' AR реті');}}
     else assert(d.querySelector('#ar-info h2').textContent===orderLabel(target.id),target.name+' жеке AR ақпараты');
    }
    markerImage=null;await until(()=>w.planetaryXR.snapshot().visible.length===0);assert(d.querySelector('#ar-scale').disabled,'Маркер жоғалғанда басқару өшеді');
    for(const [width,height] of [[1280,850],[375,812],[812,375]]){
     frame.style.width=width+'px';frame.style.height=height+'px';await delay(1200);
     const body=d.body.getBoundingClientRect(),host=d.querySelector('#ar-host').getBoundingClientRect(),video=d.querySelector('#arjs-video').getBoundingClientRect(),canvas=d.querySelector('#ar-host canvas').getBoundingClientRect();
     assert(Math.abs(body.width-d.documentElement.clientWidth)<1&&Math.abs(body.left)<1,`${width}: камера бүкіл бетті тарылтпайды және жылжытпайды`);
     assert(d.documentElement.scrollWidth<=d.documentElement.clientWidth+1,`${width}: камера көлденең айналдыру қоспайды`);
     assert(['left','top','width','height'].every(key=>Math.abs(video[key]-canvas[key])<1),`${width}: бейне мен 3D қабаты сәйкес`);
     assert(video.left<=host.left+1&&video.right>=host.right-1&&video.top<=host.top+1&&video.bottom>=host.bottom-1,`${width}: камера аймағы толығымен жабылған`);
    }
    click(d,'#stop-camera');assert(streams.every(stream=>stream.getTracks().every(track=>track.readyState==='ended')),'Камера өшкенде жасанды бейненің барлық ағыны тоқтайды');
    const start=d.querySelector('#start-camera'),rect=start.getBoundingClientRect();frame.contentWindow.scrollTo(0,0);start.scrollIntoView({block:'center'});const visible=start.getBoundingClientRect();
    assert(rect.width>0&&start.contains(d.elementFromPoint(visible.left+visible.width/2,visible.top+visible.height/2)),'Қайта қосу батырмасын 3D қабаты жаппайды');
    click(d,'#start-camera');await until(()=>!w.planetaryXR.snapshot().starting&&w.planetaryXR.snapshot().streamTracks===1);click(d,'#stop-camera');
    assert(!Object.values(state().tasks||{}).some(task=>task.mode==='ar'),'Жасанды бейне AR тапсырмасын орындамайды');
   }finally{w.clearInterval(paint);media.getUserMedia=original;media.enumerateDevices=enumerate;streams.forEach(stream=>stream.getTracks().forEach(track=>track.stop()));frame.style.width='1200px';frame.style.height='850px';}
  });
  await check('VR қолдауы жоқ жағдай (жасанды API)',async()=>{
   const d=await load('vr.html');await until(()=>frame.contentWindow.planetaryXR?.snapshot().ready===9);const w=frame.contentWindow;
   const result=await vrCapability({secure:true,xr:{isSessionSupported:async()=>false}});assert(!result.supported&&result.message.includes('қолжетімсіз'),'immersive-vr жоқ деген түсінікті жауап');assert(w.planetaryXR.snapshot().mode==='3d','Шлемсіз қарау VR деп белгіленбейді');
   if(!w.planetaryXR.snapshot().supported)assert(!d.querySelector('#xr-fallback').hidden&&d.querySelector('#enter-vr').hidden,'Нақты браузер: VR жоқ, балама 3D сілтемесі көрінеді');
  });
  await check('Компьютер, телефон және көлденең экран орналасуы',async()=>{
   for(const [width,height] of [[1280,850],[768,1024],[375,812],[320,740],[812,375]]){
    frame.style.width=width+'px';frame.style.height=height+'px';
    for(const route of ['index.html','solar.html','moon.html','explore.html','ar.html','vr.html','compare.html','learn.html','markers.html','guide.html']){
     const d=await load(route);await until(()=>d.querySelector('nav a'));if(route==='explore.html'){
      await until(()=>PLANETS.some(p=>d.body.dataset.ready===p.id));click(d,'[data-body="saturn"]');await until(()=>d.body.dataset.ready==='saturn');const snap=()=>frame.contentWindow.planetaryXR.snapshot();
      assert(snap().ringBounds.length===64&&snap().ringBounds.every(([x,y])=>Math.abs(x)<1&&Math.abs(y)<1),`${width}: бастапқы Сатурн сақинасы түгел көрінеді`);
      click(d,'#inspect-ring');assert(snap().ringBounds.every(([x,y])=>Math.abs(x)<1&&Math.abs(y)<1),`${width}: сақинаны зерттеу бұрышы экранға сыяды`);
     }if(route==='solar.html')await until(()=>d.body.dataset.ready==='solar');if(route==='solar.html')await until(()=>d.body.dataset.ready==='solar');if(route==='moon.html')await until(()=>d.body.dataset.ready==='moon');if(route==='vr.html')await until(()=>d.body.dataset.ready==='vr');if(route==='markers.html')await until(()=>d.querySelectorAll('.marker-card img').length===10);await delay(100);
     const viewport=d.documentElement.clientWidth;assert(d.documentElement.scrollWidth<=viewport+1,`${width}×${height} ${route}: бет ені аспайды`);
     if(width<=960){const toggle=d.querySelector('#menu-toggle'),nav=d.querySelector('#site-nav');assert(nav.getClientRects().length===0,`${width} ${route}: мәзір бастапқыда жабық`);click(d,'#menu-toggle');assert(toggle.getAttribute('aria-expanded')==='true'&&nav.getBoundingClientRect().height>0,`${width} ${route}: мәзір ашылды`);toggle.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert(toggle.getAttribute('aria-expanded')==='false'&&nav.getClientRects().length===0&&d.activeElement===toggle,`${width} ${route}: Escape мәзірді жапты және фокусты қайтарды`);}
     const clipped=[...d.querySelectorAll('h1,h2,h3,p,button,.button,dd,dt')].filter(el=>el.getClientRects().length&&!el.closest('nav,.body-picker,.table-scroll')).filter(el=>el.scrollWidth>el.clientWidth+2);
     assert(!clipped.length,`${width} ${route}: мәтіндер қиылмайды${clipped.map(e=>e.textContent.slice(0,35)).join(';')}`);
     const small=[...d.querySelectorAll('button,.button')].filter(el=>el.getClientRects().length).filter(el=>{const r=el.getBoundingClientRect();return r.width<43.9||r.height<43.9;});assert(!small.length,`${width} ${route}: батырма аймағы кемінде 44×44`);
     const canvas=d.querySelector('.scene canvas'),aside=d.querySelector('.workspace aside');if(canvas&&aside){const a=canvas.getBoundingClientRect(),b=aside.getBoundingClientRect();assert(a.right<=b.left||a.bottom<=b.top||b.right<=a.left||b.bottom<=a.top,`${width} ${route}: панель 3D көріністі жаппайды`);}
     if(route==='compare.html'){
      d.querySelector('#compare-left').value='uranus';d.querySelector('#compare-right').value='neptune';click(d,'#compare-form button');await delay(80);
      const host=d.querySelector('#compare-visual').getBoundingClientRect(),[a,b]=[...d.querySelectorAll('.compare-planet')].map(el=>el.getBoundingClientRect());
      assert(a.left>=host.left&&b.right<=host.right&&a.right<b.left,`${width}: Уран/Нептун қиылмайды, бірін-бірі жаппайды`);
      assert(Math.abs(a.width/b.width-BY_ID.uranus.diameterKm/BY_ID.neptune.diameterKm)<.002,`${width}: салыстырудың диаметр қатынасы сақталды`);
     }
    }
   }frame.style.width='1200px';frame.style.height='850px';
  });
  await check('Консоль және ресурстар',async()=>{collect();assert(errors.length===0,'Ұсталмаған браузер қателері жоқ: '+errors.join('; '));const bad=resources.filter(r=>r.status>=400);assert(bad.length===0,'Жүктелген ресурстарда HTTP 4xx/5xx жоқ: '+bad.map(r=>r.url).join('; '));assert(resources.some(r=>r.url.endsWith('/assets/optimized/saturn-ring.webp')&&r.status===200),'Сақина текстурасы нақты HTTP 200 жауабымен келді');});
 }finally{
  document.querySelector('#resource-log').textContent=JSON.stringify({errors,resources},null,2);frame.src='about:blank';if(backup===null)localStorage.removeItem(QA_KEY);else localStorage.setItem(QA_KEY,backup);button.disabled=false;output.textContent+=`\nНәтиже: ${passed} тексеру өтті, ${failed} бөлім сәтсіз.\nФизикалық камера, басылған маркер және VR шлем тексерілмейді.\n`;
 }
});
