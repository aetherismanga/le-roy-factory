import test from 'node:test';
import assert from 'node:assert/strict';
import {initialDraft,normalizeDraft,draftProject,canonicalGuidedModels,matchingGuidedModel,guidedLowStorageModels,guidedSiphonPatch,guidedTopPermitted,guidedPlumbingNotice} from '../functions/neobath-anima/studio-adapter/commerce/guided.js';
import {modelProduct} from '../functions/neobath-anima/studio-adapter/commerce/catalog.js';
import {validateProject} from '../functions/neobath-anima/studio-adapter/projects.js';

test('model families show only real vanity rows for each façade and match previous base rows',()=>{
 const rows=canonicalGuidedModels();
 assert.deepEqual(rows.map(m=>m.id),['two','pura-doors','pura-one','ribelle-two','ribelle-doors','ribelle-one']);
 assert.deepEqual(guidedLowStorageModels().map(m=>m.id),['pura-base-door','ribelle-base-door']);
 const source=rows.find(m=>m.id==='two');
 assert.equal(matchingGuidedModel({...source,id:'pura-base-two',subtype:'base'}).id,'two');
 assert.equal(matchingGuidedModel(source,'RIBELLE').id,'ribelle-two');
 assert.deepEqual(rows.find(m=>m.id==='pura-doors').allowedWidths,[80]);
});

test('with passage preserves the vanity even before fitting a basin and keeps its catalogue item',()=>{
 const start=initialDraft();
 const d=normalizeDraft({...start,...guidedSiphonPatch(start,'with')});
 assert.equal(d.top,'bare'); // No priced item is added automatically.
 assert.equal(guidedTopPermitted(d,'bare'),true);
 assert.equal(guidedTopPermitted(d,'tk80-integrated-top'),true);
 assert.equal(guidedPlumbingNotice(d),'');
 assert.match(guidedPlumbingNotice({...d,topMode:'recessed'}),/vasque compatible/);
 assert.equal(draftProject(d).items[0].settings.plumbingOpening,true);
 const vanity=normalizeDraft({...d,top:'tk80-integrated-top'});
 assert.equal(guidedPlumbingNotice(vanity),'');
 assert.equal(vanity.format,'two');
 assert.equal(vanity.topDrawer,'siphon');
 assert.equal(modelProduct(vanity.format,80).ref,'APUR-PL8052');
 assert.doesNotThrow(()=>validateProject(draftProject(vanity)));
});

test('without siphon clears the basin, preserves the real main base and optional 40-unit fit',()=>{
 const vanity=normalizeDraft({...initialDraft(),siphonChoice:'with',top:'tk80-integrated-top'});
 const d=normalizeDraft({...vanity,...guidedSiphonPatch(vanity,'without'),lowStorage:'pura-base-door'});
 assert.equal(d.top,'bare');
 assert.equal(d.format,'pura-base-two');
 assert.equal(d.topDrawer,'full');
 assert.equal(modelProduct(d.format,80).ref,'APUR-BA8052');
 assert.equal(guidedTopPermitted(d,'tk80-integrated-top'),false);
 assert.equal(guidedTopPermitted(d,'bare'),true);
 assert.throws(()=>normalizeDraft({...d,top:'tk80-integrated-top'}),/sans siphon/);
 const p=draftProject(d),[main,side]=p.items;
 assert.equal(side.id,'guided-low-storage');
 assert.equal(modelProduct(side.settings.format,40).ref,'APUR-BA4052');
 assert.ok(side.placement.u+20<main.placement.u-main.settings.width/2);
 assert.doesNotThrow(()=>validateProject(p));
 assert.equal(draftProject({...d,siphonChoice:'with',top:'tk80-integrated-top'}).items.some(m=>m.id===side.id),false);
});

test('legacy draft without any siphon preference does not lose its actual basin or existing cabinet',()=>{
 const legacy={...initialDraft(),top:'tk80-integrated-top'};
 delete legacy.siphonChoice;delete legacy.lowStorage;
 const d=normalizeDraft(legacy);
 assert.equal(d.siphonChoice,null);
 assert.equal(d.format,'two');
 assert.equal(d.topDrawer,'siphon');
 assert.equal(d.top,legacy.top);
 const wall=normalizeDraft({...legacy,format:'pura-wall',width:40,top:'bare'});
 assert.equal(wall.format,'pura-wall');
});
