import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../vendor/three.module.js';
import {parseHTML} from './vendor/linkedom-0.18.12.mjs';
import {SOLAR_PLANETS,PLANET_ORDER,orderLabel} from '../js/solar-data.js';
import {buildSolarSystem} from '../js/solar-model.js';
import {stubARScene} from './ar-fixture.mjs';
import {PLANETS} from '../js/data.js';
const memory=new Map(),storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v)),removeItem:k=>memory.delete(k)};
function library(){class TextureLoader{load(url,done){queueMicrotask(()=>{const t=new THREE.Texture();t.userData.url=url;done(t);});}}return {...THREE,TextureLoader};}
async function page(file){
 const {window}=parseHTML(await readFile(file,'utf8'));globalThis.window=window;globalThis.document=window.document;globalThis.CustomEvent=window.CustomEvent;
 Object.defineProperty(window,'localStorage',{value:storage,configurable:true});Object.defineProperty(window,'isSecureContext',{value:true,configurable:true});
 globalThis.location={search:'',href:'http://localhost/'+file,reload(){}};
 const common=await import('../js/common.js');common.shell();return document;
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('actual Solar System controls select all eight, show order/facts, switch modes and reset',async()=>{
 const doc=await page('solar.html');assert.ok(doc.querySelector('link[href="css/solar.css"]'),'The dedicated responsive Solar System stylesheet is loaded');
 const {createSolarControls}=await import('../js/solar-controls.js');let resets=0;const zooms=[];
 const ui=createSolarControls({onReset:()=>resets++,onZoom:value=>zooms.push(value),reducedMotion:false});
 assert.equal(doc.querySelectorAll('[data-solar-body]').length,8);assert.ok(doc.querySelector('#solar-play').disabled);
 const system=await buildSolarSystem(library(),{labels:false});ui.connect(system);assert.equal(system.snapshot().mode,'orbits');
 for(const p of SOLAR_PLANETS){doc.querySelector(`[data-solar-body="${p.id}"]`).click();assert.equal(system.snapshot().selected,p.id);assert.equal(doc.querySelector('#solar-info h2').textContent,orderLabel(p.id));assert.equal(doc.querySelectorAll('[data-solar-body][aria-pressed=true]').length,1);assert.equal(system.snapshot().planets.filter(x=>x.orbitSelected).length,1);assert.ok(doc.querySelector('#solar-info').textContent.includes(p.type));assert.equal(doc.querySelector('#solar-open-individual').getAttribute('href'),`explore.html?body=${p.id}`);assert.equal(doc.querySelector('#solar-open-ar').getAttribute('href'),`ar.html?body=${p.id}`);}

 doc.querySelector('#mode-order').click();assert.equal(system.snapshot().mode,'order');assert.match(doc.querySelector('#solar-mode-description').textContent,/Көрнекі сызба/);assert.ok(doc.querySelector('#solar-trails').disabled);
 doc.querySelector('#solar-play').click();assert.ok(system.snapshot().paused);assert.ok(doc.querySelector('#solar-trails').disabled,'Pause must not re-enable trails in the row');
 const input=doc.querySelector('#solar-speed');input.value='3';input.dispatchEvent(new window.Event('input'));assert.equal(system.snapshot().speed,3);
 doc.querySelector('#mode-orbits').click();assert.equal(system.snapshot().selected,'neptune');assert.ok(!doc.querySelector('#solar-trails').disabled);
 const trails=doc.querySelector('#solar-trails');trails.checked=false;trails.dispatchEvent(new window.Event('change'));assert.ok(system.snapshot().planets.every(p=>!p.trailVisible));
 const before=resets;doc.querySelector('#solar-reset').click();assert.equal(resets,before+1);doc.querySelector('#solar-zoom-in').click();doc.querySelector('#solar-zoom-out').click();assert.deepEqual(zooms,[.8,1.25]);
 const key=new window.Event('keydown',{bubbles:true,cancelable:true});key.key='Home';doc.querySelector('[data-solar-body=neptune]').dispatchEvent(key);assert.equal(system.snapshot().selected,'mercury');
 ui.dispose();system.dispose();assert.ok(doc.querySelector('#solar-play').disabled);
});
test('reduced-motion setting starts the real Solar System controls paused',async()=>{
 const doc=await page('solar.html'),{createSolarControls}=await import('../js/solar-controls.js');const system=await buildSolarSystem(library(),{labels:false}),ui=createSolarControls({reducedMotion:true});ui.connect(system);assert.ok(system.snapshot().paused);assert.match(doc.querySelector('#solar-play').textContent,/жалғастыру/);doc.querySelector('#solar-play').click();assert.equal(system.snapshot().paused,false);ui.dispose();system.dispose();
});
test('AR routes ten markers, builds full system only on markerFound, keeps individual routing and selected-only controls',async()=>{
 const doc=await page('ar.html');
 const {components}=stubARScene(doc,window,library());
 const track={readyState:'live',stop(){this.readyState='ended';}};
 Object.defineProperty(window,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[track]})}}});
 await import('../js/ar-app.js?solar-routing-test');doc.querySelector('#start-camera').click();await settle();
 assert.equal(doc.querySelectorAll('a-marker').length,10);assert.equal(window.planetaryXR.snapshot().system,null);assert.equal(track.readyState,'live');
 assert.match(doc.querySelector('#marker-status').textContent,/Маркер ізделуде/);
 const marker=doc.querySelector('#marker-solar-system');assert.equal(marker.getAttribute('url'),'assets/markers/solar-system.pat');marker.dispatchEvent(new window.Event('markerFound'));await settle();await settle();
 let snapshot=window.planetaryXR.snapshot();assert.equal(snapshot.system.planets.length,8);assert.deepEqual(snapshot.system.planets.map(p=>p.id),PLANET_ORDER);assert.deepEqual(snapshot.visible,['solar-system']);
 assert.match(doc.querySelector('#marker-status').textContent,/Маркер табылды/);
 const mars=doc.querySelector('#marker-mars');mars.dispatchEvent(new window.Event('markerFound'));await settle();
 doc.querySelector('[data-marker=mars]').click();doc.querySelector('#ar-open-info').click();
 assert.match(doc.querySelector('#ar-neighbors').textContent,/Жер → Марс → Юпитер/);

 mars.dispatchEvent(new window.Event('markerLost'));assert.ok(doc.querySelector('#ar-neighbors').hidden);
 doc.querySelector('[data-marker=solar-system]').click();
 doc.querySelector('#ar-open-info').click();assert.match(doc.querySelector('#ar-system-facts h2').textContent,/Күннен 3-планета/);
 const picker=doc.querySelector('#ar-system-body');Object.defineProperty(picker,'value',{configurable:true,writable:true,value:'saturn'});picker.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(window.planetaryXR.snapshot().system.selected,'saturn');assert.ok(!doc.querySelector('#ar-ring').hidden);doc.querySelector('#ar-ring').click();
 const time=snapshot.system.time;components['planetary-models'].tick(100,50);assert.ok(window.planetaryXR.snapshot().system.time>time);doc.querySelector('#ar-spin').click();const stopped=window.planetaryXR.snapshot().system.time;components['planetary-models'].tick(150,50);assert.equal(window.planetaryXR.snapshot().system.time,stopped);
 const mode=doc.querySelector('#ar-system-mode');Object.defineProperty(mode,'value',{configurable:true,writable:true,value:'order'});mode.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(window.planetaryXR.snapshot().system.mode,'order');assert.ok(window.planetaryXR.snapshot().system.planets.every(p=>!p.orbitSelected));
 mode.value='orbits';mode.dispatchEvent(new window.Event('change',{bubbles:true}));assert.equal(window.planetaryXR.snapshot().system.planets.find(p=>p.orbitSelected).id,'saturn');
 const earth=doc.querySelector('#marker-earth');assert.equal(earth.getAttribute('url'),'assets/markers/earth.pat');earth.dispatchEvent(new window.Event('markerFound'));await settle();doc.querySelector('[data-marker=earth]').click();doc.querySelector('#ar-open-info').click();assert.equal(doc.querySelector('#ar-info h2').textContent,'Жер · Күннен 3-планета');
 const scale=doc.querySelector('#ar-scale');scale.value='.9';scale.dispatchEvent(new window.Event('input'));snapshot=window.planetaryXR.snapshot();assert.equal(snapshot.objects.find(x=>x.id==='earth').scale,.9);assert.equal(snapshot.objects.find(x=>x.id==='solar-system').scale,.5);
 earth.dispatchEvent(new window.Event('markerLost'));assert.ok(doc.querySelector('#ar-scale').disabled);assert.match(doc.querySelector('#marker-status').textContent,/көрінбей қалды/);
 doc.querySelector('[data-marker=solar-system]').click();assert.ok(!doc.querySelector('#ar-scale').disabled);
 for(const p of PLANETS){
  const marker=doc.querySelector(`#marker-${p.id}`);
  assert.equal(marker.getAttribute('url'),p.marker);
  marker.dispatchEvent(new window.Event('markerFound'));await settle();
  doc.querySelector(`[data-marker=${p.id}]`).click();
  assert.equal(window.planetaryXR.snapshot().selected,p.id);
  assert.equal(doc.querySelector('#ar-info h2').textContent,orderLabel(p.id));
  const textures=[];marker.object3D.traverse(mesh=>{if(mesh.material?.map)textures.push(mesh.material.map.userData.url);});
  assert.ok(textures.includes(p.texture));
  const cluster=marker.object3D.getObjectByName('marker-planets');
  assert.equal(cluster.children.filter(model=>model.position.x===0)[0].name,p.id);
  const index=PLANET_ORDER.indexOf(p.id);
  const expected=index<0?[p.id]:PLANET_ORDER.slice(Math.max(index-1,0),index+2);
  assert.deepEqual([...cluster.children].sort((a,b)=>a.position.x-b.position.x).map(model=>model.name),expected);
  marker.dispatchEvent(new window.Event('markerLost'));
 }
 doc.querySelector('#stop-camera').click();assert.equal(window.planetaryXR.snapshot().active,false);assert.equal(track.readyState,'ended');window.dispatchEvent(new window.Event('pagehide'));
});

