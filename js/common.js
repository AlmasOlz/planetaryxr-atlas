import {PLANETS,factsRows,SOURCES} from './data.js';
import {store} from './store.js';
export const $=(s,root=document)=>root.querySelector(s);
export function shell(){
 const page=document.body.dataset.page;
 const links=[['solar','solar.html','Күн жүйесі'],['explore','explore.html','Зерттеу'],['moon','moon.html','Ай қайда?'],['ar','ar.html','AR'],['vr','vr.html','VR'],['compare','compare.html','Салыстыру'],['learn','learn.html','Оқу'],['markers','markers.html','Маркерлер'],['guide','guide.html','Нұсқаулық']];
 const header=$('#site-header');if(header){
  header.innerHTML=`<a class="brand" href="index.html" aria-label="PlanetaryXR басты бет"><span class="brand-name">Planetary<span>XR</span></span><span class="brand-description">Интерактивті аспан зертханасы</span></a><button class="menu-toggle" id="menu-toggle" aria-controls="site-nav" aria-expanded="false">Мәзір <span aria-hidden="true">＋</span></button><nav id="site-nav" aria-label="Негізгі навигация">${links.map(([id,url,name],i)=>`<a class="${['markers','guide'].includes(id)?'nav-utility':''}" href="${url}" ${page===id?'aria-current="page"':''}>${name}</a>`).join('')}<a class="mobile-home" href="index.html">Басты бет</a></nav>`;
  const toggle=$('#menu-toggle'),nav=$('#site-nav');
  const close=()=>{header.classList.remove('menu-open');toggle.setAttribute('aria-expanded','false');toggle.querySelector('span').textContent='＋';};
  toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';header.classList.toggle('menu-open',open);toggle.setAttribute('aria-expanded',String(open));toggle.querySelector('span').textContent=open?'−':'＋';});
  header.addEventListener('keydown',event=>{if(event.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){close();toggle.focus();}});
  nav.addEventListener('click',event=>{if(event.target.closest('a'))close();});
  window.addEventListener('resize',()=>{if(window.innerWidth>960)close();});
 }
 const footer=$('#site-footer');if(footer)footer.innerHTML='<a href="index.html">PlanetaryXR · Интерактивті аспан зертханасы</a><span>8 планета, Плутон және Ай бағыты</span><a href="guide.html#sources">Дереккөздер және авторлар ↗</a>';
 const update=()=>{document.querySelectorAll('[data-task-count]').forEach(el=>el.textContent=Object.keys(store.state.tasks).length);document.querySelectorAll('[data-progress]').forEach(el=>el.style.width=`${Object.keys(store.state.tasks).length/5*100}%`);if(!store.persistent){const warn=$('#storage-warning');if(warn){warn.hidden=false;warn.textContent='Браузер оқу барысын сақтай алмады. Бетті жаңартқанда нәтиже жоғалуы мүмкін.';}}};
 update();window.addEventListener('learningchange',update);
}
export function options(selected='earth'){return PLANETS.map(p=>`<option value="${p.id}" ${selected===p.id?'selected':''}>${p.name}${p.id==='pluto'?' · ергежейлі планета':''}</option>`).join('');}
export function infoHTML(p){return `<span class="eyebrow">${p.type}</span><h2>${p.name}</h2><dl class="facts">${factsRows(p).map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl><p class="fact-note">${p.fact}</p><a class="source-link" href="${p.source}" target="_blank" rel="noopener">Дереккөз: NASA NSSDCA ↗</a>`;}
export function showInfo(p,el=$('#planet-info')){if(el)el.innerHTML=infoHTML(p);}
export function status(el,text,error=false){if(!el)return;el.textContent=text;el.classList.toggle('error',error);el.setAttribute('role',error?'alert':'status');}
export function sourceLinks(){return SOURCES.map(s=>`<li><a href="${s.url}" target="_blank" rel="noopener">${s.label} ↗</a></li>`).join('');}
shell();
// A disposed WebGL/camera scene must be rebuilt if the browser restores a cached page.
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
