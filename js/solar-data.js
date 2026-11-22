import {BY_ID} from './data.js';

// Eight primary planets, in heliocentric order. Pluto remains in the individual atlas.
export const PLANET_ORDER=Object.freeze(['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune']);
export const SOLAR_PLANETS=Object.freeze(PLANET_ORDER.map(id=>BY_ID[id]));
export const SYSTEM_MARKER=Object.freeze({id:'solar-system',name:'Күн жүйесі',type:'Күн және 8 планета',marker:'assets/markers/solar-system.pat',preview:'assets/marker-images/solar-system.png'});
export const ORBIT_RADII=Object.freeze([3.3,4.7,6.1,7.7,10.4,13.4,16.4,19.4]);
export const MODEL_RADII=Object.freeze([.28,.39,.41,.32,.9,.78,.6,.58]);
export const INITIAL_PHASES=Object.freeze([.2,2.1,4.4,3.3,5.6,1.1,3.9,5]);
export const SOLAR_MODES=Object.freeze(['orbits','order']);
export function orderFromSun(id){const index=PLANET_ORDER.indexOf(id);return index<0?null:index+1;}
export function orderLabel(id){const p=BY_ID[id];if(!p)return '';const order=orderFromSun(id);return order?`${p.name} · Күннен ${order}-планета`:`${p.name} · ${p.type}`;}
export function orbitAngle(index,time){
 // Compress periods for visibility, preserving their ordering, not physical timing.
 return INITIAL_PHASES[index]+time*.25*Math.pow(BY_ID.earth.orbitalDays/SOLAR_PLANETS[index].orbitalDays,.28);
}
export function orderPositions(){
 const values=[0];let previous=1.35;
 for(let i=0;i<8;i++){const extent=MODEL_RADII[i]*(i===5?2.325:1);values.push(values.at(-1)+previous+extent+1.2);previous=extent;}
 const center=values.at(-1)/2;return values.map(x=>x-center);
}
export function positionFor(index,time,mode='orbits'){
 if(!Number.isInteger(index)||index<0||index>7)throw new RangeError('Планета индексі 0–7 болуы керек');
 if(!SOLAR_MODES.includes(mode))throw new RangeError('Белгісіз көрініс режимі');
 if(mode==='order')return {x:orderPositions()[index+1],y:0,z:0};
 const angle=orbitAngle(index,time),radius=ORBIT_RADII[index];return {x:Math.cos(angle)*radius,y:0,z:Math.sin(angle)*radius};
}
export function simulationStep(delta,speed=1,paused=false){
 if(paused||!Number.isFinite(delta)||delta<=0)return 0;
 return Math.min(delta,.1)*Math.max(.1,Math.min(5,Number.isFinite(speed)?speed:1));
}
