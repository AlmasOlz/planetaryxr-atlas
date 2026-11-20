import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseHTML} from './vendor/linkedom-0.18.12.mjs';
import {createObserverLocator,observerFromPosition,geolocationAllowed,locationError} from '../js/moon-location.js';
import {moonPosition,riseSet} from '../js/moon-astronomy.js';
const position=(latitude=51.4779,longitude=0,altitude=46)=>({coords:{latitude,longitude,altitude,accuracy:8},timestamp:Date.parse('2026-11-17T12:00Z')});
function rig(extra={}){
 const requests=[],states=[],locations=[],timers=new Map();let timerId=0;
 const geolocation={getCurrentPosition(ok,fail,options){requests.push({ok,fail,options});}};
 const locator=createObserverLocator({geolocation,secure:true,onState:s=>states.push(s),onLocation:p=>locations.push(p),setTimer:(fn,delay)=>{timers.set(++timerId,{fn,delay});return timerId;},clearTimer:id=>timers.delete(id),...extra});
 return {locator,requests,states,locations,timers};
}
test('location is opt-in, reports pending immediately and deduplicates repeated clicks',()=>{
 const r=rig();assert.equal(r.requests.length,0);assert.equal(r.locator.state.status,'idle');
 r.locator.request();assert.equal(r.states[0].status,'locating');assert.equal(r.locator.state.pending,true);r.locator.request();assert.equal(r.requests.length,1);
 assert.deepEqual(r.requests[0].options,{enableHighAccuracy:false,timeout:10000,maximumAge:0});r.requests[0].ok(position());
 assert.equal(r.locator.state.status,'ready');assert.deepEqual(r.locations[0].observer,{latitude:51.4779,longitude:0,elevation:46});assert.equal(r.timers.size,0);
});
test('unavailable/timeout retries high accuracy once, ignores late first callbacks and then applies coordinates',()=>{
 for(const code of [2,3]){
  const r=rig();r.locator.request();r.requests[0].fail({code});assert.equal(r.states.at(-1).status,'precise');assert.equal(r.requests.length,2);
  assert.deepEqual(r.requests[1].options,{enableHighAccuracy:true,timeout:30000,maximumAge:0});
  r.requests[0].ok(position(-33,151));assert.equal(r.locations.length,0);
  r.requests[1].ok(position());assert.equal(r.locations[0].observer.latitude,51.4779);assert.equal(r.locator.state.status,'ready');
 }
});
test('permission denial is explained without automatic retry; user can explicitly retry',()=>{
 const r=rig();r.locator.request();r.requests[0].fail({code:1});assert.equal(r.requests.length,1);assert.equal(r.locator.state.errorCode,1);assert.equal(r.locator.state.pending,false);assert.equal(r.timers.size,0);
 assert.match(locationError(1),/рұқсат берілмеді/);r.locator.request();assert.equal(r.requests.length,2);r.requests[1].ok(position());assert.equal(r.locator.state.status,'ready');
});
test('second GPS error ends the request without loops or replacing a previous result',()=>{
 const r=rig();r.locator.request();r.requests[0].ok(position());r.locator.request();r.requests[1].fail({code:2});r.requests[2].fail({code:3});
 assert.equal(r.requests.length,3);assert.equal(r.locations.length,1);assert.equal(r.locator.state.errorCode,3);assert.match(locationError(3),/уақыты аяқталды/);assert.equal(r.timers.size,0);
});
test('insecure context, missing API and permissions policy have distinct visible errors',()=>{
 for(const [extra,code]of [[{secure:false},'insecure'],[{policyAllowed:false},'policy'],[{geolocation:null},'unsupported'],[{geolocation:{}},'unsupported']]){
  const r=rig(extra);r.locator.request();assert.equal(r.locator.state.errorCode,code);assert.equal(r.requests.length,0);assert.equal(r.timers.size,0);assert.ok(locationError(code).length>30);
 }
 assert.equal(geolocationAllowed({permissionsPolicy:{allowsFeature:name=>name!=='geolocation'}}),false);
 assert.equal(geolocationAllowed({}),true);assert.equal(geolocationAllowed({featurePolicy:{allowsFeature:()=>{throw Error();}}}),true);
});
test('synchronous browser exceptions become a message rather than a silent unhandled error',()=>{
 const r=rig({geolocation:{getCurrentPosition(){throw Object.assign(Error(),{name:'SecurityError'});}}});assert.doesNotThrow(()=>r.locator.request());assert.equal(r.locator.state.errorCode,1);assert.equal(r.timers.size,0);
});
test('invalid browser coordinates cannot masquerade as 0,0 and unknown accuracy/elevation are explicit',()=>{
 for(const p of [null,{coords:{latitude:null,longitude:null}},position(91),position(NaN),position(0,181)]){
  const r=rig();r.locator.request();r.requests[0].ok(p);assert.equal(r.locator.state.errorCode,'invalid');assert.equal(r.locations.length,0);
 }
 const p=position(0,0,null);p.coords.accuracy=NaN;const value=observerFromPosition(p);assert.equal(value.accuracy,null);assert.equal(value.elevationKnown,false);assert.equal(value.observer.elevation,0);
 const high=observerFromPosition(position(43,77,12000));assert.equal(high.elevationKnown,false);assert.equal(high.observer.elevation,0);
});
test('cancelling for manual entry and disposing reject late GPS callbacks and clear the deadline',()=>{
 const r=rig();r.locator.request();r.locator.cancel();assert.equal(r.timers.size,0);r.requests[0].ok(position());assert.equal(r.locations.length,0);
 r.locator.request();r.locator.dispose();const states=r.states.length;r.requests[1].fail({code:3});r.requests[1].ok(position());r.locator.request();assert.equal(r.states.length,states);assert.equal(r.requests.length,2);assert.equal(r.timers.size,0);
});
test('a browser that calls neither callback produces an error after 45 seconds without duplicate permission requests',()=>{
 const r=rig();r.locator.request();const deadline=[...r.timers.values()][0];assert.equal(deadline.delay,45000);deadline.fn();
 assert.equal(r.locator.state.status,'error');assert.equal(r.locator.state.errorCode,'noresponse');assert.equal(r.locator.state.pending,false);assert.equal(r.requests.length,1);assert.match(locationError('noresponse'),/жауап бермеді/);
 r.requests[0].ok(position());assert.equal(r.locations.length,0);
});
test('geolocation provider is resolved per explicit request, including test and embedded-browser replacements',()=>{
 let api=null;const r=rig({geolocation:()=>api});r.locator.request();assert.equal(r.locator.state.errorCode,'unsupported');api={getCurrentPosition(ok){ok(position());}};r.locator.request();assert.equal(r.locations.length,1);
});

