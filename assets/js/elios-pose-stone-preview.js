(()=>{
'use strict';
const S=window.LRF_ELIOS_POSE_V2;if(!S)return;
const palette={1:'#ece1cd',2:'#d7c6a9',4:'#bda786',6:'#9a8465'};
function draw(target,scheme){
 if(!target||!scheme?.tiles)return;
 const w=Math.max(...scheme.tiles.map(([x,y,a])=>x+a)),h=Math.max(...scheme.tiles.map(([,y,,b])=>y+b));
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox',`-.12 -.12 ${w+.24} ${h+.24}`);
 svg.setAttribute('role','img');svg.setAttribute('aria-label',scheme.label);
 svg.classList.add('ep-stone-preview','ep-official-preview');
 svg.style.setProperty('visibility','visible','important');
 svg.style.setProperty('opacity','1','important');
 for(const [x,y,a,b] of scheme.tiles){
  const cell=document.createElementNS(ns,'rect');
  for(const [key,value] of Object.entries({x,y,width:a,height:b,fill:palette[a*b],stroke:'#fff','stroke-width':.065}))cell.setAttribute(key,value);
  svg.append(cell);
 }
 target.replaceChildren(svg);
 target.classList.add('ep-official-ready');
}
S.paintStone=()=>{
 const active=S.pattern();if(!active?.stone)return;
 draw(S.$('#ep-preview'),active);
 for(const button of S.$$('#ep-pattern-grid .ep-pattern'))draw(button.firstElementChild,S.D.patterns.find(p=>p.id===button.dataset.pattern));
};
})();
