import {buildPlanet,disposeObject} from './model.js';
import {SOLAR_PLANETS,PLANET_ORDER,ORBIT_RADII,ORBIT_COLORS,MODEL_RADII,SUN_RADIUS,SOLAR_MODES,orbitAngle,orbitPoint,orderPositions,positionFor,simulationStep} from './solar-data.js';

function glowMap(THREE){
 const size=64,bytes=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,d=Math.hypot((x+0.5)/size*2-1,(y+.5)/size*2-1);bytes[i]=255;bytes[i+1]=255;bytes[i+2]=255;bytes[i+3]=Math.round(Math.max(0,Math.exp(-d*d*5)-Math.exp(-5))*255);}
 const map=new THREE.DataTexture(bytes,size,size,THREE.RGBAFormat);map.needsUpdate=true;return map;
}
function sunMap(THREE){
 const width=256,height=128,bytes=new Uint8Array(width*height*4);
 let seed=173;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const longitude=x/width*Math.PI*2,latitude=y/height*Math.PI;
  const swirls=.5+.5*Math.sin(longitude*13+Math.sin(latitude*8)*2.1)*Math.cos(latitude*17+Math.sin(longitude*5)*2.3);
  const intensity=swirls*.52+(seed/4294967296)*.48,i=(y*width+x)*4;
  bytes[i]=242+intensity*13;
  bytes[i+1]=70+intensity*164;
  bytes[i+2]=9+intensity*65;
  bytes[i+3]=255;
 }
 const map=new THREE.DataTexture(bytes,width,height,THREE.RGBAFormat);
 map.colorSpace=THREE.SRGBColorSpace;map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
 return map;
}
function orbitLine(THREE,index){
 const radius=ORBIT_RADII[index],positions=[],point={};
 for(let i=0;i<=192;i++){
  orbitPoint(index,i*Math.PI*2/192,point);
  positions.push(point.x,point.y,point.z);
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 const dash=Math.max(.19,radius*.030);
 const material=new THREE.LineDashedMaterial({
  color:ORBIT_COLORS[index],dashSize:dash,gapSize:dash*.85,transparent:true,opacity:.82,depthWrite:false,toneMapped:false
 });
 return new THREE.Line(geometry,material).computeLineDistances();
}
function nameSprite(THREE,text){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=112;const c=canvas.getContext('2d');
 c.clearRect(0,0,512,112);c.font='600 44px "Segoe UI",Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#080b10';c.lineWidth=12;c.strokeText(text,256,56);c.fillStyle='#f3f1ea';c.fillText(text,256,56);
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
 const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthWrite:false,depthTest:false,toneMapped:false}));sprite.scale.set(2.8,.613,1);sprite.renderOrder=10;return sprite;
}

