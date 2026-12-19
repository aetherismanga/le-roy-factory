/** Printable diagrams derived from the validated scene, never from a screenshot.
 * Room/placement values are in cm; the shared scene dimension resolver uses m.
 */
const fmt = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const cm = value => fmt.format(Math.abs(value) < .05 ? 0 : value);
const p = value => Number(value.toFixed(2));
const add = (a,b,f=1) => [a[0]+b[0]*f,a[1]+b[1]*f];
const sub = (a,b) => [a[0]-b[0],a[1]-b[1]];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1];
const pair = v => Array.isArray(v) && v.length===2 && v.every(Number.isFinite);
const pointList = points => points.map(v=>v.map(p).join(',')).join(' ');
const names = {cabinet:'Meuble sous-vasque',column:'Colonne',mirror:'Miroir',window:'Fenêtre',door:'Porte',shower:'Receveur',screen:'Paroi de douche',bathtub:'Baignoire',toilet:'WC',bidet:'Bidet'};
const escape = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const line = (a,b,attrs='') => `<line x1="${p(a[0])}" y1="${p(a[1])}" x2="${p(b[0])}" y2="${p(b[1])}" ${attrs}/>`;
const poly = (a,attrs='') => `<polygon points="${pointList(a)}" ${attrs}/>`;
const rect = (x,y,w,h,attrs='') => `<rect x="${p(x)}" y="${p(y)}" width="${p(w)}" height="${p(h)}" ${attrs}/>`;
const label = (x,y,t,{size=19,anchor='middle',bold=false,halo=false}={}) => `<text x="${p(x)}" y="${p(y)}" text-anchor="${anchor}" font-size="${size}"${bold?' font-weight="700"':''}${halo?' paint-order="stroke" stroke="#fff" stroke-width="4" stroke-linejoin="round"':''}>${escape(t)}</text>`;
const circle = (a,n) => `<circle cx="${p(a[0])}" cy="${p(a[1])}" r="12" fill="#263544" stroke="#fff" stroke-width="1.5"/><text x="${p(a[0])}" y="${p(a[1]+4.2)}" text-anchor="middle" fill="#fff" font-size="12" font-weight="700">${n}</text>`;
const svg = (body,h) => `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${h}" viewBox="0 0 900 ${h}"><rect width="900" height="${h}" fill="#fff"/><g fill="#223244" font-family="Arial, Helvetica, sans-serif">${body}</g></svg>`;
const mainStroke = 'stroke="#344b5b" stroke-width="2.2" stroke-linejoin="round"';
const fine = 'stroke="#647b8a" stroke-width="1.3"';
const dim = 'stroke="#576d7c" stroke-width="1.4"';
const drawingNote = 'Cotes en cm, issues de la configuration. Vérifier les mesures sur chantier. Ne pas mesurer sur le PDF.';
const techNote = 'Implantation indicative. Fixations, réservations et raccordements à vérifier avec les notices fabricant et sur chantier.';
const isOpening = v => v.type==='door'||v.type==='window';