const memory=new Map([['planetaryxr.learning.v1','keep user progress'],['planetaryxr.learning.v1.qa','keep QA progress']]);
const storage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,String(value)),removeItem:key=>memory.delete(key)};
let serial=0;
async function moonPage(t,geolocation){
 const html=await readFile(new URL('../moon.html',import.meta.url),'utf8'),{window}=parseHTML(html),doc=window.document;
 globalThis.window=window;globalThis.document=doc;globalThis.CustomEvent=window.CustomEvent;globalThis.location={search:'?qa=1',reload(){}};globalThis.devicePixelRatio=1;
 Object.defineProperty(window,'localStorage',{configurable:true,value:storage});Object.defineProperty(window,'isSecureContext',{configurable:true,value:true});
 const navigator={geolocation,mediaDevices:{}};Object.defineProperty(window,'navigator',{configurable:true,value:navigator});Object.defineProperty(globalThis,'navigator',{configurable:true,value:navigator});
 globalThis.ResizeObserver=class{observe(){}disconnect(){}};
 const viewport=doc.querySelector('#sky-viewport'),canvas=doc.querySelector('#sky-map');
 viewport.getBoundingClientRect=()=>({width:900,height:470,left:0,top:0});Object.defineProperties(viewport,{clientWidth:{value:900},clientHeight:{value:470}});
 canvas.getContext=()=>Object.fromEntries(['setTransform','fillRect','beginPath','moveTo','lineTo','stroke','fillText','arc','fill','setLineDash'].map(key=>[key,()=>{}]));
 for(const select of doc.querySelectorAll('select'))Object.defineProperty(select,'value',{configurable:true,get(){return this.querySelector('option[selected]')?.value??this.querySelector('option')?.value??'';},set(value){for(const option of this.querySelectorAll('option'))option.toggleAttribute('selected',option.getAttribute('value')===String(value));}});
 assert.equal(doc.querySelector('#locate-observer').disabled,true,'Loading HTML cannot silently drop an early click');
 t.after(()=>window.dispatchEvent(new window.Event('pagehide')));
 const common=await import('../js/common.js');if(serial)common.shell();await import(`../js/moon-app.js?location-dom=${serial++}`);
 return {doc,window,snapshot:()=>window.planetaryMoon.snapshot(),click:id=>doc.querySelector(id).click(),input:(id,value,event='input')=>{const el=doc.querySelector(id);el.value=String(value);el.dispatchEvent(new window.Event(event,{bubbles:true}));},submit:id=>doc.querySelector(id).dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}))};
}
test('Moon UI immediately reports the request and recalculates position/path/events with successful GPS coordinates',async t=>{
 const requests=[],before=[...memory],r=await moonPage(t,{getCurrentPosition(ok,fail,options){requests.push({ok,fail,options});}});
 assert.equal(requests.length,0);assert.equal(r.doc.querySelector('#locate-observer').disabled,false);
 r.input('#moon-zone','UTC','change');r.input('#moon-date','2026-11-17');r.input('#moon-time','12:00');r.submit('#moon-time-form');
 assert.equal(r.snapshot().details,null);assert.equal(r.snapshot().path.length,0);assert.ok(r.doc.querySelector('.moon-workspace').hidden);r.click('#locate-observer');assert.match(r.doc.querySelector('#location-status').textContent,/күтілуде/);assert.equal(r.doc.querySelector('#locate-observer').disabled,true);assert.equal(r.doc.querySelector('#cancel-location').hidden,false);
 assert.ok(r.doc.querySelector('.observer-prompt').contains(r.doc.querySelector('#location-status')),'Status is beside the button above the map');
 requests[0].fail({code:3});assert.match(r.doc.querySelector('#location-status').textContent,/қайта іздеуде/);requests[1].ok(position());
 const snapshot=r.snapshot(),reference=JSON.parse(await readFile(new URL('./fixtures/moon-horizons/reference.json',import.meta.url),'utf8')).cases.find(c=>c.observer.id==='greenwich'&&c.timestamp==='2026-11-17T12:00:00.000Z');
 assert.deepEqual(snapshot.observer,{latitude:51.4779,longitude:0,elevation:46});assert.equal(snapshot.observerSource,'geolocation');assert.ok(Math.abs(snapshot.details.azimuth-reference.expected.azimuth)<.002);assert.ok(Math.abs(snapshot.details.altitude-reference.expected.altitude)<.002);assert.equal(r.doc.querySelector('.moon-workspace').hidden,false);
 assert.equal(snapshot.path[0].azimuth,moonPosition(snapshot.interval.start,snapshot.observer).azimuth);assert.deepEqual(snapshot.events,riseSet(snapshot.observer,snapshot.interval.start,snapshot.interval.end));assert.equal(snapshot.heading,snapshot.details.azimuth);
 assert.equal(r.doc.querySelector('#observer-lat').value,'51.4779');assert.match(r.doc.querySelector('#observer-prompt-title').textContent,/орның бойынша есептелді/);assert.equal(r.doc.querySelector('#locate-observer').disabled,false);assert.deepEqual([...memory],before);
 r.click('#locate-observer');r.input('#observer-lat',-33);r.input('#observer-lon',151);r.submit('#observer-form');requests[2].ok(position());assert.equal(r.snapshot().observer.latitude,-33);assert.equal(r.snapshot().observerSource,'manual');assert.equal(r.snapshot().heading,r.snapshot().details.azimuth);
});
test('Moon UI catches a synchronous permission error, exposes help and safely ignores results after leaving',async t=>{
 const r=await moonPage(t,{getCurrentPosition(){throw Object.assign(Error(),{name:'SecurityError'});}});r.click('#locate-observer');
 assert.match(r.doc.querySelector('#location-status').textContent,/рұқсат берілмеді/);assert.equal(r.doc.querySelector('#location-status').getAttribute('role'),'alert');assert.equal(r.doc.querySelector('#location-help').hidden,false);assert.equal(r.doc.querySelector('#location-help').open,true);assert.equal(r.snapshot().observer,null);assert.equal(r.doc.querySelector('#locate-observer').disabled,false);
 let late;const geolocation={getCurrentPosition(ok){late=ok;}};globalThis.navigator.geolocation=geolocation;r.window.navigator.geolocation=geolocation;r.click('#locate-observer');assert.equal(typeof late,'function');r.window.dispatchEvent(new r.window.Event('pagehide'));late(position());assert.equal(r.snapshot().details,null);
});
