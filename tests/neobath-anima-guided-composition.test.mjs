
import test from 'node:test';
import assert from 'node:assert/strict';
import {initialDraft,normalizeDraft,draftProject,guidedModePatch,guidedPlanChoices,guidedPlanPatch,guidedBasinPatch,guidedBasinChoices,guidedAdditionalCabinet,guidedModelCards,guidedPlumbingNotice,addGuidedUnit,setGuidedUnit,guidedUnitView,moveGuidedUnit,removeGuidedUnit,guidedDraftFromProject} from '../functions/neobath-anima/studio-adapter/commerce/guided.js';
import {validateProject} from '../functions/neobath-anima/studio-adapter/projects.js';
import {normalizeCabinetRoles} from '../functions/neobath-anima/studio-adapter/cabinet-role.js';
import {quoteProject} from '../functions/neobath-anima/studio-adapter/commerce/pricing.js';

test('3 main formats and 4 complementary per facade; one-door storage is available only as a complementary cabinet',()=>{
  assert.equal(guidedModelCards().filter(m=>m.facade==='PURA').length,3);
 const models=guidedModelCards(undefined,{includeStorage:true}).filter(m=>m.facade==='PURA');
  assert.equal(models.length,4);
  const storage=models.find(m=>m.doors===1);
  assert.deepEqual(storage.allowedWidths,[40]);
  assert.equal(storage.subtype,'base');
 assert.deepEqual([storage.width??storage.allowedWidths[0],storage.height,storage.depth],[40,52,46]);
 assert.equal(storage.productsByWidth[40].ref,'APUR-BA4052');
 const ribelle=guidedModelCards(undefined,{includeStorage:true}).find(m=>m.facade==='RIBELLE'&&m.doors===1);
 assert.equal(ribelle.productsByWidth[40].ref,'ARIB-BA4052');
  assert.throws(()=>normalizeDraft({...initialDraft(),format:storage.id,width:40,siphonChoice:'with'}),/existe pas en sous-vasque/);
});

test('open top persists independently of the bowl, with the matched stock code',()=>{
  const draft={...initialDraft(),siphonChoice:'with'};
  const open=validateProject(normalizeCabinetRoles(draftProject(draft)));
  const closed=validateProject(normalizeCabinetRoles(draftProject({...draft,siphonChoice:'without'})));
  assert.equal(open.items[0].settings.format,'two');
  assert.equal(open.items[0].settings.top,'bare');
  assert.equal(closed.items[0].settings.format,'pura-base-two');
  assert.match(JSON.stringify(quoteProject(open).rows),/APUR-PL8052/);
  assert.match(JSON.stringify(quoteProject(closed).rows),/APUR-BA8052/);
});

test('all offered plans and bowls are physically supported and commercial rows stay correct',()=>{
 for(const mode of ['plain','countertop','recessed']){
  const d={...initialDraft(),...guidedModePatch(mode),siphonChoice:'with'};
  const plans=guidedPlanChoices(d);
  assert.ok(plans.length>0);
  for(const plan of plans){
   const dp={...d,...guidedPlanPatch(d,plan.id)};
   for(const basin of (guidedBasinChoices(dp).length?guidedBasinChoices(dp):[null])){
    const input={...dp,...(basin?guidedBasinPatch(dp,basin.id):{}),towelSide:'left',towelFinish:'chrome'};
    assert.equal(guidedPlumbingNotice(input),'');
    const project=validateProject(draftProject(input)),result=quoteProject(project);
    assert.ok(result.rows.some(row=>row.ref===plan.ref));
    assert.ok(result.rows.some(row=>row.ref==='SIDEBAR'));
    assert.equal(result.rows.some(row=>row.ref===basin?.ref),!!basin);
   }
  }
 }
});

test('saved composition preserves independent cabinet SKU, finish, and side rail',()=>{
 const draft=initialDraft();
 const storage=guidedAdditionalCabinet({...draft,width:40,format:'pura-base-door',towelSide:'left',towelFinish:'white-matte'});
 const second=guidedAdditionalCabinet({...draft,format:'ribelle-one',width:100,finish:'terra-rossa',siphonChoice:'with'});
 const project=validateProject(normalizeCabinetRoles(draftProject({...draft,additionalCabinets:[storage,second]})));
 assert.equal(project.items[1].settings.towelFinish,'white-matte');
 assert.equal(project.items[2].settings.format,'ribelle-one');
 assert.equal(project.items[2].settings.finish,'terra-rossa');
 const quote=quoteProject(project);
 assert.ok(quote.rows.some(row=>row.ref==='APUR-BA4052'));
 assert.ok(quote.rows.some(row=>row.ref==='ARIB-PL10026'));
 assert.ok(quote.rows.some(row=>row.ref==='SIDEBAR'&&row.publicTTC===null));
});


test('documented suspended Fenix assembly creates no cabinet and prices no ambiguous bracket',()=>{
 const project=validateProject(draftProject({...initialDraft(),suspendedPlan:true}));
 assert.equal(project.items[0].type,'worktop');
 assert.equal(project.items[0].settings.width,140.5);
 assert.equal(project.items[0].settings.topSurfaceId,'fenix-blu-shaba');
 assert.equal(project.items.some(i=>i.type==='cabinet'),false);
 const rows=quoteProject(project).rows;
 for(const ref of ['TFX12','VASCA A50','MFR','STF40'])assert.ok(rows.some(row=>row.ref===ref),ref);
 assert.equal(rows.find(row=>row.ref==='STF40').publicTTC,null);
});

test('each cabinet keeps its own plan and configuration when reordered or reopened',()=>{
 let d={...initialDraft(),siphonChoice:'with',top:'tk80-integrated-top'};
 d=addGuidedUnit(d);
 d=setGuidedUnit(d,1,{...guidedUnitView(d),format:'ribelle-two',width:100,finish:'terra-rossa',siphonChoice:'without',top:'tpc100-cover',topMode:'plain',topPlanId:'tpc100-cover',basinColor:'furniture-finish',towelSide:'left',towelFinish:'chrome'});
 d=moveGuidedUnit(d,1,-1);
 const project=validateProject(draftProject(d));
 assert.deepEqual(project.items.slice(0,2).map(i=>[i.settings.format,i.settings.top]),[['ribelle-base-two','tpc100-cover'],['two','tk80-integrated-top']]);
 assert.equal(project.items[0].settings.towelSide,'left');
 const saved=guidedDraftFromProject(JSON.parse(JSON.stringify(project)));
 assert.deepEqual(saved.unitOrder,[1,0]);
 assert.equal(guidedUnitView(saved,1).finish,'terra-rossa');
 const legacy={...project};delete legacy.animaGuidedDraft;
 assert.deepEqual(guidedDraftFromProject(legacy).unitOrder,[1,0]);
 const arbitrary={...legacy,items:legacy.items.map((item,i)=>i===0?{...item,id:'arbitrary-scene-item'}:item)};
 assert.equal(guidedDraftFromProject(arbitrary),null);
 const removed=removeGuidedUnit(saved,0);
 assert.equal(removed.format,'ribelle-base-two');
 assert.equal(removed.top,'tpc100-cover');
 assert.equal(removed.additionalCabinets.length,0);
});
