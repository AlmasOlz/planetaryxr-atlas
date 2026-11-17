// Explicit maintenance command only: npm test never calls a remote service.
import {writeFile,mkdir} from 'node:fs/promises';
import {moonDetails,angleDelta} from '../js/moon-astronomy.js';
const directory='tests/fixtures/moon-horizons';await mkdir(directory,{recursive:true});
const observers=[
 {id:'greenwich',latitude:51.4779,longitude:0,elevation:46},
 {id:'almaty',latitude:43.2389,longitude:76.8897,elevation:800},
 {id:'sydney',latitude:-33.8688,longitude:151.2093,elevation:58}
];
const cases=[];
for(const observer of observers){
 const params={format:'text',COMMAND:"'301'",OBJ_DATA:"'NO'",MAKE_EPHEM:"'YES'",EPHEM_TYPE:"'OBSERVER'",CENTER:"'coord@399'",COORD_TYPE:"'GEODETIC'",SITE_COORD:`'${observer.longitude},${observer.latitude},${observer.elevation/1000}'`,START_TIME:"'2026-11-17 00:00'",STOP_TIME:"'2026-11-18 00:00'",STEP_SIZE:"'6 h'",QUANTITIES:"'4,10'",APPARENT:"'AIRLESS'",TIME_TYPE:"'UT'",CSV_FORMAT:"'YES'",EXTRA_PREC:"'YES'",ANG_FORMAT:"'DEG'"};
 const url='https://ssd.jpl.nasa.gov/api/horizons.api?'+new URLSearchParams(params);
 const response=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error(`Horizons HTTP ${response.status}`);
 const raw=await response.text();if(!raw.includes('$$SOE'))throw Error(raw);
 await writeFile(`${directory}/${observer.id}.txt`,raw);
 const lines=raw.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n');
 for(const line of lines){
  const fields=line.split(',').map(s=>s.trim()),timestamp=Date.parse(fields[0]+' UTC');
  const azimuth=Number(fields[3]),altitude=Number(fields[4]),illuminated=Number(fields[5])/100;
  if(![timestamp,azimuth,altitude,illuminated].every(Number.isFinite))throw Error('Unexpected Horizons columns: '+line);
  const actual=moonDetails(timestamp,observer);
  cases.push({observer,timestamp:new Date(timestamp).toISOString(),expected:{azimuth,altitude,illuminated},actual:{azimuth:actual.azimuth,altitude:actual.altitude,illuminated:actual.illuminated},difference:{azimuth:angleDelta(actual.azimuth,azimuth),altitude:actual.altitude-altitude,illuminated:actual.illuminated-illuminated},url});
 }
}
await writeFile(`${directory}/reference.json`,JSON.stringify({retrievedAt:new Date().toISOString(),source:'NASA/JPL Horizons, Moon 301, geodetic Earth observer, UT, airless apparent AZ/EL (4), illuminated percent (10).',cases},null,2)+'\n');
console.log(JSON.stringify({samples:cases.length,maxAzimuthDegrees:Math.max(...cases.map(c=>Math.abs(c.difference.azimuth))),maxAltitudeDegrees:Math.max(...cases.map(c=>Math.abs(c.difference.altitude))),maxIlluminatedFraction:Math.max(...cases.map(c=>Math.abs(c.difference.illuminated)))},null,2));
