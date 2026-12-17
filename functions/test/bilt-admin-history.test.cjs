'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sourceOf,listAdminHistory}=require('../bilt-admin-history.cjs');
const actor=email=>({submittedBy:{uid:'verified-agent',email}});
const doc=(id,extra={})=>({id,exists:true,data:()=>({createdAt:new Date('2026-12-17'),customer:{codeClient:'LRF-99999',societe:'Test',emails:['private@example.test']},...extra})});
function dbFor(docs){
  const chain={
    orderBy(field,dir){assert.equal(field,'createdAt');assert.equal(dir,'desc');return chain;},
    startAfter(doc){const offset=docs.findIndex(d=>d.id===doc.id);return {...chain,limit:n=>({get:async()=>({docs:docs.slice(offset+1,offset+1+n)})})};},
    limit:n=>({get:async()=>({docs:docs.slice(0,n)})}),
    doc:id=>({get:async()=>docs.find(d=>d.id===id)||{exists:false}})
  };return {collection:name=>{assert.equal(name,'bilt_orders');return chain;}};
}
test('agency origin comes from recorded creator, not approval, sender or prefix',()=>{
  assert.equal(sourceOf('agent-old',{decisionSource:'manual_discount'}),'unknown');
  assert.equal(sourceOf('agent-new',actor('jerome@leroyfactory.fr')),'jerome');
  assert.equal(sourceOf('x',actor('CORYNE@leroyfactory.fr')),'corinne');
  assert.equal(sourceOf('x',actor('else@example.test')),'unknown');
  assert.equal(sourceOf('client-a',{source:'commande-bilt',autoReleased:true}),'client');
});
test('all by default; agency together and each agent separately; no client contacts in list',async()=>{
  const db=dbFor([doc('uncertain'),doc('agent-a',actor('jerome@leroyfactory.fr')),doc('agent-b',actor('coryne@leroyfactory.fr')),doc('client-a',{source:'commande-bilt'})]);
  const ids=x=>x.rows.map(r=>r.id);
  const a=await listAdminHistory(db,{});
  assert.deepEqual(ids(a),['uncertain','agent-a','agent-b','client-a']);
  assert.doesNotMatch(JSON.stringify(a),/private@|submittedBy|verified-agent/);
  assert.deepEqual(ids(await listAdminHistory(db,{origin:'agency'})),['agent-a','agent-b']);
  assert.deepEqual(ids(await listAdminHistory(db,{origin:'jerome'})),['agent-a']);
  assert.deepEqual(ids(await listAdminHistory(db,{origin:'corinne'})),['agent-b']);
});
test('old agency rows remain reachable even when the first 100 are client orders',async()=>{
  const docs=Array.from({length:100},(_,i)=>doc('client-'+i,{source:'commande-bilt'}));
  docs.push(doc('agent-old',actor('jerome@leroyfactory.fr')));
  const db=dbFor(docs), first=await listAdminHistory(db,{origin:'agency'});
  assert.deepEqual(first,{rows:[],nextCursor:'client-99'});
  const next=await listAdminHistory(db,{origin:'agency',cursor:first.nextCursor});
  assert.equal(next.rows[0].id,'agent-old');assert.equal(next.nextCursor,null);
  await assert.rejects(listAdminHistory(db,{origin:'x'}),{status:400});
});
test('the router rejects unverified or non-agency identities before reading any orders',async()=>{
  const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
  let reads=0;
  const db=dbFor([doc('agent-a',actor('jerome@leroyfactory.fr'))]);
  const tokenRows={
    jerome:{uid:'u',lrfAgentUid:'u',email_verified:true,email:'jerome@leroyfactory.fr'},
    corinne:{uid:'v',lrfAgentUid:'v',email_verified:true,email:'coryne@leroyfactory.fr'},
    client:{uid:'c',lrfAgentUid:'c',email_verified:true,email:'not-admin@example.test'},
    impersonation:{uid:'x',lrfAgentUid:'u',email_verified:true,email:'jerome@leroyfactory.fr'}
  };
  const loader={exports:{}};
  const source=fs.readFileSync(path.join(__dirname,'../bilt-router.js'),'utf8');
  const stubs={
    'firebase-functions/v2/https':{onRequest:(_options,handler)=>handler},
    'firebase-admin':{auth:()=>({verifyIdToken:async token=>tokenRows[token]}),firestore:()=>{reads++;return db;}},
    './agent-policy.cjs':require('../agent-policy.cjs'),
    './bilt-admin-history.cjs':require('../bilt-admin-history.cjs'),
    './bilt-order':{handleBiltOrder:(_req,res)=>res.status(401).json({success:false})},
    './bilt-catalog':{publicCatalog:()=>({products:[]})},
    './bilt-pricing':{},
    './bilt-adviser.cjs':{}
  };
  vm.runInNewContext(source,{require:(id)=>stubs[id],exports:loader.exports,console});
  async function get(adminToken){
    let status=200,answer;
    let res={set(){},status(s){status=s;return this;},json(data){answer=data;return this;}};
    await loader.exports.biltOrder({method:'POST',headers:{},body:{action:'admin-history',adminToken}},res);
    return {status,answer};
  }
  for(const token of [null,'client','impersonation'])assert.equal((await get(token)).status,401);
  assert.equal(reads,0);
  for(const token of ['jerome','corinne']){
    const r=await get(token);
    assert.equal(r.status,200);assert.equal(r.answer.rows.length,1);
  }
  assert.equal(reads,2);
});
