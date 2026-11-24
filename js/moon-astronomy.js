import {Body,MoonPhase,Illumination,ObserverVector} from '../vendor/astronomy-2.1.19.js';
import {wrap360,observerOf,horizontalPosition,dailyEvents} from './observer-astronomy.js';
export {wrap360,angleDelta,validateObserver} from './observer-astronomy.js';

export function moonPosition(timestamp,observer){
 return horizontalPosition(Body.Moon,timestamp,observer);
}
export function phaseName(angle){
 return ['Жаңа Ай','Өсіп келе жатқан орақ','Бірінші ширек','Өсіп келе жатқан дөңес Ай','Толған Ай','Кеміп келе жатқан дөңес Ай','Соңғы ширек','Кеміп келе жатқан орақ'][Math.floor((wrap360(angle)+22.5)/45)%8];
}
export function moonDetails(timestamp,observer){
 const date=new Date(timestamp),phase=MoonPhase(date),light=Illumination(Body.Moon,date);
 const eye=ObserverVector(date,observerOf(observer),false),sunToMoon=[light.hc.x,light.hc.y,light.hc.z],eyeToMoon=[light.gc.x-eye.x,light.gc.y-eye.y,light.gc.z-eye.z];
 const cosine=sunToMoon.reduce((sum,v,i)=>sum+v*eyeToMoon[i],0)/(Math.hypot(...sunToMoon)*Math.hypot(...eyeToMoon));
 return {...moonPosition(timestamp,observer),phase,phaseName:phaseName(phase),illuminated:(1+Math.max(-1,Math.min(1,cosine)))/2};
}
export function riseSet(observer,start,end,search){
 return dailyEvents(Body.Moon,observer,start,end,search);
}
export function moonPath(observer,start,end,steps=96){
 if(!(end>start)||!Number.isInteger(steps)||steps<2||steps>400)throw Error('Траектория аралығы жарамсыз.');
 return Array.from({length:steps+1},(_,i)=>moonPosition(start+(end-start)*i/steps,observer));
}
