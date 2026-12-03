import * as T from 'three';
import {segmentoSelection,segmentoCell} from './segmento.js';
import {smallFormatSelection,smallFormatVariant} from './small-format.js';
import {visitSmallFormatTiles} from './small-format-geometry.mjs';

export function rowShift(pattern,row,width){if(pattern==='offset')return Math.abs(row%2)*width/2;if(pattern==='third')return ((row%3+3)%3)*width/3;if(pattern==='two-thirds')return ((row*2%3+3)%3)*width/3;if(pattern==='random'){const h=(Math.imul(row+104729,1664525)^1013904223)>>>0;return (.15+(h%701)/1000)*width;}return 0;}
const area=p=>p.reduce((n,a,i)=>{const b=p[(i+1)%p.length];return n+a[0]*b[1]-b[0]*a[1];},0)/2;
export const normalizeTileLayout=(l={})=>({direction:l.direction==='vertical'?'vertical':'horizontal',pattern:['straight','offset','third','two-thirds','random','opus','chevron','segmento','small-format'].includes(l.pattern)?l.pattern:(l.shape==='chevron'?'chevron':'straight'),x:Math.max(-1000,Math.min(1000,Number(l.x)||0)),y:Math.max(-1000,Math.min(1000,Number(l.y)||0)),width:Math.max(.025,Math.min(3,Number(l.width)||1.2)),height:Math.max(.025,Math.min(3,Number(l.height)||.6)),shape:['hexagon','chevron'].includes(l.shape)?l.shape:'rectangle',chevronAngle:[30,45,60].includes(Number(l.chevronAngle))?Number(l.chevronAngle):45,groutWidth:Math.max(1,Math.min(10,Number(l.groutWidth)||2)),...(l.opus?{opus:l.opus}: {}),...(segmentoSelection(l)?{segmento:{composition:segmentoSelection(l).id}}:{}),...(smallFormatSelection(l)?{smallFormat:smallFormatSelection(l)}:{}),...(l.planAxes?{planAxes:true}:{})});

// Clip each triangulated room fragment against a convex, physical tile face.
// The same polygons drive the visible cuts and the order quantities.
function exposedEdges(edges){
 const lines=new Map();for(const [a,b]of edges){const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(length<1e-8)continue;const sign=dx>1e-8||Math.abs(dx)<=1e-8&&dy>0?1:-1,ux=sign*dx/length,uy=sign*dy/length,nx=-uy,ny=ux,offset=nx*a[0]+ny*a[1],key=[ux,uy,offset].map(v=>Math.round(v*1e6)).join(',');let line=lines.get(key);if(!line){line={ux,uy,nx,ny,offset,parts:[]};lines.set(key,line);}const ta=ux*a[0]+uy*a[1],tb=ux*b[0]+uy*b[1];line.parts.push({lo:Math.min(ta,tb),hi:Math.max(ta,tb),sign});}
 const result=[];for(const l of lines.values()){const marks=[...new Set(l.parts.flatMap(p=>[p.lo,p.hi]).map(v=>Math.round(v*1e7)/1e7))].sort((a,b)=>a-b);for(let i=1;i<marks.length;i++){const lo=marks[i-1],hi=marks[i];if(hi-lo<1e-7)continue;const middle=(lo+hi)/2,coverage=l.parts.reduce((n,p)=>n+(middle>p.lo-1e-8&&middle<p.hi+1e-8?p.sign:0),0);if(!coverage)continue;const point=t=>[l.ux*t+l.nx*l.offset,l.uy*t+l.ny*l.offset],a=point(lo),b=point(hi);result.push(coverage>0?[a,b]:[b,a]);}}
 return result;
}

function clip(subject,face){
 let p=subject;
 for(let i=0;i<face.length&&p.length;i++){
  const a=face[i],b=face[(i+1)%face.length],cross=v=>(b[0]-a[0])*(v[1]-a[1])-(b[1]-a[1])*(v[0]-a[0]);const out=[];
  for(let j=0;j<p.length;j++){const u=p[j],v=p[(j+1)%p.length],du=cross(u),dv=cross(v),inside=du>=-1e-10;if(inside)out.push(u);if(inside!==(dv>=-1e-10)){const t=du/(du-dv);out.push([u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t]);}}
  p=out;
 }
 return p;
}
function rectangle(x,y,w,h,g){return [[x+g,y+g],[x+w-g,y+g],[x+w-g,y+h-g],[x+g,y+h-g]];}
// Offset every edge by the same physical half-joint. Scaling a chevron's
// bounding box would make its diagonal joints wider than its end joints.
function insetConvex(p,d){
 const edges=p.map((a,i)=>{const b=p[(i+1)%p.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);return {x:a[0]-dy/length*d,y:a[1]+dx/length*d,dx,dy};});
 return edges.map((b,i)=>{const a=edges[(i-1+edges.length)%edges.length],cross=a.dx*b.dy-a.dy*b.dx,t=((b.x-a.x)*b.dy-(b.y-a.y)*b.dx)/cross;return [a.x+t*a.dx,a.y+t*a.dy];});
}

