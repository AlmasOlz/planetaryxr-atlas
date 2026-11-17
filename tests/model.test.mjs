import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {BY_ID,RING_TEXTURE} from '../js/data.js';
import {buildPlanet,disposeObject} from '../js/model.js';
function adapter({fail}={}){
 const loaded=[],textures=[];
 class TextureLoader{load(url,onLoad,_progress,onError){loaded.push(url);queueMicrotask(()=>{if(url===fail){onError();return;}const texture=new THREE.Texture();texture.userData.url=url;let disposed=false;texture.addEventListener('dispose',()=>disposed=true);texture.userData.wasDisposed=()=>disposed;textures.push(texture);onLoad(texture);});}}
 return {library:{...THREE,TextureLoader},loaded,textures};
}
test('all nine bodies produce real Three.js sphere geometry with their matching texture',async()=>{
 for(const p of Object.values(BY_ID)){
  const a=adapter(),model=await buildPlanet(a.library,p);assert.equal(model.userData.body,p.id);assert.equal(model.userData.ready,true);const meshes=[];model.traverse(x=>{if(x.isMesh)meshes.push(x);});const body=meshes.find(m=>m.geometry.type==='SphereGeometry');assert.ok(body);assert.equal(body.material.map.userData.url,p.texture);assert.equal(body.material.map.colorSpace,THREE.SRGBColorSpace);assert.equal(model.userData.ringReady,p.id==='saturn');disposeObject(model);assert.ok(a.textures.every(t=>t.userData.wasDisposed()));
 }
});
test('Saturn ring uses alpha texture, double side and preserved square UV mapping',async()=>{
 const a=adapter(),model=await buildPlanet(a.library,BY_ID.saturn),ring=model.getObjectByName('saturn-ring');assert.ok(ring);assert.deepEqual(a.loaded,[BY_ID.saturn.texture,RING_TEXTURE]);assert.equal(ring.material.side,THREE.DoubleSide);assert.equal(ring.material.transparent,true);assert.equal(ring.material.depthWrite,false);assert.ok(ring.material.alphaTest>0);assert.equal(ring.geometry.type,'PlaneGeometry');assert.ok(Math.abs(ring.rotation.x+Math.PI/2)<1e-12);assert.equal(ring.geometry.parameters.width,ring.geometry.parameters.height);disposeObject(model);
});
test('a missing ring rejects the model and releases an already loaded body texture',async()=>{
 const a=adapter({fail:RING_TEXTURE});await assert.rejects(()=>buildPlanet(a.library,BY_ID.saturn),/Ресурс жүктелмеді/);assert.equal(a.textures.length,1);assert.ok(a.textures[0].userData.wasDisposed());
});
test('a missing planet texture cannot produce a ready model',async()=>{
 const a=adapter({fail:BY_ID.earth.texture});await assert.rejects(()=>buildPlanet(a.library,BY_ID.earth));assert.equal(a.textures.length,0);
});
test('disposal removes a mesh from its parent and releases geometry and materials',async()=>{
 const a=adapter(),root=new THREE.Scene(),model=await buildPlanet(a.library,BY_ID.earth);root.add(model);let geometries=0,materials=0;model.traverse(x=>{x.geometry?.addEventListener('dispose',()=>geometries++);x.material?.addEventListener('dispose',()=>materials++);});disposeObject(model);assert.equal(root.children.length,0);assert.equal(geometries,1);assert.equal(materials,1);
});