test('AR waits for every pattern, prioritizes the requested marker and honors manual selection',async()=>{
 const doc=await page('ar.html');
 globalThis.location.search='?body=earth';
 const {registerPatterns}=stubARScene(doc,window,library(),{patternsReady:false});
 const track={readyState:'live',stop(){this.readyState='ended';}};
 Object.defineProperty(window,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[track]})}}});
 await import('../js/ar-app.js?ar-pattern-readiness');
 doc.querySelector('#start-camera').click();
 await settle();
 const snapshot=window.planetaryXR.snapshot;
 const source=doc.querySelector('#marker-scene').systems.arjs._arSession.arSource;
 assert.equal(snapshot().active,false);
 assert.equal(source.ready,false);
 registerPatterns();
 for(let i=0;i<20&&!snapshot().active;i++)await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(snapshot().active,true);
 assert.equal(source.ready,true);

 const venus=doc.querySelector('#marker-venus'),earth=doc.querySelector('#marker-earth');
 venus.dispatchEvent(new window.Event('markerFound'));await settle();
 assert.equal(snapshot().selected,'venus');
 earth.dispatchEvent(new window.Event('markerFound'));await settle();
 assert.equal(snapshot().selected,'earth');

 doc.querySelector('[data-marker=venus]').click();
 earth.dispatchEvent(new window.Event('markerLost'));
 earth.dispatchEvent(new window.Event('markerFound'));
 assert.equal(snapshot().selected,'venus');
 window.dispatchEvent(new window.Event('pagehide'));
});

