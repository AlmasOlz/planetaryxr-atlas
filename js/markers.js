import {AR_TARGETS,markerTitle} from './ar-targets.js';
import {$} from './common.js';
$('#marker-grid').innerHTML=AR_TARGETS.map(p=>`<article id="marker-${p.id}" class="marker-card ${p.id==='solar-system'?'system-marker-card':''}"><img src="${p.preview}" alt="${markerTitle(p.id)} AR маркері" width="640" height="640" loading="lazy"><h2>${markerTitle(p.id)}</h2><p>${p.id==='solar-system'?'Бір маркер — толық Күн жүйесі. Шартты масштаб.':p.type}</p><a href="${p.preview}" download="${p.id}-marker.png">Маркер суретін жүктеу (PNG)</a><a href="${p.marker}" download>Маркер үлгісін жүктеу (PAT)</a>${p.id==='solar-system'?'<a href="ar.html?body=solar-system">Толық жүйені AR режимінде ашу ↗</a>':''}</article>`).join('');
$('#print-markers').addEventListener('click',()=>window.print());
