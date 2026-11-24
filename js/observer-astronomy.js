import {Body, DefineStar, Equator, Horizon, Observer, SearchAltitude, SearchRiseSet} from '../vendor/astronomy-2.1.19.js';

export const wrap360 = value => ((value % 360) + 360) % 360;
export const angleDelta = (value, origin) => wrap360(value - origin + 180) - 180;
export const dayMilliseconds = 86400000;

export function validateObserver(latitude, longitude, elevation = '') {
 const blank = value => value == null || String(value).trim() === '';
 if (blank(latitude) || blank(longitude)) throw Error('Ендік пен бойлықты енгіз.');
 const lat = Number(latitude), lon = Number(longitude), height = blank(elevation) ? 0 : Number(elevation);
 if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw Error('Ендік −90° пен 90° аралығында болуы керек.');
 if (!Number.isFinite(lon) || lon < -180 || lon > 180) throw Error('Бойлық −180° пен 180° аралығында болуы керек.');
 if (!Number.isFinite(height) || height < -500 || height > 10000) throw Error('Биіктік −500 мен 10 000 метр аралығында болуы керек.');
 return {latitude: lat, longitude: lon, elevation: height};
}

export const observerOf = site => new Observer(site.latitude, site.longitude, site.elevation);

function targetBody(target) {
 if (typeof target === 'string') return target;
 // One temporary Astronomy Engine star slot, used only within synchronous calls.
 DefineStar(Body.Star1, target.ra, target.dec, target.distance);
 return Body.Star1;
}

export function horizontalPosition(target, timestamp, site) {
 const date = new Date(timestamp);
 if (!Number.isFinite(date.getTime())) throw Error('Уақыт жарамсыз.');
 const observer = observerOf(site);
 const equator = Equator(targetBody(target), date, observer, true, true);
 const {azimuth, altitude} = Horizon(date, observer, equator.ra, equator.dec);
 return {timestamp: date.getTime(), azimuth: wrap360(azimuth), altitude, aboveHorizon: altitude >= 0};
}

export function horizonEvent(target, site, direction, start, end, search = SearchRiseSet) {
 if (end <= start) return null;
 const body = targetBody(target), observer = observerOf(site), date = new Date(start);
 const days = (end - start) / dayMilliseconds;
 // Stars use the same geometric centre threshold as the chart.
 const result = typeof target === 'string' ? search(body, observer, direction, date, days) :
  SearchAltitude(body, observer, direction, date, days, 0);
 const timestamp = result?.date?.getTime();
 return Number.isFinite(timestamp) && timestamp >= start && timestamp < end ? timestamp : null;
}

export function dailyEvents(target, site, start, end, search) {
 const days = (end - start) / dayMilliseconds;
 if (!(days > 0 && days <= 2)) throw Error('Тәулік аралығы жарамсыз.');
 return {
  rise: horizonEvent(target, site, 1, start, end, search),
  set: horizonEvent(target, site, -1, start, end, search)
 };
}
