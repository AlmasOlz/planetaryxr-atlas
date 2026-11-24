const pad=value=>String(value).padStart(2,'0');
const formatters=new Map();
export const deviceZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
export function zonedParts(timestamp,zone){
 if(!formatters.has(zone))formatters.set(zone,new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}));
 const parts=formatters.get(zone).formatToParts(new Date(timestamp));
 const p=Object.fromEntries(parts.filter(x=>x.type!=='literal').map(x=>[x.type,Number(x.value)]));
 return {date:`${p.year}-${pad(p.month)}-${pad(p.day)}`,time:`${pad(p.hour)}:${pad(p.minute)}`,second:p.second,year:p.year,month:p.month,day:p.day,hour:p.hour,minute:p.minute};
}
function fields(date,time,boundary=false){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))throw Error('Күн мен уақытты толық енгіз.');
 const [year,month,day]=date.split('-').map(Number),[hour,minute]=time.split(':').map(Number);
 const value=Date.UTC(year,month-1,day,hour,minute),d=new Date(value);
 if(year<(boundary?1899:1900)||year>(boundary?2101:2100)||d.getUTCFullYear()!==year||d.getUTCMonth()!==month-1||d.getUTCDate()!==day||hour>23||minute>59)throw Error('1900–2100 аралығындағы жарамды күн мен уақытты таңда.');
 return value;
}
export function parseZoned(date,time,zone,boundary=false){
 const naive=fields(date,time,boundary),offsets=new Set();
 // Use both sides of transitions: folds select the earlier occurrence, gaps reject.
 for(const shift of [-36,-12,0,12,36]){
  const t=naive+shift*3600000,p=zonedParts(t,zone);
  offsets.add(Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second)-t);
 }
 const matches=[...offsets].map(offset=>naive-offset).filter(t=>{const p=zonedParts(t,zone);return p.date===date&&p.time===time;}).sort((a,b)=>a-b);
 if(!matches.length)throw Error('Бұл жергілікті уақыт сағат ауысуына байланысты жоқ. Басқа уақытты таңда.');
 return {timestamp:matches[0],ambiguous:matches.length>1};
}
export function dayInterval(date,zone){
 const noon=fields(date,'12:00',true),calendarDate=days=>new Date(noon+days*86400000).toISOString().slice(0,10);
 const startOfDay=value=>{
  // Some zones advance at midnight. Their local day starts at 01:00, not at a nonexistent 00:00.
  for(let minute=0;minute<1440;minute++){
   try{return parseZoned(value,`${pad(Math.floor(minute/60))}:${pad(minute%60)}`,zone,true).timestamp;}catch(error){if(!error.message.includes('сағат ауысуына'))throw error;}
  }
  return null;
 };
 const start=startOfDay(date);
 if(start===null)throw Error('Бұл жергілікті күн белдеу ауысуына байланысты жоқ. Басқа күнді таңда.');
 const end=startOfDay(calendarDate(1))??startOfDay(calendarDate(2));
 return {start,end};
}
export function formatTime(timestamp,zone,withDate=true){
 return new Intl.DateTimeFormat('kk-KZ',{timeZone:zone,...(withDate?{year:'numeric',month:'2-digit',day:'2-digit'}:{}),hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(timestamp));
}
export function createTimeline(now=Date.now(),zone=deviceZone()){
 let timestamp=now,mode='now',playing=false,speed=60,interval=dayInterval(zonedParts(now,zone).date,zone);
 return {
  get state(){return {timestamp,mode,playing,speed,zone,interval:{...interval}};},
  select(value,reanchor=true){if(!Number.isFinite(value))throw Error('Уақыт жарамсыз.');timestamp=value;mode='simulation';playing=false;if(reanchor)interval=dayInterval(zonedParts(value,zone).date,zone);},
  slide(fraction){this.select(interval.start+Math.max(0,Math.min(1,fraction))*(interval.end-interval.start),false);},
  setZone(value){Intl.DateTimeFormat('kk-KZ',{timeZone:value});zone=value;interval=dayInterval(zonedParts(timestamp,zone).date,zone);},
  setSpeed(value){if(![60,300,1800].includes(value))throw Error('Жылдамдық жарамсыз.');speed=value;},
  play(){mode='simulation';playing=!playing;return playing;},
  now(value=Date.now()){timestamp=value;mode='now';playing=false;interval=dayInterval(zonedParts(value,zone).date,zone);},
  tick(elapsed,current=Date.now()){
   if(mode==='now'){
    timestamp=current;if(current<interval.start||current>=interval.end)interval=dayInterval(zonedParts(current,zone).date,zone);
   }else if(playing){timestamp=Math.min(interval.end,timestamp+Math.max(0,elapsed)*speed);if(timestamp>=interval.end)playing=false;}
  }
 };
}
