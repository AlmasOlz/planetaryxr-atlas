import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {launchChromium} from '../tests/cdp-client.mjs';

const base = new URL(process.env.PLANETARYXR_URL || 'http://127.0.0.1:3000');
const output = path.resolve('tmp/qa-sky');
await mkdir(output,{recursive:true});
const checks = [], errors = [], resources = [];
function check(condition, label) {
 checks.push({label, passed:!!condition});
 assert.ok(condition,label);
}

async function browserTest(args, run) {
 const profile = await mkdtemp(path.join(output,'chromium-'));
 const browser = await launchChromium({profile,args});
 try {
  const target = await browser.send('Target.createTarget',{url:'about:blank'});
  const {sessionId} = await browser.send('Target.attachToTarget',{targetId:target.targetId,flatten:true});
  const send = (method,params) => browser.send(method,params,sessionId);
  browser.on(({method,params,sessionId:session}) => {
   if (session !== sessionId) return;
   if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
   if (method === 'Network.responseReceived' && /^https?:/.test(params.response.url)) {
    resources.push({url:params.response.url,status:params.response.status});
   }
   if (method === 'Network.loadingFailed' && !params.canceled) errors.push(params.errorText);
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  const evaluate = async expression => {
   const result = await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
   if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
   return result.result.value;
  };
  const until = async (expression, timeout = 15000) => {
   for (const end = Date.now()+timeout; Date.now()<end; await delay(50)) {
    if (await evaluate(expression)) return;
   }
   throw Error('Browser condition timed out: '+expression);
  };
  const go = async (route, ready) => {
   await send('Page.navigate',{url:new URL(route,base).href});
   await until(ready ?? "document.body?.dataset.ready === 'sky' || document.body?.dataset.ready === 'error'");
  };
  const viewport = async (width,height,mobile) => {
   await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
   await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});
  };
  const screenshot = async file => {
   const {data} = await send('Page.captureScreenshot',{format:'png'});
   await writeFile(path.join(output,file),Buffer.from(data,'base64'));
  };
  await run({send,evaluate,until,go,viewport,screenshot});
  console.log(browser.version.product, args.join(' '));
 } finally {await browser.close();}
}

