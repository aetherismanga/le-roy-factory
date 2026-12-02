import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {existsSync, readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
function fixture(failImage=''){
 const context=vm.createContext({window:{},console});vm.runInContext(read('assets/js/elios-pose-data-v1.js'),context);
 const data=context.window.ELIOS_POSE_V1,events=new Map(),elements=new Map(),painted=[];
 const element=tag=>({tagName:tag.toUpperCase(),dataset:{},children:[],isConnected:true,textContent:'',attributes:{},classList:{add(){}},append(...nodes){this.children.push(...nodes);},prepend(node){this.children.unshift(node);},querySelector(){return null;},replaceChildren(...nodes){this.children=nodes;},setAttribute(key,value){this.attributes[key]=value;},getContext(){return {save(){},restore(){},beginPath(){},closePath(){},rect(){},clip(){},moveTo(){},lineTo(){},fillRect(){},translate(){},rotate(){},stroke(){},drawImage(image,...coords){painted.push({source:image.src,coords});}};}});
 for(const id of ['#ep-preview','#ep-preview-badge','#ep-preview-title','#ep-pattern-grid','#ep-composition-section','#ep-composition-controls'])elements.set(id,element('div'));
 let baseRenders=0;const state={group:'sedimenti',pattern:'29',colorsSedimenti:{A:'White Selected',B:'Beige Selected',C:'Grey Selected'}};
 const S={D:data,state,$:key=>elements.get(key),$$:()=>[],renderPattern(){baseRenders++;elements.get('#ep-composition-controls').replaceChildren();}};
 context.window.LRF_ELIOS_POSE_V2=S;context.window.addEventListener=(event,fn)=>events.set(event,fn);
 context.document={createElement:element,head:{append(){}}};
 context.Image=class {constructor(){this.width=this.naturalWidth=1400;this.height=this.naturalHeight=700;}set src(value){this._src=value;queueMicrotask(()=>failImage&&value.includes(failImage)?this.onerror?.():this.onload?.());}get src(){return this._src;}};
 vm.runInContext(read('assets/js/elios-pose-sedimenti-preview.js'),context);
 return {S,api:context.window.LRF_ELIOS_SEDIMENTI_PREVIEW,element,elements,events,painted,renders:()=>baseRenders};
}

test('the four Sedimenti layouts retain the original PDF rectangle and quad paths, with complete colour roles',()=>{
 const {api}=fixture();
 assert.match(api.source.source,/PDF page 226/);assert.match(api.source.sourceSha256,/^[a-f0-9]{64}$/);
 for(const [id,count]of [['29',49],['30',68],['31',105],['32',72]]){
  const cells=api.getShapes(id);assert.equal(cells.length,count);
  for(const cell of cells){assert.equal(cell.points.length,4);assert.ok(['A','B','C'].includes(cell.slot));assert.ok(cell.points.every(point=>point.every(value=>Number.isFinite(value)&&value>-.4&&value<1.4)));}
  assert.equal(new Set(cells.map(cell=>JSON.stringify(cell.points))).size,count);
 }
 const before=api.getShapes('29')[0].points[0][0];api.getShapes('29')[0].points[0][0]=99;assert.equal(api.getShapes('29')[0].points[0][0],before,'Geometry callers cannot mutate the canonical PDF paths');
 assert.deepEqual(Array.from(api.getShapes('29').reduce((map,cell)=>map.set(cell.slot,(map.get(cell.slot)||0)+1),new Map())),[['C',16],['B',24],['A',9]],'Source border crop contains complete 30 × 30, band and cabochon paths');
});

test('each colour role resolves the exact Selected reference and never borrows a Tumbled sample',()=>{
 const {api}=fixture();
 const cells=api.resolveCells('29',{A:'Sand Selected',B:'White Selected',C:'Grey Selected'});
 for(const [slot,ref]of [['A','03Z3303'],['B','03Z7301'],['C','03Z7704']]){
  const role=cells.filter(cell=>cell.slot===slot);assert.ok(role.length);assert.ok(role.every(cell=>cell.reference===ref));assert.ok(role.every(cell=>cell.source.includes('-SELECTED_z.jpg')));assert.ok(role.every(cell=>existsSync(new URL('../'+cell.image,import.meta.url))));
 }
 assert.throws(()=>api.resolveCells('29',{A:'White Tumbled'}),/inconnue/);
 assert.equal(api.getShapes('32').filter(cell=>cell.slot==='A').length,30,'The printed grey 40% role is A in drawing 32');
});

test('paint uses actual Selected photos with aspect-preserving cover crops and does not alter purchasing data',async()=>{
 const {S,api,element,painted}=fixture(),before=JSON.stringify(S.D.patterns),state=JSON.stringify(S.state);
 const canvas=element('canvas');assert.equal(await api.paint(canvas,'29',S.state.colorsSedimenti,600),true);
 assert.equal(painted.length,49);assert.equal(canvas.dataset.loaded,'true');
 assert.match(canvas.attributes['aria-label'],/Simulation couleurs LRF/);
 for(const call of painted){assert.match(call.source,/sedimenti-selected\/(white|beige|grey)\.jpg$/);const [, ,sw,sh,,,dw,dh]=call.coords;assert.ok(Math.abs(sw/sh-dw/dh)<1e-9,'A material sample is cropped, never stretched');}
 assert.equal(JSON.stringify(S.D.patterns),before);assert.equal(JSON.stringify(S.state),state);
});

test('the live preview declares its LRF origin synchronously and prints the current palette without changing it',async()=>{
 const {S,api,elements,events,renders}=fixture();const before=JSON.stringify(S.state);
 S.renderPattern();assert.equal(renders(),1);assert.equal(elements.get('#ep-preview').dataset.poseOrigin,'lrf');assert.match(elements.get('#ep-preview-badge').textContent,/Simulation couleurs LRF · schéma Elios/);assert.equal(elements.get('#ep-preview').children[0].tagName,'CANVAS');
 S.state.colorsSedimenti.A='Sand Selected';S.renderPattern();await api.whenRendered();const printedCanvas=elements.get('#ep-preview').children[0];events.get('beforeprint')?.();
 assert.equal(api.resolveCells('29').find(cell=>cell.slot==='A').reference,'03Z3303');assert.equal(renders(),2,'Only the explicit palette change invokes the original renderer');assert.equal(elements.get('#ep-preview').children[0],printedCanvas,'Beforeprint retains the fully painted canvas');
 assert.equal(JSON.parse(before).group,S.state.group);
 await new Promise(resolve=>setImmediate(resolve));
});


test('an unavailable Selected image is labelled explicitly and never replaced by a neighbouring colour',async()=>{
 const {S,api,elements,painted}=fixture('/sand.jpg');S.state.colorsSedimenti.A='Sand Selected';S.renderPattern();await api.whenRendered();
 const preview=elements.get('#ep-preview'),canvas=preview.children[0],note=preview.children[1];
 assert.equal(canvas.dataset.loaded,'false');assert.equal(note.className,'ep-sedimenti-image-note');assert.match(note.textContent,/photo de couleur est indisponible/);
 assert.equal(api.resolveCells('29').find(cell=>cell.slot==='A').reference,'03Z3303');assert.ok(painted.every(call=>!call.source.includes('/white.jpg')),'A missing Sand image never borrows White');
});

function clippedArea(points) {
 let clipped = points;
 for (const [axis, edge, sign] of [[0,0,1],[0,1,-1],[1,0,1],[1,1,-1]]) {
  const inside = point => sign * (point[axis] - edge) >= 0;
  clipped = clipped.flatMap((point, index, vertices) => {
   const next = vertices[(index + 1) % vertices.length];
   const begin = inside(point), end = inside(next);
   if (begin === end) return begin ? [point] : [];
   const parameter = (edge - point[axis]) / (next[axis] - point[axis]);
   const crossing = point.map((value, coordinate) => value + (next[coordinate] - value) * parameter);
   return begin ? [point, crossing] : [crossing];
  });
 }
 return Math.abs(clipped.reduce((area, [x, y], index) => {
  const [nextX, nextY] = clipped[(index + 1) % clipped.length];
  return area + x*nextY - y*nextX;
 }, 0)) / 2;
}

test('the four tricolour compositions use true 7.5 × 30 tiles and their visible area matches purchase shares',()=>{
 const {S,api}=fixture();
 const creations = S.D.patterns.filter(pattern => pattern.group === 'sedimenti' && pattern.origin === 'lrf' && pattern.parts.length === 3);
 assert.equal(creations.length,4);
 for (const pattern of creations) {
  const cells = api.resolveCells(pattern.id, {A:'White Selected',B:'Beige Selected',C:'Grey Selected'});
  const area = {A:0,B:0,C:0};
  for (const cell of cells) {
   const lengths = cell.points.slice(1,3).map((point,index) => Math.hypot(point[0]-cell.points[index][0],point[1]-cell.points[index][1]));
   assert.ok(Math.abs(Math.max(...lengths)/Math.min(...lengths)-4) < 1e-12);
   area[cell.slot] += clippedArea(cell.points) * 100;
  }
  assert.equal(pattern.parts.reduce((sum,part) => sum + part[1],0),100);
  for (const [format, share, slot] of pattern.parts) {
   assert.equal(format,'7.5x30');
   assert.ok(Math.abs(area[slot] - share) < 1e-9, `${pattern.id} ${slot} fills ${area[slot]}%, expected ${share}%`);
   assert.deepEqual([...new Set(cells.filter(cell => cell.slot === slot).map(cell => cell.reference))], [{A:'03Z7301',B:'03Z7302',C:'03Z7304'}[slot]]);
  }
 }
});

test('the third-colour action switches to the matching creation and keeps the selected shades when returning', async()=>{
 const {S,api,elements}=fixture();
 S.state.pattern='31';
 S.renderPattern();
 const controls=elements.get('#ep-composition-controls');
 assert.match(controls.children[0].textContent,/Ajouter une 3e couleur/);
 controls.children[0].onclick();
 assert.equal(S.state.pattern,'SD-LRF-CHEVRON');
 assert.match(elements.get('#ep-preview-badge').textContent,/Création LRF/);
 assert.equal(await api.whenRendered(),true);
 assert.equal(elements.get('#ep-preview').children[0].width,1050);
 assert.equal(api.resolveCells(S.state.pattern).find(cell=>cell.slot==='C').name,'Grey Selected');
 assert.match(controls.children[0].textContent,/Ajouter une 4e couleur/);
 controls.children[0].onclick();
 assert.equal(S.state.pattern,'SD-LRF-CHEVRON-4');
 const slots=new Set(api.resolveCells(S.state.pattern).map(cell=>cell.reference));
 assert.equal(slots.size,4);
 controls.children.at(-1).onclick();
 assert.equal(S.state.pattern,'SD-LRF-CHEVRON');
 controls.children.at(-1).onclick();
 assert.equal(S.state.pattern,'31');
 assert.equal(S.state.colorsSedimenti.C,'Grey Selected');
 await api.whenRendered();
});

test('five four-colour schemes keep their physical format, exact SKU and visible areas',()=>{
 const {S,api}=fixture();
 const patterns=S.D.patterns.filter(pattern=>pattern.group==='sedimenti'&&pattern.parts.length===4);
 assert.equal(patterns.length,5);
 const colors={A:'White Selected',B:'Beige Selected',C:'Grey Selected',D:'Sand Selected'};
 for(const pattern of patterns){
  const cells=api.resolveCells(pattern.id,colors);
  assert.equal(new Set(cells.map(cell=>cell.reference)).size,4);
  for(const [format,share,slot] of pattern.parts){
   const drawn=cells.filter(cell=>cell.slot===slot);
   assert(drawn.every(cell=>cell.reference===S.D.sedimentiSelected.data[colors[slot]][format].ref));
   const area=drawn.reduce((sum,cell)=>sum+clippedArea(cell.points)*100,0);
   assert(Math.abs(area-share)<1e-8,pattern.id+' '+slot);
  }
 }
});
