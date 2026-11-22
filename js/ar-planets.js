import {buildPlanet,disposeObject} from './model.js';
import {SOLAR_PLANETS} from './solar-data.js';

export function markerNeighbors(id){
 const index=SOLAR_PLANETS.findIndex(planet=>planet.id===id);
 if(index<0)return {previous:null,next:null};
 return {previous:SOLAR_PLANETS[index-1]??null,next:SOLAR_PLANETS[index+1]??null};
}

export async function buildMarkerPlanets(THREE,body){
 const radius=.4,{previous,next}=markerNeighbors(body.id);
 const sides=[{planet:previous,direction:-1},{planet:next,direction:1}].filter(side=>side.planet);
 const results=await Promise.allSettled([
  buildPlanet(THREE,body,{segments:36}),
  ...sides.map(({planet})=>buildPlanet(THREE,planet,{radius,segments:20}))
 ]);
 const [centerResult,...neighborResults]=results;
 if(centerResult.status==='rejected'){
  for(const result of neighborResults)if(result.status==='fulfilled')disposeObject(result.value);
  throw centerResult.reason;
 }
 const group=new THREE.Group(),center=centerResult.value,missing=[];
 const extent=(model,fallback)=>(model.getObjectByName('saturn-ring')?.geometry.parameters.width??fallback*2)/2;
 const centerExtent=extent(center,1);
 group.name='marker-planets';
 group.userData.spin=center.userData.spin;
 group.add(center);
 for(const [index,result] of neighborResults.entries()){
  const {planet,direction}=sides[index];
  if(result.status==='rejected'){missing.push(planet.name);continue;}
  const model=result.value;
  model.position.x=direction*(centerExtent+extent(model,radius)+.22);
  group.add(model);
 }
 return {group,center,missing};
}
