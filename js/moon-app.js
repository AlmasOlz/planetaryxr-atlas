import {$,status} from './common.js';
import {validateObserver,moonDetails,moonPosition,moonPath,riseSet,wrap360,angleDelta} from './moon-astronomy.js';
import {deviceZone,zonedParts,parseZoned,dayInterval,formatTime,createTimeline} from './moon-time.js';
import {manualFrame,rotateHeading,frameHeading,framePitch,moonAlignment,calibrationOffset,effectiveFov,projectMoon,pathSegments,mapPoint} from './moon-projection.js';
import {createDevices} from './moon-devices.js';
import {createDiskTracker} from './moon-image.js';
import {createObserverLocator,geolocationAllowed,locationError} from './moon-location.js';
import {cities,receiveObservation,shareObservation} from './observation-session.js';

const timeline=createTimeline(),localZone=deviceZone(),canvas=$('#sky-map'),video=$('#moon-video'),viewport=$('#sky-viewport'),context=canvas.getContext('2d'),abort=new AbortController();
const listen=(target,event,fn)=>target.addEventListener(event,fn,{signal:abort.signal});
const fmt=value=>new Intl.NumberFormat('kk-KZ',{maximumFractionDigits:1}).format(value);
const setText=(selector,text)=>{const el=$(selector);if(el.textContent!==text)el.textContent=text;};
let observer=null,source='',observerSource=null,observationCity='',locationState={status:'idle',errorCode:null},view='map',heading=0,pitch=0,fov=65,rawFrame=null,sensorAbsolute=false,alignment=null,manualAligned=false,details=null,path=[],events=null,cacheKey='',alive=true,timeDraft=false;
const locator=createObserverLocator({geolocation:()=>navigator.geolocation,secure:window.isSecureContext,policyAllowed:geolocationAllowed(document),onState:state=>{
 if(!alive)return;locationState=state;if(state.status==='error')$('#location-help').open=true;renderLocation();
},onLocation:result=>{
 if(!alive)return;
 observer=result.observer;observerSource='geolocation';observationCity='';source=`Геолокация · ${result.accuracy===null?'дәлдігі белгісіз':`дәлдік шамамен ${Math.round(result.accuracy)} м`}${result.elevationKnown?'':' · биіктік белгісіз, 0 м'}`;
 for(const [id,key]of [['observer-lat','latitude'],['observer-lon','longitude'],['observer-height','elevation']])$('#'+id).value=String(observer[key]);
 observerChanged();
}});
function observerChanged(){
 disk.clear();
 alignment=null;
 manualAligned=false;
 if(view==='map'){heading=moonDetails(timeline.state.timestamp,observer).azimuth;$('#view-heading').value=String(Math.round(heading)%360);}
 render();
}
function renderLocation(){
 const pending=['locating','precise'].includes(locationState.status),error=locationState.status==='error';
 $('#locate-observer').disabled=pending;$('#cancel-location').hidden=!pending;$('#location-help').hidden=!error||locationState.errorCode==='manual';
 $('#locate-observer').textContent=pending?'Орның анықталуда…':'Орнымды анықтау';
 $('#observer-prompt-title').textContent=error?'Орның жаңартылмады':!observer?'Орның анықталмаған':observerSource==='geolocation'?'Ай орның бойынша есептелді':observerSource==='sky'?'Аспан картасындағы орын қолданылуда':'Қолмен енгізілген орын қолданылуда';
 $('#observer-prompt-description').textContent=observer?`Ендік ${observer.latitude.toFixed(5)}°, бойлық ${observer.longitude.toFixed(5)}°, биіктік ${fmt(observer.elevation)} м. ${source}.`:'Айды өз аспаныңнан табу үшін орныңды анықта немесе координаттарыңды енгіз.';
 const message=error?(locationState.message||locationError(locationState.errorCode)):locationState.status==='locating'?'Орныңды анықтауға рұқсат күтілуде…':locationState.status==='precise'?'Алғашқы сұрау орын анықтамады. Дәлірек орынды қайта іздеуде, 30 секундқа дейін күтуі мүмкін…':observerSource==='geolocation'?'Координаттар қолданылды. Ай бағыты, тууы/батуы және траектория осы орынға қайта есептелді.':observerSource==='manual'?'Бақылаушы орны қолданылды.':'Геолокация тек батырманы басқанда сұралады.';
 const el=$('#location-status');if(el.textContent!==message||el.classList.contains('error')!==error)status(el,message,error);
}
const devices=createDevices({video,onChange:(message,error)=>{
 status($('#device-status'),message,error);syncDeviceButtons();
 if(!devices.state.listening){
  if(rawFrame)setText('#sensor-mode','Қолмен туралау · жуық бағыт');
  rawFrame=null;alignment=null;
 }
 renderOverlay();
},onOrientation:reading=>{
 if(rawFrame&&sensorAbsolute!==reading.absolute)alignment=null;
 rawFrame=reading.frame;sensorAbsolute=reading.absolute;
 $('#sensor-mode').textContent=alignment?'Датчик · қолмен шынайы азимутқа тураланған, жуық':sensorAbsolute?'Абсолют датчик · солтүстік тірегі құрылғыға тәуелді, жуық':'Салыстырмалы датчик · шынайы азимутпен туралау қажет; әзірге қолмен';
 renderOverlay();
}});
function syncDeviceButtons(){
 $('#enable-camera').disabled=devices.state.pending||devices.state.camera;
 $('#enable-orientation').disabled=devices.state.listening||devices.state.orientationPending;
}
function frame(){
 if(rawFrame&&alignment)return alignment(rawFrame);
 return rawFrame&&sensorAbsolute?rawFrame:manualFrame(heading,pitch);
}
function canSightMoon(){
 return view==='camera'&&devices.state.camera&&!devices.state.pending&&timeline.state.mode==='now'&&details?.aboveHorizon;
}
function cameraFov(){
 const rect=viewport.getBoundingClientRect();
 return effectiveFov(fov,rect.width,rect.height,video.videoWidth||rect.width,video.videoHeight||rect.height);
}
function cameraProjection(lens=cameraFov()){
 if(!details)return null;
 if(details.aboveHorizon&&devices.state.camera&&!(rawFrame&&(sensorAbsolute||alignment))&&!manualAligned)return null;
 return projectMoon(details,frame(),lens);
}
const disk=createDiskTracker(video,viewport,()=>{
 const lens=cameraFov();
 return {projected:cameraProjection(lens),tanH:lens.tanH};
},renderOverlay);
let missedTapUntil=0;
function renderOverlay(){
 const liveSighting=!!canSightMoon();
 disk.setActive(liveSighting);
 if(!liveSighting)missedTapUntil=0;
 $('#moon-sighting').hidden=!liveSighting;
 $('#align-to-moon').disabled=!rawFrame;
 if(!alignment)setText('#sighting-status',rawFrame?'':'Туралау үшін «Датчиктерді қосу» батырмасын бас.');
 const marker=$('#moon-marker'),arrow=$('#moon-arrow');marker.hidden=true;arrow.hidden=true;
 if(view==='map'){
  video.hidden=true;
  if(!details)return;
  const direction=['Солтүстік','Солтүстік-шығыс','Шығыс','Оңтүстік-шығыс','Оңтүстік','Оңтүстік-батыс','Батыс','Солтүстік-батыс'][Math.round(details.azimuth/45)%8];
  setText('#moon-guidance',details.aboveHorizon?`${direction} · ${fmt(details.azimuth)}°. Сол бағытқа қарап, көкжиектен ${fmt(details.altitude)}° жоғары қара.`:`Ай көкжиектен ${fmt(-details.altitude)}° төмен.`);
  return;
 }
 video.hidden=!devices.state.camera;
 setText('#simulation-label',devices.state.camera?'Уақытты зерттеу · тірі бейне — қазіргі сәттікі':'Уақытты зерттеу · камера өшірулі');
 $('#camera-reticle').hidden=!devices.state.camera;
 $('#viewport-label').textContent=devices.state.camera?'Тікелей камера · жуық бағыттау':'Камера өшірулі · қолмен бағыттау алдын ала көрінісі';
 const basis=frame();
 setText('#heading-value',`${fmt(frameHeading(basis))}°`);
 setText('#pitch-value',`${fmt(framePitch(basis))}°`);
 const spot=disk.point;
 marker.classList.toggle('image-spot',!!spot);
 if(spot){
  marker.hidden=false;marker.style.left=`${50+spot.x*50}%`;marker.style.top=`${50+spot.y*50}%`;
  marker.style.transform='translate(-50%,-50%)';
  setText('#moon-guidance',disk.confirmed?'Сақина кадрда өзің таңдаған жарық нысанды қадағалап тұр.':'Сақина есептелген бағыт маңындағы жарық дақты көрсетеді. Ай болса, оны түртіп раста.');
  return;
 }
 const projection=cameraProjection();
 const missedTap=liveSighting&&performance.now()<missedTapUntil;
 const missMessage='Түрткен жерде жеке жарық дақ ажыратылмады. Ай анық көрінгенде қайта түрт.';
 if(!projection){
  setText('#moon-guidance',missedTap?missMessage:observer?'Бағыттау үшін датчиктерді қос немесе камераны қолмен турала. Ай кадрда көрінсе, оны түрт.':'Айдың бағытын көру үшін «Орнымды анықтау» батырмасын бас немесе координаттарды енгіз.');
  return;
 }
 const guidance=liveSighting&&projection.kind==='inside'?'Үзік сақина — есептелген бағыт. Ай кадрда көрінсе, бейнедегі Айды түрт.':projection.message;
 setText('#moon-guidance',missedTap?missMessage:guidance);
 if(projection.kind==='inside'||projection.kind==='edge'){
  const el=projection.kind==='inside'?marker:arrow;el.hidden=false;el.style.left=`${50+projection.x*50}%`;el.style.top=`${50+projection.y*50}%`;
  el.style.transform=`translate(-50%,-50%)${projection.kind==='edge'?` rotate(${projection.angle}deg)`:''}`;
 }
}
function drawMap(){
 if(view!=='map'||!details||!context)return;
 const rect=viewport.getBoundingClientRect(),w=rect.width,h=rect.height,dpr=Math.min(devicePixelRatio||1,2);
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
 context.setTransform(dpr,0,0,dpr,0,0);context.fillStyle='#080B10';context.fillRect(0,0,w,h);
 const xy=(azimuth,altitude)=>mapPoint({azimuth,altitude},heading,w,h);
 const horizon=xy(0,0).y;context.fillStyle='#1B1D1C';context.fillRect(0,horizon,w,h-horizon);
 context.strokeStyle='#343A43';context.lineWidth=1;context.font='12px "Segoe UI", Arial';context.textAlign='left';
 for(const alt of [-90,-60,-30,0,30,60,90]){const y=xy(0,alt).y;context.beginPath();context.moveTo(0,y);context.lineTo(w,y);context.stroke();context.fillStyle=alt===0?'#F3F1EA':'#ABB3BE';context.fillText(`${alt}°${alt===0?' · көкжиек':''}`,8,y-6);}
 context.textAlign='center';
 const directions=w<420?[[0,'Солт.'],[90,'Шығ.'],[180,'Оңт.'],[270,'Бат.']]:[[0,'Солтүстік'],[90,'Шығыс'],[180,'Оңтүстік'],[270,'Батыс']],margin=w<420?24:38;
 for(const [az,label]of directions){const x=w*(.5+angleDelta(az,heading)/360);context.strokeStyle='#343A43';context.beginPath();context.moveTo(x,55);context.lineTo(x,h);context.stroke();const tx=Math.max(margin,Math.min(w-margin,x));context.fillStyle='#F3F1EA';context.fillText(label,tx,h-16);}
 if($('#show-path').checked){
  for(const [a,b]of pathSegments(path,heading,w,h)){context.strokeStyle=a.above&&b.above?'#DE9C70':'#727A84';context.setLineDash(a.above&&b.above?[]:[4,4]);context.beginPath();context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);context.stroke();}
  context.setLineDash([]);
  for(let i=0;i<path.length;i+=12){const p=path[i],{x,y}=xy(p.azimuth,p.altitude);if(x>25&&x<w-25){context.fillStyle='#ABB3BE';context.font='10px "Segoe UI", Arial';context.fillText(formatTime(p.timestamp,timeline.state.zone,false),x,y-8);}}
 }
 const {x,y}=xy(details.azimuth,details.altitude);
 context.fillStyle=details.aboveHorizon?'#F3F1EA':'#ABB3BE';context.beginPath();context.arc(x,y,10,0,2*Math.PI);context.fill();context.strokeStyle='#DE9C70';context.beginPath();context.arc(x,y,16,0,2*Math.PI);context.stroke();context.font='13px "Segoe UI", Arial';context.fillText('Ай',Math.max(25,Math.min(w-25,x)),y<90?y+28:y-24);
 canvas.setAttribute('aria-label',`Ай: азимут ${fmt(details.azimuth)}°, биіктік ${fmt(details.altitude)}°. ${details.aboveHorizon?'Көкжиектен жоғары':'Ай көкжиектен төмен'}. Траектория: ${path.length} уақыт нүктесі.`);
}
function render(){
 renderLocation();
 $('.moon-workspace').hidden=!observer&&view==='map';
 if(!observer){renderOverlay();return;}
 for(const section of document.querySelectorAll('[data-needs-observer]'))section.hidden=false;
 const s=timeline.state,p=zonedParts(s.timestamp,s.zone),day=dayInterval(p.date,s.zone),key=[observer.latitude,observer.longitude,observer.elevation,day.start,day.end].join(':');
 details=moonDetails(s.timestamp,observer);
 if(cacheKey!==key){cacheKey=key;events=riseSet(observer,day.start,day.end);}
 const pathKey=[observer.latitude,observer.longitude,observer.elevation,s.interval.start,s.interval.end].join(':');
 if(canvas.dataset.pathKey!==pathKey){path=moonPath(observer,s.interval.start,s.interval.end);canvas.dataset.pathKey=pathKey;}
 $('#selected-time').textContent=`${formatTime(s.timestamp,s.zone)} · ${s.zone}`;
 $('#moon-azimuth').textContent=`${fmt(details.azimuth)}°`;
 $('#moon-altitude').textContent=`${fmt(details.altitude)}°`;
 $('#moon-phase').textContent=details.phaseName;$('#moon-illumination').textContent=`${fmt(details.illuminated*100)}%`;
 $('#moon-rise').textContent=events.rise===null?'Бұл тәулікте тумайды':formatTime(events.rise,s.zone,false);
 $('#moon-set').textContent=events.set===null?'Бұл тәулікте батпайды':formatTime(events.set,s.zone,false);
 $('#horizon-status').textContent=details.aboveHorizon?'Ай орталығы көкжиектен жоғары.':'Ай көкжиектен төмен';
 if(!timeDraft){$('#moon-date').value=p.date;$('#moon-time').value=p.time;}
 $('#time-mode').textContent=s.mode==='now'?'Қазіргі уақыт':'Уақытты зерттеу';
 $('#simulation-label').hidden=view!=='camera'||s.mode==='now';
 $('#timezone-label').textContent=`Көрсету белдеуі: ${s.zone} · есептеу: UTC`;
 $('#interval-label').textContent=`${formatTime(s.interval.start,s.zone)} — ${formatTime(s.interval.end,s.zone)}`;
 const slider=$('#moon-slider');slider.max=String((s.interval.end-s.interval.start)/60000);slider.value=String((s.timestamp-s.interval.start)/60000);
 slider.setAttribute('aria-valuetext',`${formatTime(s.timestamp,s.zone)} · ${s.zone}`);
 $('#moon-play').textContent=s.playing?'Кідірту':'Ойнату';$('#moon-play').setAttribute('aria-pressed',String(s.playing));
 $('#heading-value').textContent=`${fmt(heading)}°`;
 $('#pitch-value').textContent=`${fmt(pitch)}°`;$('#fov-value').textContent=`${fov}°`;
 renderOverlay();drawMap();
}
function changeView(next){
 if(next!==view)manualAligned=false;
 view=next;const camera=next==='camera';
 if(!camera){devices.stop();rawFrame=null;alignment=null;syncDeviceButtons();$('#sensor-mode').textContent='Қолмен туралау · жуық бағыт';}
 for(const id of ['camera-controls','pitch-control','alignment-controls'])$('#'+id).hidden=!camera;
 canvas.hidden=camera;video.hidden=true;$('#map-controls').hidden=camera;$('#camera-reticle').hidden=true;
 $('#view-map').setAttribute('aria-pressed',String(!camera));$('#view-camera').setAttribute('aria-pressed',String(camera));
 $('#viewport-label').textContent='Аспан картасы · есептелген орын';render();
}
listen($('#view-map'),'click',()=>changeView('map'));listen($('#view-camera'),'click',()=>changeView('camera'));
listen($('#enable-camera'),'click',()=>{manualAligned=false;devices.startCamera();syncDeviceButtons();});
listen($('#enable-orientation'),'click',()=>{manualAligned=false;devices.startOrientation();syncDeviceButtons();});
listen($('#disable-devices'),'click',()=>{devices.stop();rawFrame=null;alignment=null;syncDeviceButtons();$('#sensor-mode').textContent='Қолмен туралау · жуық бағыт';status($('#device-status'),'Камера мен датчиктер өшірілді.');renderOverlay();});
listen(video,'loadedmetadata',renderOverlay);
function alignSighting(spot){
 if(!canSightMoon()||!rawFrame)return;
 const target=moonPosition(Date.now(),observer);
 if(!target.aboveHorizon)return;
 alignment=moonAlignment(rawFrame,target,spot,cameraFov());
 setText('#sighting-status','Ай бойынша тураланды. Телефонды бұрып, Айға қайта бағыттап тексер.');
 setText('#sensor-mode','Датчик · Ай бойынша тураланған, жуық');
}
listen(video,'click',event=>{
 if(!canSightMoon())return;
 const rect=video.getBoundingClientRect();
 const found=disk.select(2*(event.clientX-rect.left)/rect.width-1,2*(event.clientY-rect.top)/rect.height-1);
 if(found)alignSighting(disk.point);
 missedTapUntil=found?0:performance.now()+2500;
 renderOverlay();
});
listen($('#align-to-moon'),'click',()=>{
 alignSighting(null);
 renderOverlay();
});
listen($('#calibrate-heading'),'click',()=>{
 const value=$('#calibration-heading').value,n=Number(value);
 if(value===''||!Number.isFinite(n)||n<0||n>360){status($('#device-status'),'Шынайы азимутты 0°–360° аралығында енгіз.',true);return;}
 setText('#sighting-status','');
 if(rawFrame){const offset=calibrationOffset(rawFrame,n);alignment=reading=>rotateHeading(reading,offset);$('#sensor-mode').textContent='Датчик · қолмен шынайы азимутқа тураланған, жуық';}
 else{heading=wrap360(n);manualAligned=true;$('#view-heading').value=String(heading);$('#sensor-mode').textContent='Қолмен тураланған · азимут пен еңкеюді өзің өзгерт';}
 status($('#device-status'),'Белгілі шынайы азимутпен тураланды. Көрініс әлі де жуық.');render();
});
for(const [id,set]of [['view-heading',v=>heading=v],['view-pitch',v=>pitch=v]])listen($('#'+id),'input',event=>{
 set(Number(event.target.value));if(view==='camera'){devices.stopOrientation();rawFrame=null;alignment=null;syncDeviceButtons();$('#sensor-mode').textContent='Қолмен туралау · жуық бағыт';}render();
});
listen($('#camera-fov'),'input',event=>{fov=Number(event.target.value);$('#fov-value').textContent=`${fov}°`;renderOverlay();});
listen($('#show-path'),'change',drawMap);listen($('#center-moon'),'click',()=>{heading=details.azimuth;$('#view-heading').value=String(Math.round(heading)%360);render();});
let pointer=null;
listen(canvas,'pointerdown',event=>{if(event.button!==0)return;pointer={id:event.pointerId,x:event.clientX,heading};canvas.setPointerCapture(event.pointerId);});
listen(canvas,'pointermove',event=>{if(pointer&&pointer.id===event.pointerId){heading=wrap360(pointer.heading-(event.clientX-pointer.x)/canvas.clientWidth*360);$('#view-heading').value=String(Math.round(heading)%360);$('#heading-value').textContent=`${fmt(heading)}°`;drawMap();}});
const release=()=>pointer=null;listen(canvas,'pointerup',release);listen(canvas,'pointercancel',release);listen(canvas,'lostpointercapture',release);
listen($('#observer-form'),'submit',event=>{
 event.preventDefault();
 try{
  const next=validateObserver($('#observer-lat').value,$('#observer-lon').value,$('#observer-height').value);
  locator.cancel();observer=next;observerSource='manual';observationCity='';source='Қолмен енгізілді';observerChanged();
  $('#manual-observer').open=false;
  $(view==='map'?'#view-map':'#view-camera').focus();
 }catch(error){locationState={status:'error',errorCode:'manual',message:error.message};renderLocation();}
});
listen($('#locate-observer'),'click',()=>locator.request());
listen($('#cancel-location'),'click',()=>locator.cancel());
for(const id of ['moon-date','moon-time'])listen($('#'+id),'input',()=>{timeDraft=true;status($('#time-status'),'Жаңа уақыт енгізілді. Оны қолдану үшін «Уақытты көрсету» батырмасын бас.');});
listen($('#moon-time-form'),'submit',event=>{
 event.preventDefault();try{const result=parseZoned($('#moon-date').value,$('#moon-time').value,timeline.state.zone);timeline.select(result.timestamp);timeDraft=false;status($('#time-status'),result.ambiguous?'Сағат кері ауысатын екі мәнді уақыт: бірінші қайталануы таңдалды.':'Таңдалған уақыт көрсетілді. Камера суреті әрқашан қазіргі сәттікі.');render();}catch(error){status($('#time-status'),error.message,true);}
});
listen($('#moon-zone'),'change',event=>{timeDraft=false;timeline.setZone(event.target.value==='device'?localZone:event.target.value);status($('#time-status'),'Белдеу өзгерді; UTC сәті сол күйінде сақталды.');render();});
listen($('#open-sky-moon'),'click',()=>{const state=timeline.state;shareObservation('sky',{observer,city:observationCity,timestamp:state.timestamp,zone:state.zone,live:state.mode==='now'});});
listen($('#moon-slider'),'input',event=>{timeDraft=false;timeline.slide(Number(event.target.value)/Number(event.target.max));status($('#time-status'),'Уақытты зерттеу · аралық тұрақты, түн ортасында күн ауысады.');render();});
listen($('#moon-now'),'click',()=>{timeDraft=false;timeline.now();status($('#time-status'),'Қазіргі уақыт үздіксіз жаңарады.');render();});
listen($('#moon-play'),'click',()=>{timeDraft=false;timeline.play();status($('#time-status'),'Уақытты зерттеу · таңдалған аралықтың соңында ойнату тоқтайды.');render();});
listen($('#moon-speed'),'change',event=>timeline.setSpeed(Number(event.target.value)));
const resize=new ResizeObserver(()=>{drawMap();renderOverlay();});resize.observe(viewport);
let lastTick=performance.now(),lastRender=0;
const timer=setInterval(()=>{
 if(!alive||document.hidden){lastTick=performance.now();return;}
 const now=performance.now(),elapsed=now-lastTick;lastTick=now;const before=timeline.state;
 timeline.tick(elapsed);
 if(before.playing||timeline.state.mode==='now'&&now-lastRender>=1000){lastRender=now;render();}
},250);
listen(document,'visibilitychange',()=>{if(document.hidden){devices.stop();rawFrame=null;alignment=null;syncDeviceButtons();if(timeline.state.playing)timeline.play();status($('#device-status'),'Бет жасырылғанда камера мен датчиктер өшірілді.');renderOverlay();}});
listen(window,'pagehide',()=>{alive=false;disk.setActive(false);locator.dispose();clearInterval(timer);resize.disconnect();devices.dispose();abort.abort();});
// Read-only diagnostics support reproducible browser checks; no permissions or learning events.
window.planetaryMoon={snapshot:()=>({observer:observer?{...observer}:null,observerSource,location:locator.state,...timeline.state,details:details?{...details}:null,events:events?{...events}:null,path:path.map(p=>({...p})),view,heading,pitch,fov,devices:devices.state,projection:cameraProjection()})};
const observation=receiveObservation('moon');
if(observation){
 observer=observation.observer;observationCity=observation.city;observerSource='sky';
 source=observationCity?`${cities[observationCity].name} · алдын ала таңдалған орын`:'Аспан картасынан алынды';
 timeline.setZone(observation.zone);
 if(!observation.live)timeline.select(observation.timestamp);
 const zone=$('#moon-zone');
 if(observation.zone!==localZone&&observation.zone!=='UTC')zone.add(new Option(observation.zone,observation.zone));
 zone.value=observation.zone===localZone?'device':observation.zone;
 for(const [id,key]of [['observer-lat','latitude'],['observer-lon','longitude'],['observer-height','elevation']])$('#'+id).value=String(observer[key]);
 observerChanged();
}else render();
document.body.dataset.ready='moon';
