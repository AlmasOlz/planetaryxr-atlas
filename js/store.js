import {createStore,STORAGE_KEY} from './learning.js';
let storage;try{storage=window.localStorage;}catch{}
const testMode=new URLSearchParams(location.search).get('qa')==='1';
export const store=createStore(storage,(state,persistent)=>window.dispatchEvent(new CustomEvent('learningchange',{detail:{state,persistent}})),STORAGE_KEY+(testMode?'.qa':''));
