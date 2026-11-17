import {PLANETS,TASKS,QUIZ} from './data.js';
import {MODES,scoreQuiz} from './learning.js';
import {$,status} from './common.js';
import {store} from './store.js';
const firstUnanswered=()=>{const i=QUIZ.findIndex(q=>store.state.answers[q.id]===undefined);return i<0?QUIZ.length:i;};
let index=firstUnanswered();
function renderTasks(){
 const state=store.state;
 $('#task-list').innerHTML=TASKS.map((t,i)=>{const done=state.tasks[t.id];return `<li class="task ${done?'done':''}" data-task="${t.id}"><span class="task-index" aria-label="${done?'Орындалды':'Орындалмаған'}">${done?'✓':String(i+1).padStart(2,'0')}</span><div><h3>${t.title}</h3><p>${t.description}</p>${done?`<span class="task-mode">Орындалды · ${MODES[done.mode]}</span>`:''}</div><a class="button small ghost" href="${t.link}">${done?'Қайта қарау':'Орындау'} →</a></li>`;}).join('');
}
function renderAttempts(){const attempts=store.state.attempts;$('#attempts').textContent=attempts.length?`Соңғы нәтижелер: ${attempts.slice(-3).reverse().map(a=>`${a.correct}/10 · ${new Date(a.at).toLocaleDateString('kk-KZ')}`).join(' | ')}`:'Нәтиже осы браузерде сақталады. Тестті қалағаныңша қайта тапсыруға болады.';}
function renderQuiz(){
 const state=store.state,score=scoreQuiz(state.answers),host=$('#quiz-content');
 if(index>=QUIZ.length){
  if(!score.complete){index=firstUnanswered();renderQuiz();return;}
  host.innerHTML=`<span class="eyebrow">Тест аяқталды</span><h3>Зерттеуіңнің нәтижесі</h3><div class="score">${score.correct} / ${score.total}</div><p><strong>${score.percent}%</strong> дұрыс жауап</p><p>${score.percent>=80?'Жақсы нәтиже! Планеталардың айырмашылығын түсіндің.':'Ақпарат панелі мен салыстыру бөліміне қайта оралып, біліміңді толықтыр.'}</p><div class="row"><button id="retry-quiz" class="primary">Қайта тапсыру</button><a class="button ghost" href="explore.html">Зерттеуге оралу</a></div><details><summary>Жауаптар мен түсіндірмелер</summary>${QUIZ.map((q,i)=>`<p><strong>${i+1}. ${q.question}</strong><br>${state.answers[q.id]===q.correct?'✓ Дұрыс':'✕ Қате'} · Дұрыс жауап: ${q.options[q.correct]}<br>${q.explanation}</p>`).join('')}</details>`;
  $('#retry-quiz').addEventListener('click',()=>{store.dispatch({type:'retry'});index=0;renderQuiz();});document.body.dataset.quiz='complete';renderAttempts();return;
 }
 const q=QUIZ[index],answer=state.answers[q.id],answered=answer!==undefined;
 host.innerHTML=`<span class="eyebrow">${index+1} / ${QUIZ.length} сұрақ</span><h3 style="margin-top:15px">${q.question}</h3><div role="group" aria-label="Жауап нұсқалары">${q.options.map((text,i)=>`<button class="quiz-option ${answered?(i===q.correct?'correct':i===answer?'wrong':''):''}" data-answer="${i}" ${answered?'disabled':''}><span aria-hidden="true">${String.fromCharCode(65+i)}.</span> ${text}${answered&&i===q.correct?' ✓':''}</button>`).join('')}</div>${answered?`<div class="quiz-explanation"><strong class="${answer===q.correct?'success':'error'}">${answer===q.correct?'Дұрыс жауап!':'Бұл жауап қате.'}</strong><br>${q.explanation}</div>`:''}<div class="quiz-footer"><span class="muted">${score.answered} / ${QUIZ.length} жауап сақталды</span><button id="next-question" class="primary" ${answered?'':'disabled'}>${index===QUIZ.length-1?'Нәтижені көру':'Келесі сұрақ'} →</button></div>`;
 host.querySelectorAll('[data-answer]').forEach(btn=>btn.addEventListener('click',()=>{store.dispatch({type:'answer',id:q.id,value:Number(btn.dataset.answer)});renderQuiz();}));
 $('#next-question').addEventListener('click',()=>{index++;renderQuiz();});document.body.dataset.quiz=String(index);renderAttempts();
}
$('#giants-options').innerHTML=PLANETS.filter(p=>['earth','jupiter','saturn','uranus','neptune'].includes(p.id)).map(p=>`<label><input type="checkbox" name="giant" value="${p.id}">${p.name}</label>`).join('');
$('#giants-form').addEventListener('submit',e=>{e.preventDefault();const ids=[...document.querySelectorAll('input[name=giant]:checked')].map(el=>el.value);const correct=ids.length===2&&ids.includes('jupiter')&&ids.includes('saturn');if(correct)store.dispatch({type:'giants',ids});status($('#giants-feedback'),correct?'Дұрыс! Юпитер мен Сатурн — газ алыптары.':'Қайта көр. Уран мен Нептун — мұз алыптары. Екі газ алыбын таңда.',!correct);});
$('#pluto-form').addEventListener('submit',e=>{e.preventDefault();const value=$('#pluto-category').value,correct=value==='dwarf';if(correct)store.dispatch({type:'category',body:'pluto',value});status($('#pluto-feedback'),correct?'Дұрыс! Плутон — ергежейлі планета.':'Плутон негізгі 8 планетаға кірмейді. Ақпаратын оқып, қайта таңда.',!correct);});
$('#reset-progress').addEventListener('click',()=>$('#reset-confirm').hidden=false);
$('#cancel-reset').addEventListener('click',()=>$('#reset-confirm').hidden=true);
$('#confirm-reset').addEventListener('click',()=>{store.reset();index=0;document.querySelectorAll('input[name=giant]').forEach(e=>e.checked=false);$('#pluto-category').value='';status($('#giants-feedback'),'');status($('#pluto-feedback'),'');$('#reset-confirm').hidden=true;renderQuiz();});
window.addEventListener('learningchange',()=>{renderTasks();renderAttempts();});
renderTasks();renderQuiz();
