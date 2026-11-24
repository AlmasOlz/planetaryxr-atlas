const radians = Math.PI / 180;
const tau = 2 * Math.PI;
const limit = (value, min, max) => Math.max(min, Math.min(max, value));
const directions = ['Солтүстік', 'Шығыс', 'Оңтүстік', 'Батыс'];
const palettes = {
 normal: {ground:'#0a101b', center:'#172b45', edge:'#101a2a', horizon:'#92a7cc', grid:'#586b884f',
  label:'#e2e9f6', constellation:'#88a8d3', path:'#ebb684', selected:'#ffd69f'},
 night: {ground:'#180c0d', center:'#2f1314', edge:'#210e10', horizon:'#b97368', grid:'#96544968',
  label:'#ffc4b6', constellation:'#db8c7f', path:'#e88c79', selected:'#ffc3b0'}
};

// Zenith at the centre, geometric horizon at radius 1, clockwise azimuth.
export function skyPoint(azimuth, altitude) {
 const r = (90 - altitude) / 90, angle = azimuth * radians;
 return {x: r * Math.sin(angle), y: -r * Math.cos(angle)};
}

function vector({azimuth, altitude}) {
 const az = azimuth * radians, alt = altitude * radians;
 return [Math.cos(alt) * Math.sin(az), Math.cos(alt) * Math.cos(az), Math.sin(alt)];
}

function greatCirclePoints(a, b) {
 const first = vector(a), second = vector(b);
 // Normalized linear interpolation follows the same short arc for these adjacent stars.
 return Array.from({length: 9}, (_, i) => {
  const [x, y, z] = first.map((value, axis) => (value * (8 - i) + second[axis] * i) / 8);
  return skyPoint(Math.atan2(x, y) / radians, Math.atan2(z, Math.hypot(x, y)) / radians);
 });
}

