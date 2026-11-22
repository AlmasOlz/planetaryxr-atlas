import {MODEL_RADII,orbitPoint,orderPositions} from './solar-data.js';

export const ORBIT_VIEW_TILT=-Math.PI/10;
const sine=Math.sin(ORBIT_VIEW_TILT),cosine=Math.cos(ORBIT_VIEW_TILT);
const orbitFrame=MODEL_RADII.flatMap((radius,index)=>{
 const margin=radius*(index===5?2.325:1)+.4;
 return Array.from({length:40},(_,step)=>{
  const point=orbitPoint(index,step*Math.PI*2/40);
  return {x:point.x*cosine-point.y*sine,y:point.x*sine+point.y*cosine,z:point.z,margin};
 });
});
const rowFrame=orderPositions().map(x=>({x,y:0,z:0,margin:1.9}));

export function fullSystemPose({width,height,mode='orbits',fov=42}){
 const aspect=Math.max(1,width)/Math.max(1,height),tangent=Math.tan(fov*Math.PI/360);
 const slope=mode==='order'?.48:.76,length=Math.hypot(slope,1),y=slope/length,z=1/length;
 const points=mode==='order'?rowFrame:orbitFrame;
 let distance=0;
 for(const point of points){
  const depth=point.y*y+point.z*z;
  const horizontal=(Math.abs(point.x)+point.margin)/(tangent*aspect*.91);
  const vertical=(Math.abs(point.y*z-point.z*y)+point.margin)/(tangent*.88);
  distance=Math.max(distance,depth+point.margin+Math.max(horizontal,vertical));
 }
 return {x:0,y:y*distance,z:z*distance,distance,far:Math.max(420,distance*4)};
}

// One finger/mouse click selects; rotation, panning, pinch and cancellation never do.
export function selectionGesture(){
 const active=new Set();let start=null,moved=false;
 return {
  begin(event){if(event.button!==undefined&&event.button!==0)return;active.add(event.pointerId);if(active.size===1){start={x:event.clientX,y:event.clientY};moved=false;}else moved=true;},
  move(event){if(start&&Math.hypot(event.clientX-start.x,event.clientY-start.y)>7)moved=true;},
  end(event){if(!active.has(event.pointerId))return false;active.delete(event.pointerId);const tap=active.size===0&&!!start&&!moved&&Math.hypot(event.clientX-start.x,event.clientY-start.y)<=7;if(!active.size)start=null;return tap;},
  cancel(){active.clear();start=null;moved=true;}
 };
}