function wall(a,b,side,height,name,enabled=true){
 const d=sub(b,a),length=Math.hypot(...d);
 if(!(length>0))return null;
 const t=d.map(x=>x/length),n=[-t[1]*side,t[0]*side];
 return {a,b,t,n,length,height,name,enabled};
}
function scene(room){
 const points=room?.points;
 if(!Array.isArray(points)||points.length<3||points.length>12||!points.every(pair)||!(room.height>0)||!Number.isFinite(room.height))return null;
 const area=points.reduce((s,a,i)=>{const b=points[(i+1)%points.length];return s+a[0]*b[1]-a[1]*b[0];},0);
 if(!area)return null;
 const walls=points.map((a,i)=>wall(a,points[(i+1)%points.length],Math.sign(area),room.expoWalls?.[i]?.height||room.height,`Mur ${i+1}`,room.expoWalls?.[i]?.enabled!==false));
 if(walls.some(w=>!w))return null;
 const partitions=[];
 for(const [i,d] of (room.partitions||[]).slice(0,8).entries()){
  if(!pair(d.a)||!pair(d.b)||!Number.isFinite(d.thickness)||d.thickness<=0||!Number.isFinite(d.height)||d.height<=0) return null;
  const w=wall(d.a,d.b,Math.sign(area),d.height,`Cloison ${i+1}`);
  if(!w)return null;
  const off=d.thickness/2;
  const a=add(w.a,w.n,off),b=add(w.b,w.n,off),c=add(w.b,w.n,-off),e=add(w.a,w.n,-off);
  walls.push(wall(a,b,Math.sign(area),w.height,w.name+' · face A'),wall(c,e,Math.sign(area),w.height,w.name+' · face B'));
  partitions.push([a,b,c,e]);
 }
 return {points,walls,partitions};
}
function measuredItems(project,walls,dimensions,isFloorItem){
 let skipped=0; const result=[];
 for(const item of (project.items||[]).slice(0,32)){
  const pos=item?.placement, w=walls[pos?.wall];
  if(!w||!Number.isFinite(pos.u)||!Number.isFinite(pos.height)){skipped++;continue;}
  let d;
  try {d=dimensions(item.type,item.settings||{});} catch {skipped++;continue;}
  if(!d||![d.width,d.height,d.depth].every(x=>Number.isFinite(x)&&x>0)){skipped++;continue;}
  const width=d.width*100,height=d.height*100,depth=d.depth*100,floor=isFloorItem(item);
  const ang=floor?(Number.isFinite(pos.rotation)?pos.rotation:0)*Math.PI/180:0;
  // Saved angle is the scene's positive rotation, independent of vertex winding.
  const c=Math.cos(ang),s=Math.sin(ang)*Math.sign(w.t[0]*w.n[1]-w.t[1]*w.n[0]);
  const t=add(w.t.map(x=>x*c),w.n,-s),n=add(w.n.map(x=>x*c),w.t,s);
  const offset=Number.isFinite(pos.offset)?pos.offset:0;
  const at=add(add(w.a,w.t,pos.u),w.n,offset+(floor?depth/2:0));
  const span=floor?[-depth/2,depth/2]:[0,depth];
  const footprint=[add(add(at,t,-width/2),n,span[0]),add(add(at,t,width/2),n,span[0]),add(add(at,t,width/2),n,span[1]),add(add(at,t,-width/2),n,span[1])];
  const clearance=Number.isFinite(d.clearanceBelow)?100*d.clearanceBelow:0;
  const bottom=pos.height-(item.type==='mirror'?height/2:clearance);
  const top=bottom+height+clearance;
  result.push({type:item.type,wall:pos.wall,u:pos.u,n:result.length+1,footprint,width,height,depth,bottom,top,offset});
 }
 return {result,skipped};
}
function tick(pos,t,n){return line(add(add(pos,t,-4),n,-4),add(add(pos,t,4),n,4),dim);}
function planView(s,items,height){
 const xs=s.points.map(v=>v[0]),ys=s.points.map(v=>v[1]);
 const left=Math.min(...xs),right=Math.max(...xs),low=Math.min(...ys),high=Math.max(...ys);
 const scale=Math.min(688/(right-left),410/(high-low));
 const map=v=>[450+(v[0]-(left+right)/2)*scale,304+(v[1]-(low+high)/2)*scale];
 let body=poly(s.points.map(map),`fill="#f7fafb" ${mainStroke}`);
 for(const shape of s.partitions)body+=poly(shape.map(map),'fill="#d0dbe1" '+mainStroke);
 for(const [i,w] of s.walls.slice(0,s.points.length).entries()){
  const a=map(w.a),b=map(w.b),along=w.t,normal=w.n;
  if(!w.enabled)body+=line(a,b,'stroke="#fff" stroke-width="4"')+line(a,b,dim+' stroke-dasharray="7 5"');
  const da=add(a,normal,-29),db=add(b,normal,-29),middle=add(da,sub(db,da),.5);
  body+=line(a,add(da,normal,-6),fine)+line(b,add(db,normal,-6),fine)+line(da,db,dim)+tick(da,along,normal)+tick(db,along,normal);
  const tight=Math.hypot(...sub(db,da))<112;
  const shifted=add(middle,normal,tight?-(i%2===0?33:15):-15);
  body+=label(shifted[0],shifted[1]+(normal[1]<-.6?13:0),`M${i+1} · ${cm(w.length)}`,{size:tight?14:18,bold:true,halo:true});
 }
 for(const v of items){
  const w=s.walls[v.wall];if(!isOpening(v))continue;
  const a=map(add(w.a,w.t,v.u-v.width/2)),b=map(add(w.a,w.t,v.u+v.width/2));
  body+=line(a,b,'stroke="#fff" stroke-width="6"')+line(a,b,`stroke="#587687" stroke-width="2" ${v.type==='door'?'stroke-dasharray="5 5"':''}`);
 }
 const locations=[];
 for(const v of [...items].sort((a,b)=>Number(a.type==='mirror')-Number(b.type==='mirror'))){
  const vertices=v.footprint.map(map), w=s.walls[v.wall];
  const fill=v.type==='mirror'?'none':isOpening(v)?'none':'#dce8ed';
  if(!isOpening(v))body+=poly(vertices,`fill="${fill}" ${fine}${v.type==='mirror'?' stroke-dasharray="4 3"':''}`);
  const center=vertices.reduce((acc,v)=>add(acc,v,1/4),[0,0]);const a=isOpening(v)?add(center,w.n,14):center;let b=a;
  for(let i=0;i<8&&locations.some(x=>Math.hypot(...sub(x,b))<26);i++)b=add(a,w.n,(i+1)*25);
  if(b[1]>555||b[1]<40||b[0]<61||b[0]>839)b=add(a,w.t,25);
  locations.push(b);
  if(b!==a)body+=line(a,b,fine);
  body+=circle(b,v.n);
 }
 body+=line([58,576],[842,576],fine)+label(60,606,`COTES EN CM   •   H. PIÈCE : ${cm(height)}`,{anchor:'start',size:17,bold:true})+label(840,606,'Les repères correspondent aux élévations.',{anchor:'end',size:16});
 return svg(body,627);
}
function wallElevation(w,items,group,groups){
 const sx=Math.min(734/w.length,345/w.height), x=u=>450+(u-w.length/2)*sx,y=z=>406-z*sx;
 const x0=x(0),x1=x(w.length),y0=y(0),y1=y(w.height);
 let b=rect(x0,y1,x1-x0,y0-y1,`fill="#f7fafb" ${mainStroke}`)+line([x0-18,y0],[x1+18,y0],mainStroke);
 b+=line([x0,y1],[x0,y1-31],fine)+line([x1,y1],[x1,y1-31],fine)+line([x0,y1-21],[x1,y1-21],dim)+tick([x0,y1-21],[1,0],[0,1])+tick([x1,y1-21],[1,0],[0,1])+label((x0+x1)/2,y1-29,`${cm(w.length)} cm`,{size:18,bold:true});
 b+=line([x0-25,y0],[x0-25,y1],dim)+tick([x0-25,y0],[1,0],[0,1])+tick([x0-25,y1],[1,0],[0,1])+label(x0-32,(y0+y1)/2,`H ${cm(w.height)}`,{size:16,anchor:'end',halo:true});
 b+=label(x0,y0+22,'SOL FINI · 0', {anchor:'start',size:15,bold:true});
 const placed=[];
 for(const v of [...items].sort((a,b)=>Number(isOpening(b))-Number(isOpening(a)))){
  const projected=v.footprint.map(q=>dot(sub(q,w.a),w.t)),xa=x(Math.min(...projected)),xb=x(Math.max(...projected)),yt=y(v.top),yb=y(v.bottom);
  b+=rect(xa,yt,xb-xa,yb-yt,`fill="${isOpening(v)?'#fff':'#dce8ed'}" ${mainStroke}${v.type==='mirror'?' stroke-dasharray="5 4"':''}`);
  const a=[(xa+xb)/2,(yt+yb)/2];let z=a;
  for(let i=0;i<8&&placed.some(q=>Math.hypot(...sub(q,z))<27);i++)z=[a[0]+(i%2?1:-1)*Math.ceil((i+1)/2)*27,a[1]-15];
  if(z!==a)b+=line(a,z,fine);placed.push(z);b+=circle(z,v.n);
 }
 const rows=items.slice(group*10,(group+1)*10);
 const headers=[[66,'N°'],[116,'ÉLÉMENT'],[391,'L × H × P (CM)'],[560,'AXE (CM)'],[667,'BAS / HAUT'],[833,'RECUL']];
 b+=rect(43,ih(),814,31,'fill="#eaf0f3"')+headers.map(([x,t],k)=>label(x,ih()+21,t,{anchor:k===5?'end':'start',size:15,bold:true})).join('');
 for(const [i,v] of rows.entries()){
  const top=ih()+31+i*30;
  if(i%2)b+=rect(43,top,814,30,'fill="#f6f8f9"');
  b+=line([43,top+30],[857,top+30],'stroke="#d9e3e7"');
  for(const [k,[x,t]] of [[66,v.n],[116,names[v.type]||'Équipement'],[391,`${cm(v.width)} × ${cm(v.height)} × ${isOpening(v)?'–':cm(v.depth)}`],[560,cm(v.u)],[667,`${cm(v.bottom)} / ${cm(v.top)}`],[833,isOpening(v)?'–':cm(v.offset)]].entries()){
   b+=label(x,top+21,t,{anchor:k===5?'end':'start',size:16,bold:k===0});
  }
 }
 const h=ih()+31+rows.length*30+59;
 b+=label(44,h-30,'Axe depuis l’extrémité gauche du mur, vue de face. Hauteurs depuis le sol fini.',{size:15,anchor:'start'});
 if(groups>1)b+=label(856,h-9,`Série de repères ${group+1} / ${groups}`,{size:14,anchor:'end'});
 return svg(b,h);
}
const ih=()=>454;

export function buildRandalTechnicalPlans(project,{itemDimensions,isFloorItem=()=>false}={}){
 const s=scene(project?.room);
 if(!s||typeof itemDimensions!=='function')return [];
 const {result:items,skipped}=measuredItems(project,s.walls,itemDimensions,isFloorItem);
 const defaultRoom=s.points.length===4&&!s.partitions.length&&project.room.height===260&&s.walls.every(w=>w.length===450&&w.enabled&&w.height===260);
 const note=drawingNote+(defaultRoom?' Dimensions par défaut de la pièce : à confirmer.':'')+(skipped?' Certains éléments n’ont pas de géométrie exploitable.':'');
 const plans=[{title:'Plan coté · Vue de dessus',svg:planView(s,items,project.room.height),note}];
 const walls=[...new Set(items.map(v=>v.wall))].sort((a,b)=>a-b);
 for(const i of walls){
  const w=s.walls[i],placed=items.filter(v=>v.wall===i),groups=Math.ceil(placed.length/10);
  for(let idx=0;idx<groups;idx++){
   plans.push({title:`Plan technique · ${w.name}${groups>1?` (${idx+1}/${groups})`:''}`,svg:wallElevation(w,placed,idx,groups),note:techNote});
  }
 }
 return plans;
}
