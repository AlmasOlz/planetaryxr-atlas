import {validateObserver} from './observer-astronomy.js';
import {deviceZone, zonedParts} from './moon-time.js';

export const cities = {
 astana: {name: 'Астана', latitude: 51.1694, longitude: 71.4491, elevation: 350, zone: 'Asia/Almaty'},
 almaty: {name: 'Алматы', latitude: 43.2389, longitude: 76.8897, elevation: 800, zone: 'Asia/Almaty'},
 qyzylorda: {name: 'Қызылорда', latitude: 44.8488, longitude: 65.4823, elevation: 130, zone: 'Asia/Qyzylorda'},
 shymkent: {name: 'Шымкент', latitude: 42.3155, longitude: 69.5869, elevation: 510, zone: 'Asia/Almaty'}
};
export const siteZone = city => Object.hasOwn(cities, city) ? cities[city].zone : deviceZone();
export const firstObservationDate = '1900-01-01';
export const lastObservationDate = '2100-12-31';
const sessionKey = 'planetaryxr.observation.handoff';

export function shareObservation(target, observation) {
 try {
  sessionStorage.removeItem(sessionKey);
  if (observation.observer) sessionStorage.setItem(sessionKey, JSON.stringify({...observation, target}));
 } catch {
  // If session storage is unavailable the destination opens with its normal defaults.
 }
}

export function receiveObservation(target) {
 if (new URLSearchParams(location.search).get('observation') !== '1') return null;
 try {
  const saved = JSON.parse(sessionStorage.getItem(sessionKey));
  if (saved?.target !== target) return null;
  sessionStorage.removeItem(sessionKey);
  const {latitude, longitude, elevation} = saved.observer;
  const observer = validateObserver(latitude, longitude, elevation);
  const timestamp = saved.live === true ? Date.now() : saved.timestamp;
  if (!Number.isFinite(timestamp) || typeof saved.zone !== 'string') return null;
  const {date} = zonedParts(timestamp, saved.zone);
  if (date < firstObservationDate || date > lastObservationDate) return null;
  const city = Object.hasOwn(cities, saved.city) && ['latitude', 'longitude', 'elevation']
   .every(field => observer[field] === cities[saved.city][field]) ? saved.city : '';
  return {observer, city, timestamp, live: saved.live === true, zone: saved.zone};
 } catch {
  return null;
 }
}
