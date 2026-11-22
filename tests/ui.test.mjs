import {stubARScene} from './ar-fixture.mjs';
// DOM integration tests, without a GUI, browser engine, layout or GPU.
// Linkedom is a vendored test-only DOM implementation, not a production dependency.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseHTML} from './vendor/linkedom-0.18.12.mjs';
import {QUIZ,fmt,BY_ID} from '../js/data.js';
const memory=new Map(),storage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,String(value)),removeItem:key=>memory.delete(key)};
let serial=0;
async function page(file,entry){
 const {window}=parseHTML(await readFile(file,'utf8'));
 globalThis.window=window;globalThis.document=window.document;globalThis.CustomEvent=window.CustomEvent;
 Object.defineProperty(window,'localStorage',{value:storage,configurable:true});
 Object.defineProperty(window,'isSecureContext',{value:true,configurable:true});
 globalThis.location={search:'',reload(){}};
 // Linkedom intentionally omits the native select.value setter. Adapt just that API.
 for(const select of document.querySelectorAll('select'))Object.defineProperty(select,'value',{configurable:true,get(){return this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(value){for(const option of this.querySelectorAll('option'))option.toggleAttribute('selected',option.getAttribute('value')===String(value));}});
 const common=await import('../js/common.js');common.shell();
 if(entry)await import(`../js/${entry}.js?dom-test=${serial++}`);
 return document;
}
function submit(doc,id){doc.querySelector(id).dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));}
test('shared navigation, source links and all marker cards render in the real application DOM',async()=>{
 let doc=await page('index.html','home');assert.deepEqual([...doc.querySelectorAll('nav a')].map(a=>a.getAttribute('href')),['solar.html','explore.html','moon.html','ar.html','vr.html','compare.html','learn.html','markers.html','guide.html','index.html']);assert.equal(doc.querySelectorAll('.mode-card').length,8);assert.ok(doc.querySelector('.coordinate').textContent.includes(fmt(BY_ID.earth.distanceMillionKm)));
 doc=await page('markers.html','markers');assert.equal(doc.querySelectorAll('.marker-card').length,10);assert.equal(new Set([...doc.querySelectorAll('.marker-card img')].map(img=>img.getAttribute('src'))).size,10);
 doc=await page('guide.html','guide');assert.equal(doc.querySelectorAll('#source-list a').length,4);assert.match(doc.querySelector('#credits').textContent,/Björn Jónsson/);
});
test('mobile menu exposes its state and closes with Escape',async()=>{
 const doc=await page('index.html'),toggle=doc.querySelector('#menu-toggle');
 assert.equal(toggle.getAttribute('aria-controls'),'site-nav');assert.equal(toggle.getAttribute('aria-expanded'),'false');
 toggle.click();assert.equal(toggle.getAttribute('aria-expanded'),'true');assert.ok(doc.querySelector('#site-header').classList.contains('menu-open'));
 const escape=new window.Event('keydown',{bubbles:true});escape.key='Escape';toggle.dispatchEvent(escape);
 assert.equal(toggle.getAttribute('aria-expanded'),'false');assert.ok(!doc.querySelector('#site-header').classList.contains('menu-open'));
});
test('comparison form renders both selected data columns and rejects an identical pair',async()=>{
 const doc=await page('compare.html','compare'),{store}=await import('../js/store.js');store.reset();
 assert.ok(doc.querySelector('#compare-table').textContent.includes(fmt(BY_ID.earth.diameterKm)));
 assert.ok(!store.state.tasks.compare);submit(doc,'#compare-form');assert.equal(store.state.tasks.compare.mode,'compare');
 doc.querySelector('#compare-right').value='earth';submit(doc,'#compare-form');assert.match(doc.querySelector('#compare-status').textContent,/екі түрлі/);assert.equal(doc.querySelectorAll('#compare-table table').length,0);
});
test('learning DOM handles wrong and right tasks, quiz explanations, score, retry and reset',async()=>{
 const doc=await page('learn.html','learn'),{store}=await import('../js/store.js');store.reset();
 assert.equal(doc.querySelectorAll('.task').length,5);submit(doc,'#giants-form');assert.ok(!store.state.tasks.giants);assert.match(doc.querySelector('#giants-feedback').textContent,/Қайта көр/);
 for(const id of ['jupiter','saturn'])doc.querySelector(`input[value="${id}"]`).setAttribute('checked','');submit(doc,'#giants-form');assert.ok(store.state.tasks.giants);assert.match(doc.querySelector('[data-task="giants"]').textContent,/Орындалды/);
 doc.querySelector('#pluto-category').value='gas';submit(doc,'#pluto-form');assert.ok(!store.state.tasks.pluto);
 doc.querySelector('#pluto-category').value='dwarf';submit(doc,'#pluto-form');assert.ok(store.state.tasks.pluto);
 for(let i=0;i<10;i++){
  const q=QUIZ[i],answer=i===9?(q.correct+1)%4:q.correct;doc.querySelector(`[data-answer="${answer}"]`).click();
  assert.ok(doc.querySelector('.quiz-explanation').textContent.includes(q.explanation));assert.equal(doc.querySelectorAll('.quiz-option[disabled]').length,4);doc.querySelector('#next-question').click();
 }
 assert.equal(doc.querySelector('.score').textContent,'9 / 10');assert.match(doc.querySelector('#quiz-content').textContent,/90%/);assert.equal(store.state.attempts.length,1);
 const {createStore}=await import('../js/learning.js');assert.deepEqual(createStore(storage).state,store.state);
 doc.querySelector('#retry-quiz').click();assert.deepEqual(store.state.answers,{});assert.ok(store.state.tasks.pluto);assert.equal(store.state.attempts.length,1);
 doc.querySelector('[data-answer="1"]').click();assert.equal(Object.keys(store.state.answers).length,1);assert.deepEqual(createStore(storage).state.answers,store.state.answers);
 doc.querySelector('#reset-progress').click();assert.equal(doc.querySelector('#reset-confirm').hidden,false);doc.querySelector('#confirm-reset').click();assert.deepEqual(store.state.tasks,{});assert.equal(doc.querySelector('#reset-confirm').hidden,true);assert.equal(doc.querySelectorAll('.task.done').length,0);
});
test('AR button handles a rejected camera promise without opening a stream or completing a task',async()=>{
 const doc=await page('ar.html');let requests=0;
 Object.defineProperty(window,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>{requests++;const e=new Error('simulated permission denial');e.name='NotAllowedError';throw e;}}}});
 globalThis.ResizeObserver=class{observe(){}disconnect(){}};globalThis.MutationObserver=class{observe(){}disconnect(){}};
 await import('../js/ar-app.js?dom-test=camera');assert.equal(requests,0,'Camera is not requested on page load');assert.equal(window.planetaryXR.snapshot().active,false);
 doc.querySelector('#start-camera').click();await new Promise(r=>setImmediate(r));assert.equal(requests,1);assert.match(doc.querySelector('#ar-status').textContent,/рұқсат берілмеді/);assert.equal(window.planetaryXR.snapshot().active,false);assert.equal(window.planetaryXR.snapshot().streamTracks,0);
 const {store}=await import('../js/store.js');assert.deepEqual(store.state.tasks,{});
});