export function createSkyRenderer(canvas, {signal, onSelect}) {
 const ctx = canvas.getContext('2d');
 if (!ctx) return null;
 let frame = 0, scene, scale = 1, panX = 0, panY = 0, hits = [];
 const pointers = new Map();
 let moved = false, travel = 0;
 const listen = (type, fn, options) => canvas.addEventListener(type, fn, {...options, signal});
 const dimensions = () => ({width: canvas.clientWidth, height: canvas.clientHeight});
 const chartRadius = (width, height) => Math.max(1, Math.min(width - 28, height - 64) / 2) * scale;
 const toCanvas = (point, width, height, radius) => ({
  x: width / 2 + (point.x + panX) * radius, y: height / 2 + (point.y + panY) * radius
 });
 function requestDraw() {
  if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
 }
 function draw() {
  frame = 0;
  if (!scene || document.hidden) return;
  const {width, height} = dimensions();
  if (!width || !height) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(width*dpr), pixelHeight = Math.round(height*dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
   canvas.width = pixelWidth;
   canvas.height = pixelHeight;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const {objects, selected, moonPath, constellations, layers} = scene;
  const color = layers.night ? palettes.night : palettes.normal;
  const radius = chartRadius(width, height);
  const project = point => toCanvas(point, width, height, radius);
  const origin = project({x:0, y:0});
  const polarProject = (az, alt) => project(skyPoint(az, alt));
  const line = (points, stroke) => {
   ctx.beginPath();
   points.forEach(({x,y}, i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
   ctx.strokeStyle = stroke;
   ctx.stroke();
  };
  function circle(x, y, r) {
   ctx.beginPath();
   ctx.arc(x,y,r,0,tau);
  }
  ctx.fillStyle = color.ground;
  ctx.fillRect(0,0,width,height);
  circle(origin.x, origin.y, radius);
  const gradient = ctx.createRadialGradient(origin.x, origin.y, 0, origin.x, origin.y, radius);
  gradient.addColorStop(0,color.center);
  gradient.addColorStop(1,color.edge);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = color.horizon;
  ctx.stroke();
  ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
  const occupied = [];
  const sideLabels = [[1,1],[3,-1]].map(([side,sign]) => {
   const label = directions[side], labelWidth = ctx.measureText(label).width;
   const outside = width/2 - sign*(origin.x-width/2) - radius > labelWidth+12;
   const align = (sign>0) === outside ? 'left' : 'right';
   const x = origin.x+sign*(radius+(outside ? 10 : -10));
   const left = align === 'left' ? x : x-labelWidth;
   if (!outside) occupied.push({left,right:left+labelWidth,y:origin.y});
   return {label,align,x};
  });
  ctx.save();
  ctx.clip();
  ctx.font = '12px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const gridLabel = (label,x,y) => {
   ctx.fillStyle = color.label;
   ctx.fillText(label,x,y);
   occupied.push({left:x,right:x+ctx.measureText(label).width,y});
  };
  if (layers.grid) {
   for (const altitude of [30,60]) {
    circle(origin.x,origin.y,radius*(90-altitude)/90);
    ctx.strokeStyle = color.grid;
    ctx.stroke();
    const at = polarProject(12,altitude);
    gridLabel(altitude + '°',at.x+4,at.y-4);
   }
   for (let az = 0; az < 360; az += 30) line([origin,polarProject(az,0)],color.grid);
   gridLabel('90°',origin.x+5,origin.y+8);
  }
  if (layers.lines) {
   const stars = new Map(objects.filter(o => o.hip).map(o => [o.hip,o]));
   for (const pattern of constellations) {
    const labels = new Set();
    for (const chain of pattern.lines) {
     for (let i = 1; i < chain.length; i++) {
      const a = stars.get(chain[i-1]), b = stars.get(chain[i]);
      if (!a?.aboveHorizon && !b?.aboveHorizon) continue;
      if (a.aboveHorizon) labels.add(a);
      if (b.aboveHorizon) labels.add(b);
      ctx.globalAlpha = .68;
      line(greatCirclePoints(a,b).map(project),color.constellation);
     }
    }
    ctx.globalAlpha = 1;
    if (layers.names && labels.size > 1) {
     const points = [...labels].map(o => polarProject(o.azimuth,o.altitude));
     ctx.fillStyle = color.constellation;
     ctx.fillText(pattern.name,points.reduce((sum,p) => sum+p.x,0)/points.length+8,points.reduce((sum,p) => sum+p.y,0)/points.length+14);
    }
   }
  }
  ctx.setLineDash([4,5]);
  for (let i = 1; i < moonPath.length; i++) {
   const a = moonPath[i-1], b = moonPath[i];
   if (a.aboveHorizon || b.aboveHorizon) line([polarProject(a.azimuth,a.altitude),polarProject(b.azimuth,b.altitude)],color.path);
  }
  ctx.setLineDash([]);
  hits = [];
  const labels = [];
  // Prefer the selected object and Solar System labels over nearby star names.
  for (const object of objects) {
   if (!object.aboveHorizon) continue;
   const {x,y} = polarProject(object.azimuth,object.altitude);
   if (x < -12 || y < -12 || x > width+12 || y > height+12) continue;
   const active = object.id === selected;
   const size = object.hip ? limit(3.1-object.magnitude*.5,1.1,4) : ['sun','moon'].includes(object.id) ? 6 : 4;
   circle(x,y,size);
   ctx.fillStyle = layers.night ? color.label : object.color;
   ctx.fill();
   if (active) {
    circle(x,y,size+5);
    ctx.strokeStyle = color.selected;
    ctx.stroke();
   }
   hits.push({id:object.id,x,y});
   if (layers.names && (active || !object.hip || object.magnitude < 1.6)) labels.push({object,x,y,active});
  }
  labels.sort((a,b) => Number(b.active)-Number(a.active) || Number(!!a.object.hip)-Number(!!b.object.hip));
  for (const {object,x,y,active} of labels) {
   const labelWidth = ctx.measureText(object.name).width;
   const sides = [x+10,x-10-labelWidth];
   if (x > origin.x) sides.reverse();
   const placements = [...sides.map(left => ({left,y})), ...[-12,12].map(dy => ({left:x-labelWidth/2,y:y+dy}))];
   const placement = placements.find(({left,y:lineY}) => {
    const right = left + labelWidth;
    if (left<2 || right>width-2 || lineY<7 || lineY>height-7) return false;
    const farX = Math.max(Math.abs(left-origin.x),Math.abs(right-origin.x));
    return Math.hypot(farX,Math.abs(lineY-origin.y)+7) < radius-2 &&
     !occupied.some(box => Math.abs(lineY-box.y)<14 && left<box.right+4 && right>box.left-4);
   });
   if (!placement) continue;
   occupied.push({left:placement.left,right:placement.left+labelWidth,y:placement.y});
   ctx.lineWidth = 3;
   ctx.strokeStyle = color.edge;
   ctx.strokeText(object.name,placement.left,placement.y);
   ctx.lineWidth = 1;
   ctx.fillStyle = active ? color.selected : color.label;
   ctx.fillText(object.name,placement.left,placement.y);
  }
  ctx.restore();
  ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = color.label;
  ctx.textAlign = 'center';
  ctx.fillText(directions[0],origin.x,origin.y-radius-16);
  ctx.fillText(directions[2],origin.x,origin.y+radius+16);
  for (const {label,align,x} of sideLabels) {
   ctx.textAlign = align;
   ctx.strokeStyle = color.edge;
   ctx.lineWidth = 3;
   ctx.strokeText(label,x,origin.y);
   ctx.lineWidth = 1;
   ctx.fillText(label,x,origin.y);
  }
 }
 function pan(dx,dy) {
  const radius = chartRadius(canvas.clientWidth,canvas.clientHeight);
  panX = limit(panX+dx/radius,-1,1);
  panY = limit(panY+dy/radius,-1,1);
  requestDraw();
 }
 function zoom(factor, x = canvas.clientWidth/2, y = canvas.clientHeight/2) {
  const {width,height} = dimensions(), previous = chartRadius(width,height);
  scale = limit(scale*factor,1,6);
  const radius = chartRadius(width,height);
  panX = limit(panX+(x-width/2)*(1/radius-1/previous),-1,1);
  panY = limit(panY+(y-height/2)*(1/radius-1/previous),-1,1);
  requestDraw();
 }
 function reset() {scale = 1; panX = panY = 0; requestDraw();}
 const coords = event => {
  const rect = canvas.getBoundingClientRect();
  return {x:event.clientX-rect.left, y:event.clientY-rect.top};
 };
 const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
 listen('pointerdown',event => {
  if (event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  if (!pointers.size) {moved = false; travel = 0;}
  else moved = true;
  pointers.set(event.pointerId,coords(event));
 });
 listen('pointermove',event => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  const point = coords(event);
  const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
  if (other && pointers.size === 2) {
   const before = distance(previous,other);
   if (before > 0) zoom(distance(point,other)/before,(previous.x+other.x)/2,(previous.y+other.y)/2);
   pan((point.x-previous.x)/2,(point.y-previous.y)/2);
  } else if (!other) {
   travel += distance(point,previous);
   if (travel > 5) moved = true;
   if (moved) pan(point.x-previous.x,point.y-previous.y);
  }
  pointers.set(event.pointerId,point);
 });
 listen('pointerup',event => {
  if (!pointers.delete(event.pointerId) || moved) return;
  const point = coords(event);
  const hit = hits.map(object => ({...object,distance:distance(object,point)}))
   .filter(object => object.distance <= 16).sort((a,b) => a.distance-b.distance)[0];
  if (hit) onSelect(hit.id);
 });
 listen('pointercancel',event => pointers.delete(event.pointerId));
 listen('lostpointercapture',event => pointers.delete(event.pointerId));
 listen('wheel',event => {
  event.preventDefault();
  const {x,y} = coords(event);
  zoom(event.deltaY < 0 ? 1.16 : 1/1.16,x,y);
 },{passive:false});
 listen('keydown',event => {
  const action = {ArrowLeft:() => pan(32,0),ArrowRight:() => pan(-32,0),ArrowUp:() => pan(0,32),
   ArrowDown:() => pan(0,-32),'+':() => zoom(1.25),'=':() => zoom(1.25),'-':() => zoom(.8),Home:reset}[event.key];
  if (typeof action === 'function') {event.preventDefault(); action();}
 });
 const resize = new ResizeObserver(requestDraw);
 resize.observe(canvas);
 signal.addEventListener('abort',() => {resize.disconnect(); cancelAnimationFrame(frame);},{once:true});
 return {
  update(value) {scene = value; requestDraw();},
  show() {requestDraw();}, reset, zoom,
  center(object) {
   if (!object.aboveHorizon) return;
   const point = skyPoint(object.azimuth,object.altitude);
   panX = -point.x;
   panY = -point.y;
   requestDraw();
  },
  get view() {return {scale, panX, panY};}
 };
}
