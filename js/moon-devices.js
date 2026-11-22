import {sensorFrame} from './moon-projection.js';
import {cameraErrorMessage} from './capabilities.js';
// All device resources have a single owner. Generation guards close late permission results.
export function createDevices({host=window,media=navigator.mediaDevices,video,onChange=()=>{},onOrientation=()=>{},secure=host.isSecureContext}={}){
 let stream=null,pending=false,generation=0,sensorGeneration=0,orientationPending=false,listening=false,timeout=null,latest=null,absoluteAt=0,lastReading=0,disposed=false;
 const changed=(text,error=false)=>onChange(text,error);
 const stopCamera=()=>{
  generation++;pending=false;
  const old=stream;stream=null;if(old)for(const track of old.getTracks()){track.removeEventListener?.('ended',ended);track.stop();}
  video.pause?.();video.srcObject=null;
 };
 const ended=()=>{stopCamera();changed('Камера ағыны тоқтады. Картаны немесе камераны қайта қосу батырмасын қолдан.');};
 const stopOrientation=()=>{
  sensorGeneration++;if(timeout!==null)host.clearTimeout(timeout);timeout=null;
  host.removeEventListener('deviceorientation',reading);host.removeEventListener('deviceorientationabsolute',reading);
  host.screen?.orientation?.removeEventListener?.('change',screenChanged);host.removeEventListener('orientationchange',screenChanged);
  orientationPending=false;listening=false;latest=null;absoluteAt=0;lastReading=0;
 };
 const screenAngle=()=>Number(host.screen?.orientation?.angle??host.orientation??0);
 const publish=()=>{if(latest)onOrientation({frame:sensorFrame(latest,screenAngle()),absolute:latest.absolute===true,screenAngle:screenAngle()});};
 const screenChanged=()=>publish();
 function reading(event){
  if(!listening)return;
  if(![event.alpha,event.beta,event.gamma].every(Number.isFinite)){
   // A quiet device may be stationary. Only invalidate a published pose
   // when its own event source explicitly loses the required angles.
   if(latest?.type===event.type){
    stopOrientation();
    changed('Датчик бағытты бере алмады. Қайта қос немесе қолмен турала.',true);
   }
   return;
  }
  const now=Date.now();if(event.absolute)absoluteAt=now;else if(absoluteAt&&now-absoluteAt<1000)return;
  latest={type:event.type,alpha:event.alpha,beta:event.beta,gamma:event.gamma,absolute:event.absolute===true};lastReading=now;
  if(timeout!==null)host.clearTimeout(timeout);timeout=null;publish();
 }
 return {
  get state(){return {camera:!!stream,pending,orientationPending,listening,lastReading};},
  async startCamera(){
   if(disposed||stream||pending)return;
   if(!secure){changed('Камера үшін HTTPS керек. Компьютердегі localhost жарайды; телефондағы HTTP LAN мекенжайы жарамайды.',true);return;}
   if(!media?.getUserMedia){changed('Браузерде камера API-і жоқ. Аспан картасы қолжетімді.',true);return;}
   pending=true;const token=++generation;changed('Камераға рұқсат күтілуде…');
   try{
    const next=await media.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(token!==generation||disposed){next.getTracks().forEach(t=>t.stop());return;}
    const facing=next.getVideoTracks()[0]?.getSettings?.().facingMode;
    if(facing==='user'){
     next.getTracks().forEach(t=>t.stop());pending=false;changed('Алдыңғы камера табылды. Бағыттау үшін артқы камера керек; аспан картасын қолдан.',true);return;
    }
    stream=next;for(const t of stream.getTracks())t.addEventListener?.('ended',ended);
    video.srcObject=stream;await video.play();
    if(token!==generation||disposed)return;
    pending=false;changed(`Камера қосылды.${facing==='environment'?' Артқы камера.':' Артқы линза сұралды; түрін браузер растамады.'} Бағыттау жуық; солтүстікті туралап, көру бұрышын ретте.`);
   }catch(error){if(token!==generation||disposed)return;stopCamera();changed(cameraErrorMessage(error)+' Аспан картасы қолжетімді.',true);}
  },
  stopCamera,
  async startOrientation(){
   if(disposed||listening||orientationPending)return;
   if(!secure){changed('Бағыт датчиктері үшін HTTPS керек. Қолмен туралауды қолдан.',true);return;}
   const api=host.DeviceOrientationEvent;if(!api){changed('Бағыт датчиктері қолжетімсіз. Азимут пен еңкеюді қолмен ретте.',true);return;}
   const token=++sensorGeneration;orientationPending=true;
   try{
    // Must run directly in the button gesture, separately from camera permission.
    if(typeof api.requestPermission==='function'&&await api.requestPermission(true)!=='granted')throw Error('denied');
    if(token!==sensorGeneration||disposed||listening)return;
    orientationPending=false;listening=true;host.addEventListener('deviceorientation',reading);host.addEventListener('deviceorientationabsolute',reading);
    host.screen?.orientation?.addEventListener?.('change',screenChanged);host.addEventListener('orientationchange',screenChanged);
    timeout=host.setTimeout(()=>{stopOrientation();changed('Датчиктен дерек келмеді. Қолмен туралау қолжетімді.',true);},5000);
    changed('Датчик күтілуде. Салыстырмалы бағытты шынайы солтүстікпен қолмен туралау қажет.');
   }catch{if(token===sensorGeneration&&!disposed){orientationPending=false;changed('Бағыт датчигіне рұқсат берілмеді. Қолмен туралауды қолдан.',true);}}
  },
  stopOrientation,
  stop(){stopCamera();stopOrientation();},
  dispose(){disposed=true;stopCamera();stopOrientation();}
 };
}
