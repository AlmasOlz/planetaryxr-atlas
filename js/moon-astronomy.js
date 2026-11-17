import {Body,Observer,Equator,Horizon,MoonPhase,Illumination,ObserverVector,SearchRiseSet} from '../vendor/astronomy-2.1.19.js';

export const wrap360=value=>((value%360)+360)%360;
export const angleDelta=(value,origin)=>wrap360(value-origin+180)-180;
export function validateObserver(latitude,longitude,elevation=''){
 if(String(latitude).trim()===''||String(longitude).trim()==='')throw Error('Ендік пен бойлықты енгіз.');
 const lat=Number(latitude),lon=Number(longitude),height=String(elevation).trim()===''?0:Number(elevation);
 if(!Number.isFinite(lat)||lat< -90||lat>90)throw Error('Ендік −90° пен 90° аралығында болуы керек.');
 if(!Number.isFinite(lon)||lon< -180||lon>180)throw Error('Бойлық −180° пен 180° аралығында болуы керек.');
 if(!Number.isFinite(height)||height< -500||height>10000)throw Error('Биіктік −500 мен 10 000 метр аралығында болуы керек.');
 return {latitude:lat,longitude:lon,elevation:height};
}
const observerOf=o=>new Observer(o.latitude,o.longitude,o.elevation);
export function moonPosition(timestamp,observer){
 const date=new Date(timestamp);if(!Number.isFinite(date.getTime()))throw Error('Уақыт жарамсыз.');
 const o=observerOf(observer),equ=Equator(Body.Moon,date,o,true,true);
 // Airless topocentric centre, true equator of date. Azimuth: N=0, E=90.
 const h=Horizon(date,o,equ.ra,equ.dec);
 return {timestamp:date.getTime(),azimuth:wrap360(h.azimuth),altitude:h.altitude,aboveHorizon:h.altitude>=0};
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
export function riseSet(observer,start,end,search=SearchRiseSet){
 const o=observerOf(observer),duration=(end-start)/86400000;
 if(!(duration>0&&duration<=2))throw Error('Тәулік аралығы жарамсыз.');
 const event=direction=>{
  const found=search(Body.Moon,o,direction,new Date(start),duration);
  const timestamp=found?.date?.getTime();
  return Number.isFinite(timestamp)&&timestamp>=start&&timestamp<end?timestamp:null;
 };
 return {rise:event(1),set:event(-1)};
}
export function moonPath(observer,start,end,steps=96){
 if(!(end>start)||!Number.isInteger(steps)||steps<2||steps>400)throw Error('Траектория аралығы жарамсыз.');
 return Array.from({length:steps+1},(_,i)=>moonPosition(start+(end-start)*i/steps,observer));
}
