import test from 'node:test';
import assert from 'node:assert/strict';
import {brightDisk} from '../js/moon-image.js';

function scene(lights,background=20){
 const width=85,height=71,data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const lit=lights.some(([cx,cy,r])=>Math.hypot(cx-x,cy-y)<=r);
  const k=4*(y*width+x);
  data[k]=data[k+1]=data[k+2]=lit?215:background;data[k+3]=255;
 }
 return {width,height,data};
}
test('measures a bright disk away from the calculation and follows the image when it moves',()=>{
 for(const [x,y] of [[18,24],[23,19],[55,43]]){
  assert.deepEqual(brightDisk(scene([[x,y,3]]),4),{x:x+.5,y:y+.5});
 }
});
test('declines ambiguous lights, flat or washed-out sky, noise, large and clipped objects',()=>{
 for(const pixels of [scene([[20,20,3],[60,35,3]]),scene([]),scene([[30,30,4]],210),
  scene([[40,40,0]]),scene([[40,35,16]]),scene([[1,17,4]])]){
  assert.equal(brightDisk(pixels,4),null);
 }
});
