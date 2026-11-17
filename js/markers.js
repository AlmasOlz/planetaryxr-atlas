import {PLANETS} from './data.js';
import {$} from './common.js';
$('#marker-grid').innerHTML=PLANETS.map(p=>`<article class="marker-card"><img src="${p.preview}" alt="${p.name} AR маркері" width="640" height="640" loading="lazy"><h2>${p.name}</h2><p>${p.type}</p><a href="${p.preview}" download="${p.id}-marker.png">Маркерді жүктеу ↓</a></article>`).join('');
$('#print-markers').addEventListener('click',()=>window.print());
