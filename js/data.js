// Common scientific data for every mode. NASA NSSDCA metric fact sheet.
export const SOURCES=Object.freeze([
 {label:'NASA NSSDCA — Planetary Fact Sheet (Metric)',url:'https://nssdc.gsfc.nasa.gov/planetary/factsheet/'},
 {label:'NASA — шамалар мен периодтардың анықтамалары',url:'https://nssdc.gsfc.nasa.gov/planetary/factsheet/planetfact_notes.html'},
 {label:'NASA — Плутонның санаты',url:'https://science.nasa.gov/dwarf-planets/pluto/facts/'},
 {label:'NASA — Күн жүйесіндегі планеталар',url:'https://science.nasa.gov/solar-system/planets/'}
]);
export const DATA_DATE='2026-11-16';
const rows=[
 ['mercury','Меркурий','Жер тектес планета',4879,57.9,1407.6,4222.6,88,0.034,'Күнге ең жақын планета. Оның бетінде көптеген кратер бар.','#bcb1a2'],
 ['venus','Шолпан','Жер тектес планета',12104,108.2,-5832.5,2802,224.7,177.4,'Қалың атмосферасы жылуды ұстап қалады. Өз осінен көптеген планетаға қарсы бағытта айналады.','#eac488'],
 ['earth','Жер','Жер тектес планета',12756,149.6,23.9,24,365.2,23.4,'Бетінде сұйық суы мол және тіршілік бар екені белгілі жалғыз планета.','#69b9ff'],
 ['mars','Марс','Жер тектес планета',6792,228,24.6,24.7,687,25.2,'Қызыл түсі бетіндегі темір оксидтеріне байланысты. Оның екі шағын серігі бар.','#ee9472'],
 ['jupiter','Юпитер','Газ алыбы',142984,778.5,9.9,9.9,4331,3.1,'Күн жүйесіндегі ең үлкен планета. Үлкен қызыл дақ — атмосферасындағы алып дауыл.','#e2bb93'],
 ['saturn','Сатурн','Газ алыбы',120536,1432,10.7,10.7,10747,26.7,'Айқын сақиналары мұз бен тас бөлшектерінен тұрады. Сақиналар тұтас қатты диск емес.','#f0d69b'],
 ['uranus','Уран','Мұз алыбы',51118,2867,-17.2,17.2,30589,97.8,'Айналу осінің үлкен көлбеулігіне байланысты бүйірімен айналғандай көрінеді.','#9ce0e2'],
 ['neptune','Нептун','Мұз алыбы',49528,4515,16.1,16.1,59800,28.3,'Күннен ең алыс негізгі планета. Атмосферасында өте күшті желдер соғады.','#648aff'],
 ['pluto','Плутон','Ергежейлі планета',2376,5906.4,-153.3,153.3,90560,119.5,'2006 жылдан бері ергежейлі планета санатында. Койпер белдеуінде орналасқан.','#cdbbaa']
];
export const PLANETS=Object.freeze(rows.map(([id,name,type,diameterKm,distanceMillionKm,rotationHours,dayHours,orbitalDays,tilt,fact,color])=>Object.freeze({id,name,type,diameterKm,distanceMillionKm,rotationHours,dayHours,orbitalDays,tilt,fact,color,texture:`assets/optimized/${id}.webp`,marker:`assets/markers/${id}.pat`,preview:`assets/marker-images/${id}.png`,source:SOURCES[0].url})));
export const BY_ID=Object.freeze(Object.assign(Object.create(null),Object.fromEntries(PLANETS.map(p=>[p.id,p]))));
export const RING_TEXTURE='assets/optimized/saturn-ring.webp';
export const NUMBER=new Intl.NumberFormat('kk-KZ',{maximumFractionDigits:2});
export const fmt=n=>NUMBER.format(n);
export const rotationText=p=>`${fmt(Math.abs(p.rotationHours))} сағ${p.rotationHours<0?' · кері бағыт':''}`;
export function factsRows(p){return [
 ['Нысан түрі',p.type],['Экваторлық диаметрі',`${fmt(p.diameterKm)} км`],
 ['Күннен орташа қашықтығы',`${fmt(p.distanceMillionKm)} млн км`],
 ['Өз осінен айналу периоды',rotationText(p)],['Күндік тәулік ұзақтығы',`${fmt(p.dayHours)} сағ`],
 ['Орбиталық период (жыл)',`${fmt(p.orbitalDays)} Жер тәулігі`]
];}
export function comparison(a,b){
 if(!BY_ID[a]||!BY_ID[b]||a===b)return null;
 const left=BY_ID[a],right=BY_ID[b];
 return {left,right,diameterRatio:left.diameterKm/right.diameterKm,rows:[
  ['Экваторлық диаметрі, км',fmt(left.diameterKm),fmt(right.diameterKm)],
  ['Күннен қашықтығы, млн км',fmt(left.distanceMillionKm),fmt(right.distanceMillionKm)],
  ['Күндік тәулік, сағ',fmt(left.dayHours),fmt(right.dayHours)],
  ['Өз осінен айналу, сағ',rotationText(left),rotationText(right)],
  ['Жыл, Жер тәулігі',fmt(left.orbitalDays),fmt(right.orbitalDays)],['Нысан түрі',left.type,right.type]
 ]};
}
