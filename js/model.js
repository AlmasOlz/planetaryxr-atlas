import {RING_TEXTURE} from './data.js';
export function textureFor(THREE,url){return new Promise((resolve,reject)=>new THREE.TextureLoader().load(url,t=>{t.colorSpace=THREE.SRGBColorSpace;resolve(t);},undefined,()=>reject(new Error(`Ресурс жүктелмеді: ${url}`))));}
export async function buildPlanet(THREE,p,{radius=1,segments=48}={}){
 const map=await textureFor(THREE,p.texture);let ringMap;
 try{if(p.id==='saturn')ringMap=await textureFor(THREE,RING_TEXTURE);}catch(e){map.dispose();throw e;}
 const group=new THREE.Group();group.name=p.id;group.userData.body=p.id;
 const tilt=new THREE.Group();tilt.rotation.z=THREE.MathUtils.degToRad(-p.tilt);group.add(tilt);
 const spin=new THREE.Group();tilt.add(spin);
 const sphere=new THREE.Mesh(new THREE.SphereGeometry(radius,segments,Math.round(segments/2)),new THREE.MeshStandardMaterial({map,roughness:1,metalness:0}));sphere.userData.body=p.id;spin.add(sphere);
 if(ringMap){const ring=new THREE.Mesh(new THREE.PlaneGeometry(radius*4.65,radius*4.65),new THREE.MeshBasicMaterial({map:ringMap,side:THREE.DoubleSide,transparent:true,alphaTest:0.035,depthWrite:false,toneMapped:false}));ring.name='saturn-ring';ring.rotation.x=-Math.PI/2;ring.userData.body=p.id;tilt.add(ring);}
 group.userData.ready=true;group.userData.ringReady=!!ringMap;group.userData.spin=spin;return group;
}
export function disposeObject(obj){const geometries=new Set(),materials=new Set(),textures=new Set();obj?.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});for(const t of textures)t.dispose();for(const m of materials)m.dispose();for(const g of geometries)g.dispose();obj?.removeFromParent();}
