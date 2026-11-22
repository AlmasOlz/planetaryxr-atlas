import {BY_ID} from './data.js';

// Eight primary planets, in heliocentric order. Pluto remains in the individual atlas.
export const PLANET_ORDER=Object.freeze(['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune']);
export const SOLAR_PLANETS=Object.freeze(PLANET_ORDER.map(id=>BY_ID[id]));
export const SYSTEM_MARKER=Object.freeze({id:'solar-system',name:'Күн жүйесі',type:'Күн және 8 планета',marker:'assets/markers/solar-system.pat',preview:'assets/marker-images/solar-system.png'});
export const ORBIT_RADII=Object.freeze([3.65,5.25,6.9,8.7,11.1,14,17.3,21.1]);
export const ORBIT_COLORS=Object.freeze(['#d0def0','#f5ad54','#49deff','#ed7548','#dd9cff','#f7d65a','#a6ee64','#657cff']);
export const MODEL_RADII=Object.freeze([.31,.46,.49,.37,1.10,.84,.67,.64]);
export const SUN_RADIUS=1.48;
const INITIAL_PHASES=[1.45,3.1,1.8,.45,2.2,3.15,4.0,5.55];
const orbitAxes=ORBIT_RADII.map((major,i)=>{
 // Exaggerate the orbital shape and use slight changes in inclination for clarity.
 const eccentricity=[.08,.055,.075,.095,.075,.065,.075,.105][i];
 const inclination=[-.055,.024,0,.018,-.028,.037,-.046,.058][i];
 const minor=major*Math.sqrt(1-eccentricity*eccentricity);
 return {major,eccentricity,y:minor*Math.sin(inclination),z:minor*Math.cos(inclination)};
});
export const SOLAR_MODES=Object.freeze(['orbits','order']);
export function orderFromSun(id){const index=PLANET_ORDER.indexOf(id);return index<0?null:index+1;}
export function orderLabel(id){const p=BY_ID[id];if(!p)return '';const order=orderFromSun(id);return order?`${p.name} · Күннен ${order}-планета`:`${p.name} · ${p.type}`;}
export function orbitAngle(index,time){
 // Preserve the ranking of the periods while compressing elapsed time for display.
 const mean=(INITIAL_PHASES[index]+time*.29*Math.pow(BY_ID.earth.orbitalDays/SOLAR_PLANETS[index].orbitalDays,.32))%(Math.PI*2);
 const {eccentricity}=orbitAxes[index];
 let angle=mean;
 for(let i=0;i<4;i++)angle-=(angle-eccentricity*Math.sin(angle)-mean)/(1-eccentricity*Math.cos(angle));
 return angle;
}
export function orbitPoint(index,angle,point={}){
 const axes=orbitAxes[index],sine=Math.sin(angle);
 point.x=axes.major*(Math.cos(angle)-axes.eccentricity);
 point.y=axes.y*sine;
 point.z=axes.z*sine;
 return point;
}
export function orderPositions(){
 const values=[0];let previous=SUN_RADIUS;
 for(let i=0;i<8;i++){const extent=MODEL_RADII[i]*(i===5?2.325:1);values.push(values.at(-1)+previous+extent+1.2);previous=extent;}
 const center=values.at(-1)/2;return values.map(x=>x-center);
}
export function positionFor(index,time,mode='orbits'){
 if(!Number.isInteger(index)||index<0||index>7)throw new RangeError('Планета индексі 0–7 болуы керек');
 if(!SOLAR_MODES.includes(mode))throw new RangeError('Белгісіз көрініс режимі');
 if(mode==='order')return {x:orderPositions()[index+1],y:0,z:0};
 return orbitPoint(index,orbitAngle(index,time));
}
export function simulationStep(delta,speed=1,paused=false){
 if(paused||!Number.isFinite(delta)||delta<=0)return 0;
 return Math.min(delta,.1)*Math.max(.1,Math.min(5,Number.isFinite(speed)?speed:1));
}
