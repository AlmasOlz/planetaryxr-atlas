import test from 'node:test';
import assert from 'node:assert/strict';
import {handler} from '../scripts/serve.mjs';
import {AR_TARGETS} from '../js/ar-targets.js';
// Exercise the real handler without requiring loopback socket access in a sandbox.
async function request(url,method='GET'){
 const result={status:0,headers:{},body:null};
 await handler({url,method},{writeHead(status,headers){result.status=status;result.headers=headers;},end(body){result.body=body;}});return result;
}
test('static server serves pages, local libraries and correct MIME; blocks private paths',async()=>{
 for(const route of ['/','/index.html','/solar.html','/moon.html','/css/solar.css','/js/solar-app.js','/js/solar-model.js','/explore.html','/ar.html','/vr.html','/compare.html','/guide.html','/markers.html','/tests/browser.html','/tests/moon-browser.html','/vendor/camera_para.dat','/vendor/three.module.js','/assets/optimized/saturn-ring.webp']){const r=await request(route);assert.equal(r.status,200,route);assert.ok(r.body.length);}
 for(const target of AR_TARGETS){
  const png=await request('/'+target.preview),pat=await request('/'+target.marker);
  assert.equal(png.status,200,target.id);assert.equal(png.headers['Content-Type'],'image/png');
  assert.equal(pat.status,200,target.id);assert.match(pat.headers['Content-Type'],/text\/plain/);
 }
 const pdf=await request('/markers-v0.1.5.pdf');assert.equal(pdf.status,200);assert.equal(pdf.headers['Content-Type'],'application/pdf');assert.match(pdf.body.toString('ascii',0,8),/^%PDF-/);
 assert.match((await request('/js/data.js')).headers['Content-Type'],/javascript/);
 for(const route of ['/sky.html?body=moon','/css/sky.css','/js/sky-app.js','/assets/sky-catalog.js'])assert.equal((await request(route)).status,200,route);
 assert.equal((await request('/missing.png')).status,404);
 for(const route of ['/learn.html','/js/learn.js','/js/learning.js','/js/store.js'])assert.equal((await request(route)).status,404,route);
 for(const route of ['/backups/README-original.md','/.cert/localhost-key.pem','/scripts/serve.mjs','/..%5C..%5CWindows/win.ini'])assert.equal((await request(route)).status,403,route);
 assert.equal((await request('/','POST')).status,405);
 assert.equal((await request('/','HEAD')).body,undefined);
});