try {
 await browserTest([],async ({send,evaluate,until,go,viewport,screenshot}) => {
  await send('Emulation.setTimezoneOverride',{timezoneId:'America/New_York'});
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
   window.skyLocationCalls = 0; window.skyPaints = 0;
   Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(_ok,error) {
    window.skyLocationCalls++; error({code:1});
   }}});
   const fill = CanvasRenderingContext2D.prototype.fillRect;
   CanvasRenderingContext2D.prototype.fillRect = function (...args) {
    if (this.canvas.id === 'sky-canvas') window.skyPaints++;
    return fill.apply(this,args);
   };
  `});
  const snap = 'planetarySky.snapshot()';
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const value = (selector,next,event = 'change') => evaluate(`(input => {input.value=${JSON.stringify(next)}; input.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}))})(document.querySelector(${JSON.stringify(selector)}))`);
  const submit = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).requestSubmit()`);
  const datetime = async (date,time) => {
   await value('#sky-date',date,'input');
   await value('#sky-time',time,'input');
   await submit('#sky-time-form');
  };
  const key = async (name,windowsVirtualKeyCode,code = name) => {
   await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:name,code,windowsVirtualKeyCode});
   await send('Input.dispatchKeyEvent',{type:'keyUp',key:name,code,windowsVirtualKeyCode});
  };
  await viewport(1440,1100,false);
  await go('index.html',"document.body?.dataset.page === 'home' && !!document.querySelector('#site-nav')");
  check(await evaluate(`!!document.querySelector('.mode-card[href="sky.html"]') && !!document.querySelector('#site-nav a[href="sky.html"]')`),'Home and primary navigation link to sky');
  check(!resources.some(({url}) => /sky-catalog|astronomy-2/.test(url)),'Home does not fetch sky or ephemeris modules');
  await go('sky.html?body=moon&qa=1');
  check(await evaluate(`document.body.dataset.ready === 'sky' && ${snap}.selected === 'moon' && ${snap}.objects.length === 69`),'Direct Moon link selects Moon and loads all 69 objects');
  check(await evaluate(`${snap}.zone === 'Asia/Almaty' && ${snap}.live && !${snap}.playing && skyLocationCalls === 0 && document.querySelector('#sky-place').textContent.includes('Астана')`),'Astana preset, live time, reduced motion and opt-in geolocation');
  await datetime('2026-11-17','11:00');
  const before = await evaluate(`[${snap}.objects[1].altitude,document.querySelector('#sky-altitude').textContent,skyPaints]`);
  await click('#sky-forward');
  await until(`skyPaints > ${before[2]}`);
  check(await evaluate(`${snap}.objects[1].altitude !== ${before[0]} && document.querySelector('#sky-altitude').textContent !== ${JSON.stringify(before[1])}`),'Time step updates the map and Moon readout');
  const oldPlace = await evaluate(`[${snap}.objects[1].azimuth,skyPaints]`);
  await value('#sky-city','qyzylorda');
  await until(`skyPaints > ${oldPlace[1]}`);
  check(await evaluate(`${snap}.zone === 'Asia/Qyzylorda' && ${snap}.objects[1].azimuth !== ${oldPlace[0]} && document.querySelector('#sky-place').textContent.includes('Қызылорда')`),'City change recomputes the map in its IANA zone');
  await click('#sky-locate');
  check(await evaluate("skyLocationCalls === 1 && /рұқсат берілмеді/.test(document.querySelector('#sky-location-status').textContent)"),'Denied geolocation reports the error');
  await evaluate("document.querySelector('#sky-manual').open = true");
  await value('#sky-lat','99');
  await submit('#sky-observer-form');
  check(await evaluate("document.querySelector('#sky-location-status').getAttribute('role') === 'alert'"),'Invalid coordinates give a Kazakh form error');
  await value('#sky-lat','43.2389'); await value('#sky-lon','76.8897'); await value('#sky-elevation','800');
  await submit('#sky-observer-form');
  check(await evaluate(`${snap}.observer.latitude === 43.2389 && ${snap}.zone === 'America/New_York' && document.querySelector('#sky-place').textContent.includes('Қолмен')`),'Manual location works after permission denial and uses the device zone');
  await evaluate("document.querySelector('#sky-manual').open = false");
  await datetime('2026-03-08','02:30');
  check(await evaluate("document.querySelector('#sky-time-status').getAttribute('role') === 'alert'"),'Nonexistent local time is rejected');
  await datetime('2026-11-01','01:30');
  check(await evaluate(`new Date(${snap}.timestamp).toISOString() === '2026-11-01T05:30:00.000Z' && document.querySelector('#sky-time-status').textContent.includes('Алғашқысы')`),'Repeated local time explicitly selects the first occurrence');
  const instant = await evaluate(`${snap}.timestamp`);
  await value('#sky-zone','UTC');
  check(await evaluate(`${snap}.timestamp === ${instant} && document.querySelector('#sky-chart-time').textContent.includes('UTC')`),'Changing display zone preserves the UTC instant');
  await datetime('2026-11-17','00:00');
  for (const [term,id] of [['Шолпан','venus'],['Венера','venus'],['Venus','venus'],['HIP 11767','hip-11767'],['JPL 301','moon']]) {
   await value('#sky-search',term,'input');
   await submit('#sky-search-form');
   check(await evaluate(`${snap}.selected === '${id}' && !!document.querySelector('[data-object="${id}"][aria-pressed="true"]')`),'Search and list select '+term);
  }
  await value('#sky-search','','input');
  await click('#sky-overview');
  const moonEvent = await evaluate(`${snap}.objects[1].aboveHorizon`);
  check(!moonEvent && await evaluate("!document.querySelector('#sky-next-rise').hidden && document.querySelector('#sky-center').disabled"),'Below-horizon Moon stays off the chart and reports next rise');
  await datetime('2026-11-17','11:00');
  await click('[data-object=moon]');
  check(await evaluate(`${snap}.objects[1].aboveHorizon && !document.querySelector('#sky-center').disabled && Math.hypot(${snap}.view.panX,${snap}.view.panY)>0`),'Selecting the above-horizon Moon centres the chart');
  await click('#sky-overview');
  await click('#sky-grid'); await click('#sky-lines'); await click('#sky-names'); await click('#sky-night');
  check(await evaluate(`Object.values(${snap}.layers).join() === 'false,false,false,true' && document.querySelector('.sky-chart').classList.contains('is-night')`),'All chart layers can change independently');
  await click('#sky-grid'); await click('#sky-lines'); await click('#sky-names'); await click('#sky-night');
  await evaluate("document.querySelector('#sky-locate').blur(); document.querySelector('#sky-canvas').focus();");
  await key('ArrowRight',39); await key('=',187,'Equal');
  check(await evaluate(`${snap}.view.panX<0 && ${snap}.view.scale>1 && document.activeElement.matches(':focus-visible')`),'Keyboard pans and zooms with a visible canvas focus');
  await key('Home',36);
  await key('Tab',9);
  check(await evaluate(`${snap}.view.scale === 1 && document.activeElement.id === 'sky-overview'`),'Home resets the chart and Tab exits canvas controls normally');
  await evaluate("document.querySelector('[data-object=moon]').focus();");
  await key('ArrowDown',40);
  check(await evaluate("document.activeElement.dataset.object === 'mercury' && document.querySelectorAll('#sky-object-list button[tabindex=\\'0\\']').length === 1"),'Object list arrows move the single Tab stop');
  await key('ArrowUp',38);
  await key('Enter',13);
  check(await evaluate(`${snap}.selected === 'moon' && document.activeElement.dataset.object === 'moon'`),'Object list supports keyboard selection');
  await click('#sky-overview');
  await evaluate("document.activeElement.blur(); document.querySelector('#sky-canvas').scrollIntoView({block:'center',behavior:'instant'});");
  const canvasCenter = "(()=>{const r=document.querySelector('#sky-canvas').getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()";
  const point = await evaluate(canvasCenter);
  await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',buttons:1,clickCount:1});
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:point.x+70,y:point.y+20,buttons:1});
  await until(`${snap}.view.panX > 0`,2500);
  await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x+70,y:point.y+20,button:'left',clickCount:1});
  check(await evaluate(`${snap}.view.panX > 0`),'Real mouse drag pans the canvas');
  await send('Input.dispatchMouseEvent',{type:'mouseWheel',...point,deltaX:0,deltaY:-100});
  check(await evaluate(`${snap}.view.scale>1`),'Wheel zooms the canvas');
  await click('#sky-overview');
  await evaluate('scrollTo(0,0)');
  await screenshot('sky-desktop.png');
  await evaluate("localStorage.setItem('planetaryxr.learning.v1','sample user result')");
  await click('#sky-activity-moon'); await click('#sky-activity-hour');
  check(await evaluate("document.querySelector('#sky-activity-result').textContent.includes('Азимут өзгерісі') && localStorage.getItem('planetaryxr.learning.v1') === 'sample user result'"),'Activities compare Moon directions without changing saved quiz results');
  await click('#sky-activity-jupiter');
  check(await evaluate(`${snap}.selected === 'jupiter' && document.querySelector('#sky-object-link').getAttribute('href') === 'explore.html?body=jupiter'`),'Jupiter activity selects the planet and links to its own model');
  await evaluate("document.querySelector('a[data-moon-handoff]').click()");
  await until("document.body?.dataset.ready === 'moon'");
  check(await evaluate("planetaryMoon.snapshot().observer.latitude === 43.2389 && planetaryMoon.snapshot().mode === 'simulation' && !location.search.includes('43.2389')"),'Moon receives the observing context outside the URL');
  const handoffTime = await evaluate('planetaryMoon.snapshot().timestamp');
  await evaluate("document.querySelector('#open-sky-moon').click()");
  await until("document.body?.dataset.ready === 'sky'");
  check(await evaluate(`document.querySelector('#sky-object-name').textContent === 'Ай' && document.querySelector('#sky-lat').value === '43.2389' && document.querySelector('#sky-chart-time').textContent.includes('UTC') && !location.search.includes('43.2389')`),'Moon link restores the position and display zone in the sky');
  const transferredTime = await evaluate("document.querySelector('#sky-time').value");
  check(transferredTime === new Date(handoffTime).toISOString().slice(11,16),'Moon handoff preserves the simulation instant');

  await viewport(390,844,true);
  await go('sky.html?qa=1');
  for (const [width,height] of [[320,700],[390,844],[768,900],[961,768],[1024,768]]) {
   await viewport(width,height,width<=768);
   check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width+' px has no page overflow');
  }
  await viewport(390,844,true);
  await datetime('2026-11-17','23:59'); await value('#sky-speed','300'); await click('#sky-play');
  await until(`document.querySelector('#sky-date').value === '2026-11-18' && ${snap}.playing`);
  check(await evaluate("document.querySelector('#sky-evening-time').textContent.includes('21:00') && document.querySelector('#sky-events-date').textContent.includes('2026-11-18')"),'Playback crosses midnight and refreshes evening and daily events');
  await click('#sky-play');
  await delay(300);
  const paints = await evaluate('skyPaints');
  await delay(400);
  check(await evaluate('skyPaints') === paints,'Paused map is not redrawn continuously');
  await click('#sky-evening-open');
  check(await evaluate(`${snap}.timestamp === ${snap}.evening && !${snap}.playing`),'Evening button opens the computed local 21:00');
  await click('#sky-now');
  check(await evaluate(`${snap}.live && !${snap}.playing && Math.abs(${snap}.timestamp-Date.now())<3000`),'Now restores the live clock');
  await datetime('2026-11-17','16:00');
  await evaluate("document.querySelector('#sky-canvas').scrollIntoView({block:'center'});");
  const touchCenter = await evaluate(canvasCenter);
  const touch = (type,points) => send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([id,dx,dy]) => ({id,x:touchCenter.x+dx,y:touchCenter.y+dy}))});
  await touch('touchStart',[[1,0,0]]); await touch('touchMove',[[1,50,15]]); await touch('touchEnd',[]);
  check(await evaluate(`${snap}.view.panX>0`),'One-finger touch drag pans the sky');
  await touch('touchStart',[[1,-26,0],[2,26,0]]);
  await touch('touchMove',[[1,-65,0],[2,65,0]]); await touch('touchEnd',[]);
  check(await evaluate(`${snap}.view.scale>1`),'Two-finger touch pinch zooms');
  await click('#sky-overview'); await click('#sky-zoom-in');
  check(await evaluate(`${snap}.view.scale>1`),'Mobile zoom buttons also work');
  await click('#sky-overview');
  await evaluate("document.querySelector('.sky-chart').scrollIntoView({block:'start',behavior:'instant'})");
  await screenshot('sky-mobile.png');

  await viewport(1440,1000,false);
  await go('solar.html?body=jupiter',"document.body?.dataset.ready === 'solar' || document.body?.dataset.ready === 'solar-fallback' || document.body?.dataset.ready === 'error'");
  check(await evaluate("document.body.dataset.ready === 'solar' && planetaryXR.snapshot().selected === 'jupiter' && planetaryXR.snapshot().planets.length === 8 && planetaryXR.snapshot().paused"),'WebGL Solar System, deep link and reduced-motion setting load');
  await go('explore.html?body=jupiter',"['jupiter','error'].includes(document.body?.dataset.ready)");
  check(await evaluate("document.body.dataset.ready === 'jupiter' && document.querySelector('#info-intro').textContent.includes('5-планета')"),'Individual WebGL model shows Jupiter’s order');
  for (const [route,page,ready] of [
   ['compare.html?left=uranus&right=neptune','compare',"document.body.dataset.comparison === 'uranus:neptune'"],
   ['ar.html?body=earth','ar',"window.planetaryXR && !planetaryXR.snapshot().active && document.querySelector('#ar-info h2').textContent.includes('Жер')"],
   ['vr.html','vr',"document.body.dataset.ready === 'vr' && window.planetaryXR?.snapshot().ready === 9"],
   ['guide.html#sky-method','guide',"!!document.querySelector('#sky-method') && !!document.querySelector('#source-list a')"]
  ]) {
   await go(route,`document.body?.dataset.page === '${page}' && (${ready})`);
   check(await evaluate(ready),page+' entry point loads');
  }
 });
 await browserTest(['--disable-webgl'],async ({evaluate,go,viewport,screenshot}) => {
  await viewport(390,844,true);
  await go('solar.html?body=jupiter',"['solar-fallback','solar','error'].includes(document.body?.dataset.ready)");
  check(await evaluate("!document.createElement('canvas').getContext('webgl2') && document.body.dataset.ready === 'solar-fallback' && !document.querySelector('#solar-fallback').hidden"),'WebGL is disabled and the 2D diagram appears');
  check(await evaluate("Array.from(document.querySelectorAll('#solar-fallback button')).map(x=>x.dataset.solarBody).join() === 'mercury,venus,earth,mars,jupiter,saturn,uranus,neptune'"),'Fallback diagram preserves the eight-planet order');
  await evaluate("document.querySelector('#solar-fallback [data-solar-body=saturn]').click()");
  check(await evaluate("document.querySelector('#solar-info h2').textContent.includes('6-планета') && document.querySelector('#solar-open-individual').getAttribute('href').includes('body=saturn')"),'2D diagram opens facts and the correct individual link');
  await evaluate("document.querySelector('#solar-planet-list [data-solar-body=earth]').click()");
  check(await evaluate("document.querySelector('#solar-info h2').textContent.includes('3-планета') && document.documentElement.scrollWidth <= innerWidth+1"),'Accessible planet list and responsive layout work with WebGL disabled');
  await screenshot('solar-fallback-mobile.png');
  await go('sky.html?qa=1');
  check(await evaluate("document.body.dataset.ready === 'sky' && !!document.querySelector('#sky-canvas').getContext('2d')"),'Sky map loads with WebGL disabled');
 });
 check(!errors.length,'No uncaught browser or network exceptions');
 check(resources.length>0 && resources.every(({status}) => status<400),'No broken asset or route requests');
 check(resources.every(({url}) => new URL(url).origin === base.origin),'App resources are served locally');
 console.log(`${checks.length} browser checks passed (${resources.length} HTTP responses).`);
} catch (error) {
 errors.push(error.message);
 console.error(error);
 process.exitCode = 1;
} finally {
 await writeFile(path.join(output,'results.json'),JSON.stringify({checks,errors,resources},null,2));
}
