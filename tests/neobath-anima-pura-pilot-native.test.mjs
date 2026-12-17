import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import * as T from 'three';
import {draftProject,initialDraft} from '../functions/neobath-anima/studio-adapter/commerce/guided.js';
import {validateProject,encodeProject,decodeProject} from '../functions/neobath-anima/studio-adapter/projects.js';
import {transformCommonStudioSource} from '../functions/neobath-anima/studio-adapter/studio-source-transform.mjs';
import {transformOriginalModel} from '../functions/neobath-anima/studio-adapter/model-transform.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),studio=join(root,'studio-one/src'),adapter=join(root,'functions/neobath-anima/studio-adapter');
mkdirSync(join(root,'node_modules/.cache'),{recursive:true});
const dir=mkdtempSync(join(root,'node_modules/.cache/anima-pura-pilot-'));
const aliases=new Map(['model','configuration','finishes','tops','basins','column','mirrors'].map(n=>[join(studio,n+'.js'),join(adapter,n+'.js')]));
const plugins=[{name:'native-pura-pilot-fixture',setup(b){
 b.onResolve({filter:/^@studio-one-original\//},a=>({path:join(studio,a.path.slice('@studio-one-original/'.length))}));
 b.onResolve({filter:/^@anima-adapter\//},a=>({path:join(adapter,a.path.slice('@anima-adapter/'.length))}));
 b.onResolve({filter:/^\./},a=>{const target=aliases.get(resolve(a.resolveDir,a.path));return target?{path:target}:undefined;});
 b.onLoad({filter:/studio-one[\/]src[\/](model|composition)\.js$/},a=>{
  const code=readFileSync(a.path,'utf8');
  return {contents:a.path.endsWith('/model.js')?transformOriginalModel(code):transformCommonStudioSource(code,'composition.js'),loader:'js',resolveDir:dirname(a.path)};
 });
}}];
await build({stdin:{contents:`export {makeModel} from ${JSON.stringify(join(adapter,'model.js'))};export {makeStandaloneWorktop} from ${JSON.stringify(join(adapter,'standalone-worktop.js'))};export {Composition} from ${JSON.stringify(join(studio,'composition.js'))};export {makeRoom} from ${JSON.stringify(join(studio,'room.js'))};`,resolveDir:root,loader:'js'},outfile:join(dir,'bundle.mjs'),bundle:true,format:'esm',platform:'node',packages:'external',plugins});
const M=await import(pathToFileURL(join(dir,'bundle.mjs')).href);
after(()=>rmSync(dir,{recursive:true,force:true}));

function near(actual,expected){assert.ok(Math.abs(actual-expected)<.001,`${actual} ≠ ${expected}`);}
function visibleBounds(root){
 const bounds=new T.Box3();
 root.updateWorldMatrix(true,true);
 root.traverseVisible(mesh=>{if(mesh.isMesh){mesh.geometry.computeBoundingBox();bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));}});
 return bounds.getSize(new T.Vector3()).toArray();
}
function createDraft(){
 const project=draftProject({...initialDraft(),format:'pura-one',width:60,top:'bare',finish:'rovere-alba'});
 const worktop={id:'pilot-tk60',type:'worktop',settings:{width:60,top:'tk60-integrated-top',topPlanId:'tk60-integrated-top',topPriceKey:'white-gloss',basinColor:'white-gloss',basinLayout:'center'},placement:{wall:0,u:208,height:82,offset:0}};
 return validateProject({...project,items:[project.items.find(x=>x.type==='cabinet'),worktop]});
}

test('approved 60 cm Pura pilot uses actual single-drawer outer geometry and recessed pull, not the Expo 80 double drawer',()=>{
 const [raw]=createDraft().items;
 assert.equal(raw.settings.format,'pura-base-one','cabinet adjacent to an independent tray is stored as the bare/base role');
 const model=M.makeModel({width:raw.settings.width/100,format:raw.settings.format,basinTop:'bare',includeMirror:false});
 try {
  assert.equal(model.drawers.length,1);
  assert.equal(model.spec.cabinetRef,'APUR-BA6026');
  assert.equal(model.spec.basinRef,null);
  assert.equal(model.frontMeshes[0].geometry.userData.animaFacade.grip.profile,'rectilinear-channel-with-end-returns');
  [0.6,0.26,0.46].forEach((value,i)=>near(visibleBounds(model.root)[i],value));
 } finally {model.root.traverse(m=>{if(m.isMesh)m.geometry.dispose();});}
});

test('native TK60 is a distinct 61 cm gloss-white ceramic scene node and translates without moving the Pura',()=>{
 const draft=createDraft(),[cab,top]=draft.items,room=M.makeRoom(draft.room,0),scene=new M.Composition(room);
 const cabinet=M.makeModel({width:.6,format:cab.settings.format,basinTop:'bare',includeMirror:false}), basin=M.makeStandaloneWorktop(top.settings);
 try {
  assert.equal(basin.spec.cabinetRef,null);
  assert.equal(basin.spec.basinRef,'TK60');
  assert.equal(basin.getBasinPositions().length,1);
  assert.equal(basin.getTapPositions().length,1);
  near(basin.spec.width,.61);near(basin.spec.depth,.465);near(basin.spec.topHeight,.018);
  assert.ok(basin.ceramic.roughness<.26,'visible glaze is not matte');
  const a=scene.add('cabinet',cabinet,cab.settings,cab.placement);assert.ok(a.item,a.error);
  const b=scene.add('worktop',basin,top.settings,top.placement);assert.ok(b.item,b.error);
  const oldCabinet={...a.item.placement};
  const moved=scene.move(b.item.id,{...b.item.placement,u:230,height:86,offset:12});assert.ok(moved.item,moved.error);
  assert.deepEqual(a.item.placement,oldCabinet);
  assert.equal(b.item.placement.u,230);
  assert.equal(b.item.placement.height,86);
  const saved=decodeProject(encodeProject(validateProject({...draft,items:scene.snapshot()})));
  assert.deepEqual(saved.items.map(item=>item.type),['cabinet','worktop']);
  assert.equal(saved.items[1].settings.top,'tk60-integrated-top');
  assert.equal(saved.items[1].placement.u,230);
  const over=scene.move(b.item.id,{...b.item.placement,u:oldCabinet.u,height:82,offset:0});
  assert.equal(typeof over.error,'string','the native worktop collision guard does not accept floating through a separate cabinet');
 } finally {basin.dispose();cabinet.root.traverse(m=>{if(m.isMesh)m.geometry.dispose();});room.dispose();}
});
