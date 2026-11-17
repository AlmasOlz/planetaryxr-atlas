import {BY_ID,comparison,fmt} from './data.js';
import {$,options,status} from './common.js';
import {store} from './store.js';
const params=new URLSearchParams(location.search),left=BY_ID[params.get('left')]?params.get('left'):'earth',right=BY_ID[params.get('right')]?params.get('right'):(left==='mars'?'earth':'mars');
$('#compare-left').innerHTML=options(left);$('#compare-right').innerHTML=options(right);
function render(record=false){
 const a=$('#compare-left').value,b=$('#compare-right').value,result=comparison(a,b);
 if(!result){status($('#compare-status'),'Салыстыру үшін екі түрлі нысанды таңда.',true);$('#compare-table').innerHTML='';$('#compare-visual').innerHTML='';$('#compare-ratio').textContent='';return;}
 const {left,right,rows}=result,max=Math.max(left.diameterKm,right.diameterKm);
 $('#compare-table').innerHTML=`<table><caption>NASA NSSDCA деректері · экваторлық диаметр, жуықталған мәндер</caption><thead><tr><th scope="col">Сипаттама</th><th scope="col">${left.name}</th><th scope="col">${right.name}</th></tr></thead><tbody>${rows.map(([name,x,y])=>`<tr><th scope="row">${name}</th><td>${x}</td><td>${y}</td></tr>`).join('')}</tbody></table>`;
 $('#compare-visual').innerHTML=[left,right].map(p=>{const size=p.diameterKm/max*100;return `<div class="compare-item"><div class="compare-planet" style="width:${size}%;background-image:url('${p.texture}')" role="img" aria-label="${p.name}: ${fmt(p.diameterKm)} км"></div><span>${p.name}<br>${fmt(p.diameterKm)} км</span></div>`;}).join('');
 const larger=left.diameterKm>=right.diameterKm?left:right,smaller=larger===left?right:left;
 $('#compare-ratio').textContent=`${larger.name} диаметрі ${smaller.name} диаметрінен шамамен ${fmt(larger.diameterKm/smaller.diameterKm)} есе үлкен. Шарлардың өзара өлшем қатынасы диаметрге сәйкес; арақашықтық көрсетілмеген.`;
 if(record){store.dispatch({type:'compare',left:a,right:b});status($('#compare-status'),[a,b].includes('earth')&&[a,b].includes('mars')?'Жер мен Марс салыстырылды · тапсырма орындалды.':'Салыстыру дайын. Кестедегі өлшем бірліктеріне назар аудар.');}
 else status($('#compare-status'),'Нысандарды таңдап, «Салыстыру» батырмасын бас.');
 document.body.dataset.comparison=`${a}:${b}`;
}
$('#compare-form').addEventListener('submit',e=>{e.preventDefault();render(true);});
// A changed selector invalidates the old result until an explicit comparison.
for(const id of ['#compare-left','#compare-right'])$(id).addEventListener('change',()=>{status($('#compare-status'),'Таңдау өзгерді. Жаңарту үшін «Салыстыру» батырмасын бас.');$('#compare-table').innerHTML='';$('#compare-visual').innerHTML='';$('#compare-ratio').textContent='';});
render();
