import {BY_ID,fmt} from './data.js';
// The landing page deliberately loads no 3D libraries or planet catalogue textures.
document.querySelector('.coordinate').innerHTML=`<strong>${BY_ID.earth.name} · біздің мекеніміз</strong>Күннен ${fmt(BY_ID.earth.distanceMillionKm)} млн км`;
