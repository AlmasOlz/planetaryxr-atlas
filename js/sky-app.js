import {$, status} from './common.js';
import {angleDelta, dailyEvents, dayMilliseconds, horizonEvent, horizontalPosition, validateObserver, wrap360} from './observer-astronomy.js';
import {moonDetails, moonPath} from './moon-astronomy.js';
import {createObserverLocator, geolocationAllowed, locationError} from './moon-location.js';
import {dayInterval, formatTime, zonedParts} from './moon-time.js';
import {cities, receiveObservation, shareObservation, siteZone} from './observation-session.js';
import {constellations, findObjects, skyObjects, solarObjects} from './sky-objects.js';
import {createSkyClock, localEvening} from './sky-time.js';
import {createSkyRenderer} from './sky-renderer.js';

const abort = new AbortController(), {signal} = abort;
const listen = (target, event, listener) => target.addEventListener(event, listener, {signal});
const query = new URLSearchParams(location.search);
const handoff = receiveObservation('sky');
const byId = new Map(skyObjects.map(object => [object.id, object]));
let city = handoff?.city ?? 'astana';
let observer = handoff?.observer ?? cities.astana;
let source = city ? 'city' : 'manual';
let useUtc = handoff?.zone === 'UTC';
const clock = createSkyClock(useUtc ? 'UTC' : siteZone(city), handoff?.timestamp, handoff?.live);
let selected = byId.get(query.get('body')) ?? byId.get('moon');
let objects = [], timeDraft = false, timer = 0, lastTick = 0;
let eventsKey, eveningKey, pathKey, events, nextRise, lunarPath = [], evening;
const fields = {names:$('#sky-names'), lines:$('#sky-lines'), grid:$('#sky-grid'), night:$('#sky-night')};
const layers = () => Object.fromEntries(Object.entries(fields).map(([key,el]) => [key,el.checked]));
const renderer = createSkyRenderer($('#sky-canvas'), {signal, onSelect:selectObject});
const degrees = new Intl.NumberFormat('kk-KZ', {maximumFractionDigits:1});
const bearings = ['Солтүстік','Солтүстік-шығыс','Шығыс','Оңтүстік-шығыс','Оңтүстік','Оңтүстік-батыс','Батыс','Солтүстік-батыс'];
const bearing = value => bearings[Math.round(value/45)%8];
const horizon = position => position.aboveHorizon ? 'Көкжиектен жоғары' : 'Көкжиектен төмен';
const degreeText = value => degrees.format(value) + '°';
const azimuthText = value => degreeText(wrap360(Math.round(value*10)/10));
const say = (selector, message) => {
 const el = $(selector);
 if (el.textContent !== message) el.textContent = message;
};

function activePosition() {
 return objects.find(object => object.id === selected.id);
}

function draw() {
 renderer?.update({objects, selected:selected.id, moonPath:selected.id === 'moon' ? lunarPath : [], constellations, layers:layers()});
}

function setLocation(next, nextCity, nextSource) {
 if (!useUtc) clock.setZone(siteZone(nextCity));
 locator.cancel();
 observer = next;
 city = nextCity;
 source = nextSource;
 timeDraft = false;
 showLocation();
 render();
}

function showLocation() {
 $('#sky-city').value = city;
 const labels = {city:city && cities[city].name + ' · алдын ала таңдалған орын', manual:'Қолмен енгізілген орын', gps:'Геолокация бойынша орын'};
 const coordinates = source === 'city' ? '' : ` · ${observer.latitude.toFixed(4)}°, ${observer.longitude.toFixed(4)}° · ${degrees.format(observer.elevation)} м`;
 say('#sky-place',labels[source] + coordinates);
 for (const [id,value] of [['sky-lat',observer.latitude],['sky-lon',observer.longitude],['sky-elevation',observer.elevation]]) {
  $('#'+id).value = value;
 }
}

const locator = createObserverLocator({
 geolocation:() => navigator.geolocation, secure:window.isSecureContext, policyAllowed:geolocationAllowed(document),
 onState(state) {
  const pending = ['locating','precise'].includes(state.status);
  $('#sky-locate').disabled = pending;
  $('#sky-cancel-location').hidden = !pending;
  if (state.status === 'error') status($('#sky-location-status'),state.message || locationError(state.errorCode),true);
  else if (state.status !== 'ready') status($('#sky-location-status'),pending ? 'Орның анықталуда…' : '');
 },
 onLocation({observer:next}) {
  try {setLocation(next,'','gps'); status($('#sky-location-status'),'Орын қолданылды.');}
  catch (error) {status($('#sky-location-status'),error.message,true);}
 }
});

