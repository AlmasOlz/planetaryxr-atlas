import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {angleDelta, dailyEvents, dayMilliseconds, horizonEvent, horizontalPosition} from '../js/observer-astronomy.js';
import {moonPosition} from '../js/moon-astronomy.js';
import {dayInterval, parseZoned, zonedParts} from '../js/moon-time.js';
import {cities} from '../js/observation-session.js';
import {constellations, findObjects, skyObjects} from '../js/sky-objects.js';
import {skyPoint} from '../js/sky-renderer.js';
import {createSkyClock, localEvening} from '../js/sky-time.js';

test('airless topocentric coordinates agree with all 45 offline JPL Horizons samples', async () => {
 const {observer, samples, tolerance, maxDifference} = JSON.parse(await readFile(new URL('fixtures/sky-horizons.json', import.meta.url)));
 assert.equal(samples.length,45);
 assert.equal(new Set(samples.map(({target}) => target)).size,9);
 for (const sample of samples) {
  const actual = horizontalPosition(sample.target,sample.timestamp,observer);
  const azimuth = angleDelta(actual.azimuth,sample.azimuth), altitude = actual.altitude-sample.altitude;
  const label = sample.target + ' ' + sample.timestamp;
  assert.ok(Math.abs(sample.altitude) <= 80,label);
  assert.ok(Math.abs(azimuth) <= tolerance.azimuth,label);
  assert.ok(Math.abs(altitude) <= tolerance.altitude,label);
  assert.ok(Math.abs(sample.difference.azimuth) <= maxDifference.azimuth,label);
  assert.ok(Math.abs(sample.difference.altitude) <= maxDifference.altitude,label);
 }
});

test('chart wraps north across 0°/360° and places the four horizon directions correctly', () => {
 assert.ok(Math.abs(angleDelta(.05,359.95)-.1)<1e-10);
 assert.ok(Math.abs(angleDelta(359.95,.05)+.1)<1e-10);
 for (const [azimuth,x,y] of [[0,0,-1],[90,1,0],[180,0,1],[270,-1,0],[360,0,-1]]) {
  const p = skyPoint(azimuth,0);
  assert.ok(Math.abs(p.x-x)<1e-10 && Math.abs(p.y-y)<1e-10);
 }
 assert.equal(Math.hypot(...Object.values(skyPoint(42,90))),0);
 assert.ok(Math.hypot(...Object.values(skyPoint(42,-10)))>1);
});

test('aliases and catalogue IDs match their targets, and all constellation stars exist locally', () => {
 for (const [name,id] of [['Ай','moon'],['Луна','moon'],['Moon','moon'],['JPL 301','moon'],['Венера','venus'],
  ['Шолпан','venus'],['VENUS','venus'],['Жер',''],['HIP-11767','hip-11767'],['Polaris','hip-11767'],
  ['Темірқазық','hip-11767'],['Полярная звезда','hip-11767'],['HD 48915','hip-32349'],['Alp CMa','hip-32349']]) {
  assert.equal(findObjects(name)[0]?.id ?? '',id,name);
 }
 assert.equal(skyObjects.includes(findObjects('')[0]),true);
 const hips = new Set(skyObjects.map(object => object.hip));
 assert.equal(constellations.length,3);
 assert.ok(constellations.every(pattern => pattern.lines.flat().every(hip => hips.has(hip))));
});

test('UTC clock steps and plays through local midnight, and now resumes live time', () => {
 const zone = 'Asia/Almaty', start = parseZoned('2026-11-17','23:59',zone).timestamp;
 const clock = createSkyClock(zone,start,false);
 clock.toggle();
 clock.tick(2100,60);
 assert.equal(zonedParts(clock.state.timestamp,zone).date,'2026-11-18');
 assert.equal(clock.state.playing,true);
 assert.equal(zonedParts(localEvening(clock.state.timestamp,zone),zone).time,'21:00');
 assert.equal(zonedParts(localEvening(clock.state.timestamp,zone),zone).date,'2026-11-18');
 const after = clock.state.timestamp;
 clock.setZone('UTC');
 assert.equal(clock.state.timestamp,after);
 clock.step(-60);
 assert.equal(clock.state.timestamp,after-3600000);
 assert.equal(clock.state.playing,false);
 clock.now(start);
 clock.tick(0,60,start+42);
 assert.equal(clock.state.timestamp,start+42);
 assert.equal(clock.state.live,true);
});

test('historical IANA offsets, ambiguous and nonexistent times, and date boundaries', () => {
 const {zone} = cities.almaty;
 assert.equal(new Date(parseZoned('2024-02-28','12:00',zone).timestamp).toISOString(),'2024-02-28T06:00:00.000Z');
 assert.equal(new Date(parseZoned('2024-03-02','12:00',zone).timestamp).toISOString(),'2024-03-02T07:00:00.000Z');
 const clock = createSkyClock('America/New_York');
 assert.throws(() => clock.setLocal('2026-03-08','02:30'),/сағат ауысуына/);
 assert.equal(clock.setLocal('2026-11-01','01:30'),true);
 assert.equal(new Date(clock.state.timestamp).toISOString(),'2026-11-01T05:30:00.000Z');
 assert.throws(() => clock.setLocal('2026-02-30','12:00'),/жарамды/);
 assert.throws(() => clock.setLocal('1899-12-31','23:59'),/1900–2100/);
 assert.throws(() => clock.setLocal('2101-01-01','00:00'),/1900–2100/);
 const samoa = 'Pacific/Apia';
 assert.throws(() => parseZoned('2011-12-30','12:00',samoa),/сағат ауысуына/);
 assert.equal(zonedParts(dayInterval('2011-12-29',samoa).end,samoa).date,'2011-12-31');
 clock.setLocal('2100-12-31','23:59');
 assert.throws(() => clock.step(60),/1900–2100/);
 clock.toggle();
 clock.tick(250,300);
 assert.equal(clock.state.playing,false);
 assert.equal(zonedParts(clock.state.timestamp,clock.state.zone).date,'2100-12-31');
});

test('shared Moon solution changes with place/time and rise/set covers polar and stellar cases', () => {
 const {start,end} = dayInterval('2026-11-17','UTC');
 const position = moonPosition(start,cities.astana);
 assert.deepEqual(horizontalPosition('Moon',start,cities.astana),position);
 assert.notEqual(moonPosition(start,cities.almaty).altitude,position.altitude);
 assert.notEqual(moonPosition(start+3600000,cities.astana).azimuth,position.azimuth);
 const pole = {latitude:90,longitude:0,elevation:0};
 assert.deepEqual(dailyEvents('Sun',pole,start,end),{rise:null,set:null});
 const next = horizonEvent('Sun',pole,1,start,start+370*dayMilliseconds);
 assert.ok(next > end);
 const sirius = findObjects('Sirius')[0];
 const {rise,set} = dailyEvents(sirius.target,cities.almaty,start,end);
 assert.ok(rise >= start && rise < end && set >= start && set < end);
 assert.ok(Math.abs(horizontalPosition(sirius.target,rise,cities.almaty).altitude) < .05);
});
