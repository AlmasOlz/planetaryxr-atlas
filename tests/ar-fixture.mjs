// Simulate A-Frame and media lifecycle for DOM tests. Marker events are supplied by the tests.
import {AR_TARGETS} from '../js/ar-targets.js';

export function stubARScene(document, window, THREE, {patternsReady = true} = {}) {
 const components = {};
 const metrics = {loadedData: 0, drawingBufferResizes: 0};
 const patternMarkers = {};
 const registerPatterns = () => AR_TARGETS.forEach((_, index) => { patternMarkers[index] = {}; });
 if (patternsReady) registerPatterns();
 const createElement = document.createElement.bind(document);
 document.createElement = tag => {
  const element = createElement(tag);
  if (tag === 'a-marker') {
   element.object3D = THREE.Group ? new THREE.Group() : {visible: false};
   const objects = new Map();
   element.setObject3D = (name, model) => {
    objects.get(name)?.removeFromParent();
    objects.set(name, model);
    element.object3D.add(model);
   };
   element.getObject3D = name => objects.get(name);
  }
  if (tag === 'canvas') {
   element.getContext = () => ({clearRect() {}, strokeText() {}, fillText() {}});
  }
  if (tag === 'a-scene') {
   const video = createElement('video');
   video.id = 'arjs-video';
   const source = {domElement: video, dispose() { video.remove(); }};
   video.pause = () => {};
   video.play = async () => video.onloadeddata?.();
   video.onloadeddata = () => {
    metrics.loadedData++;
    document.body.append(video);
    window.dispatchEvent(new window.CustomEvent('arjs-video-loaded', {detail: {component: video}}));
   };
   const canvas = createElement('canvas');
   element.renderer = {
    domElement: canvas,
    getPixelRatio: () => 1,
    setSize(width, height) {
     metrics.drawingBufferResizes++;
     canvas.width = Math.floor(width);
     canvas.height = Math.floor(height);
    },
    setAnimationLoop() {},
    dispose() {},
    forceContextLoss() {}
   };
   element.play = element.pause = element.render = () => {};
   // A-Frame creates its AR.js session as part of renderstart, before the app's microtask.
   queueMicrotask(() => {
    element.systems = {arjs: {_arSession: {arSource: source, arContext: {arController: {patternMarkers}}}}};
    element.dispatchEvent(new window.Event('renderstart'));
   });
  }
  return element;
 };
 Object.defineProperty(window, 'AFRAME', {configurable: true, value: {
  version: '1.6.0', THREE, components,
  registerComponent(name, definition) { components[name] = definition; }
 }});
 Object.defineProperty(window, 'THREE', {configurable: true, value: THREE});
 Object.defineProperty(window, 'ARjs', {configurable: true, value: {}});
 globalThis.ResizeObserver = class { observe() {} disconnect() {} };
 return {components, metrics, registerPatterns};
}
