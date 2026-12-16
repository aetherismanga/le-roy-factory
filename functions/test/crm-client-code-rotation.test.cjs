'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const load=Module._load;
const DELETE='__delete_this_field__';
let readable=0;
Module._load=function(spec,parent,...rest){
 if(parent?.filename?.endsWith('/crm-client-code-rotation.js')){
  if(spec==='firebase-functions/v2/https')return {onRequest:(_options,handler)=>handler};
  if(spec==='firebase-admin')return {firestore:Object.assign(()=>{readable++;throw Error('Unexpected database access');},{FieldValue:{delete:()=>DELETE}})};
  if(spec==='./auth')return {requireAgent:async(req,res)=>req.headers.fixtureAgent?{uid:'fixture-agent',email:'agent@example.invalid'}:(res.status(401).json({success:false}),null)};
 }
 return load.call(this,spec,parent,...rest);
};
const {crmRotateClientCode,validateRotationInput,clearOldAliases,beginRotation,finalizeRotation,cancelFailedRotation,WAIT_MS}=require('../crm-client-code-rotation');
Module._load=load;
const request={clientId:'fixture_1',expected:'LRF-00023'};
const alice={uid:'fixture-agent-1',email:'agent@example.invalid'};
const source={societe:'Fixture Trade',codeClient:'LRF-00023',codePostal:'06370',partenaires:['reviglass'],codesLRF:['LRF-00023'],historique:{CA:350.05},documents:[{title:'fixture'}],contact:'fixture'};
function fake(rows={}){
 const m=new Map(Object.entries(rows));
 const ref=(key,id)=>({key,id});
 const snap=(r)=>({id:r.id,ref:r,exists:m.has(r.key),data:()=>m.get(r.key)&&structuredClone(m.get(r.key))});
 function query(name,field,value,count){
  return {query:true,name,field,value,count,limit:n=>query(name,field,value,n)};
 }
 const db={
  m,collection:n=>({doc:id=>ref(n+'/'+id,id),where:(k,s,v)=>{assert.equal(s,'==');return query(n,k,v,1000);}}),
  async runTransaction(work){
   const queue=[];
   const result=await work({
    get:async r=>{
     if(!r.query)return snap(r);
     const docs=[...m.keys()].filter(k=>k.startsWith(r.name+'/')&&m.get(k)[r.field]===r.value).slice(0,r.count).map(k=>snap(ref(k,k.slice(r.name.length+1))));
     return {docs,empty:!docs.length};
    },
    set:(r,value,mode)=>queue.push([r,value,mode?.merge===true]),
    update:(r,value)=>queue.push([r,value,true]),
   });
   for(const [r,value,merge] of queue){const target=merge?{...m.get(r.key)}:{};for(const [k,v] of Object.entries(value)){if(v===DELETE) delete target[k];else target[k]=structuredClone(v);}m.set(r.key,target);}
   return result;
  },
 };
 return db;
}
test('unauthenticated or other-origin requests never touch Firestore',async()=>{
 for(const [origin,expected] of [['https://outside.invalid',403],['https://leroyfactory.fr',401]]){
  const res={headers:{},set(key,v){this.headers[key]=v;return this;},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  await crmRotateClientCode({method:'POST',headers:{origin},body:request},res);
  assert.equal(res.code,expected);
 }
 assert.equal(readable,0);
});
test('another account is rejected even for a verified agent, before database access',async()=>{
 const res={set(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await crmRotateClientCode({method:'POST',headers:{origin:'https://leroyfactory.fr',fixtureAgent:true},body:{clientId:'some_other_account',expectedCode:'LRF-00023',confirmed:true}},res);
 assert.equal(res.code,403);assert.equal(readable,0);
});
test('exact explicit confirmation and normalized active code required',()=>{
 assert.deepEqual(validateRotationInput({...request,expectedCode:' lrf-00023 ',confirmed:true}),request);
 assert.throws(()=>validateRotationInput(request),/non confirmé/);
 assert.throws(()=>validateRotationInput({...request,clientId:'clients/other',confirmed:true}),/non confirmé/);
 assert.deepEqual(clearOldAliases(['LRF-00023','legacy','LRF-00201'],'LRF-00023','LRF-00329'),['LRF-00201','LRF-00329']);
});
test('rotation keeps the original client data and revokes even a late old session',async()=>{
 let time=1000;
 const db=fake({'clients/fixture_1':source,'clients/other':{codeClient:'LRF-00329'},'crm_meta/client_codes':{lastNumber:328},'pro_sessions/old':{clientId:'fixture_1',revoked:false},'pro_sessions/unrelated':{clientId:'other',revoked:false}});
 const handle=await beginRotation(db,request,alice,()=>time);
 assert.equal(db.m.get('clients/fixture_1').proAccessDisabled,true);
 assert.equal(db.m.get('clients/fixture_1').codeClient,'LRF-00023');
 await assert.rejects(finalizeRotation(db,handle,request,alice,()=>time),/Attendez/);
 db.m.set('pro_sessions/late',{clientId:'fixture_1',revoked:false});
 time+=WAIT_MS;
 const out=await finalizeRotation(db,handle,request,alice,()=>time);
 assert.equal(out.newCode,'LRF-00330');
 assert.equal(out.revokedCount,2);
 assert.equal(db.m.get('pro_sessions/old').revoked,true);
 assert.equal(db.m.get('pro_sessions/late').revoked,true);
 assert.equal(db.m.get('pro_sessions/unrelated').revoked,false);
 assert.equal(db.m.get('clients/fixture_1').proAccessDisabled,false);
 assert.deepEqual(db.m.get('clients/fixture_1').documents,source.documents);
 assert.deepEqual(db.m.get('clients/fixture_1').historique,source.historique);
 assert.equal([...db.m.entries()].filter(([k,r])=>k.startsWith('clients/')&&r.codeClient===request.expected).length,0);
 const repeated=await beginRotation(db,request,alice,()=>time);
 assert.equal(repeated.state.newCode,out.newCode);
});
test('non-unique historic code does not disable a record',async()=>{
 const db=fake({'clients/fixture_1':source,'clients/other':{codeClient:'LRF-00023'}});
 await assert.rejects(beginRotation(db,request,alice,()=>42),/plusieurs fiches/);
 assert.deepEqual(db.m.get('clients/fixture_1'),source);
});
test('rollback preserves original disabled access, and does not change the code',async()=>{
 const db=fake({'clients/fixture_1':{...source,proAccessDisabled:true}});
 const handle=await beginRotation(db,request,alice,()=>122);
 await cancelFailedRotation(db,handle,request);
 assert.equal(db.m.get('clients/fixture_1').codeClient,request.expected);
 assert.equal(db.m.get('clients/fixture_1').proAccessDisabled,true);
 assert.equal(db.m.get('clients/fixture_1').lrfCodeRotationPending,undefined);
});