function smallFormatModules(bounds,selection,g){
 const canvasBounds={minX:100*bounds.minX,maxX:100*bounds.maxX,minY:-100*bounds.maxY,maxY:-100*bounds.minY};
 const {format,layoutId,palette}=selection,modules=[];
 visitSmallFormatTiles(canvasBounds,format,layoutId,smallFormatVariant(selection),tile=>{
  if(modules.length>=60000)throw Error('Choisissez une zone plus petite pour ce petit format.');
  const {col,row,part=0,rotation,fullWidth,fullHeight,role}=tile,vertical=rotation===90;
  const width=(vertical?fullHeight:fullWidth)/100,height=(vertical?fullWidth:fullHeight)/100;
  const cx=(tile.cx??tile.fullX+fullWidth/2)/100,cy=-(tile.cy??tile.fullY+fullHeight/2)/100;
  const angle=-rotation*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
  const polygon=rectangle(-width/2,-height/2,width,height,g)
    .map(([u,v])=>[cx+u*cos-v*sin,cy+u*sin+v*cos]);
  modules.push({key:col+':'+row+':'+part,col,row,x:cx-width/2,y:cy-height/2,width,height,
    center:[cx,cy],nominalArea:width*height,polygon,smallFormatKey:palette[role],tileBasis:{cos,sin}});
 });
 return modules;
}

