import {validateObserver} from './observer-astronomy.js';

export function locationError(code){
 const messages={
  insecure:'Геолокация үшін сенімді HTTPS керек. Телефонда сайттың HTTPS нұсқасын аш немесе орныңды қолмен енгіз.',
  unsupported:'Бұл браузерде геолокация қолжетімсіз. Сайтты Chrome/Safari-де аш немесе координаттарды қолмен енгіз.',
  policy:'Осы бетте геолокацияға тыйым салынған. Сайтты браузерде тікелей аш немесе орныңды қолмен енгіз.',
  1:'Геолокацияға рұқсат берілмеді. Браузердегі осы сайттың «Орын» рұқсатын және құрылғының геолокация қызметін тексер. Содан кейін қайта бас немесе координаттарды қолмен енгіз.',
  2:'Орныңды анықтау мүмкін болмады. Құрылғының геолокациясын және интернет байланысын тексер. Қолданба ішіндегі браузер болса, Chrome/Safari-де аш немесе орныңды қолмен енгіз.',
  3:'Орынды анықтау уақыты аяқталды. Геолокацияны қосып, ашық жерге жақынырақ барып қайта бас немесе координаттарды қолмен енгіз.',
  invalid:'Браузер жарамды координат бермеді. Қайта бас немесе ендік пен бойлықты қолмен енгіз.',
  noresponse:'Браузер орын сұрауына жауап бермеді. Орынға рұқсат сұрайтын терезені тексер, сайтты Chrome/Safari-де тікелей аш немесе координаттарды қолмен енгіз.'
 };
 return messages[code]||'Геолокация сұрауы орындалмады. Сайт рұқсатын тексер немесе координаттарды қолмен енгіз.';
}
export function observerFromPosition(position,now=Date.now()){
 const c=position?.coords;
 if(!c||![c.latitude,c.longitude].every(v=>typeof v==='number'&&Number.isFinite(v)))throw Error('invalid');
 const elevationKnown=Number.isFinite(c.altitude)&&c.altitude>=-500&&c.altitude<=10000;
 const observer=validateObserver(c.latitude,c.longitude,elevationKnown?c.altitude:0);
 return {observer,accuracy:Number.isFinite(c.accuracy)&&c.accuracy>=0?c.accuracy:null,elevationKnown,timestamp:Number.isFinite(position.timestamp)?position.timestamp:now};
}
export function geolocationAllowed(doc){
 try{return (doc.permissionsPolicy||doc.featurePolicy)?.allowsFeature?.('geolocation')!==false;}catch{return true;}
}
// One user gesture owns the request and one optional GPS retry. No automatic permission requests.
export function createObserverLocator({geolocation,secure,policyAllowed=true,onState=()=>{},onLocation=()=>{},setTimer=(fn,delay)=>globalThis.setTimeout(fn,delay),clearTimer=id=>globalThis.clearTimeout(id)}){
 let sequence=0,attempt=0,pending=false,disposed=false,deadline=null,state={status:'idle',errorCode:null};
 const clearDeadline=()=>{if(deadline!==null)clearTimer(deadline);deadline=null;};
 const publish=(status,errorCode=null)=>{state={status,errorCode};if(!disposed)onState({...state});};
 const fail=code=>{clearDeadline();pending=false;publish('error',code);};
 return {
  get state(){return {...state,pending};},
  request(){
   if(disposed||pending)return;
   if(!secure){fail('insecure');return;}
   if(!policyAllowed){fail('policy');return;}
   let api;try{api=typeof geolocation==='function'?geolocation():geolocation;}catch{fail(1);return;}
   if(typeof api?.getCurrentPosition!=='function'){fail('unsupported');return;}
   pending=true;const token=++sequence;
   // Some embedded browsers never call either callback. Do not retry a pending permission prompt.
   deadline=setTimer(()=>{if(!disposed&&pending&&token===sequence)fail('noresponse');},45000);
   const start=precise=>{
    const currentAttempt=++attempt,valid=()=>!disposed&&pending&&token===sequence&&currentAttempt===attempt;
    publish(precise?'precise':'locating');
    try{api.getCurrentPosition(position=>{
     if(!valid())return;
     let result;try{result=observerFromPosition(position);}catch{fail('invalid');return;}
     clearDeadline();pending=false;onLocation(result);publish('ready');
    },error=>{
     if(!valid())return;
     const code=error?.code;
     if(!precise&&(code===2||code===3)){start(true);return;}
     fail(code);
    },{enableHighAccuracy:precise,timeout:precise?30000:10000,maximumAge:0});}
    catch(error){if(valid())fail(error?.name==='SecurityError'||error?.name==='NotAllowedError'?1:'unknown');}
   };
   start(false);
  },
  cancel(){sequence++;clearDeadline();pending=false;publish('idle');},
  dispose(){disposed=true;sequence++;clearDeadline();pending=false;state={status:'idle',errorCode:null};}
 };
}
