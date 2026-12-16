'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {findTarget,lookupTargets,previewProfile,checkConfirmation}=require('../bilt-adviser.cjs');
const {verifiedAgentClaims}=require('../agent-policy.cjs');
const {priceLine}=require('../bilt-pricing.js');

const doc=(id,code,data={})=>({id,exists:true,data:()=>({codeClient:code,departement:'34',societe:'Échantillon Carrelage',partenaires:['Bilt'],...data})});
const eligible=doc('crm-a','LRF-00123');
const makeDb=(rows)=>({collection(name){
  assert.equal(name,'clients');
  const q=(list)=>({where(field,op,needle){assert.equal(field,'codeClient');assert.equal(op,'==');return q(list.filter(d=>d.data()[field]===needle))},select(){return q(list)},limit(n){return q(list.slice(0,n))},async get(){return {docs:list}}});return q(rows)
}});

test('agent lookup by name/code returns only eligible, unique, minimal client rows',async ()=>{
  const db=makeDb([eligible,doc('arch','LRF-00124',{archived:true}),doc('no','LRF-00125',{partenaires:['Randal']}),doc('inactive','LRF-00126',{active:false}),doc('duplicateA','LRF-00127'),doc('duplicateB','LRF-00127'),doc('off','LRF-00128',{proAccessDisabled:true})]);
  assert.deepEqual(await lookupTargets(db,'echantillon'),[{code:'LRF-00123',company:'Échantillon Carrelage',city:''}]);
  assert.equal((await findTarget(db,'lrf-00123')).id,'crm-a');
  await assert.rejects(findTarget(db,'LRF-00125'),e=>e.status===404);
  await assert.rejects(findTarget(db,'LRF-00127'),e=>e.status===409);
});

test('preview profiles match discounts; checkout amount and target must match',()=>{
  const p={ref:'BSA007',net:92.88,packQty:18};
  assert.deepEqual(['net','groupe','negoce'].map(k=>priceLine(p,1,previewProfile(k)).finalUnit),[92.88,88.24,83.59]);
  assert.equal(priceLine({ref:'BSA203',net:49.85},10,previewProfile('negoce')).finalUnit,49.85);
  assert.equal(priceLine({ref:'LAME',net:12,discountEligible:false},1,previewProfile('negoce')).finalUnit,12);
  assert.throws(()=>previewProfile('free'),e=>e.status===400);
  const c={requestId:'ac76ddf3-3845-4bd0-928a-befd2dc39fc7',confirmOrder:true,expectedClientId:'crm-a',expectedTotalCents:8359};
  assert.doesNotThrow(()=>checkConfirmation(c,{id:'crm-a'},8359));
  assert.throws(()=>checkConfirmation(c,{id:'crm-b'},8359),e=>e.status===400);
  assert.throws(()=>checkConfirmation(c,{id:'crm-a'},8836),e=>e.status===409);
});

test('router requires a verified UID-bound claim and only delegates exact eligible targets',async ()=>{
  const calls=[];
  const claims={email:'jerome@leroyfactory.fr',uid:'agent-1',email_verified:true,lrfAgentUid:'agent-1'};
  const mocks={
    'firebase-functions/v2/https':{onRequest:(_,handler)=>handler},
    'firebase-admin':{auth:()=>({verifyIdToken:async (t,revoked)=>{assert.equal(revoked,true);return t==='authorized'?claims:{...claims,lrfAgentUid:'wrong'}}}),firestore:()=>makeDb([eligible])},
    './agent-policy.cjs':{verifiedAgentClaims},
    './bilt-order':{handleBiltOrder:(req,res,scope)=>{calls.push(scope);return res.json({success:true})}},
    './bilt-catalog':{publicCatalog:()=>({products:[]})},
    './bilt-pricing':require('../bilt-pricing.js'),
    './bilt-adviser.cjs':require('../bilt-adviser.cjs')
  };
  const ctx={require:k=>mocks[k],exports:{},console};
  vm.runInNewContext(fs.readFileSync(require.resolve('../bilt-router.js'),'utf8'),ctx);
  const go=async(body)=>{
    const res={code:200,body:null,set(){},status(code){this.code=code;return this},json(body){this.body=body;return this}};
    await ctx.exports.biltOrder({headers:{},method:'POST',body},res);
    return res;
  };
  assert.equal((await go({adminToken:'forged',action:'admin-submit',codeClient:'LRF-00123'})).code,401);
  assert.equal((await go({adminToken:'authorized',action:'submit',codeClient:'LRF-00123'})).code,403);
  const simulation=await go({adminToken:'authorized',action:'context',profile:'groupe'});
  assert.equal(simulation.body.mailBlocked,true);
  assert.equal(simulation.body.discount.percent,5);
  assert.equal((await go({adminToken:'authorized',action:'admin-client',codeClient:'LRF-00999'})).code,404);
  assert.equal(calls.length,0);
  await go({adminToken:'authorized',action:'admin-submit',codeClient:'LRF-00123'});
  assert.equal(calls[0].client.id,'crm-a');assert.equal(calls[0].agent.uid,'agent-1');assert.equal(calls[0].action,'submit');
});