export function tileModules(bounds,layout={}){
 const composition=segmentoSelection(layout);
 const l=normalizeTileLayout(layout),{width:w,height:h}=l,g=l.groutWidth/2000,modules=[];
 if(l.pattern==='small-format')return l.smallFormat?smallFormatModules(bounds,l.smallFormat,g):[];
 if(l.pattern==='chevron'||l.shape==='chevron'){
  // True chevron planks have mitred ends meeting at a straight centre seam.
  // These mirrored parallelograms tessellate without overlap; they are not
  // rectangular herringbone/bâtons-rompus pieces rotated into each other.
  const theta=l.chevronAngle*Math.PI/180,A=w*Math.cos(theta),B=h/Math.cos(theta),rise=A*Math.tan(theta);
  for(let c=Math.floor(bounds.minX/A)-1;c<=Math.ceil(bounds.maxX/A);c++)for(let r=Math.floor((bounds.minY-rise)/B)-1;r<=Math.ceil((bounds.maxY+rise)/B);r++){
   const sign=Math.abs(c%2)===0?1:-1,x=c*A,y=r*B+(sign<0?rise:0),dy=sign*rise;
   const polygon=insetConvex([[x,y],[x+A,y+dy],[x+A,y+dy+B],[x,y+B]],g);
   modules.push({key:c+':'+r,col:c,row:r,x,y,width:w,height:h,nominalArea:w*h,center:[x+A/2,y+dy/2+B/2],uvBasis:{width:A,height:B,slope:sign*Math.tan(theta)},polygon});
  }
 }else if(l.pattern==='opus'){
  if(l.opus?.mode==='stone-icon-big'){
   // Stone Icon, manufacturer module A (catalogue p73): one each of
   // 60x90 / 60x60 / 30x60 / 30x30, sold as individual formats. Its L-shaped
   // 13-unit domain tiles by the lattice (3,-2), (2,3), without introducing
   // a fake rectangular slab or changing the manufacturer's 6:4:2:1 ratio.
   const unit=.3,pieces=[[0,0,2,3],[2,0,1,1],[2,1,2,2],[4,1,1,2]];
   const corners=[[bounds.minX/unit-5,bounds.minY/unit-3],[bounds.minX/unit-5,bounds.maxY/unit],[bounds.maxX/unit,bounds.minY/unit-3],[bounds.maxX/unit,bounds.maxY/unit]];
   const cs=corners.map(([x,y])=>(3*x-2*y)/13),rs=corners.map(([x,y])=>(2*x+3*y)/13);
   for(let r=Math.floor(Math.min(...rs))-1;r<=Math.ceil(Math.max(...rs))+1;r++)for(let c=Math.floor(Math.min(...cs))-1;c<=Math.ceil(Math.max(...cs))+1;c++){
    const x=(3*c+2*r)*unit,y=(-2*c+3*r)*unit;
    pieces.forEach(([dx,dy,aa,bb],k)=>{const a=aa*unit,b=bb*unit,xx=x+dx*unit,yy=y+dy*unit;if(xx+a<bounds.minX||xx>bounds.maxX||yy+b<bounds.minY||yy>bounds.maxY)return;modules.push({key:c+':'+r+':'+k,col:c,row:r,x:xx,y:yy,width:a,height:b,nominalArea:a*b,polygon:rectangle(xx,yy,a,b,g)});});
   }
   return modules;
  }
  // Repeating 2:1 / square module: four real, non-overlapping rectangles.
  // Product-specific format compatibility is checked before this is offered.
  const unit=l.opus?.unit||Math.min(w,h),mode=l.opus?.mode||'two',W=unit*(mode==='two'?2:6),H=unit*(mode==='roman4'?4:['roman3','manufacturer6'].includes(mode)?3:2);
  const pieces=mode==='manufacturer6'?[[0,0,2,3],[2,0,2,2],[4,0,2,2],[2,2,2,1],[4,2,1,1],[5,2,1,1]]:mode==='roman4'?[[0,0,4,2],[4,0,2,2],[0,2,2,2],[2,2,2,1],[4,3,2,1],[4,2,1,1],[5,2,1,1],[2,3,1,1],[3,3,1,1]]:mode==='roman3'?[[0,0,2,3],[2,0,2,2],[4,1,2,2],[4,0,2,1],[2,2,2,1]]:[[0,0,1,1],[1,0,1,1],[0,1,2,1]];
  for(let r=Math.floor(bounds.minY/H)-1;r<=Math.ceil(bounds.maxY/H);r++)for(let c=Math.floor(bounds.minX/W)-1;c<=Math.ceil(bounds.maxX/W);c++){
   const x=c*W,y=r*H;
   pieces.forEach(([dx,dy,aa,bb],k)=>{const a=aa*unit,b=bb*unit;modules.push({key:c+':'+r+':'+k,col:c,row:r,x:x+dx*unit,y:y+dy*unit,width:a,height:b,nominalArea:a*b,polygon:rectangle(x+dx*unit,y+dy*unit,a,b,g)});});
  }
 }else if(l.shape==='hexagon'){
  // Pointed horizontal vertices, centres offset on alternate columns.
  const stepX=w*.75,stepY=h;
  for(let c=Math.floor(bounds.minX/stepX)-2;c<=Math.ceil(bounds.maxX/stepX)+1;c++)for(let r=Math.floor(bounds.minY/stepY)-2;r<=Math.ceil(bounds.maxY/stepY)+1;r++){
   const x=c*stepX,y=(r+(Math.abs(c)%2)*.5)*stepY,rx=w/2-g,ry=h/2-g;
   const polygon=[[x+rx,y],[x+rx/2,y+ry],[x-rx/2,y+ry],[x-rx,y],[x-rx/2,y-ry],[x+rx/2,y-ry]];
   modules.push({key:c+':'+r,col:c,row:r,x:x-w/2,y:y-h/2,width:w,height:h,nominalArea:w*h*.75,polygon});
  }
 }else{
  for(let r=Math.floor(bounds.minY/h)-1;r<=Math.ceil(bounds.maxY/h);r++)for(let c=Math.floor(bounds.minX/w)-2;c<=Math.ceil(bounds.maxX/w)+1;c++){
   const x=c*w+rowShift(l.pattern,r,w),y=r*h,segmento=segmentoCell(composition,c,r);
   modules.push({key:c+':'+r,col:c,row:r,x,y,width:w,height:h,nominalArea:w*h,...(segmento?{segmentoColor:segmento.color,segmentoRotation:segmento.rotation||0}:{}),polygon:rectangle(x,y,w,h,g)});
  }
 }
 return modules;
}
export function buildTileGeometry(polygon,layout={},holes=[],regions=null){
 const l=normalizeTileLayout(layout),vertical=l.direction==='vertical',ox=l.x/100,oy=l.y/100;
 const local=([x,y])=>{if(l.planAxes)y=-y;return vertical?[y-oy,-x+ox]:[x-ox,y-oy];},world=([x,y])=>{const p=vertical?[-y+ox,x+oy]:[x+ox,y+oy];return l.planAxes?[p[0],-p[1]]:p;};
 const p=polygon.map(local),hh=holes.map(h=>h.map(local)),all=p.concat(...hh),triangles=T.ShapeUtils.triangulateShape(p.map(v=>new T.Vector2(...v)),hh.map(h=>h.map(v=>new T.Vector2(...v))));
 const clippedTriangles=regions?regions.flatMap(region=>{const v=region.map(local);return T.ShapeUtils.triangulateShape(v.map(p=>new T.Vector2(...p)),[]).map(t=>t.map(i=>v[i]));}):triangles.map(tri=>tri.map(i=>all[i]));
 const xs=p.map(v=>v[0]),ys=p.map(v=>v[1]),bounds={minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)};
 const positions=[],normals=[],uv=[],cells=[],faceCells=[];
 const vertex=(v,z,n,m)=>{const q=world(v),nn=vertical?[-n[1],n[0],n[2]]:n;positions.push(q[0],q[1],z);if(l.planAxes)nn[1]=-nn[1];normals.push(...nn);
  if(m.tileBasis){const {cos,sin}=m.tileBasis,dx=v[0]-m.center[0],dy=v[1]-m.center[1];uv.push(.5+(dx*cos+dy*sin)/m.width,.5+(-dx*sin+dy*cos)/m.height);return;}
  let u=(v[0]-m.x)/(m.uvBasis?.width||m.width),t=m.uvBasis?(v[1]-m.y-m.uvBasis.slope*(v[0]-m.x))/m.uvBasis.height:(v[1]-m.y)/m.height;if(m.segmentoColor){const turn=((Math.round(m.segmentoRotation/90)%4)+4)%4;if(turn===1)[u,t]=[1-t,u];else if(turn===2)[u,t]=[1-u,1-t];else if(turn===3)[u,t]=[t,1-u];}else if((Math.abs(m.col*13+m.row*7)%2)===1){u=1-u;t=1-t;}uv.push(u,t);};
 const triangle=(vs,zs,ns,m)=>{if(l.planAxes){vs=[vs[0],vs[2],vs[1]];zs=[zs[0],zs[2],zs[1]];ns=[ns[0],ns[2],ns[1]];}faceCells.push(m.key);for(let j=0;j<3;j++)vertex(vs[j],zs[j],ns[j],m);};
 const key=v=>v.map(x=>Math.round(x*1e7)).join(',');
 const modules=tileModules(bounds,l);if(modules.length>60000)throw Error('Choisissez une zone plus petite pour ce petit format.');
 for(const m of modules){let usedArea=0;const edges=[];
  for(const tri of clippedTriangles){let fragment=clip(tri,m.polygon);if(fragment.length<3||Math.abs(area(fragment))<1e-10)continue;if(area(fragment)<0)fragment.reverse();usedArea+=Math.abs(area(fragment));
   for(let i=1;i<fragment.length-1;i++)triangle([fragment[0],fragment[i],fragment[i+1]],[0,0,0],[[0,0,1],[0,0,1],[0,0,1]],m);
   for(let i=0;i<fragment.length;i++){const a=fragment[i],b=fragment[(i+1)%fragment.length];edges.push([a,b]);}
  }
  if(!usedArea)continue;
  for(const [a,b] of exposedEdges(edges)){const length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length<1e-8)continue;const n=[(b[1]-a[1])/length,-(b[0]-a[0])/length,0];triangle([a,a,b],[0,-.008,0],[n,n,n],m);triangle([b,a,b],[0,-.008,-.008],[n,n,n],m);}
  const center=world(m.center||[m.x+m.width/2,m.y+m.height/2]);cells.push({key:m.key,area:usedArea,nominalArea:m.nominalArea,faceArea:Math.abs(area(m.polygon)),width:m.width,height:m.height,...(m.segmentoColor?{segmentoColor:m.segmentoColor,segmentoRotation:m.segmentoRotation}:{}),...(m.smallFormatKey?{smallFormatKey:m.smallFormatKey}:{}),center,bounds:m.polygon.map(world)});
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.computeBoundingBox();geometry.computeBoundingSphere();geometry.userData={cells,tileCount:cells.length,faceCells};return geometry;
}

