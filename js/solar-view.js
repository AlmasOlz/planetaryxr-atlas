export function fullSystemPose({width,height,radius,mode='orbits',fov=42}){
 const aspect=Math.max(1,width)/Math.max(1,height),vertical=fov*Math.PI/180,horizontal=2*Math.atan(Math.tan(vertical/2)*aspect);
 const distance=radius/Math.sin(Math.min(vertical,horizontal)/2)*1.08;
 const dx=mode==='order'?.08:.38,dy=mode==='order'?.6:.78,length=Math.hypot(dx,dy,1);
 return {x:dx/length*distance,y:dy/length*distance,z:distance/length,distance,far:Math.max(300,distance*4)};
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