test('Mars AR swaps its neighborhood and eight moving orbits on one marker',async()=>{
 const doc=await page('ar.html');
 const {components}=stubARScene(doc,window,library());
 const track={readyState:'live',stop(){this.readyState='ended';}};
 Object.defineProperty(window,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[track]})}}});
 await import('../js/ar-app.js?mars-view');
 const picker=doc.querySelector('#ar-mars-view');
 const neighborsButton=doc.querySelector('#ar-mars-neighbors');
 const systemButton=doc.querySelector('#ar-mars-system');
 const snapshot=window.planetaryXR.snapshot;
 assert.ok(picker.hidden);
 doc.querySelector('#start-camera').click();
 await settle();
 const marker=doc.querySelector('#marker-mars');
 marker.dispatchEvent(new window.Event('markerFound'));
 await settle();
 assert.equal(snapshot().selected,'mars');
 assert.ok(!picker.hidden);
 assert.equal(neighborsButton.getAttribute('aria-pressed'),'true');
 assert.match(doc.querySelector('#ar-neighbors').textContent,/Жер → Марс → Юпитер/);
 assert.equal(snapshot().system,null);
 const neighbors=marker.getObject3D('planet');

 systemButton.click();
 await settle();
 const orbitView=marker.getObject3D('planet');
 const initial=snapshot().system;
 assert.equal(systemButton.getAttribute('aria-pressed'),'true');
 assert.ok(doc.querySelector('#ar-neighbors').hidden);
 assert.equal(doc.querySelector('#ar-system-mode'),null);
 assert.deepEqual(marker.object3D.children,[orbitView]);
 assert.deepEqual(initial.planets.map(planet=>planet.id),PLANET_ORDER);
 assert.ok(initial.planets.every(planet=>planet.orbitVisible));
 assert.ok(initial.planets.every(planet=>!planet.trailVisible));
 assert.deepEqual(initial.sun,[0,0,0]);
 components['planetary-models'].tick(100,50);
 const moving=snapshot().system;
 assert.deepEqual(moving.sun,initial.sun);
 moving.planets.forEach((planet,index)=>assert.notDeepEqual(planet.position,initial.planets[index].position));

 doc.querySelector('#ar-spin').click();
 components['planetary-models'].tick(150,50);
 assert.equal(snapshot().system.time,moving.time);
 neighborsButton.click();
 assert.deepEqual(marker.object3D.children,[neighbors]);
 assert.equal(snapshot().system,null);
 assert.equal(doc.querySelector('#ar-spin').getAttribute('aria-pressed'),'false');
 systemButton.click();
 assert.deepEqual(marker.object3D.children,[orbitView]);
 assert.equal(snapshot().system.paused,true);
 doc.querySelector('#ar-spin').click();
 marker.dispatchEvent(new window.Event('markerLost'));
 assert.ok(picker.hidden);
 components['planetary-models'].tick(200,50);
 assert.equal(snapshot().system.time,moving.time);
 marker.dispatchEvent(new window.Event('markerFound'));
 assert.ok(!picker.hidden);
 assert.equal(systemButton.getAttribute('aria-pressed'),'true');
 components['planetary-models'].tick(250,50);
 assert.ok(snapshot().system.time>moving.time);

 window.dispatchEvent(new window.Event('pagehide'));
 assert.equal(marker.object3D.children.length,0);
 assert.equal(track.readyState,'ended');
});
