import assert from 'node:assert/strict';
import test from 'node:test';
import {createVisualChoiceDOM,descendants,fire} from './helpers/visual-choice-dom.mjs';
import {renderSmallFormatPicker} from '../shared/lrf-3d/small-format-picker.js';
import {smallFormatLayout,smallFormatPresets,smallFormatSelection} from '../shared/lrf-3d/small-format.js';
import {decodeBoxPose,encodeBoxPose,boxPoseAllows,getBoxPoses} from '../studio-one/src/box-pose-transfer.js';
import {exhibitionProject} from '../studio-one/elios-box/box-setup.js';

const azuli=()=>smallFormatPresets('Azuli Mood','10x10').find(preset=>preset.id==='graphic');

test('3D chooser applies ready or custom compositions with four exact references',()=>{
 const dom=createVisualChoiceDOM();
 try{
  const host=dom.element('section');dom.document.body.append(host);
  const applied=[];
  renderSmallFormatPicker(host,{kind:'wall',collection:'Azuli Mood',format:'10x10',color:'bone',onApply:pose=>applied.push(pose)});
  const nodes=()=>descendants(host),find=(field,value)=>nodes().find(node=>node.dataset?.[field]===value);
  assert.equal(nodes().filter(node=>node.dataset?.smallFormatPreset).length,3);
  find('smallFormatPreset','graphic').click();
  assert.deepEqual(applied[0].palette,azuli().palette);
  nodes().find(node=>node.tagName==='BUTTON'&&node.textContent==='Personnaliser').click();
  const last=find('smallFormatField','color-3');assert(last);
  last.value='ELIOS|04Q1009';fire(last,'change');
  find('smallFormatApply','true').click();
  assert.equal(applied[1].palette[3],'ELIOS|04Q1009');assert.equal(new Set(applied[1].palette).size,4);
  assert.equal(applied[1].format,'10x10');
  renderSmallFormatPicker(host,{kind:'floor',collection:'Azuli Mood',format:'10x10',onApply:()=>{}});
  assert.equal(host.hidden,true,'Use the manufacturer surface eligibility');
  renderSmallFormatPicker(host,{kind:'wall',collection:'Azuli Mood',format:'',onApply:()=>{}});
  assert.equal(host.hidden,true,'Wait for a format before rendering composition options');
 }finally{dom.restore();}
});

test('Box Expo preserves the palette when reopening the guided setup and switching included pans',()=>{
 const pose=azuli(),settings={count:2,returnSide:'left',includeFloor:false,width:220,depth:180,height1:240,height2:230,loss:10};
 const selection={floor:'',walls:[pose.palette[0],pose.palette[0]],poses:{floor:null,walls:[null,pose]}};
 const project=exhibitionProject(settings,selection);
 assert.deepEqual(smallFormatSelection(project.layouts.walls[3])?.palette,pose.palette);
 assert.equal(smallFormatSelection(project.layouts.walls[1]),null);
 assert.equal(project.floor.expoEnabled,false);
 const moved=exhibitionProject({...settings,returnSide:'right'},selection,project);
 assert.deepEqual(smallFormatSelection(moved.layouts.walls[1])?.palette,pose.palette);
 const cleared=exhibitionProject({...settings,returnSide:'right'},{...selection,poses:{floor:null,walls:[null,null]}},moved);
 assert.equal(smallFormatSelection(cleared.layouts.walls[1]),null,'An explicit single reference clears the composition');
});

test('portable pose validates catalogue keys and retains geometry independently of the box',()=>{
 const layout=smallFormatLayout({x:4,y:-2},azuli(),'wall');
 const exported=encodeBoxPose(layout),imported=decodeBoxPose(JSON.parse(JSON.stringify(exported)));
 assert.deepEqual(imported.selection,smallFormatSelection(layout));
 assert.deepEqual(imported.position,{direction:'horizontal',x:4,y:-2});
 assert.equal(boxPoseAllows(imported,'wall'),true);assert.equal(boxPoseAllows(imported,'floor'),false);
 assert.throws(()=>decodeBoxPose({...exported,selection:{...exported.selection,palette:['ELIOS|0996B50']}}),/compatibles/);
 assert.throws(()=>decodeBoxPose({...exported,version:2}),/fichier de pose/);
 const project={floor:{expoEnabled:false},room:{expoWalls:[{enabled:true,label:'Mur 1'},{enabled:false,label:'Ouverture'}]},layouts:{floor:layout,walls:[layout,layout]}};
 assert.deepEqual(getBoxPoses(project).map(item=>item.label),['Mur 1']);
 assert.deepEqual(encodeBoxPose({pattern:'segmento',segmento:{composition:'S01-C'}})?.selection,{composition:'S01-C'});
});
