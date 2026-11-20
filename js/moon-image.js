// Find an isolated bright, compact region in a small camera crop. A light
// source alone cannot identify the Moon. The caller supplies the search area.
export function brightDisk({data,width,height},expectedDiameter){
 const light=new Uint8Array(width*height);
 let sum=0,peak=0;
 for(let i=0;i<light.length;i++){
  const k=i*4,v=(data[k]*54+data[k+1]*183+data[k+2]*19)>>8;
  light[i]=v;sum+=v;peak=Math.max(peak,v);
 }
 const mean=sum/light.length;
 if(peak<90||peak-mean<40)return null;
 const threshold=Math.max(mean+32,mean+(peak-mean)*.55);
 const limit=Math.max(6,expectedDiameter*3.5);
 const queue=new Int32Array(light.length);
 let candidate=null;
 for(let start=0;start<light.length;start++){
  if(light[start]<threshold)continue;
  let n=1,xSum=0,ySum=0,minX=width,minY=height,maxX=-1,maxY=-1;
  queue[0]=start;light[start]=0;
  for(let i=0;i<n;i++){
   const index=queue[i],y=Math.floor(index/width),x=index-y*width;
   xSum+=x+.5;ySum+=y+.5;
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);
   minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   for(let yy=Math.max(0,y-1);yy<=Math.min(height-1,y+1);yy++){
    for(let xx=Math.max(0,x-1);xx<=Math.min(width-1,x+1);xx++){
     const j=yy*width+xx;
     if(light[j]>=threshold){light[j]=0;queue[n++]=j;}
    }
   }
  }
  const w=maxX-minX+1,h=maxY-minY+1;
  if(minX===0||minY===0||maxX===width-1||maxY===height-1)continue;
  if(n<3||Math.min(w,h)<2||Math.max(w,h)>limit||Math.max(w,h)>3*Math.min(w,h)||n<w*h*.25)continue;
  if(candidate)return null;
  candidate={x:xSum/n,y:ySum/n};
 }
 return candidate;
}

// All points use the same [-1,1] viewport coordinates as projectMoon.
export function createDiskTracker(video,viewport,prediction,redraw){
 const canvas=document.createElement('canvas');
 let context=null,active=false,callback=null,lastSample=-Infinity,lastSeen=-Infinity;
 let point=null,pending=null,confirmed=false,geometry='',lastVideoTime=-1;
 function clear(){
  point=null;pending=null;confirmed=false;lastSeen=-Infinity;
 }
 function sample(tap=null){
  const vw=video.videoWidth,vh=video.videoHeight,w=viewport.clientWidth,h=viewport.clientHeight;
  if(!vw||!vh||!w||!h||video.readyState<2){clear();return;}
  const key=[vw,vh,w,h].join(':');
  if(geometry!==key||performance.now()-lastSeen>550){point=null;confirmed=false;}
  geometry=key;
  const {projected,tanH}=prediction();
  const estimate=projected?.kind==='inside'?projected:null;
  if(!tap&&!confirmed&&!estimate){clear();return;}
  const anchor=tap||point||estimate;
  const scale=Math.min(1,480/Math.max(w,h)),sw=w*scale,sh=h*scale;
  const diameter=sw*Math.tan(Math.PI/720)/tanH;
  const radius=tap||point?Math.max(13,diameter*3):Math.max(20,Math.min(sw,sh)*.27);
  const cx=(anchor.x+1)*sw/2,cy=(anchor.y+1)*sh/2;
  const left=Math.max(0,Math.floor(cx-radius)),top=Math.max(0,Math.floor(cy-radius));
  const width=Math.min(Math.floor(sw),Math.ceil(cx+radius))-left,height=Math.min(Math.floor(sh),Math.ceil(cy+radius))-top;
  if(width<3||height<3){clear();return;}
  const cover=Math.max(sw/vw,sh/vh);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  context??=canvas.getContext('2d',{willReadFrequently:true});
  if(!context){clear();return;}
  // Match object-fit: cover and its centred crop, including portrait video.
  context.drawImage(video,(left+(vw*cover-sw)/2)/cover,(top+(vh*cover-sh)/2)/cover,
   width/cover,height/cover,0,0,width,height);
  const spot=brightDisk(context.getImageData(0,0,width,height),diameter);
  if(!spot){clear();return;}
  const next={x:2*(left+spot.x)/sw-1,y:2*(top+spot.y)/sh-1};
  const repeated=pending&&Math.hypot((pending.x-next.x)*sw/2,(pending.y-next.y)*sh/2)<radius/3;
  if(tap||point||repeated){
   point=next;confirmed=!!tap||confirmed;lastSeen=performance.now();
  }
  pending=next;
 }
 function read(tap){
  try{sample(tap);}catch{clear();} // Video can lose its current frame during a camera switch.
 }
 const schedule=fn=>video.requestVideoFrameCallback?video.requestVideoFrameCallback(fn):requestAnimationFrame(fn);
 function tick(now){
  if(!active)return;
  if(now-lastSample>=70&&video.currentTime!==lastVideoTime){
   lastSample=now;lastVideoTime=video.currentTime;read(null);redraw();
  }
  if(active)callback=schedule(tick);
 }
 return {
  get point(){return performance.now()-lastSeen<=550?point:null;},
  get confirmed(){return confirmed;},
  setActive(value){
   if(active===value)return;
   active=value;
   if(active){lastVideoTime=-1;lastSample=-Infinity;callback=schedule(tick);}
   else{
    if(video.cancelVideoFrameCallback)video.cancelVideoFrameCallback(callback);else cancelAnimationFrame(callback);
    clear();callback=null;
   }
  },
  select(x,y){if(active){read({x,y});redraw();return !!point;}return false;},
  clear
 };
}
