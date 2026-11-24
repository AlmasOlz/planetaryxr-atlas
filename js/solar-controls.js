import {BY_ID,fmt} from './data.js';
import {SOLAR_PLANETS,ORBIT_COLORS,orderFromSun,orderLabel} from './solar-data.js';
import {$,showInfo,status} from './common.js';

// DOM controls are independent of WebGL, so the same actual handlers can be tested.
export function createSolarControls({onReset=()=>{},onZoom=()=>{},reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false}={}){
 let model=null,ready=false,paused=reducedMotion;const abort=new AbortController(),signal=abort.signal,list=$('#solar-planet-list'),diagram=$('#solar-fallback');
 list.innerHTML='<span class="solar-sun-label">☀ Күн →</span>'+SOLAR_PLANETS.map((p,index)=>`<button data-solar-body="${p.id}" aria-pressed="false" style="--orbit-color:${ORBIT_COLORS[index]}" disabled><span class="solar-list-number">${orderFromSun(p.id)}</span><span>${p.name}</span></button>`).join('');
 function sync(){
  $('#solar-play').textContent=paused?'Қозғалысты жалғастыру':'Қозғалысты тоқтату';$('#solar-play').setAttribute('aria-pressed',String(paused));
  for(const el of document.querySelectorAll('[data-solar-body], [data-solar-mode="order"]'))el.disabled=!ready;
  for(const el of document.querySelectorAll('[data-solar-mode="orbits"], #solar-play, #solar-reset, #solar-speed, #solar-zoom-out, #solar-zoom-in'))el.disabled=!ready||!model;
  $('#solar-trails').disabled=!ready||!model||model.snapshot().mode==='order';
 }
 function select(id,{interacted=true}={}){
  if(!ready||!SOLAR_PLANETS.some(p=>p.id===id)||(model&&!model.select(id)))return false;const p=BY_ID[id];
  $('#solar-selection').textContent=orderLabel(id);showInfo(p,$('#solar-info'));$('#solar-info h2').textContent=orderLabel(id);
  const suffix=new URLSearchParams(location.search).get('qa')==='1'?'&qa=1':'';
  $('#solar-open-individual').href=`explore.html?body=${id}${suffix}`;$('#solar-open-ar').href=`ar.html?body=${id}${suffix}`;
  document.querySelectorAll('[data-solar-body]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.solarBody===id)));
  if(interacted){

   status($('#solar-accessibility-status'),`${orderLabel(id)}. Ақпарат ашылды${model?.snapshot().mode==='orbits'?'; орбитасы белгіленді.':'.'}`);
  }
  return true;
 }
 function mode(value){
  if(!ready||(!model&&value!=='order'))return;model?.setMode(value);
  document.querySelectorAll('[data-solar-mode]').forEach(b=>{const active=b.dataset.solarMode===value;b.setAttribute('aria-pressed',String(active));b.classList.toggle('primary',active);});
  $('#solar-mode-description').textContent=value==='order'?'Көрнекі сызба. Жеңілдетілген оқу үлгісінде планеталар Күннен бастап ретімен орналасқан.':'Жеңілдетілген оқу моделі. Сегіз планета шартты эллипстік орбиталармен қозғалады.';
  $('#solar-trails').closest('label').classList.toggle('muted',value==='order');document.body.dataset.solarMode=value;sync();onReset();
 }
 for(const picker of [list,diagram])picker.addEventListener('click',event=>{const button=event.target.closest('[data-solar-body]');if(button)select(button.dataset.solarBody);},{signal});
 list.addEventListener('keydown',event=>{
  const button=event.target.closest('[data-solar-body]');if(!ready||!button||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();const buttons=[...list.querySelectorAll('button')],at=buttons.indexOf(button),next=event.key==='Home'?0:event.key==='End'?7:(at+(event.key==='ArrowRight'?1:7))%8;
  buttons[next].focus();select(buttons[next].dataset.solarBody);
 },{signal});
 document.querySelectorAll('[data-solar-mode]').forEach(b=>b.addEventListener('click',()=>mode(b.dataset.solarMode),{signal}));
 $('#solar-play').addEventListener('click',()=>{if(!model)return;paused=!paused;model.setPaused(paused);sync();},{signal});
 $('#solar-speed').addEventListener('input',event=>{if(!model)return;model.setSpeed(Number(event.target.value));$('#solar-speed-value').textContent=`${fmt(Number(event.target.value))}×`;},{signal});
 $('#solar-trails').addEventListener('change',event=>model?.setTrails(event.target.checked),{signal});
 $('#solar-reset').addEventListener('click',()=>{if(ready)onReset();},{signal});
 $('#solar-zoom-in').addEventListener('click',()=>{if(ready)onZoom(.8);},{signal});$('#solar-zoom-out').addEventListener('click',()=>{if(ready)onZoom(1.25);},{signal});
 sync();
 return {
  select,mode,
  connect(value,{body='earth'}={}){
   model=value;ready=true;model.setPaused(paused);
   if(!select(body,{interacted:false}))select('earth',{interacted:false});
   mode('orbits');
  },
  fallback(body){
   model=null;ready=true;
   diagram.innerHTML='<li class="solar-fallback-sun"><span aria-hidden="true"></span>Күн</li>'+SOLAR_PLANETS.map(p=>`<li><button data-solar-body="${p.id}" type="button" aria-pressed="false"><img src="${p.texture}" alt="" width="44" height="44"><span>${orderFromSun(p.id)}. ${p.name}</span></button></li>`).join('');
   diagram.hidden=false;
   if(!select(body,{interacted:false}))select('earth',{interacted:false});
   mode('order');
  },
  dispose(){ready=false;model=null;abort.abort();sync();}
 };
}
