import './common.js';
const diagnostics={errors:[]};
window.planetaryDiagnostics=diagnostics;
if(new URLSearchParams(location.search).get('qa')==='1'){
 const original=console.error.bind(console);
 console.error=(...args)=>{diagnostics.errors.push(args.map(x=>x?.message||String(x)).join(' '));original(...args);};
}
window.addEventListener('error',event=>diagnostics.errors.push(event.message||`Ресурс жүктелмеді: ${event.target?.src||event.target?.href||'белгісіз'}`),true);
window.addEventListener('unhandledrejection',event=>diagnostics.errors.push(String(event.reason)));
const entries={home:'home',solar:'solar-app',moon:'moon-app',explore:'explore',ar:'ar-app',vr:'vr-app',compare:'compare',learn:'learn',guide:'guide',markers:'markers'};
const entry=entries[document.body.dataset.page];
if(entry)import(`./${entry}.js`).catch(error=>{
 console.error('PlanetaryXR:',error);
 document.querySelectorAll('[aria-busy="true"]').forEach(el=>el.setAttribute('aria-busy','false'));
 const placeholder=document.querySelector('#scene-placeholder');if(placeholder)placeholder.hidden=true;
 const loading=document.querySelector('#load-status');if(loading){loading.textContent='3D ресурстарын жүктеу мүмкін болмады. Бетті жаңартып, жоба файлдарын тексер.';loading.classList.add('error');loading.setAttribute('role','alert');}
 document.body.dataset.ready='error';
 const el=document.createElement('div');el.className='notice error';el.setAttribute('role','alert');
 el.textContent='Бұл бөлімді жүктеу мүмкін болмады. Сервер арқылы ашылғанын және жоба файлдарының толық екенін тексер. Бетті жаңартып көр.';
 document.querySelector('main').prepend(el);
});