function renderList() {
 const matches = findObjects($('#sky-search').value);
 const list = $('#sky-object-list');
 list.replaceChildren(...matches.map(object => {
  const li = document.createElement('li'), button = document.createElement('button');
  const name = document.createElement('span'), type = document.createElement('span');
  button.type = 'button';
  button.dataset.object = object.id;
  button.setAttribute('aria-pressed', String(selected.id === object.id));
  name.textContent = object.name;
  type.textContent = object.type;
  button.append(name,type);
  li.append(button);
  return li;
 }));
 const firstTabStop = list.querySelector('[aria-pressed="true"]') || list.querySelector('button');
 if (firstTabStop) setListTabStop(firstTabStop);
 status($('#sky-search-status'),matches.length ? '' : 'Нысан табылмады. Басқа атау енгіз.');
}

function setListTabStop(current) {
 for (const button of $('#sky-object-list').querySelectorAll('button')) button.tabIndex = button === current ? 0 : -1;
}

function selectObject(id) {
 selected = byId.get(id);
 const current = $('#sky-object-list [data-object="' + id + '"]');
 if (current) setListTabStop(current);
 for (const button of $('#sky-object-list').querySelectorAll('button')) {
  button.setAttribute('aria-pressed',String(button.dataset.object === id));
 }
 render();
 const position = activePosition();
 renderer?.center(position);
 say('#sky-announcement',`${selected.name}. ${horizon(position)}. Биіктігі ${degreeText(position.altitude)}.`);
}

function renderDetails(state, date, siteKey) {
 const {timestamp,zone,end} = state;
 const position = activePosition(), key = [selected.id,siteKey,date,zone].join(':');
 const isMoon = selected.id === 'moon';
 if (key !== eventsKey) {
  eventsKey = key;
  const day = dayInterval(date,zone);
  events = dailyEvents(selected.target,observer,day.start,day.end);
  nextRise = undefined;
 }
 say('#sky-object-name',selected.name);
 say('#sky-object-type',selected.type);
 say('#sky-horizon',horizon(position));
 say('#sky-azimuth',`${azimuthText(position.azimuth)} · ${bearing(position.azimuth)}`);
 say('#sky-altitude',degreeText(position.altitude));
 say('#sky-rise',events.rise === null ? 'Бұл тәулікте тумайды' : formatTime(events.rise,zone,false));
 say('#sky-set',events.set === null ? 'Бұл тәулікте батпайды' : formatTime(events.set,zone,false));
 say('#sky-events-date',`${date} · ${zone}. ${selected.hip ? 'Жұлдыз орталығы 0°-тан өткен сәт.' : 'Стандартты рефракция ескерілген.'}`);
 const upcoming = $('#sky-next-rise');
 upcoming.hidden = position.aboveHorizon;
 if (!position.aboveHorizon) {
  const days = selected.hip ? 2 : 370;
  if (!nextRise || timestamp < nextRise.start || (nextRise.event !== null && timestamp > nextRise.event)) {
   const limit = Math.min(end,timestamp + days*dayMilliseconds);
   nextRise = {start:timestamp, event:events.rise !== null && events.rise >= timestamp ? events.rise : horizonEvent(selected.target,observer,1,timestamp,limit)};
  }
  say('#sky-next-rise',nextRise.event !== null ? 'Келесі тууы · ' + formatTime(nextRise.event,zone) :
   `Алдағы ${days} тәулік ішінде, қолжетімді уақыт аралығында тууы есептелмеді.`);
 }
 $('#sky-center').disabled = !renderer || !position.aboveHorizon;
 $('#sky-phase-row').hidden = $('#sky-light-row').hidden = !isMoon;
 if (isMoon) {
  say('#sky-phase',position.phaseName);
  say('#sky-light',degrees.format(position.illuminated*100) + '%');
 }
 const link = $('#sky-object-link');
 link.hidden = !selected.href;
 if (selected.href) {
  if (link.getAttribute('href') !== selected.href) link.href = selected.href;
  say('#sky-object-link',selected.link + ' ↗');
 }
 $('#sky-optics').hidden = !selected.aid;
 if (selected.aid) say('#sky-optics',selected.aid);
}

