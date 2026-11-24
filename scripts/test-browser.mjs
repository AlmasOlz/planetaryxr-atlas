// Headless software QA, isolated from any personal browser profile.
// Serves the real static handler through CDP request interception (no open port).
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {handler} from './serve.mjs';
import {launchChromium} from '../tests/cdp-client.mjs';
const output=path.resolve('tmp/qa-solar'),origin='http://localhost:3090';let browser,session;const resources=[],errors=[],checks=[];
await mkdir(output,{recursive:true});
function assert(ok,label){checks.push({label,passed:!!ok});if(!ok)throw Error(label);}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try{
 browser=await launchChromium({profile:path.join(output,'browser-profile')});
 const target=await browser.send('Target.createTarget',{url:'about:blank'});session=(await browser.send('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
 const send=(method,params={})=>browser.send(method,params,session);
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text+': '+r.exceptionDetails.exception?.description);return r.result.value;};
 browser.on(event=>{
  if(event.sessionId!==session)return;
  if(event.method==='Runtime.exceptionThrown')errors.push(event.params.exceptionDetails.exception?.description||event.params.exceptionDetails.text);
  if(event.method==='Fetch.requestPaused')void(async()=>{
   const {requestId,request}=event.params,url=new URL(request.url);
   if(url.origin!==origin){await send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});return;}
   let status=200,headers={},bytes;
   await handler({url:url.pathname+url.search,method:request.method},{writeHead(code,value){status=code;headers=value;},end(body){bytes=Buffer.isBuffer(body)?body:Buffer.from(body||'');}});
   resources.push({url:request.url,status});
   await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:Object.entries(headers).map(([name,value])=>({name,value:String(value)})),body:bytes.toString('base64')});
  })().catch(e=>errors.push(e.message));
 });
 await send('Page.enable');await send('Runtime.enable');await send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
 async function until(expression,timeout=30000){const start=Date.now();while(Date.now()-start<timeout){if(await evaluate(expression))return;await delay(100);}throw Error('Browser condition timed out: '+expression);}
 async function mouse(type,x,y,extra={}){await send('Input.dispatchMouseEvent',{type,x,y,...extra});}
 async function touch(type,points){await send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([id,x,y])=>({id,x,y,radiusX:4,radiusY:4,force:.7}))});}
 for(const [width,height,mobile] of [[1440,900,false],[390,844,true]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});
  await send('Page.navigate',{url:origin+'/solar.html?qa=1'});await until("document.body?.dataset.ready==='solar'||document.body?.dataset.ready==='error'");assert(await evaluate("document.body.dataset.ready==='solar'"),`${width}: WebGL scene ready`);
  await evaluate("if(!window.planetaryXR.snapshot().paused)document.querySelector('#solar-play').click();document.querySelector('#solar-scene').scrollIntoView({block:'center'});");await delay(150);
  for(const id of ['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune']){
   const p=await evaluate(`window.planetaryXR.snapshot().projected.find(p=>p.id==='${id}')`);
   if(mobile){await touch('touchStart',[[1,p.x,p.y]]);await touch('touchEnd',[]);}else{await mouse('mousePressed',p.x,p.y,{button:'left',clickCount:1});await mouse('mouseReleased',p.x,p.y,{button:'left',clickCount:1});}
   await delay(50);assert(await evaluate(`window.planetaryXR.snapshot().selected==='${id}'`),`${width}: real ${mobile?'touch':'mouse'} selects ${id}`);
  }
  const rect=await evaluate("(()=>{const r=document.querySelector('#solar-scene canvas').getBoundingClientRect();return {x:r.left+r.width*.5,y:r.top+r.height*.7}})()"),before=await evaluate('window.planetaryXR.snapshot().camera');
  if(mobile){await touch('touchStart',[[1,rect.x,rect.y]]);await touch('touchMove',[[1,rect.x+65,rect.y+15]]);await touch('touchEnd',[]);}else{await mouse('mousePressed',rect.x,rect.y,{button:'left',buttons:1});await mouse('mouseMoved',rect.x+65,rect.y+15,{buttons:1});await mouse('mouseReleased',rect.x+65,rect.y+15,{button:'left'});}
  await delay(180);assert(JSON.stringify(await evaluate('window.planetaryXR.snapshot().camera'))!==JSON.stringify(before),`${width}: dragging rotates camera`);
  if(mobile){
   const distance=await evaluate('Math.hypot(...window.planetaryXR.snapshot().camera)');
   await touch('touchStart',[[1,rect.x-30,rect.y],[2,rect.x+30,rect.y]]);await touch('touchMove',[[1,rect.x-65,rect.y],[2,rect.x+65,rect.y]]);await touch('touchEnd',[]);await delay(120);
   assert(await evaluate('Math.hypot(...window.planetaryXR.snapshot().camera)')<distance,'390: two-finger pinch zooms');
  }
  assert(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),`${width}: no page overflow`);
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(path.join(output,`solar-${width}.png`),Buffer.from(shot.data,'base64'));
 }
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});await send('Emulation.setTouchEmulationEnabled',{enabled:false});
 await send('Page.navigate',{url:origin+'/tests/browser.html'});await until("document.readyState==='complete'&&!!document.querySelector('#run')");await evaluate("document.querySelector('#run').click()");
 await until("document.querySelector('#run').disabled||document.querySelector('#results').textContent.length>0");
 await until("!document.querySelector('#run').disabled&&document.querySelector('#results').textContent.includes('Нәтиже:')",300000);
 const results=await evaluate("document.querySelector('#results').textContent"),match=results.match(/Нәтиже:\s*(\d+) тексеру өтті,\s*(\d+) бөлім сәтсіз/);
 await writeFile(path.join(output,'browser-results.txt'),results);
 await send('Page.navigate',{url:origin+'/tests/moon-browser.html'});await until("document.readyState==='complete'&&!!document.querySelector('#run')");await evaluate("document.querySelector('#run').click()");
 await until("document.querySelector('#run').disabled||document.querySelector('#results').textContent.length>0");
 await until("!document.querySelector('#run').disabled&&document.querySelector('#results').textContent.includes('Нәтиже:')",300000);
 const moonResults=await evaluate("document.querySelector('#results').textContent"),moonMatch=moonResults.match(/Нәтиже:\s*(\d+) тексеру өтті,\s*(\d+) бөлім сәтсіз/);
 await writeFile(path.join(output,'moon-browser-results.txt'),moonResults);
 assert(match&&Number(match[2])===0,'Browser regression harness');assert(moonMatch&&Number(moonMatch[2])===0,'Moon browser harness');assert(errors.length===0,'No unhandled browser exceptions');
 console.log(`${checks.length} script checks passed. Browser harness: ${match[1]} checks. Moon: ${moonMatch[1]} checks.`);
}catch(error){errors.push(error.message);console.error('Browser QA blocked or failed: '+error.message);process.exitCode=1;}
finally{await writeFile(path.join(output,'browser-run.json'),JSON.stringify({checks,errors,resources},null,2));await browser?.close();}
