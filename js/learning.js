import {BY_ID,QUIZ,TASKS} from './data.js';
export const STORAGE_KEY='planetaryxr.learning.v1';
export const MODES=Object.freeze(Object.assign(Object.create(null),{'3d':'3D',ar:'AR',vr:'VR',compare:'Салыстыру',answer:'Жауап'}));
export function freshState(){return {version:1,tasks:{},answers:{},attempts:[],observations:[],lastBody:'earth'};}
export function scoreQuiz(answers={}){
 const answered=QUIZ.filter(q=>Number.isInteger(answers[q.id])&&answers[q.id]>=0&&answers[q.id]<4);
 const correct=answered.filter(q=>answers[q.id]===q.correct).length;
 return {correct,total:QUIZ.length,answered:answered.length,percent:Math.round(correct/QUIZ.length*100),complete:answered.length===QUIZ.length};
}
export function normalizeState(raw){
 const s=freshState();if(!raw||raw.version!==1)return s;
 for(const q of QUIZ)if(Number.isInteger(raw.answers?.[q.id])&&raw.answers[q.id]>=0&&raw.answers[q.id]<4)s.answers[q.id]=raw.answers[q.id];
 for(const task of TASKS){const t=raw.tasks?.[task.id];if(t&&MODES[t.mode]&&typeof t.at==='string')s.tasks[task.id]={mode:t.mode,at:t.at};}
 s.attempts=Array.isArray(raw.attempts)?raw.attempts.filter(x=>Number.isInteger(x?.correct)&&x.correct>=0&&x.correct<=10&&typeof x.at==='string').slice(-20):[];
 s.observations=Array.isArray(raw.observations)?raw.observations.filter(x=>BY_ID[x?.body]&&['3d','ar','vr'].includes(x.mode)&&typeof x.at==='string').slice(-50):[];
 s.lastBody=BY_ID[raw.lastBody]?raw.lastBody:'earth';return s;
}
export function applyEvent(state,event,at=new Date().toISOString()){
 const next=normalizeState(state),done=(id,mode)=>{if(!next.tasks[id])next.tasks[id]={mode,at};};
 if(event.type==='inspect'&&BY_ID[event.body]&&['3d','ar','vr'].includes(event.mode)&&event.modelReady===true&&(event.mode!=='ar'||event.markerVisible===true)){
  next.lastBody=event.body;next.observations.push({body:event.body,mode:event.mode,at});next.observations=next.observations.slice(-50);
  if(event.body==='earth'&&event.infoOpened===true)done('earth',event.mode);
  if(event.body==='saturn'&&event.ringViewed===true)done('saturn',event.mode);
 }
 if(event.type==='compare'&&BY_ID[event.left]&&BY_ID[event.right]&&event.left!==event.right&&[event.left,event.right].includes('earth')&&[event.left,event.right].includes('mars'))done('compare','compare');
 if(event.type==='giants'&&Array.isArray(event.ids)&&event.ids.length===2&&new Set(event.ids).size===2&&event.ids.includes('jupiter')&&event.ids.includes('saturn'))done('giants','answer');
 if(event.type==='category'&&event.body==='pluto'&&event.value==='dwarf')done('pluto','answer');
 if(event.type==='answer'){
  const q=QUIZ.find(x=>x.id===event.id);
  if(q&&next.answers[q.id]===undefined&&Number.isInteger(event.value)&&event.value>=0&&event.value<4){next.answers[q.id]=event.value;const score=scoreQuiz(next.answers);if(score.complete)next.attempts.push({correct:score.correct,at});next.attempts=next.attempts.slice(-20);}
 }
 if(event.type==='retry')next.answers={};return next;
}
export function createStore(storage,notify=()=>{},key=STORAGE_KEY){
 let state=freshState(),persistent=!!storage;
 try{const saved=storage?.getItem(key);if(saved)state=normalizeState(JSON.parse(saved));}catch{persistent=false;}
 const save=()=>{try{if(storage){storage.setItem(key,JSON.stringify(state));persistent=true;}else persistent=false;}catch{persistent=false;}notify(state,persistent);};
 return {get state(){return structuredClone(state);},get persistent(){return persistent;},dispatch(event){state=applyEvent(state,event);save();return this.state;},reset(){state=freshState();try{storage?.removeItem(key);}catch{persistent=false;}notify(state,persistent);return this.state;}};
}