function renderEvening(timestamp, siteKey) {
 const zone = siteZone(city), date = zonedParts(timestamp,zone).date;
 const key = [siteKey,date,zone].join(':');
 if (key === eveningKey) return;
 eveningKey = key;
 const list = $('#sky-evening-list');
 list.replaceChildren();
 try {
  evening = localEvening(timestamp,zone);
  const visible = solarObjects.map(object => ({object, ...horizontalPosition(object.target,evening,observer)}))
   .filter(object => object.aboveHorizon).sort((a,b) => b.altitude-a.altitude);
  const sun = visible.some(item => item.object.id === 'sun');
  say('#sky-evening-time',`${formatTime(evening,zone)} · ${zone}. ${sun ? 'Күн көкжиектен жоғары.' : 'Күн көкжиектен төмен.'}`);
  for (const {object,altitude,azimuth} of visible) {
   const item = document.createElement('li');
   item.textContent = `${object.name} · ${bearing(azimuth)}, ${degreeText(altitude)} · Көкжиектен жоғары${object.aid ? '. ' + object.aid : ''}`;
   list.append(item);
  }
  if (!visible.length) {
   const item = document.createElement('li');
   item.textContent = 'Бұл сәтте Күн, Ай және планеталар көкжиектен төмен.';
   list.append(item);
  }
  $('#sky-evening-open').disabled = false;
 } catch (error) {
  evening = undefined;
  say('#sky-evening-time',error.message);
  $('#sky-evening-open').disabled = true;
 }
}

function render() {
 const state = clock.state;
 const {timestamp,zone,live,playing} = state, {date,time} = zonedParts(timestamp,zone);
 const siteKey = [observer.latitude,observer.longitude,observer.elevation].join(':');
 objects = skyObjects.map(object => ({
  ...object, ...(object.id === 'moon' ? moonDetails(timestamp,observer) : horizontalPosition(object.target,timestamp,observer))
 }));
 const showPath = selected.id === 'moon';
 if (showPath && pathKey !== [siteKey,date,zone].join(':')) {
  pathKey = [siteKey,date,zone].join(':');
  const day = dayInterval(date,zone);
  lunarPath = moonPath(observer,day.start,day.end);
 }
 if (!timeDraft) {
  $('#sky-date').value = date;
  $('#sky-time').value = time;
 }
 say('#sky-chart-time',`${formatTime(timestamp,zone)} · ${zone}${live ? ' · Қазір' : ''}`);
 $('#sky-play').setAttribute('aria-pressed',String(playing));
 say('#sky-play',playing ? 'Кідірту' : 'Ойнату');
 renderDetails(state,date,siteKey);
 renderEvening(timestamp,siteKey);
 draw();
}

function schedule() {
 clearInterval(timer);
 if (document.hidden || (!clock.state.live && !clock.state.playing)) return;
 lastTick = performance.now();
 timer = setInterval(() => {
  const now = performance.now();
  clock.tick(now-lastTick,Number($('#sky-speed').value));
  lastTick = now;
  render();
  if (!clock.state.live && !clock.state.playing) {
   clearInterval(timer);
   status($('#sky-time-status'),'Қолжетімді уақыт аралығының соңына жетті.');
  }
 }, clock.state.playing ? 200 : 1000);
}

function changeTime(action, message = '') {
 try {
  const ambiguous = action();
  timeDraft = false;
  render();
  schedule();
  status($('#sky-time-status'),ambiguous ? 'Бұл уақыт екі рет қайталанады. Алғашқысы қолданылды.' : message);
 } catch (error) {status($('#sky-time-status'),error.message,true);}
}

