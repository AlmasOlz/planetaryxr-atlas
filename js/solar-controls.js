import {BY_ID,fmt} from './data.js';
import {SOLAR_PLANETS,ORBIT_COLORS,orderFromSun,orderLabel} from './solar-data.js';
import {$,showInfo,status} from './common.js';
import {store} from './store.js';

// DOM controls are independent of WebGL, so the same actual handlers can be tested.
export function createSolarControls({onReset=()=>{},onZoom=()=>{},reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false}={}){
 let model=null,ready=false,paused=reducedMotion;const abort=new AbortController(),signal=abort.signal,list=$('#solar-planet-list');
 list.innerHTML='<span class="solar-sun-label">☀ Күн →</span>'+SOLAR_PLANETS.map((p,index)=>`<button data-solar-body="${p.id}" aria-pressed="false" style="--orbit-color:${ORBIT_COLORS[index]}" disabled><span class="solar-list-number">${orderFromSun(p.id)}</span><span>${p.name}</span></button>`).join('');
 function sync(){
  $('#solar-play').textContent=paused?'Қозғалысты жалғастыру':'Қозғалысты тоқтату';$('#solar-play').setAttribute('aria-pressed',String(paused));
  for(const el of document.querySelectorAll('[data-solar-body], [data-solar-mode], #solar-play, #solar-reset, #solar-speed, #solar-trails, #solar-zoom-out, #solar-zoom-in'))el.disabled=!ready;
  $('#solar-trails').disabled=!ready||model.snapshot().mode==='order';
 }
 function select(id,{interacted=true}={}){
  if(!ready||!model?.select(id))return false;const p=BY_ID[id];
  $('#solar-selection').textContent=orderLabel(id);showInfo(p,$('#solar-info'));$('#solar-info h2').textContent=orderLabel(id);
  const suffix=new URLSearchParams(location.search).get('qa')==='1'?'&qa=1':'';
  $('#solar-open-individual').href=`explore.html?body=${id}${suffix}`;$('#solar-open-ar').href=`ar.html?body=${id}${suffix}`;
  list.querySelectorAll('[data-solar-body]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.solarBody===id)));
  if(interacted){
   store.dispatch({type:'inspect',body:id,mode:'3d',modelReady:true,infoOpened:true,ringViewed:false});
   status($('#solar-accessibility-status'),`${orderLabel(id)}. Ақпарат ашылды${model.snapshot().mode==='orbits'?'; орбитасы белгіленді.':'.'}`);
  }
  return true;
 }
 function mode(value){
  if(!ready)return;model.setMode(value);
  document.querySelectorAll('[data-solar-mode]').forEach(b=>{const active=b.dataset.solarMode===value;b.setAttribute('aria-pressed',String(active));b.classList.toggle('primary',active);});
  $('#solar-mode-description').textContent=value==='order'?'Оқу сызбасы: Күннен басталатын қатар. Өлшемдер мен қашықтықтар жеңілдетілген.':'Күн орнында қалады. Сегіз планета түрлі түсті эллипстік орбиталармен қозғалады.';
  $('#solar-trails').closest('label').classList.toggle('muted',value==='order');document.body.dataset.solarMode=value;sync();onReset();
 }
 list.addEventListener('click',event=>{const button=event.target.closest('[data-solar-body]');if(button)select(button.dataset.solarBody);},{signal});
 list.addEventListener('keydown',event=>{
  const button=event.target.closest('[data-solar-body]');if(!ready||!button||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();const buttons=[...list.querySelectorAll('button')],at=buttons.indexOf(button),next=event.key==='Home'?0:event.key==='End'?7:(at+(event.key==='ArrowRight'?1:7))%8;
  buttons[next].focus();select(buttons[next].dataset.solarBody);
 },{signal});
 document.querySelectorAll('[data-solar-mode]').forEach(b=>b.addEventListener('click',()=>mode(b.dataset.solarMode),{signal}));
 $('#solar-play').addEventListener('click',()=>{if(!ready)return;paused=!paused;model.setPaused(paused);sync();},{signal});
 $('#solar-speed').addEventListener('input',event=>{if(!ready)return;model.setSpeed(Number(event.target.value));$('#solar-speed-value').textContent=`${fmt(Number(event.target.value))}×`;},{signal});
 $('#solar-trails').addEventListener('change',event=>{if(ready)model.setTrails(event.target.checked);},{signal});
 $('#solar-reset').addEventListener('click',()=>{if(ready)onReset();},{signal});
 $('#solar-zoom-in').addEventListener('click',()=>{if(ready)onZoom(.8);},{signal});$('#solar-zoom-out').addEventListener('click',()=>{if(ready)onZoom(1.25);},{signal});
 sync();
 return {select,mode,connect(value,{body='earth'}={}){model=value;ready=true;model.setPaused(paused);select(SOLAR_PLANETS.some(p=>p.id===body)?body:'earth',{interacted:false});mode('orbits');},dispose(){ready=false;abort.abort();sync();}};
}