const mod=(a,b)=>((a%b)+b)%b;
export function optimizeLayout(surface,layout={},anchors=[]){
 const l=normalizeTileLayout(layout),p=surface.polygon||[[0,0],[surface.length,0],[surface.length,surface.height],[0,surface.height]],xs=p.map(v=>v[0]),ys=p.map(v=>v[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),w=l.direction==='vertical'?l.height:l.width,h=l.direction==='vertical'?l.width:l.height;
 const best=(min,max,module,refs)=>{const span=max-min,rest=mod(span,module),balanced=rest?rest/2:0,candidates=[min,min-(module-balanced),min+balanced,...refs.flatMap(x=>[x-module/2,x])];let winner={offset:min,score:Infinity};for(const origin of candidates){const left=mod(origin-min,module)||module,right=mod(max-origin,module)||module,cuts=Number(left<module-.00001)+Number(right<module-.00001),thin=Math.max(0,module*.24-Math.min(left,right)),alignment=refs.length?Math.min(...refs.map(x=>Math.min(mod(x-origin,module),module-mod(x-origin,module)))):0;const score=thin*100+Math.abs(left-right)*.15+alignment*.6+cuts*.002;if(score<winner.score)winner={offset:origin,score};}return winner.offset;};
 return {...l,x:Math.round(best(minX,maxX,w,anchors.map(a=>a.u).filter(Number.isFinite))*10000)/100,y:Math.round(best(minY,maxY,h,anchors.map(a=>a.y).filter(Number.isFinite))*10000)/100};
}
