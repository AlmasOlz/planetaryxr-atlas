import * as THREE from 'three';
import {OrbitControls} from 'three/addons/OrbitControls.js';
import {buildPlanet} from './model.js';

export {THREE,OrbitControls};
export function createWorld(host,{vr=false,solar=false}={}){
 const scene=new THREE.Scene();scene.background=new THREE.Color(solar?'#010207':'#080B10');
 const camera=new THREE.PerspectiveCamera(42,1,0.05,300);camera.position.set(0,0.6,6.4);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.domElement.setAttribute('aria-label',vr?'Күн жүйесінің виртуалды көрінісі':'Планетаның интерактивті 3D моделі');
 renderer.domElement.setAttribute('role','img');host.append(renderer.domElement);
 const ambient=new THREE.AmbientLight(0xd1e2ff,1.8);scene.add(ambient);
 const key=new THREE.DirectionalLight(0xffefd9,2.7);key.position.set(-4,4,6);scene.add(key);
 const rim=new THREE.DirectionalLight(0x6a9fff,1);rim.position.set(4,-2,-3);scene.add(rim);
 const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=0.08;controls.enablePan=false;controls.minDistance=2.6;controls.maxDistance=13;
 const count=solar?14000:900,points=new Float32Array(count*3),colors=solar?new Float32Array(count*3):null;
 let seed=42;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<count;i++){
  const a=random()*Math.PI*2,z=random()*2-1,r=solar?150+random()*55:35+random()*80,offset=i*3,radius=Math.sqrt(1-z*z)*r;
  points[offset]=radius*Math.cos(a);points[offset+1]=z*r;points[offset+2]=radius*Math.sin(a);
  if(colors){
   const light=.014+random()**3*.39,tint=random();
   colors[offset]=light*(.70+.30*tint);colors[offset+1]=light*.84;colors[offset+2]=light*(1-.26*tint);
  }
 }
 const starsGeo=new THREE.BufferGeometry();starsGeo.setAttribute('position',new THREE.BufferAttribute(points,3));
 if(colors)starsGeo.setAttribute('color',new THREE.BufferAttribute(colors,3));
 const starsMaterial=solar?{vertexColors:true,size:1,sizeAttenuation:false}:{color:0x99b8e1,size:.09,sizeAttenuation:true};
 scene.add(new THREE.Points(starsGeo,new THREE.PointsMaterial(starsMaterial)));
 const resize=()=>{const w=host.clientWidth,h=host.clientHeight;if(w&&h){camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}};
 const observer=new ResizeObserver(resize);observer.observe(host);resize();
 const onLost=e=>{e.preventDefault();host.dispatchEvent(new CustomEvent('rendererror',{detail:'3D байланысы үзілді. Бетті жаңартып көр.'}));};renderer.domElement.addEventListener('webglcontextlost',onLost);
 let disposed=false;
 return {scene,camera,renderer,controls,resize,dispose(){if(disposed)return;disposed=true;renderer.setAnimationLoop(null);observer.disconnect();controls.dispose();renderer.domElement.removeEventListener('webglcontextlost',onLost);scene.traverse(obj=>{obj.geometry?.dispose();for(const material of Array.isArray(obj.material)?obj.material:[obj.material])if(material){for(const value of Object.values(material))if(value?.isTexture)value.dispose();material.dispose();}});renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}};
}
export function loadTexture(url){return new Promise((resolve,reject)=>{new THREE.TextureLoader().load(url,t=>{t.colorSpace=THREE.SRGBColorSpace;resolve(t);},undefined,()=>reject(new Error(`Ресурс жүктелмеді: ${url}`)));});}
export async function createPlanet(p,options={}){return buildPlanet(THREE,p,options);}
export {disposeObject} from './model.js';
export function canvasPanel(lines,{width=1024,height=512,color='#D9956E',background='#15191F'}={}){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const context=canvas.getContext('2d');
 context.fillStyle=background;context.fillRect(0,0,width,height);context.strokeStyle='#414852';context.lineWidth=4;context.strokeRect(2,2,width-4,height-4);
 context.textAlign='left';context.textBaseline='top';
 let y=34;
 for(let index=0;index<lines.length;index++){
  const line=lines[index];context.fillStyle=index===0?color:'#EEECE6';context.font=`${index===0?'600 40':'28'}px "Segoe UI",Arial,sans-serif`;
  let row='';for(const word of line.split(' ')){const test=row+word+' ';if(context.measureText(test).width>width-72&&row){context.fillText(row,36,y);y+=38;row=word+' ';}else row=test;}
  context.fillText(row,36,y);y+=index===0?66:43;
 }
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width/400,height/400),new THREE.MeshBasicMaterial({map:texture,transparent:false,toneMapped:false,side:THREE.DoubleSide}));
 return mesh;
}
