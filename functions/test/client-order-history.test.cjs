'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const core=require('../client-order-history-core.cjs');
const {fromBilt,fromElios,fromRandal,HISTORY,recordOrder,period,parisDay,totalsByPartner,monthlyByPartner}=core;
const date='2026-12-17T23:30:00Z', clientId='fixture-client', owner='client:'+clientId;
const bilt={clientId,status:'sent',createdAtIso:date,totalFinal:334.36,items:[{ref:'BSA023',quantity:4,minUnit:'Carton'}],customer:{email:'secret@example.test'},note:'private comment'};
const elios={clientId,requestType:'commande_elios_schema',status:'envoyee',submittedAt:date,mailMessageId:'smtp-fixture',commande:{items:[{ref:'E1',boxes:2}],totalHT:42}};
const randal={owner,status:'validated',orderMessageId:'smtp-fixture',validatedAt:date,number:'LRF-test-projet',title:'Composition fixture'};
test('sources expose verified statuses and item details, not contact or email data',()=>{
  const row=fromBilt('B1',bilt,clientId);
  assert.equal(row.status,'sent_supplier');assert.equal(row.totalHT,334.36);assert.equal(row.items[0].quantity,4);
  assert.equal(fromBilt('B1',bilt,'other'),null);
  assert.equal(fromBilt('B1',{...bilt,status:'pending_approval'},clientId).status,'pending');
  assert.equal(JSON.stringify(row).includes('secret@example.test'),false);
  assert.equal(JSON.stringify(row).includes('private comment'),false);
  assert.equal(fromElios('E1',elios,clientId).status,'sent_supplier');
  assert.equal(fromElios('E1',{...elios,requestType:'echantillons_elios'},clientId),null);
  assert.equal(fromElios('E1',{...elios,mailMessageId:null},clientId),null);
  assert.equal(fromRandal('R1',randal,clientId).status,'sent_agency');
  assert.equal(fromRandal('R1',{...randal,status:'draft'},clientId),null);
  assert.equal(fromRandal('R1',{...randal,owner:'admin:fixture'},clientId),null);
});
test('date filters follow Paris and reject invalid ranges',()=>{
  assert.equal(parisDay(date),'2026-12-18');
  assert.throws(()=>period({from:'2026-02-31',to:'2026-12-18'}));
  assert.throws(()=>period({from:'2026-12-18',to:'2026-12-01'}));
  assert.throws(()=>period({partner:'unrecognized'}));
});
test('server history journal is keyed by internal account and never duplicates known transmission',async()=>{
  const entries=new Map();
  const db={collection(name){assert.equal(name,HISTORY);return{doc(id){return{async create(data){if(entries.has(id))throw Object.assign(Error(),{code:6});entries.set(id,data);}};}};}};
  const data={date,status:'sent_agency',items:[{name:'fixture'}]};
  assert.equal(await recordOrder(db,clientId,'aquahome','receipt1',data),true);
  assert.equal(await recordOrder(db,clientId,'aquahome','receipt1',data),true);
  assert.equal(entries.size,1);
  assert.equal(await recordOrder(db,'other','aquahome','receipt1',data),true);
  assert.equal(await recordOrder(db,'','aquahome','receipt2',data),false);
  assert.equal(entries.size,2);
});
test('handler scopes by verified token, filters Paris dates and rejects stale sessions',async()=>{
  const module={exports:{}}, queries=[], events=[];
  const valid='a'.repeat(43);
  const data={bilt_orders:[['B1',bilt],['B2',{...bilt,clientId:'other'}]],account_requests:[['E1',elios]],configurator_projects:[['R1',randal]],[HISTORY]:[['J1',{clientId,partner:'randal',sourceKey:'R1',reference:'LRF-test-projet',status:'sent_agency',date}]]};
  const db={collection(c){return{where(field,op,value){queries.push([c,field,op,value]);return{limit(){return{async get(){const docs=data[c].filter(([,r])=>r[field]===value).map(([id,r])=>({id,data:()=>r}));return {docs,size:docs.length};}};}};}};}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../client-order-history.js'),'utf8'),{module,exports:module.exports,console,require(name){
    if(name==='firebase-functions/v2/https')return{onRequest:(_options,fn)=>fn};
    if(name==='firebase-admin')return{firestore:()=>db,auth:()=>({async verifyIdToken(token,revoked){
      assert.equal(revoked,true);if(token==='revoked')throw Error('Revoked');
      return {uid:'agent-fixture',email:token==='coryne'?'coryne@leroyfactory.fr':token==='other'?'other@example.test':'jerome@leroyfactory.fr',email_verified:token!=='unverified',lrfAgentUid:token==='missing'?undefined:'agent-fixture'};
    }})};
    if(name==='./agent-policy.cjs')return require('../agent-policy.cjs');
    if(name==='./randal-adviser.cjs')return{
      async findHistoryTarget(_db,code){events.push('select');return {id:code==='LRF-00003'?'other':clientId};},
      async lookupTargets(_db,query){events.push('lookup');return {clients:[{code:'LRF-00003',store:query,city:'Ville',email:'secret@example.test'}]};}
    };
    if(name==='./pro-session')return{clientFromSessionToken:async token=>token===valid?{client:{id:clientId}}:null};
    return core;
  }});
  async function req(body,origin='https://leroyfactory.fr'){
    const out={code:200,headers:{}},res={set(k,v){out.headers[k]=v;return this;},status(code){out.code=code;return this;},json(data){out.data=data;return this;}};
    await module.exports.clientOrderHistory({method:'POST',headers:{origin},body},res);return out;
  }
  assert.equal((await req({sessionToken:'revoked'})).code,401);assert.equal(queries.length,0);
  assert.equal((await req({sessionToken:valid},'https://example.test')).code,403);
  const a=await req({sessionToken:valid,clientId:'other',from:'2026-12-18',to:'2026-12-18'});
  assert.equal(a.data.rows.length,3);assert.equal(a.data.rows.some(x=>x.reference==='B2'),false);
  assert.equal(a.data.rows.filter(x=>x.partner==='randal').length,1);assert.match(a.headers['Cache-Control'],/no-store/);
  assert.ok(queries.every(([,field,,value])=>value===(field==='owner'?owner:clientId)));
  const b=await req({sessionToken:valid,from:'2026-12-18',to:'2026-12-18',partner:'bilt'});
  assert.equal(b.data.rows.length,1);assert.equal(b.data.rows[0].reference,'B1');
  assert.equal(b.data.totals[0].totalHT,334.36);
  assert.equal((await req({sessionToken:valid,action:'lookup',query:'test'})).code,403);
  for(const token of ['missing','other','unverified','revoked']){
    assert.equal((await req({adminToken:token,action:'lookup',query:'test'})).code,401);
  }
  assert.equal(events.length,0);
  const c=await req({adminToken:'coryne',action:'lookup',query:'Client Test'});
  assert.equal(c.data.clients[0].code,'LRF-00003');assert.equal(c.data.clients[0].email,undefined);
  const d=await req({adminToken:'jerome',clientCode:'LRF-00003',from:'2026-12-18',to:'2026-12-18'});
  assert.equal(d.data.rows.length,1);assert.equal(d.data.rows[0].reference,'B2');
  const e=await req({sessionToken:valid,clientCode:'LRF-00003',from:'2026-12-18',to:'2026-12-18'});
  assert.equal(e.data.rows.some(row=>row.reference==='B2'),false);
});

test('totals include only transmissions to the supplier, and absent amounts stay unknown',()=>{
  const vals=totalsByPartner([
    {partner:'bilt',status:'sent_supplier',totalHT:0.11},
    {partner:'bilt',status:'sent_supplier',totalHT:0.12},
    {partner:'bilt',status:'pending',totalHT:20},
    {partner:'elios',status:'sent_supplier',totalHT:null},
    {partner:'randal',status:'sent_agency',totalHT:50}
  ]);
  assert.deepEqual(vals,[{partner:'bilt',sent:2,priced:2,totalHT:0.23},{partner:'elios',sent:1,priced:0,totalHT:null}]);
});

test('monthly trend follows Paris boundaries and does not count untransmitted orders',()=>{
  const vals=monthlyByPartner([
    {date:'2026-11-30T22:59:00Z',partner:'bilt',status:'sent_supplier',totalHT:10},
    {date:'2026-11-30T23:00:00Z',partner:'bilt',status:'sent_supplier',totalHT:15},
    {date:'2026-12-01T00:00:00Z',partner:'bilt',status:'pending',totalHT:25}
  ]);
  assert.deepEqual(vals.map(row=>[row.month,row.sent,row.totalHT]),[['2026-12',1,15],['2026-11',1,10]]);
});