// Both the standalone renderer and A-Frame inject their own compatible THREE instance.
export async function buildSolarSystem(THREE,{labels=true,allOrbitLabels=true,lightFromSun=true,segments=32,onProgress=()=>{},loadPlanet=buildPlanet}={}){
 const group=new THREE.Group();group.name='solar-system';const bodies=new Map(),orbits=new Map(),nameplates=new Map(),trails=new Map(),pickables=[];
 let mode='orbits',selected='earth',time=0,speed=1,paused=false,trailsEnabled=true,disposed=false,loaded=0;
 const sun=new THREE.Mesh(new THREE.SphereGeometry(SUN_RADIUS,40,24),new THREE.MeshBasicMaterial({map:sunMap(THREE),toneMapped:false}));sun.name='sun';group.add(sun);
 const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap(THREE),color:0xff7a28,transparent:true,opacity:.75,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));halo.scale.set(5.4,5.4,1);sun.add(halo);
 if(lightFromSun)sun.add(new THREE.PointLight(0xffdfad,35,70,1.8));
 if(labels){const label=nameSprite(THREE,'Күн');label.position.y=2.1;sun.add(label);}
 try{
  const results=await Promise.allSettled(SOLAR_PLANETS.map(async(p,i)=>{
   const body=await loadPlanet(THREE,p,{radius:MODEL_RADII[i],segments});bodies.set(p.id,body);group.add(body);
   // Spheres, rather than transparent ring planes, are the tap targets.
   body.traverse(mesh=>{if(mesh.isMesh&&mesh.geometry.type==='SphereGeometry'){mesh.userData.body=p.id;pickables.push(mesh);}});
   const ring=orbitLine(THREE,i);ring.name=`orbit-${p.id}`;group.add(ring);orbits.set(p.id,ring);
   const positions=new Float32Array(48*3),colors=new Float32Array(48*3),color=new THREE.Color(ORBIT_COLORS[i]);
   for(let k=0;k<48;k++){const fade=Math.pow(k/47,2);colors[k*3]=color.r*fade;colors[k*3+1]=color.g*fade;colors[k*3+2]=color.b*fade;}
   const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
   const line=new THREE.Line(geometry,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.72,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));line.frustumCulled=false;line.name=`trail-${p.id}`;group.add(line);
   const glow=new THREE.Points(geometry,new THREE.PointsMaterial({map:glowMap(THREE),size:.16,vertexColors:true,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));glow.frustumCulled=false;group.add(glow);trails.set(p.id,{line,glow,positions,geometry});
   if(labels){const plate=nameSprite(THREE,`${i+1} · ${p.name}`);group.add(plate);nameplates.set(p.id,plate);}
   onProgress(++loaded,SOLAR_PLANETS.length,p.id);
  }));
  const errors=results.filter(r=>r.status==='rejected');if(errors.length)throw new AggregateError(errors.map(r=>r.reason),'Күн жүйесінің кейбір ресурстары жүктелмеді');
 }catch(error){disposeObject(group);throw error;}
 const trailPoint={};
 function layout(){
  sun.position.x=mode==='order'?orderPositions()[0]:0;
  for(const [i,p] of SOLAR_PLANETS.entries()){
   const body=bodies.get(p.id),pos=positionFor(i,time,mode);body.position.set(pos.x,pos.y,pos.z);
   const orbit=orbits.get(p.id);orbit.visible=mode==='orbits';orbit.material.opacity=selected===p.id?1:.82;
   const plate=nameplates.get(p.id);if(plate){plate.visible=mode==='order'||allOrbitLabels||selected===p.id;plate.position.set(pos.x,pos.y+MODEL_RADII[i]+.7+(mode==='order'?(i%2)*.7:0),pos.z);plate.material.color.set(selected===p.id?0xffce9a:0xffffff);if(mode==='order')plate.scale.set(2.25,.492,1);else plate.scale.set(2.8,.613,1);}
   const trail=trails.get(p.id);trail.line.visible=trail.glow.visible=mode==='orbits'&&trailsEnabled;
   if(mode==='orbits'&&trailsEnabled){
    const angle=orbitAngle(i,time);
    for(let k=0;k<48;k++){
     orbitPoint(i,angle-(1-k/47)*.42,trailPoint);
     trail.positions[k*3]=trailPoint.x;trail.positions[k*3+1]=trailPoint.y+.035;trail.positions[k*3+2]=trailPoint.z;
    }
    trail.geometry.attributes.position.needsUpdate=true;
   }
  }
 }
 layout();group.userData.ready=true;
 return {
  group,pickables,sun,bodies,
  select(id){if(!bodies.has(id))return false;selected=id;layout();return true;},
  setMode(value){if(!SOLAR_MODES.includes(value))throw new RangeError('Белгісіз режим');mode=value;layout();},
  setPaused(value){paused=!!value;},setSpeed(value){speed=Math.max(.1,Math.min(5,Number(value)||1));},setTrails(value){trailsEnabled=!!value;layout();},
  update(delta){if(disposed)return;const step=simulationStep(delta,speed,paused);if(!step)return;if(mode==='orbits')time+=step;sun.rotation.y+=step*.14;for(const p of SOLAR_PLANETS)bodies.get(p.id).userData.spin.rotation.y+=step*.19*Math.pow(24/Math.abs(p.rotationHours),.25)*Math.sign(p.rotationHours);layout();},
  snapshot(){return {ready:!disposed&&bodies.size===8,mode,selected,time,speed,paused,trails:trailsEnabled,sun:sun.position.toArray(),planets:PLANET_ORDER.map(id=>({id,position:bodies.get(id).position.toArray(),rotation:bodies.get(id).userData.spin.rotation.y,orbitVisible:orbits.get(id).visible,orbitSelected:mode==='orbits'&&selected===id,trailVisible:trails.get(id).line.visible,ringReady:!!bodies.get(id).userData.ringReady}))};},
  dispose(){if(disposed)return;disposed=true;disposeObject(group);}
 };
}
