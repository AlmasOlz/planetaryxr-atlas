import test from 'node:test';
import assert from 'node:assert/strict';
import {handler} from '../scripts/serve.mjs';
// Exercise the real handler without requiring loopback socket access in a sandbox.
async function request(url,method='GET'){
 const result={status:0,headers:{},body:null};
 await handler({url,method},{writeHead(status,headers){result.status=status;result.headers=headers;},end(body){result.body=body;}});return result;
}
test('static server serves pages, local libraries and correct MIME; blocks private paths',async()=>{
 for(const route of ['/','/solar.html','/css/solar.css','/js/solar-app.js','/js/solar-model.js','/assets/markers/solar-system.pat','/assets/marker-images/solar-system.png','/explore.html','/ar.html','/vr.html','/compare.html','/guide.html','/markers.html','/vendor/camera_para.dat','/vendor/three.module.js','/assets/optimized/saturn-ring.webp']){const r=await request(route);assert.equal(r.status,200,route);assert.ok(r.body.length);}
 assert.equal((await request('/assets/marker-images/solar-system.png')).headers['Content-Type'],'image/png');assert.match((await request('/assets/markers/solar-system.pat')).headers['Content-Type'],/text\/plain/);
 assert.match((await request('/js/data.js')).headers['Content-Type'],/javascript/);
 assert.equal((await request('/missing.png')).status,404);
 for(const route of ['/learn.html','/js/learn.js','/js/learning.js','/js/store.js'])assert.equal((await request(route)).status,404,route);
 for(const route of ['/backups/README-original.md','/.cert/localhost-key.pem','/scripts/serve.mjs','/..%5C..%5CWindows/win.ini'])assert.equal((await request(route)).status,403,route);
 assert.equal((await request('/','POST')).status,405);
 assert.equal((await request('/','HEAD')).body,undefined);
});
