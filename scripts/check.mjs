import {readFile,readdir,stat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {PLANETS,RING_TEXTURE} from '../js/data.js';
let failures=0,checks=0;
function check(ok,label){checks++;if(!ok){failures++;console.error('FAIL: '+label);}}
for(const directory of ['js','scripts','tests'])for(const name of (await readdir(directory)).filter(n=>/\.(mjs|js)$/.test(n))){const r=spawnSync(process.execPath,['--check',directory+'/'+name],{encoding:'utf8'});check(r.status===0,'JavaScript syntax '+directory+'/'+name);}
const pages=(await readdir('.')).filter(n=>n.endsWith('.html'));
for(const file of pages){
 const text=await readFile(file,'utf8'),html=text.replace(/<!--[\s\S]*?-->/g,''),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
 check(new Set(ids).size===ids.length,'Unique HTML ids '+file);check(/<html lang="kk">/.test(html),'Kazakh language '+file);
 for(const [,link]of html.matchAll(/(?:src|href)="([^"#]+)"/g)){
  if(/^(?:https?:|data:|#)/.test(link))continue;
  const target=link.split(/[?#]/)[0];try{check((await stat(target)).isFile(),`${file}: ${target}`);}catch{check(false,`${file}: missing ${target}`);}
 }
 check(!/analytics\.js|unpkg.com|rawgit.com|fonts.googleapis/.test(html),'No external runtime dependencies '+file);
 if(file==='ar.html')check(!html.includes('three.module.js'),'AR uses A-Frame THREE only');
}
for(const p of PLANETS)for(const asset of [p.texture,p.marker,p.preview])try{check((await stat(asset)).size>0,asset);}catch{check(false,asset);}
try{check((await stat(RING_TEXTURE)).size>0,'Saturn ring texture');}catch{check(false,'Saturn ring texture');}
const vendor=JSON.parse(await readFile('vendor/versions.json','utf8'));
for(const file of vendor.files){const bytes=await readFile('vendor/'+file.file);check(createHash('sha256').update(bytes).digest('hex')===file.sha256,'Vendor integrity '+file.file);}
const testVendor=JSON.parse(await readFile('tests/vendor/versions.json','utf8'));
for(const file of testVendor.files){const bytes=await readFile('tests/vendor/'+file.file);check(createHash('sha256').update(bytes).digest('hex')===file.sha256,'Test-only vendor integrity '+file.file);}
const license=await readFile('LICENSE.md');check(createHash('sha256').update(license).digest('hex')===vendor.originalLicenseSha256,'Original license preserved');
for(const name of ['aframe-1.6.0.min.js','ar-3.4.7.js'])try{new Script(await readFile('vendor/'+name,'utf8'));check(true,'Classic browser script syntax '+name);}catch{check(false,'Classic browser script syntax '+name);}
const baseline=(await readdir('backups')).find(n=>n.startsWith('hashes-')&&n.endsWith('.json'));
if(baseline)for(const item of JSON.parse(await readFile('backups/'+baseline,'utf8'))){
 const at=item.Path.toLowerCase().indexOf('\\assets\\');if(at<0)continue;
 const relative=item.Path.slice(at+1).replaceAll('\\','/');const bytes=await readFile(relative);check(createHash('sha256').update(bytes).digest('hex').toUpperCase()===item.Hash,'Original asset preserved '+relative);
}
console.log(`${checks-failures}/${checks} checks passed`);process.exitCode=failures?1:0;
