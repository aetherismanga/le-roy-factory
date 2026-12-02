import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyClientToken,createAgentTariffsHandler} from '../shared/lrf-server/agent-tariffs.mjs';
import {commercialReference} from '../shared/lrf-server/commercial-reference.mjs';
import {localServices} from './fixtures/pro-client-session.mjs';

test('the verified session exposes the current CRM factor and ignores a browser price override',async()=>{
  const h=localServices(),record=h.records.get('clients').get('local-client');
  record.purchasePriceMultiplier=1.8;
  const login=await h.login({codeClient:'LRF-99998',departement:'34',purchasePriceMultiplier:1});
  assert.equal(login.body.client.purchasePriceMultiplier,1.8);
  const verified=await verifyClientToken(login.body.sessionToken,{request:h.request});
  assert.equal(verified.purchasePriceMultiplier,1.8);
  record.purchasePriceMultiplier=1;
  const changed=await verifyClientToken(login.body.sessionToken,{request:h.request});
  assert.equal(changed.purchasePriceMultiplier,undefined);
});

test('VIEW and La Fenice use the live client factor; Elios is adjusted once by its own authority',async()=>{
  const view=[{productId:'TEST',proDetail:10,proPalette:8,proPrice:12,packArea:1.44}];
  const handler=createAgentTariffsHandler({verify:async()=>null,verifyClient:async()=>({allowedPartners:['elios-ceramica','view-ceramica','la-fenice'],expiresAt:Date.now()+60000,purchasePriceMultiplier:1.8}),read:async()=>({view}),readFenice:async()=>({fenice:[{amount:10,page:1,description:'Synthetic',format:'60x60',unit:'m²'}]}),readElios:async()=>({elios:{test:{amount:18}},eliosExact:{TEST:18},eliosRevision:'2026-10-20'})});
  const response=()=>({setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});
  const req=action=>({method:'POST',headers:{origin:'https://leroyfactory.fr'},body:{action,purchasePriceMultiplier:1}});
  let res=response();await handler(req('bootstrap'),res);
  assert.equal(res.body.view[0].proDetail,18);assert.equal(res.body.view[0].proPalette,14.4);assert.equal(res.body.view[0].proPrice,21.6);assert.equal(res.body.view[0].packArea,1.44);
  assert.equal(res.body.elios.test.amount,18);assert.equal(res.body.eliosExact.TEST,18);assert.equal(view[0].proDetail,10);
  res=response();await handler(req('fenice'),res);assert.equal(res.body.fenice[0].amount,18);
});

test('purchase-bearing composition codes use adjusted integer cents for the verified client only',()=>{
  const quote={proHT:66888,rows:[],pricingUnavailable:false};
  const identity={client:{codeClient:'LRF-12345'},randalAllowed:true,purchasePriceMultiplier:1.8};
  const result=commercialReference(identity,quote);
  assert.equal(result.privateCode,'LRF-12345-1203.98.00');assert.equal(result.proHT,null);assert.deepEqual(result.proRows,[]);
  assert.equal(commercialReference({...identity,purchasePriceMultiplier:1},quote).privateCode,'LRF-12345-668.88.00');
  assert.equal(commercialReference({...identity,isAdmin:true},quote).proHT,66888);
  assert.equal(quote.proHT,66888);
});
