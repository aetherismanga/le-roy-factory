import test from 'node:test';
import assert from 'node:assert/strict';
import {
 initialDraft,normalizeDraft,guidedModePatch,guidedPlanPatch,guidedBasinPatch
} from '../functions/neobath-anima/studio-adapter/commerce/guided.js';
import {renderGuidedTopStep as render} from '../functions/neobath-anima/studio-adapter/commerce/guided-top-ui.js';

const d=extra=>normalizeDraft({...initialDraft(),...extra});
const patch=(draft,changes)=>d({...draft,...changes});
const section=draft=>render({
 draft,esc:String,field:()=>'',productImage:p=>'official-product/'+p.id,
 productCard:(id,name,detail,url,selected,markup)=>'<article data-test="'+id+'">'+name+' '+detail+' '+(url||markup||'')+'</article>'
});

test('plan mode chooser distinguishes the three real workflows and the no-plan alternative',()=>{
 const html=section(d());
 for(const key of ['plain','countertop','recessed','bare'])assert.match(html,new RegExp('data-anima-top-mode="'+key+'"'));
 assert.match(html,/Aucun plan ni vasque/);
 assert.match(section(d({siphonChoice:'without'})),/data-anima-top-mode="countertop" aria-pressed="false" disabled/);
 assert.doesNotMatch(section(d({siphonChoice:'with'})),/ disabled/);
});

test('slab-only workflows show genuine TPC bare photography or a no-basin technical diagram, not bowl photos',()=>{
 const html=section(d(guidedModePatch('plain')));
 assert.match(html,/tpc-cover\.webp/);
 assert.match(html,/Plan seul · schéma/);
 assert.match(html,/H 1,2 cm/);
 assert.doesNotMatch(html,/official-product\/|Modèle de vasque/);
});

test('chooses a separate plan then the compatible countertop bowl and documented resin finishes',()=>{
 const mode=d(guidedModePatch('countertop'));
 const plan=patch(mode,guidedPlanPatch(mode,'tpgea12-linear-top'));
 const bowl=patch(plan,guidedBasinPatch(plan,'eclisse116-countertop-basin'));
 const html=section(bowl);
 assert.match(html,/Finition et couleur du plan[\s\S]*Modèle de vasque[\s\S]*Finition et couleur de la vasque/);
 assert.match(html,/Bronze/);
 assert.match(html,/Fum/);
 assert.doesNotMatch(html,/data-test="tpc80-cover"/);
});

test('encastré distinguishes one-piece plan-basin SKUs from compatible bowls that are chosen separately',()=>{
 const mode=d(guidedModePatch('recessed'));
 const onePiece=patch(mode,guidedPlanPatch(mode,'tk80-integrated-top'));
 const plan=patch(mode,guidedPlanPatch(mode,'tpgea12-linear-top'));
 assert.match(section(onePiece),/fabriquée avec ce plan/);
 assert.doesNotMatch(section(onePiece),/Modèle de vasque/);
 assert.match(section(plan),/Modèle de vasque/);
 assert.match(section(plan),/data-test="eclisse116-s-semi-recessed-basin"/);
});