listen($('#sky-city'),'change',event => {
 const key = event.target.value;
 try {setLocation(cities[key],key,'city'); status($('#sky-location-status'),'');}
 catch (error) {$('#sky-city').value = city; status($('#sky-location-status'),error.message,true);}
});
listen($('#sky-observer-form'),'submit',event => {
 event.preventDefault();
 try {
  const next = validateObserver($('#sky-lat').value,$('#sky-lon').value,$('#sky-elevation').value);
  setLocation(next,'','manual');
  status($('#sky-location-status'),'Орын қолданылды.');
 } catch (error) {status($('#sky-location-status'),error.message,true);}
});
listen($('#sky-locate'),'click',() => locator.request());
listen($('#sky-cancel-location'),'click',() => locator.cancel());
listen($('#sky-search'),'input',renderList);
listen($('#sky-search-form'),'submit',event => {
 event.preventDefault();
 const [match] = findObjects($('#sky-search').value);
 if (match) selectObject(match.id);
});
listen($('#sky-object-list'),'click',event => {
 const button = event.target.closest('[data-object]');
 if (button) selectObject(button.dataset.object);
});
listen($('#sky-object-list'),'keydown',event => {
 if (!['ArrowUp','ArrowDown','Home','End'].includes(event.key) || !event.target.matches('[data-object]')) return;
 event.preventDefault();
 const buttons = [...$('#sky-object-list').querySelectorAll('button')], index = buttons.indexOf(event.target);
 const next = {ArrowUp:Math.max(0,index-1), ArrowDown:Math.min(buttons.length-1,index+1), Home:0, End:buttons.length-1}[event.key];
 setListTabStop(buttons[next]);
 buttons[next].focus();
});
listen($('#sky-center'),'click',() => renderer?.center(activePosition()));
listen($('#sky-overview'),'click',() => renderer?.reset());
listen($('#sky-zoom-in'),'click',() => renderer?.zoom(1.25));
listen($('#sky-zoom-out'),'click',() => renderer?.zoom(.8));
for (const input of Object.values(fields)) listen(input,'change',() => {
 $('.sky-chart').classList.toggle('is-night',fields.night.checked);
 draw();
});
for (const selector of ['#sky-date','#sky-time']) listen($(selector),'input',() => {timeDraft = true;});
listen($('#sky-time-form'),'submit',event => {
 event.preventDefault();
 changeTime(() => clock.setLocal($('#sky-date').value,$('#sky-time').value));
});
listen($('#sky-zone'),'change',event => {
 const utc = event.target.value === 'UTC';
 changeTime(() => {clock.setZone(utc ? 'UTC' : siteZone(city)); useUtc = utc;});
 event.target.value = useUtc ? 'UTC' : 'local';
});
listen($('#sky-now'),'click',() => changeTime(() => clock.now(),'Қазіргі уақыт жаңарып тұрады.'));
listen($('#sky-back'),'click',() => changeTime(() => clock.step(-60)));
listen($('#sky-forward'),'click',() => changeTime(() => clock.step(60)));
listen($('#sky-play'),'click',() => changeTime(() => clock.toggle(),'Түн ортасында бақылау күні ауысады.'));
listen($('#sky-evening-open'),'click',() => changeTime(() => clock.select(evening),'Кешкі бақылау уақыты қолданылды.'));
listen($('#sky-activity-moon'),'click',() => {
 selectObject('moon');
 status($('#sky-activity-result'),`Ай · ${horizon(activePosition())}. ${$('#sky-next-rise').hidden ? '' : $('#sky-next-rise').textContent}`);
});
listen($('#sky-activity-hour'),'click',() => {
 const before = horizontalPosition('Moon',clock.state.timestamp,observer);
 try {
  clock.step(60);
  timeDraft = false;
  selectObject('moon');
  schedule();
  const after = activePosition();
  status($('#sky-time-status'),'Уақыт бір сағат алға жылжыды.');
  status($('#sky-activity-result'),`Биіктік ${degreeText(before.altitude)} → ${degreeText(after.altitude)}. Бағыт ${bearing(before.azimuth)} (${azimuthText(before.azimuth)}) → ${bearing(after.azimuth)} (${azimuthText(after.azimuth)}). Азимут өзгерісі ${degreeText(angleDelta(after.azimuth,before.azimuth))}. ${horizon(after)}.`);
 } catch (error) {status($('#sky-activity-result'),error.message,true);}
});
listen($('#sky-activity-jupiter'),'click',() => {
 selectObject('jupiter');
 const position = activePosition();
 status($('#sky-activity-result'),`Юпитер · ${horizon(position)}. Биіктігі ${degreeText(position.altitude)}. ${$('#sky-next-rise').hidden ? '' : $('#sky-next-rise').textContent}`);
});
for (const link of document.querySelectorAll('[data-moon-handoff],#sky-object-link')) listen(link,'click',() => {
 const {timestamp,live,zone} = clock.state;
 if (link.getAttribute('href')?.startsWith('moon.html')) shareObservation('moon',{observer,city,timestamp,live,zone});
});
listen(document,'visibilitychange',() => {
 if (!document.hidden) {
  clock.tick(0,0);
  render();
  renderer?.show();
 }
 schedule();
});
listen(window,'pagehide',() => {clearInterval(timer); locator.dispose(); abort.abort();});

if (!renderer) {
 for (const selector of ['#sky-canvas','#sky-map-controls','#sky-layers']) $(selector).hidden = true;
 $('#sky-canvas-unavailable').hidden = false;
}
$('#sky-zone').value = useUtc ? 'UTC' : 'local';
showLocation();
renderList();
render();
if (query.has('body')) renderer?.center(activePosition());
schedule();
if (query.get('qa') === '1') window.planetarySky = {snapshot:() => ({
 ...clock.state, observer:{...observer}, city, selected:selected.id, objects,
 events, nextRise:nextRise?.event ?? null, evening, view:renderer?.view, layers:layers()
})};
document.body.dataset.ready = 'sky';
