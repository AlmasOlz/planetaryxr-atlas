import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PLANETS} from '../js/data.js';
test('optimized texture report is complete and substantially smaller than originals',async()=>{
 const report=JSON.parse(await readFile('assets/optimized/report.json','utf8'));assert.equal(report.length,11);const original=report.reduce((s,r)=>s+r.sourceBytes,0),optimized=report.reduce((s,r)=>s+r.optimizedBytes,0);assert.equal(original,46172960);assert.ok(optimized<original*.1);for(const p of PLANETS)assert.ok(report.some(r=>r.file===p.id+'.jpg'));for(const r of report)assert.ok(r.size[0]<=2048&&r.size[1]<=1024);
});
test('marker patterns retain all four orientations and generated previews are PNG files',async()=>{
 for(const p of PLANETS){const values=(await readFile(p.marker,'utf8')).trim().split(/\s+/).map(Number);assert.equal(values.length,3072,p.id);assert.ok(values.every(x=>Number.isInteger(x)&&x>=0&&x<=255),p.id);const png=await readFile(p.preview);assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png.readUInt32BE(16),640);assert.equal(png.readUInt32BE(20),640);}
});