test('AR scene precision follows the bundled A-Frame renderer schema and maps to mediump',async()=>{
 const doc=await page('ar.html');
 // This is a DOM/configuration test: no camera, renderer, shader or GPU is created.
 stubARScene(doc,window,{});
 const track={readyState:'live',stop(){this.readyState='ended';}};
 let requests=0;
 Object.defineProperty(window,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>{requests++;return {getTracks:()=>[track]};}}}});
 await import('../js/ar-app.js?dom-test=renderer-precision');
 assert.equal(requests,0,'Scene setup does not request a camera before a click');
 doc.querySelector('#start-camera').click();await new Promise(r=>setImmediate(r));
 const scene=doc.querySelector('#marker-scene');assert.ok(scene,'The real AR start handler created its scene');
 const config=Object.fromEntries(scene.getAttribute('renderer').split(';').map(part=>part.trim().split(':').map(value=>value.trim())));
 const bundled=await readFile(new URL('../vendor/aframe-1.6.0.min.js',import.meta.url),'utf8');
 const schema=bundled.match(/precision:\{default:"high",oneOf:(\[[^\]]+\])\}/);
 assert.ok(schema,'Read the precision enum from the pinned A-Frame bundle');
 assert.ok(JSON.parse(schema[1]).includes(config.precision),`A-Frame must accept the application's precision: ${config.precision}`);
 assert.match(bundled,/\.precision=[\w$]+\.precision\+"p"/,'The bundled renderer appends p for Three.js');
 assert.equal(config.precision+'p','mediump','Medium precision must not become mediumpp and fall back to lowp');
 assert.equal(track.readyState,'live','The scene keeps the stream until stopped');
 doc.querySelector('#stop-camera').click();assert.equal(window.planetaryXR.snapshot().active,false);assert.equal(track.readyState,'ended');
 window.dispatchEvent(new window.Event('pagehide'));
});

