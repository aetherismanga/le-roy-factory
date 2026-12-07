'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const registry=require('../view-lots-request-registry.json');
const {RECIPIENTS,checkedRequest,customer,createHandler}=require('../view-lots-request-core.cjs');
const good=()=>({requestId:randomUUID(),items:[{id:'digione-perla-60x90',mode:'palette',palettes:3}],comment:'Livraison à confirmer'});
const client={client:{id:'synthetic',codeClient:'LRF-00001',societe:'Client de test',departement:'34',partenaires:['view-ceramica'],email:'test@example.invalid'}};
test('reserved Corso and other unavailable lots cannot be submitted from stale drafts',()=>{
 for(const id of ['corso-avorio-60x90','corso-avorio-60x60','blois-antracite-90x90']){
  assert.throws(()=>checkedRequest({...good(),items:[{id,mode:'lot'}]},registry),err=>err.status===409);
 }
 assert.throws(()=>checkedRequest({...good(),items:[{id:'toString',mode:'lot'}]},registry),/inconnue/);
});
test('canonical registry ignores client-supplied descriptions, limits pallets, and groups promo minimum',()=>{
 const body=good();body.items[0].name='falsifié';body.items[0].m2Pal=99;
 const [row]=checkedRequest(body,registry).rows;
 assert.equal(row.name,'PERLA');assert.equal(row.m2Pal,51.84);assert.equal(row.pallets,3);
 for(const pallets of [100,1.5,-1,'2'])assert.throws(()=>checkedRequest({...body,items:[{...body.items[0],palettes:pallets}]},registry),/invalide/);
 const item={id:'promo-tibur-30x60',mode:'palette',palettes:1};
 assert.throws(()=>checkedRequest({...body,items:[item]},registry),/deux palettes/);
 assert.equal(checkedRequest({...body,items:[item,{...item,id:'promo-tibur-60x60'}]},registry).rows.length,2);
});
test('only authenticated VIEW clients or verified agents may create a request',()=>{
 assert.throws(()=>customer(null),e=>e.status===401);
 assert.throws(()=>customer({client:{...client.client,partenaires:['elios']}}),e=>e.status===403);
 assert.equal(customer(client).email,'test@example.invalid');
 assert.equal(customer({agent:{uid:'verified-agent',email:'agent@example.invalid'}}).key,'agent:verified-agent');
});
function simulator({accepted=[...RECIPIENTS],identity=client}={}){
 const seen=new Set(),calls=[];
 const handler=createHandler({registry,authenticate:async()=>identity,reserve:async id=>seen.has(id)?'accepted':'reserved',complete:async id=>{seen.add(id);},send:async mail=>{calls.push(mail);return {accepted,messageId:'synthetic'};}});
 async function invoke(body,origin='https://leroyfactory.fr'){
  const res={code:200,headers:{},set(k,v){this.headers[k]=v;},status(c){this.code=c;return this;},json(v){this.body=v;return this;},send(){return this;}};
  await handler({body,method:'POST',headers:{origin}},res);
  return res;
 }
 return {invoke,calls};
}
test('synthetic send has fixed supplier recipients, real identity and idempotent acknowledgment',async()=>{
 const {invoke,calls}=simulator(),body={...good(),to:'wrong@example.invalid',sender:'wrong@example.invalid',comment:'Unique demande'};
 const a=await invoke(body),b=await invoke(body);
 assert.equal(a.body.status,'smtp_accepted');assert.equal(b.body.repeated,true);assert.equal(calls.length,1);
 assert.deepEqual(calls[0].to,RECIPIENTS);assert.equal(calls[0].replyTo,'test@example.invalid');assert.match(calls[0].text,/ne vaut pas réservation/);
});
test('partial response is never presented as success; unauthorized origins make no sends',async()=>{
 const partial=simulator({accepted:[RECIPIENTS[0]]});
 const a=await partial.invoke(good());assert.equal(a.code,502);assert.equal(a.body.success,false);
 const unauth=simulator({identity:null});
 assert.equal((await unauth.invoke(good())).code,401);assert.equal(unauth.calls.length,0);
 assert.equal((await partial.invoke(good(),'https://wrong.example.invalid')).code,403);assert.equal(partial.calls.length,1);
});
