import {topSelection} from '../anima-data.js';
import {basinColors} from '../basins.js';
import {normalizeTopSurface} from '../premium-materials.js';

const TYPES=new Set(['cabinet','column','mirror','worktop']);
const number=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
const cm=n=>Math.round(n*10)/10;
const hex=(input,fallback='#d2c8b7')=>/^#[\da-f]{6}$/i.test(input||'')?input:fallback;
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rect=(x,y,w,h,fill,extra='')=>`<rect x="${cm(x)}" y="${cm(y)}" width="${cm(w)}" height="${cm(h)}" fill="${fill}" ${extra}/>`;
const line=(x,y,x2,y2,stroke)=>`<path d="M${cm(x)} ${cm(y)}L${cm(x2)} ${cm(y2)}" fill="none" stroke="${stroke}" stroke-width="0.8"/>`;
const border='stroke="#63594e" stroke-width="0.8"';
const finishOf=(catalog,s)=>catalog.finishes.find(f=>f.id===s.finish)||null;
function surface(s){
 if(!s.top||s.top==='bare')return null;
 const span=number(s.topSpan,s.width),length=number(s.topLength,span);
 return topSelection(s.top,s.width,s.format||'worktop',s.basinLayout,span,s.topPlanId,length,{...s,standalone:s.format==='worktop'||!s.format});
}
function itemSpec(item,catalog){
 const s=item.settings||{},p=item.placement||{},finish=finishOf(catalog,s);
 if(!Number.isFinite(p.u)||!Number.isFinite(p.height))return null;
 const base={item,s,wall:Number.isInteger(p.wall)?p.wall:0,u:p.u,bottom:p.height,finish,ink:hex(finish?.hex||finish?.color)};
 if(item.type==='cabinet'){
  const model=catalog.models.find(m=>m.id===s.format);
  if(!model||!s.width)return null;
  const plan=surface(s);
  return {...base,label:model.name,model,width:s.width,body:model.height,plan};
 }
 if(item.type==='column'){
  const model=catalog.columns.find(m=>m.id===s.columnModel);
  if(!model)return null;
  return {...base,label:model.name,model,width:model.width,body:model.height};
 }
 if(item.type==='mirror'){
  const model=catalog.mirrors.find(m=>m.id===s.mirrorModel);
  if(!model||!s.width||!s.height)return null;
  return {...base,label:model.name,model,width:s.width,body:s.height,bottom:base.bottom-s.height/2};
 }
 const plan=surface(s);
 if(!plan?.top)return null;
 return {...base,label:plan.positions.length?'Plan-vasque suspendu':'Plan suspendu',width:plan.topWidth,body:0,plan};
}
const topHeight=a=>a.plan?.top?.height||0;
const bowlRise=a=>a.plan?.basin?.subtype==='countertop'?a.plan.basin.height||0:a.plan?.basin?.subtype==='semi-recessed'?Math.min(3,a.plan.basin.height||0):0;
function drawProduct(a,index){
 const {item,s,width,body,bottom}=a,x=a.u-width/2,y=-bottom-body;
 let markup='';
 if(item.type==='mirror'){
  const mirrored={stroke:'#776d64',fill:'#e5ecee'};
  markup=/round|rond|circle/i.test(a.model.shape)?`<ellipse cx="${cm(a.u)}" cy="${cm(y+body/2)}" rx="${cm(width/2)}" ry="${cm(body/2)}" fill="${mirrored.fill}" ${border}/>`:rect(x,y,width,body,mirrored.fill,border+' rx="2"');
 }else if(body>0){
  markup=rect(x,y,width,body,a.ink,border+' rx="0.4"');
  const drawerCount=a.model.trueDrawers||0,doorCount=a.model.doors||0;
  if(/ribelle/i.test(a.model.facade||s.facade||'')){
   for(let dx=2;dx<width-1;dx+=3)markup+=line(x+dx,y+1,x+dx,y+body-1,'#968371');
  }
  for(let i=1;i<drawerCount;i++)markup+=line(x,y+body*i/drawerCount,x+width,y+body*i/drawerCount,'#493f37');
  for(let i=1;i<doorCount;i++)markup+=line(x+width*i/doorCount,y,x+width*i/doorCount,y+body,'#493f37');
  if(item.type==='column'||doorCount===1)markup+=rect(x+width*.82,y+Math.min(body*.24,20),1.2,Math.min(body*.30,12),'#61574c','rx="0.5"');
  if(s.towelSide==='left'||s.towelSide==='right'){
   const barColor=s.towelFinish==='chrome'?'#9ca5ae':s.towelFinish==='white-matte'?'#f4f2ec':'#292626';
   markup+=rect(s.towelSide==='left'?x-5:x+width,y+5,5,2.5,barColor,border+' rx="0.6"');
  }
 }
 if(a.plan){
  const selection=a.plan,height=topHeight(a),length=selection.topWidth||width,center=a.u+number(s.topOffset)+number(s.topShift),px=center-length/2,py=y-height;
  const ns=normalizeTopSurface(s,selection),bcolor=basinColors(s.top,s.width,s.format||'worktop',s.basinLayout,s.topSpan||s.width,s.topPlanId,s.topLength,s).find(c=>c.id===(s.basinPriceKey||s.basinColor));
  const color=selection.top.subtype==='cover'?a.ink:hex(ns?.surface?.hex||bcolor?.hex,'#ece8df');
  markup+=rect(px,py,length,height,color,border);
  const rise=bowlRise(a);
  for(const [i,pos] of (selection.positions||[]).entries()){
   const bx=center+pos*100,bw=Math.min((selection.wellProfiles?.[i]?.w||0)*100||selection.basin?.width||length*.47,length*.88);
   if(rise>0){
    markup+=`<path d="M${cm(bx-bw/2)} ${cm(py-rise)}H${cm(bx+bw/2)}Q${cm(bx+bw*.40)} ${cm(py)} ${cm(bx+bw*.26)} ${cm(py)}H${cm(bx-bw*.26)}Q${cm(bx-bw*.40)} ${cm(py)} ${cm(bx-bw/2)} ${cm(py-rise)}Z" fill="${hex(bcolor?.hex,'#f5f2eb')}" ${border}/>`;
   }else if(height>=4){
    markup+=`<path d="M${cm(bx-bw/2)} ${cm(py+.7)}Q${cm(bx-bw*.40)} ${cm(py+Math.min(height-.5,8))} ${cm(bx)} ${cm(py+Math.min(height-.5,8))}Q${cm(bx+bw*.40)} ${cm(py+Math.min(height-.5,8))} ${cm(bx+bw/2)} ${cm(py+.7)}" fill="none" stroke="#938578" stroke-width="0.6" stroke-dasharray="2 2"/>`;
   }
  }
 }
 const tagY=y+(body>0?Math.min(body/2,10):-Math.max(topHeight(a)+bowlRise(a),2)-5);
 markup+=`<circle cx="${cm(a.u)}" cy="${cm(tagY)}" r="4.7" fill="#382b23" stroke="#fff9ee" stroke-width="0.7"/><text x="${cm(a.u)}" y="${cm(tagY+.2)}" dominant-baseline="central" text-anchor="middle" fill="#fff" font-size="5.2" font-family="system-ui,sans-serif">${index+1}</text>`;
 return markup;
}
function drawWall(wall,specs,esc){
 const pad=17,min=Math.floor(Math.min(...specs.map(a=>a.u-Math.max(a.width,a.plan?.topWidth||0)/2)))-pad,max=Math.ceil(Math.max(...specs.map(a=>a.u+Math.max(a.width,a.plan?.topWidth||0)/2)))+pad;
 const top=-Math.max(120,...specs.map(a=>a.bottom+a.body+topHeight(a)+bowlRise(a)+14)),height=-top+10;
 const svg=`<svg viewBox="${min} ${top} ${max-min} ${height}" role="img" aria-label="Élévation cotée de la composition, rangée ${wall+1}" width="100%" style="display:block;width:100%;height:auto;max-height:430px"><rect x="${min}" y="${top}" width="${max-min}" height="${height}" rx="2" fill="#f3ede4"/>${line(min,0,max,0,'#a39281')}${specs.map(drawProduct).join('')}</svg>`;
 const labels=specs.map(a=>{
  const plan=a.plan?.top,basin=a.plan?.basin;
  const details=[(a.body>0?'L '+cm(a.width)+' × H '+cm(a.body)+' cm':'L '+cm(a.width)+' cm'),a.finish?.name,plan?(plan.label+' · H '+cm(plan.height)+' cm'):null,basin?.label].filter(Boolean).map(esc).join(' · ');
  return `<li><strong>${esc(a.label)}</strong><small style="display:block">${details}</small></li>`;
 }).join('');
 return `<section class="anima-elevation-wall"><h4>Rangée ${wall+1} · vue de face</h4>${svg}<ol>${labels}</ol></section>`;
}
export function renderGuided2dPreview(project,{catalog,esc=escape}={}){
 if(!catalog)return '';
 const known=(project?.items||[]).filter(i=>TYPES.has(i.type)).map(i=>itemSpec(i,catalog)).filter(Boolean);
 if(!known.length)return '<p class="selection-note">Aucun élément à afficher.</p>';
 const groups=new Map();
 for(const a of known){if(!groups.has(a.wall))groups.set(a.wall,[]);groups.get(a.wall).push(a);}
 return '<div class="anima-elevation"><h3>Aperçu de la composition · 2D</h3><p class="selection-note">Schéma à l’échelle par mur. Les teintes à l’écran sont indicatives.</p>'+
 [...groups].sort(([a],[b])=>a-b).map(([wall,specs])=>drawWall(wall,specs.sort((a,b)=>a.u-b.u||a.bottom-b.bottom),esc)).join('')+'</div>';
}