test('AR uses one camera stream and one scene across restarts and releases late permission after pagehide',async()=>{
 const doc=await page('ar.html'),{metrics}=stubARScene(doc,window,{});
 Object.defineProperties(doc.querySelector('#ar-host'),{clientWidth:{value:390},clientHeight:{value:420}});
 const streams=[];
 const makeStream=()=>{
  const track={readyState:'live',stops:0,stop(){this.readyState='ended';this.stops++;}};
  const stream={track,getTracks:()=>[track]};streams.push(stream);return stream;
 };
 let requests=0,finishPermission;
 Object.defineProperty(window,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:()=>{
  if(++requests===3)return new Promise(resolve=>{finishPermission=resolve;});
  return Promise.resolve(makeStream());
 }}}});
 await import('../js/ar-app.js?dom-test=camera-lifecycle');
 const start=doc.querySelector('#start-camera'),stop=doc.querySelector('#stop-camera'),snapshot=window.planetaryXR.snapshot;
 assert.equal(requests,0);assert.equal(doc.querySelector('#marker-scene'),null);
 start.click();start.click();await new Promise(resolve=>setImmediate(resolve));
 const scene=doc.querySelector('#marker-scene'),video=doc.querySelector('#arjs-video');
 assert.match(scene.getAttribute('arjs'),/sourceType:video/);
 assert.equal(requests,1);assert.equal(snapshot().streamTracks,1);assert.equal(video.srcObject,streams[0]);
 assert.equal(metrics.loadedData,1);assert.equal(metrics.drawingBufferResizes,1);
 for(let frame=0;frame<3;frame++)scene.systems.arjs._arSession.arSource.onResizeElement();
 video.dispatchEvent(new window.Event('resize'));
 assert.equal(metrics.drawingBufferResizes,1,'Unchanged frames and dimensions do not resize the renderer');
 stop.click();
 assert.equal(streams[0].track.stops,1);assert.equal(video.srcObject,null);assert.equal(snapshot().active,false);
 start.click();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requests,2);assert.equal(snapshot().streamTracks,1);assert.equal(doc.querySelector('#marker-scene'),scene);assert.equal(metrics.loadedData,1);
 assert.match(doc.querySelector('#marker-status').textContent,/ізделуде/);
 stop.click();assert.equal(streams[1].track.stops,1);
 start.click();assert.equal(snapshot().starting,true);
 window.dispatchEvent(new window.Event('pagehide'));
 finishPermission(makeStream());await new Promise(resolve=>setImmediate(resolve));
 assert.equal(streams[2].track.stops,1);assert.equal(snapshot().streamTracks,0);assert.equal(doc.querySelector('#marker-scene'),null);
});
