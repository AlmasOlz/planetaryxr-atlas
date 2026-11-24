import {dayInterval, parseZoned, zonedParts} from './moon-time.js';
import {firstObservationDate, lastObservationDate} from './observation-session.js';

export function createSkyClock(zone, timestamp = Date.now(), live = true) {
 let playing = false;
 let minimum = dayInterval(firstObservationDate, zone).start;
 let end = dayInterval(lastObservationDate, zone).end;
 function selectInstant(value) {
  if (!(value >= minimum && value < end)) throw Error('1900–2100 аралығындағы жарамды күн мен уақытты таңда.');
  timestamp = value;
  live = playing = false;
 }
 return {
  get state() {return {zone, timestamp, live, playing, end};},
  setZone(next) {
   if (next === zone) return;
   const nextStart = dayInterval(firstObservationDate, next).start;
   const nextEnd = dayInterval(lastObservationDate, next).end;
   if (timestamp < nextStart || timestamp >= nextEnd) throw Error('Бұл уақыт жаңа белдеуде 1900–2100 аралығынан тыс.');
   zone = next;
   minimum = nextStart;
   end = nextEnd;
  },
  setLocal(date, time) {
   const parsed = parseZoned(date, time, zone);
   selectInstant(parsed.timestamp);
   return parsed.ambiguous;
  },
  select: selectInstant,
  step: minutes => selectInstant(timestamp + minutes * 60000),
  toggle() {live = false; playing = !playing;},
  now(value = Date.now()) {timestamp = value; live = true; playing = false;},
  tick(elapsed, rate, now = Date.now()) {
   if (live) timestamp = now;
   else if (playing) {
    timestamp = Math.min(end - 1, timestamp + elapsed * rate);
    if (timestamp === end - 1) playing = false;
   }
  }
 };
}

export function localEvening(timestamp, zone) {
 const {date} = zonedParts(timestamp, zone);
 return parseZoned(date, '21:00', zone).timestamp;
}
