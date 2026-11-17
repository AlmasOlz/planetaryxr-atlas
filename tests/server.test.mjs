import test from 'node:test';
import assert from 'node:assert/strict';
import {handler} from '../scripts/serve.mjs';
// Exercise the real handler without requiring loopback socket access in a sandbox.
async function request(url,method='GET'){
 const result={status:0,headers:{},body:null};
 await handler({url,method},{writeHead(status,headers){result.status=status;result.headers=headers;},end(body){result.body=body;}});return result;
}
test('static server serves pages, local libraries and correct MIME; blocks private paths',async()=>{
 for(const route of ['/','/explore.html','/ar.html','/vr.html','/compare.html','/learn.html','/guide.html','/markers.html','/vendor/camera_para.dat','/vendor/three.module.js','/assets/optimized/saturn-ring.webp']){const r=await request(route);assert.equal(r.status,200,route);assert.ok(r.body.length);}
 assert.match((await request('/js/data.js')).headers['Content-Type'],/javascript/);
 assert.equal((await request('/missing.png')).status,404);
 for(const route of ['/backups/README-original.md','/.cert/localhost-key.pem','/scripts/serve.mjs','/..%5C..%5CWindows/win.ini'])assert.equal((await request(route)).status,403,route);
 assert.equal((await request('/','POST')).status,405);
 assert.equal((await request('/','HEAD')).body,undefined);
});
