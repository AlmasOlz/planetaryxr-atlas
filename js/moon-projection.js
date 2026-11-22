import {wrap360,angleDelta} from './moon-astronomy.js';
const rad=Math.PI/180,dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export function skyVector(azimuth,altitude){const a=azimuth*rad,h=altitude*rad;return [Math.sin(a)*Math.cos(h),Math.cos(a)*Math.cos(h),Math.sin(h)];}
export function manualFrame(heading=0,pitch=0){
 const a=heading*rad,h=pitch*rad;
 return {right:[Math.cos(a),-Math.sin(a),0],up:[-Math.sin(a)*Math.sin(h),-Math.cos(a)*Math.sin(h),Math.cos(h)],forward:skyVector(heading,pitch)};
}
export function rotateHeading(frame,degrees){
 const c=Math.cos(degrees*rad),s=Math.sin(degrees*rad),rotate=([x,y,z])=>[x*c+y*s,-x*s+y*c,z];
 return {right:rotate(frame.right),up:rotate(frame.up),forward:rotate(frame.forward)};
}
export const frameHeading=frame=>wrap360(Math.atan2(frame.forward[0],frame.forward[1])/rad);
export const calibrationOffset=(frame,trueHeading)=>angleDelta(trueHeading,frameHeading(frame));
export const framePitch=frame=>Math.asin(Math.max(-1,Math.min(1,frame.forward[2])))/rad;
// A confirmed image point defines a ray through the cropped video frame.
// Centre-crosshair calibration uses the optical axis directly.
export function moonAlignment(measured,position,spot,lens){
 let ray=measured.forward;
 if(spot){
  const x=spot.x*lens.tanH,y=-spot.y*lens.tanV,length=Math.hypot(1,x,y);
  ray=ray.map((v,i)=>(v+x*measured.right[i]+y*measured.up[i])/length);
 }
 const from=manualFrame(frameHeading({forward:ray}),framePitch({forward:ray}));
 const to=manualFrame(position.azimuth,position.altitude);
 function rotate(v){
  const x=dot(v,from.right),y=dot(v,from.up),z=dot(v,from.forward);
  return to.forward.map((_,i)=>x*to.right[i]+y*to.up[i]+z*to.forward[i]);
 }
 return frame=>({right:rotate(frame.right),up:rotate(frame.up),forward:rotate(frame.forward)});
}
export function sensorFrame({alpha,beta,gamma},screenAngle=0){
 if(![alpha,beta,gamma,screenAngle].every(Number.isFinite))return null;
 const a=alpha*rad,b=beta*rad,g=gamma*rad,cA=Math.cos(a),sA=Math.sin(a),cB=Math.cos(b),sB=Math.sin(b),cG=Math.cos(g),sG=Math.sin(g);
 // W3C intrinsic Z-X'-Y'' rotation, ENU world. Rear lens points along -device Z.
 const x=[cA*cG-sA*sB*sG,sA*cG+cA*sB*sG,-cB*sG],y=[-sA*cB,cA*cB,sB],z=[cA*sG+sA*sB*cG,sA*sG-cA*sB*cG,cB*cG];
 const c=Math.cos(screenAngle*rad),s=Math.sin(screenAngle*rad);
 return {right:x.map((v,i)=>v*c-y[i]*s),up:x.map((v,i)=>v*s+y[i]*c),forward:z.map(v=>-v)};
}
export function effectiveFov(longSideDegrees,width,height,videoWidth=width,videoHeight=height){
 const scale=Math.max(width/videoWidth,height/videoHeight);
 const longSide=Math.max(videoWidth,videoHeight)*scale;
 const tan=Math.tan(longSideDegrees*rad/2);
 return {tanH:tan*width/longSide,tanV:tan*height/longSide};
}
export function projectMoon(position,frame,fov){
 if(!position.aboveHorizon)return {kind:'below',message:'Ай көкжиектен төмен'};
 const v=skyVector(position.azimuth,position.altitude),depth=dot(v,frame.forward),right=dot(v,frame.right),up=dot(v,frame.up);
 if(depth<=0)return {kind:'behind',message:`Ай артыңда: ${angleDelta(position.azimuth,frameHeading(frame))>=0?'оңға':'солға'} бұрыл.`};
 const x=right/(depth*fov.tanH),y=-up/(depth*fov.tanV);
 if(Math.abs(x)<=1&&Math.abs(y)<=1)return {kind:'inside',x,y,message:'Ай осы бағытта · есептелген орын'};
 const scale=Math.max(Math.abs(x)/.84,Math.abs(y)/.78,1);
 return {kind:'edge',x:x/scale,y:y/scale,angle:Math.atan2(y,x)/rad,message:`Көріністен тыс: ${Math.abs(x)>Math.abs(y)?(x>0?'оңға':'солға'):(y>0?'төмен':'жоғары')} бағытта.`};
}
// Reserve space for the caption and bearings outside the altitude grid.
export function mapPoint(position,heading,width,height){
 return {x:width*(.5+angleDelta(position.azimuth,heading)/360),y:64+(height-108)*(90-position.altitude)/180};
}
export function pathSegments(points,heading,width,height){
 const xy=p=>({...mapPoint(p,heading,width,height),above:p.aboveHorizon,timestamp:p.timestamp});
 const segments=[];let previous=null;
 for(const p of points){const current=xy(p);if(previous&&Math.abs(current.x-previous.x)<width/2)segments.push([previous,current]);previous=current;}
 return segments;
}
