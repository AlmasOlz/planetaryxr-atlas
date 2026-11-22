import {moonDetails} from '../js/moon-astronomy.js';
const output=document.querySelector('#results'),button=document.querySelector('#run'),frame=document.querySelector('#moon-frame');
let passed=0,failed=0,errors=[],resources=[];
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const assert=(value,label)=>{if(!value)throw Error(label);passed++;output.textContent+='✓ '+label+'\n';};
async function until(fn,timeout=10000){const start=performance.now();while(!fn()){if(performance.now()-start>timeout)throw Error('Күту аяқталды');await delay(50);}}
const snap=()=>frame.contentWindow.planetaryMoon.snapshot(),d=()=>frame.contentDocument;
const click=id=>d().querySelector(id).click();
const input=(id,value,event='input')=>{const el=d().querySelector(id);el.value=String(value);el.dispatchEvent(new frame.contentWindow.Event(event,{bubbles:true}));};
function collect(){const w=frame.contentWindow;if(!w||!w.planetaryDiagnostics)return;errors.push(...w.planetaryDiagnostics.errors);for(const r of w.performance.getEntriesByType('resource'))resources.push({url:r.name,status:r.responseStatus});}
async function load(){collect();await new Promise(resolve=>{frame.onload=resolve;frame.src='../moon.html?qa=1';});frame.scrollIntoView({block:'start'});await until(()=>d().body.dataset.ready==='moon');}
async function section(label,fn){output.textContent+='\n'+label+'\n';try{await fn();}catch(error){failed++;output.textContent+='✕ '+error.message+'\n';}}
button.addEventListener('click',async()=>{
 button.disabled=true;passed=0;failed=0;errors=[];resources=[];output.textContent='';const progress=localStorage.getItem('planetaryxr.learning.v1'),qaProgress=localStorage.getItem('planetaryxr.learning.v1.qa');
 try{
  await section('Карта, координаттар және уақыт',async()=>{
   await load();assert(snap().mode==='now'&&!snap().devices.camera&&!snap().devices.listening,'Бет рұқсат сұрамай, қазіргі уақыт картасымен ашылады');assert(d().querySelector('nav a[href="moon.html"]').getAttribute('aria-current')==='page','Ортақ навигация Ай бетін көрсетеді');assert(snap().observer===null&&snap().details===null&&d().querySelector('.moon-workspace').hidden,'Орын анықталмай тұрып Ай бағыты көрсетілмейді');
   assert(d().querySelector('#view-camera').getClientRects().length>0,'Камера режимі бастапқы экранда көрінеді');
   click('#view-camera');
   const w=frame.contentWindow,source=d().createElement('canvas'),stream=source.captureStream(1);
   const original=w.navigator.mediaDevices.getUserMedia;
   let requests=0;
   w.navigator.mediaDevices.getUserMedia=async()=>{requests++;return stream;};
   try{
    assert(d().querySelector('#enable-camera').getClientRects().length>0&&d().querySelector('#enable-orientation').getClientRects().length>0,'Камера мен датчик батырмалары орынсыз қолжетімді');
    source.getContext('2d').fillRect(0,0,20,20);
    click('#enable-camera');await until(()=>snap().devices.camera&&!snap().devices.pending);
    assert(requests===1&&!d().querySelector('#moon-video').hidden&&snap().projection===null&&d().querySelector('#moon-marker').hidden,'Орынсыз камера бейнесі ашылады, Ай белгісі жасырын');
   }finally{click('#view-map');w.navigator.mediaDevices.getUserMedia=original;}
   assert(stream.getTracks().every(track=>track.readyState==='ended')&&d().querySelector('.moon-workspace').hidden,'Картаға оралғанда камера жабылады және карта орынды күтеді');
   click('#observer-title');assert(d().querySelector('#manual-observer').open,'Қолмен енгізу ашылды');
   input('#observer-lat',51.4779);input('#observer-lon',0);input('#observer-height',46);d().querySelector('#observer-form').requestSubmit();assert(snap().observer.latitude===51.4779&&snap().observer.elevation===46,'Қолмен ендік, бойлық және биіктік қолданылды');
   input('#observer-lat',91);assert(!d().querySelector('#observer-lat').checkValidity(),'Жарамсыз ендік native валидациядан өтпейді');d().querySelector('#observer-form').requestSubmit();assert(snap().observer.latitude===51.4779,'Қате енгізу белсенді орынды өзгертпейді');input('#observer-lat',51.4779);
   input('#moon-zone','UTC','change');input('#moon-date','2026-11-17');input('#moon-time','12:00');await delay(1250);assert(d().querySelector('#moon-time').value==='12:00','Қазіргі уақыт таймері өңделіп жатқан уақытты қайта жазбайды');d().querySelector('#moon-time-form').requestSubmit();assert(snap().timestamp===Date.parse('2026-11-17T12:00Z')&&snap().mode==='simulation','Таңдалған UTC сәті екі рет ығыспайды');
   const expected=moonDetails(snap().timestamp,snap().observer);assert(Math.abs(snap().details.azimuth-expected.azimuth)<1e-8,'Карта мен ақпарат бір астрономиялық модульді қолданады');assert(snap().path.length===97&&snap().path[0].timestamp===snap().interval.start,'Траектория нақты аралықтың 97 уақытынан алынған');
   const interval={...snap().interval};input('#moon-slider',1440);assert(snap().timestamp===interval.end&&d().querySelector('#moon-date').value==='2026-11-18','Сырғытпа түн ортасында келесі күнді көрсетеді');assert(snap().interval.start===interval.start,'Түн ортасында сырғытпа аралығы секірмейді');
   input('#moon-slider',1439);input('#moon-speed',1800,'change');click('#moon-play');await until(()=>!snap().playing);assert(snap().timestamp===interval.end,'Ойнату аралық соңында тоқтайды');
   input('#moon-slider',600);click('#moon-play');await delay(300);click('#moon-play');const paused=snap().timestamp;await delay(350);assert(snap().timestamp===paused&&!snap().playing,'Кідірту уақытты тоқтатады');
   click('#remember-first');input('#moon-slider',660);click('#compare-second');assert(d().querySelector('#activity-result').textContent.includes('азимут өзгерісі'),'Екі уақытты салыстыру орындалды');
   const h=snap().heading;input('#view-heading',90);assert(snap().heading===90&&snap().heading!==h,'Карта бағыты пернетақтаға қолжетімді сырғытпамен өзгереді');click('#center-moon');assert(Math.abs(snap().heading-snap().details.azimuth)<1e-8,'Ай бағытына қарау картаны орталықтайды');
   click('#moon-now');const before=snap().timestamp;await delay(1250);assert(snap().mode==='now'&&snap().timestamp>before,'Қазір батырмасы үздіксіз ағымдағы уақытқа қайтарады');
  });
  await section('Камера қабаты және рұқсаттар — жасанды API',async()=>{
   input('#moon-zone','UTC','change');input('#moon-date','2026-11-17');input('#moon-time','18:00');d().querySelector('#moon-time-form').requestSubmit();click('#view-camera');assert(!d().querySelector('#simulation-label').hidden&&snap().view==='camera','Тарихи/болашақ уақыт камерада айқын симуляция деп белгіленеді');
   assert(d().querySelector('#moon-video').hidden&&d().querySelector('#simulation-label').textContent.includes('камера өшірулі'),'Камера өшірулі кезде тірі бейне түсіріліп жатыр деп жазылмайды');
   const w=frame.contentWindow;let calls=0,stops=0;Object.defineProperty(w.navigator,'mediaDevices',{configurable:true,value:w.navigator.mediaDevices});const original=w.navigator.mediaDevices.getUserMedia;
   w.navigator.mediaDevices.getUserMedia=async()=>{calls++;throw new w.DOMException('simulated','NotAllowedError');};click('#enable-camera');await until(()=>d().querySelector('#device-status').classList.contains('error'));assert(!snap().devices.camera&&!d().querySelector('#enable-camera').disabled,'Жасанды камера тыйымы: қате түсіндірілді, қайта қосу қолжетімді');assert(d().querySelector('#device-status').textContent.includes('рұқсат'),'Камера қатесі қазақша');
   Object.defineProperty(w,'DeviceOrientationEvent',{configurable:true,value:class {static async requestPermission(){return 'denied';}}});click('#enable-orientation');await until(()=>d().querySelector('#device-status').textContent.includes('датчигіне рұқсат'));assert(!snap().devices.listening&&!d().querySelector('#enable-orientation').disabled,'Жасанды датчик тыйымы: қолмен туралау қалады');
   Object.defineProperty(w,'DeviceOrientationEvent',{configurable:true,value:class {static async requestPermission(){return 'granted';}}});click('#enable-orientation');await until(()=>snap().devices.listening);const reading=new w.Event('deviceorientation');Object.assign(reading,{alpha:270,beta:90,gamma:0,absolute:false});w.dispatchEvent(reading);assert(d().querySelector('#sensor-mode').textContent.includes('Салыстырмалы'),'Салыстырмалы датчик солтүстік ретінде көрсетілмейді');
   input('#calibration-heading',90);click('#calibrate-heading');assert(d().querySelector('#sensor-mode').textContent.includes('тураланған'),'Жасанды датчик белгілі шынайы бағытпен тураланды');click('#disable-devices');assert(!snap().devices.listening&&!snap().devices.camera,'Өшіру камераны және датчиктерді ажыратады');
   input('#view-heading',snap().details.azimuth);input('#view-pitch',snap().details.altitude);assert(snap().projection.kind==='inside'&&!d().querySelector('#moon-marker').hidden,'Қолмен дәл сол бағытта: кадр ішіндегі маркер');input('#view-heading',(snap().details.azimuth+180)%360);assert(snap().projection.kind==='behind'&&d().querySelector('#moon-marker').hidden,'Артындағы Ай: бұрылу нұсқауы, жалған маркер жоқ');
   input('#view-heading',(snap().details.azimuth+45)%360);input('#camera-fov',35);assert(snap().projection.kind==='edge'&&!d().querySelector('#moon-arrow').hidden,'Кадрдан тыс Ай: шеткі бағыттау жебесі');
   input('#moon-time','00:00');d().querySelector('#moon-time-form').requestSubmit();assert(!snap().details.aboveHorizon&&snap().projection.kind==='below'&&d().querySelector('#moon-marker').hidden&&d().querySelector('#moon-arrow').hidden,'Көкжиектен төмен: маркер мен жебе жасырылды');assert(d().querySelector('#moon-guidance').textContent==='Ай көкжиектен төмен','Көкжиек туралы нақты қазақша хабарлама');
   click('#moon-now');assert(d().querySelector('#simulation-label').hidden,'Қазір режимінде симуляция белгісі өшеді');
   input('#moon-date','2026-11-17');input('#moon-time','18:00');d().querySelector('#moon-time-form').requestSubmit();
   const synthetic=d().createElement('canvas');synthetic.width=1920;synthetic.height=1080;synthetic.getContext('2d').fillRect(0,0,1920,1080);const generated=synthetic.captureStream(30);w.navigator.mediaDevices.getUserMedia=async()=>generated;
   click('#enable-camera');await until(()=>snap().devices.camera&&!snap().devices.pending);assert(d().querySelector('#moon-video').videoWidth===1920,'Жасанды canvas бейнеағыны нақты video элементінде ойнатылды');assert(!d().querySelector('#moon-video').hidden,'Жасанды камера қосылғанда ғана video көрсетіледі');assert(snap().details.aboveHorizon&&snap().projection===null&&d().querySelector('#moon-marker').hidden&&d().querySelector('#moon-arrow').hidden,'Тірі камера бағыты белгісіз кезде маркер жоқ');input('#view-pitch',snap().details.altitude);input('#calibration-heading',snap().details.azimuth);click('#calibrate-heading');assert(snap().projection.kind==='inside'&&!d().querySelector('#moon-marker').hidden,'Қолмен тураланған камера Айды кадрда көрсетеді');assert(d().querySelector('#moon-sighting').hidden,'Симуляция кезінде тірі Ай бойынша туралау жасырын');
   const realNow=w.Date.now;
   try{
    const instant=snap().timestamp;w.Date.now=()=>instant;click('#moon-now');
    assert(d().querySelector('#align-to-moon').disabled,'Туралау датчик көрсеткішін күтеді');
    click('#enable-orientation');await until(()=>snap().devices.listening);w.dispatchEvent(reading);
    assert(!d().querySelector('#moon-sighting').hidden&&!d().querySelector('#align-to-moon').disabled,'Тірі камера мен датчик дайын кезде Ай бойынша туралау қолжетімді');
    click('#align-to-moon');
    const p=snap().projection;assert(p.kind==='inside'&&Math.hypot(p.x,p.y)<1e-8,'Ай бойынша туралау маркерді екі осьте де ортаға келтіреді');
    w.Date.now=()=>instant+6100;
    await delay(500);
    assert(snap().devices.listening&&!d().querySelector('#align-to-moon').disabled,'Телефон қозғалыссыз тұрғанда датчик пен туралау сақталады');
    const rect=d().querySelector('#moon-video').getBoundingClientRect(),marker=d().querySelector('#moon-marker');
    const cover=Math.max(rect.width/synthetic.width,rect.height/synthetic.height),ctx=synthetic.getContext('2d');
    let lights=[[.41,.47]];
    const paint=w.setInterval(()=>{
     ctx.fillStyle='black';ctx.fillRect(0,0,synthetic.width,synthetic.height);
     ctx.fillStyle='white';
     for(const [x,y] of lights){
      ctx.beginPath();ctx.arc(synthetic.width/2+(x-.5)*rect.width/cover,synthetic.height/2+(y-.5)*rect.height/cover,4/cover,0,2*Math.PI);ctx.fill();
     }
    },35);
    const at=(x,y)=>marker.classList.contains('image-spot')&&Math.abs(parseFloat(marker.style.left)/100-x)<.006&&Math.abs(parseFloat(marker.style.top)/100-y)<.006;
    try{
     await until(()=>at(.41,.47));
     assert(true,'Сақина есептелген орталықтан ығысқан бейне дискісіне дәл түсті');
     lights=[[.42,.46]];await until(()=>at(.42,.46));
     lights=[];await until(()=>!marker.classList.contains('image-spot'));
     lights=[[.41,.47],[.55,.49]];await delay(400);
     assert(!marker.classList.contains('image-spot'),'Екі жарық нысан болса, автоматты растау жоқ');
     d().querySelector('#moon-video').dispatchEvent(new w.MouseEvent('click',{clientX:rect.left+.41*rect.width,clientY:rect.top+.47*rect.height,bubbles:true}));
     await until(()=>at(.41,.47));
     assert(d().querySelector('#moon-guidance').textContent.includes('өзің таңдаған'),'Түрту арқылы кадрдағы екі нысанның біреуі таңдалды');
     lights=[];await until(()=>!marker.classList.contains('image-spot'));
     const fallback=snap().projection;
     assert(fallback.kind==='inside'&&Math.abs(fallback.x+.18)<.012&&Math.abs(fallback.y+.06)<.012,'Бейне дискісі жоғалғанда есептелген белгі түртілген орынға қайтады');
    }finally{w.clearInterval(paint);}
    const turn=new w.Event('deviceorientation');Object.assign(turn,{alpha:250,beta:90,gamma:0,absolute:false});w.dispatchEvent(turn);
    assert(Math.abs(snap().projection.x)>.05,'Телефон бұрылғанда белгі кадр ортасынан жылжиды');
   }finally{w.Date.now=realNow;}
   click('#view-map');assert(generated.getTracks().every(t=>t.readyState==='ended'),'Картаға қайтуда жасанды бейненің барлық трегі тоқтады');
   w.navigator.mediaDevices.getUserMedia=original;assert(!snap().devices.listening&&!snap().devices.camera&&!d().querySelector('#sky-map').hidden,'Картаға қайту барлық құрылғы ресурсын тоқтатады');assert(calls===1&&stops===0,'Физикалық камера ашылған жоқ');
   Object.defineProperty(w.navigator,'geolocation',{configurable:true,value:{getCurrentPosition(_ok,fail){fail({code:1});}}});click('#locate-observer');assert(d().querySelector('#location-status').textContent.includes('рұқсат берілмеді'),'Жасанды геолокация тыйымында қолмен орын енгізу қалады');
   assert(!d().querySelector('#location-help').hidden&&d().querySelector('.observer-prompt').contains(d().querySelector('#location-status')),'Геолокация қатесі мен көмек карта алдында көрінеді');
   const locations=[];Object.defineProperty(w.navigator,'geolocation',{configurable:true,value:{getCurrentPosition(ok,fail,options){locations.push({ok,fail,options});}}});click('#locate-observer');assert(d().querySelector('#location-status').textContent.includes('күтілуде')&&d().querySelector('#locate-observer').disabled,'Орын сұрауы бірден көрінеді және қайталанған сұрау жіберілмейді');
   locations[0].fail({code:3});assert(locations.length===2&&locations[1].options.enableHighAccuracy&&locations[1].options.timeout===30000,'Жасанды timeout-тан кейін дәл орын бір рет қайта сұралады');
   locations[1].ok({coords:{latitude:43.2389,longitude:76.8897,altitude:800,accuracy:12},timestamp:Date.now()});const gps=snap(),expectedGps=moonDetails(gps.timestamp,{latitude:43.2389,longitude:76.8897,elevation:800});assert(gps.observerSource==='geolocation'&&Math.abs(gps.details.azimuth-expectedGps.azimuth)<1e-8&&Math.abs(gps.details.altitude-expectedGps.altitude)<1e-8,'Жасанды GPS орны карта мен Ай есебіне берілді');
   assert(!d().querySelector('#locate-observer').disabled&&d().querySelector('#observer-prompt-title').textContent.includes('орның бойынша'),'Сәтті орын карта алдында расталады');
  });
  await section('Экран өлшемдері, мәзір және мәтін',async()=>{
   for(const [width,height]of [[1280,850],[1024,768],[768,1024],[375,812],[320,740],[812,375]]){
    frame.style.width=width+'px';frame.style.height=height+'px';await delay(150);
    const doc=d();assert(doc.documentElement.scrollWidth<=doc.documentElement.clientWidth+1,`${width}×${height}: карта беті көлденең созылмайды`);
    const clipped=[...doc.querySelectorAll('h1,h2,h3,p,button,dd,dt,label')].filter(el=>el.getClientRects().length&&!el.closest('nav')).filter(el=>el.scrollWidth>el.clientWidth+2);assert(!clipped.length,`${width}: мәтін қиылмайды ${clipped.map(e=>e.id).join(',')}`);
    const small=[...doc.querySelectorAll('button,.button,input:not([type=checkbox]),select')].filter(e=>e.getClientRects().length&&!e.closest('details:not([open])')).filter(e=>{const r=e.getBoundingClientRect();return r.width<43.9||r.height<43.9;});assert(!small.length,`${width}: басқарулар кемінде 44×44`);
    if(width<=960){click('#menu-toggle');assert(doc.querySelector('#menu-toggle').getAttribute('aria-expanded')==='true',`${width}: мәзір ашылады`);doc.querySelector('#menu-toggle').dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert(doc.activeElement===doc.querySelector('#menu-toggle'),`${width}: Escape фокусты қайтарады`);}
    const a=doc.querySelector('#sky-viewport').getBoundingClientRect(),b=doc.querySelector('.moon-info').getBoundingClientRect();assert(a.right<=b.left||a.bottom<=b.top,`${width}: ақпарат карта/камера аймағын жаппайды`);
    click('#view-camera');doc.querySelector('#alignment-controls').open=true;await delay(50);assert(doc.documentElement.scrollWidth<=doc.documentElement.clientWidth+1,`${width}: ашық камера баптауы экранға сыяды`);click('#view-map');
   }
  });
  await section('Беттен шығу — жасанды бейне және датчик',async()=>{
   const w=frame.contentWindow,attached=new Map(),add=w.addEventListener.bind(w),remove=w.removeEventListener.bind(w),types=['deviceorientation','deviceorientationabsolute','orientationchange'];
   w.addEventListener=(type,fn,options)=>{if(types.includes(type)){if(!attached.has(type))attached.set(type,new Set());attached.get(type).add(fn);}return add(type,fn,options);};
   w.removeEventListener=(type,fn,options)=>{attached.get(type)?.delete(fn);return remove(type,fn,options);};
   Object.defineProperty(w,'DeviceOrientationEvent',{configurable:true,value:class {static async requestPermission(){return 'granted';}}});
   const source=d().createElement('canvas');source.width=640;source.height=480;source.getContext('2d').fillRect(0,0,640,480);const stream=source.captureStream(1);w.navigator.mediaDevices.getUserMedia=async()=>stream;
   click('#view-camera');click('#enable-camera');await until(()=>snap().devices.camera&&!snap().devices.pending);click('#enable-orientation');await until(()=>snap().devices.listening);assert([...attached.values()].reduce((n,s)=>n+s.size,0)===3,'Жасанды датчиктер бір тыңдаушы жиынын қосты');const old=w.planetaryMoon;collect();
   await new Promise(resolve=>{frame.onload=resolve;w.location.href=new URL('compare.html?qa=1',w.location.href).href;});await until(()=>d().querySelector('#compare-table table'));
   assert(stream.getTracks().every(t=>t.readyState==='ended'),'Басқа бөлімге шыққанда барлық жасанды камера трегі тоқтады');assert([...attached.values()].every(s=>s.size===0)&&!old.snapshot().devices.listening,'Беттен шығуда датчик тыңдаушылары алынды');await load();
  });
  await section('Сақтау, қателер және ресурстар',async()=>{
   collect();assert(localStorage.getItem('planetaryxr.learning.v1')===progress&&localStorage.getItem('planetaryxr.learning.v1.qa')===qaProgress,'Ай әрекеттері оқу тапсырмалары мен тест нәтижесін өзгертпейді');assert(errors.length===0,'Ұсталмаған браузер қатесі жоқ: '+errors.join('; '));assert(!resources.some(r=>r.status>=400),'HTTP 4xx/5xx ресурстары жоқ');assert(resources.some(r=>r.url.endsWith('/vendor/astronomy-2.1.19.js')&&r.status===200),'Жергілікті Astronomy Engine HTTP 200 арқылы жүктелді');assert(resources.every(r=>new URL(r.url).origin===location.origin),'Сыртқы runtime сұрауы жоқ');
  });
 }finally{collect();document.querySelector('#resource-log').textContent=JSON.stringify({errors,resources},null,2);output.textContent+=`\nНәтиже: ${passed} тексеру өтті, ${failed} бөлім сәтсіз.\nФизикалық телефон, камера және компас тексерілген жоқ.\n`;button.disabled=false;frame.style.width='1200px';frame.style.height='850px';frame.src='about:blank';}
});
