import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import * as THREE from '../vendor/three.module.js';
import {parseHTML} from './vendor/linkedom-0.18.12.mjs';
import {disposeObject} from '../js/model.js';

// Replace the renderer boundary while keeping the application entry points and real Three.js raycasting.
register('data:text/javascript,'+encodeURIComponent(`
 const stub = 'data:text/javascript,' + encodeURIComponent(
  'export const {THREE, createWorld, createPlanet, disposeObject, canvasPanel} = globalThis.planetaryTestSpace;'
 );
 export function resolve(specifier, context, nextResolve) {
  if (specifier === './space.js' && /\\/(vr-app|solar-app)\\.js\\?/.test(context.parentURL)) {
   return {url: stub+'#'+encodeURIComponent(context.parentURL), shortCircuit:true};
  }
  return nextResolve(specifier, context);
 }
`));

const settle = () => new Promise(resolve => setImmediate(resolve));
const memory = new Map();
const storage = {getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key)};

async function page(file) {
 const {window} = parseHTML(await readFile(file, 'utf8'));
 Object.assign(globalThis, {window, document: window.document, CustomEvent: window.CustomEvent, isSecureContext: true});
 globalThis.location = {search: '?qa=1', reload() {}};
 window.matchMedia = () => ({matches: false});
 window.localStorage = storage;
 return window.document;
}

test('VR ring inspection is explicit, including controller selection and session re-entry', async () => {
 const doc = await page('vr.html');
 const select = doc.querySelector('#vr-body');
 Object.defineProperty(select, 'value', {configurable: true, writable: true, value: 'earth'});
 const sessions = [], controllers = [new THREE.Group(), new THREE.Group()];
 const renderer = {
  domElement: doc.createElement('canvas'),
  setAnimationLoop() {},
  xr: {
   isPresenting: false,
   getController: i => controllers[i],
   setReferenceSpaceType(type) { this.space = type; },
   async setSession(session) {
    this.isPresenting = true;
    session.addEventListener('end', () => { this.isPresenting = false; });
   }
  }
 };
 const world = {
  scene: new THREE.Scene(), renderer, camera: new THREE.PerspectiveCamera(),
  controls: {target: new THREE.Vector3(), enabled: true, update() {}},
  dispose() { this.disposed = true; }
 };
 const panel = (lines, {width = 1024, height = 512} = {}) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width / 400, height / 400), new THREE.MeshBasicMaterial({side: THREE.DoubleSide}));
  mesh.userData.lines = lines;
  return mesh;
 };
 globalThis.planetaryTestSpace = {
  THREE, disposeObject, createWorld: () => world, canvasPanel: panel,
  async createPlanet(p) {
   const obj = new THREE.Group();
   obj.userData.spin = new THREE.Group();
   obj.userData.ringReady = p.id === 'saturn';
   return obj;
  }
 };
 Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {xr: {
  isSessionSupported: async mode => mode === 'immersive-vr',
  async requestSession(mode) {
   assert.equal(mode, 'immersive-vr');
   const floor = sessions.length === 0, session = new EventTarget();
   session.requestReferenceSpace = async () => { if (!floor) throw Error('floor unavailable'); };
   session.end = async () => session.dispatchEvent(new Event('end'));
   sessions.push(session);
   return session;
  }
 }}});
 await import('../js/vr-app.js?webgl-ui-test');
 const enter = doc.querySelector('#enter-vr'), ring = doc.querySelector('#vr-ring');
 assert.equal(window.planetaryXR.snapshot().ready, 9);
 assert.equal(enter.hidden, false);
 assert.equal(ring.hidden, true);
 select.value = 'saturn';doc.querySelector('#vr-select').click();
 assert.equal(ring.hidden, false);
 ring.click();
 assert.match(doc.querySelector('#vr-load-status').textContent, /Сатурн сақинасы зерттелді/);
 doc.querySelector('#vr-select').click();
 enter.click();enter.click();
 await settle();
 assert.equal(sessions.length, 1);
 assert.equal(renderer.xr.space, 'local-floor');
 assert.equal(world.controls.enabled, false);
 assert.equal(window.planetaryXR.snapshot().mode, 'vr');
 const aim = (x, y) => {
  controllers[0].position.set(x, y, 0);
  world.scene.updateMatrixWorld(true);
  controllers[0].dispatchEvent({type: 'selectstart'});
 };
 aim(0, .748);
 assert.ok(world.scene.children.some(group => group.children.some(mesh => mesh.userData.lines?.[0] === 'Сатурн сақинасы')));
 aim(1.41, .52);
 await settle();
 assert.equal(world.controls.enabled, true);
 assert.equal(window.planetaryXR.snapshot().mode, '3d');
 assert.equal(enter.disabled, false);
 enter.click();
 await settle();
 assert.equal(sessions.length, 2);
 assert.equal(renderer.xr.space, 'local');
 assert.equal(window.planetaryXR.snapshot().controllers, 2);
 window.dispatchEvent(new window.Event('pagehide'));
 assert.equal(renderer.xr.isPresenting, false);
 assert.equal(world.disposed, true);
});

