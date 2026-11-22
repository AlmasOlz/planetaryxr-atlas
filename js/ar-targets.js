import {PLANETS} from './data.js';
import {SYSTEM_MARKER,orderLabel} from './solar-data.js';
export const AR_TARGETS=Object.freeze([SYSTEM_MARKER,...PLANETS]);
export const AR_BY_ID=Object.freeze(Object.assign(Object.create(null),Object.fromEntries(AR_TARGETS.map(p=>[p.id,p]))));
export const markerTitle=id=>id===SYSTEM_MARKER.id?'Күн жүйесі · Күн және 8 планета':orderLabel(id);
export const markerHeight=(id,scale)=>id===SYSTEM_MARKER.id?scale*.14:scale;