test('Solar System keeps the ordered diagram, keyboard selection and links when WebGL cannot start', async (t) => {
 const doc = await page('solar.html');
 globalThis.location.search='?body=jupiter';
 globalThis.planetaryTestSpace.createWorld = () => { throw Error('Simulated WebGL startup failure'); };
 t.mock.method(console, 'warn', () => {});
 await import('../js/solar-app.js?webgl-ui-test');
 assert.equal(doc.body.dataset.ready, 'solar-fallback');
 assert.equal(doc.querySelector('#solar-placeholder').hidden, true);
 assert.equal(doc.querySelector('#solar-scene').getAttribute('aria-busy'), 'false');
 assert.match(doc.querySelector('#solar-status').textContent,/2D/);
 assert.equal(doc.querySelector('#solar-play').disabled, true);
 assert.equal(doc.querySelector('#solar-fallback').hidden, false);
 assert.deepEqual([...doc.querySelectorAll('#solar-fallback button')].map(button => button.dataset.solarBody),
  ['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune']);
 assert.match(doc.querySelector('#solar-info h2').textContent,/Юпитер.*5-планета/);
 doc.querySelector('#solar-fallback [data-solar-body=saturn]').click();
 assert.match(doc.querySelector('#solar-open-individual').getAttribute('href'),/body=saturn/);
 const end=new window.Event('keydown',{bubbles:true,cancelable:true});end.key='End';
 doc.querySelector('#solar-planet-list [data-solar-body=saturn]').dispatchEvent(end);
 assert.match(doc.querySelector('#solar-info h2').textContent,/Нептун.*8-планета/);
});

test('the Solar System page attaches the complete model to the rendered scene', async () => {
 const doc = await page('solar.html'),scene = new THREE.Scene(),camera = new THREE.PerspectiveCamera();
 const create = doc.createElement.bind(doc);
 doc.createElement = tag => {
  const element = create(tag);
  if (tag === 'canvas') element.getContext = () => ({clearRect(){},strokeText(){},fillText(){}});
  return element;
 };
 class TextureLoader {
  load(_url, ready) { queueMicrotask(() => ready(new THREE.Texture())); }
 }
 const renderer = {domElement:doc.createElement('canvas'),setAnimationLoop(){},render(){}};
 const controls = {target:new THREE.Vector3(),update(){camera.lookAt(this.target);}};
 globalThis.ResizeObserver = class {observe(){} disconnect(){}};
 globalThis.planetaryTestSpace = {
  THREE:{...THREE,TextureLoader},disposeObject,
  createWorld:() => ({scene,camera,renderer,controls,dispose(){}})
 };
 await import('../js/solar-app.js?mounted-webgl-ui-test');
 assert.equal(doc.body.dataset.ready,'solar');
 const system=scene.getObjectByName('solar-system');
 assert.ok(system);
 assert.ok(system.getObjectByName('sun'));
 assert.equal(system.children.filter(object=>object.name.startsWith('orbit-')).length,8);
 window.dispatchEvent(new window.Event('pagehide'));
 assert.equal(scene.getObjectByName('solar-system'),undefined);
});
