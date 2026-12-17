'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {viewLotPrices}=require('../view-lot-prices.cjs');
const root=path.join(__dirname,'../..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

const fixture={version:1,eliosR11:10,view:{'fixture-30x60':17.2,'fixture-60x90':20}};
test('VIEW prices apply the CRM factor exactly once to every base and promo line',()=>{
 const ordinary=viewLotPrices(fixture),adjusted=viewLotPrices(fixture,{purchasePriceMultiplier:1.8});
 assert.deepEqual(adjusted,{'fixture-30x60':30.96,'fixture-60x90':36});
 assert.equal(ordinary['fixture-30x60'],17.2);
 assert.deepEqual(viewLotPrices(fixture,{purchasePriceMultiplier:1}),ordinary);
 assert.deepEqual(viewLotPrices(fixture,{purchasePriceMultiplier:'1.8'}),ordinary);
 assert.throws(()=>viewLotPrices(undefined,{purchasePriceMultiplier:1.8}));
 assert.throws(()=>viewLotPrices({...fixture,view:{bad:-1}}));
});

test('VIEW static HTML carries no base prices; availability request contains no prices',()=>{
 const page=read('view-lots-septembre-2026.html'), request=read('view-lots-demande.html');
 assert.doesNotMatch(page,/\bprice:\s*["']/);
 const ids=[...page.matchAll(/\bid:(["'])([a-z0-9-]+)\1/g)].map(match=>match[2]);
 assert.equal(new Set(ids).size,30);
 assert.doesNotMatch(request,/Tarif promo :|\bitem\.price\b|\bl\.price\b/);
 assert.match(page,/revision!==priceRequest/);
 assert.match(page,/priceLabel\(offer\.id\)/);
 assert.match(page,/priceLabel\(l\.id\)/);
 new vm.Script(page.match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
});

test('VIEW price route authorizes agent or current VIEW-entitled client and fails closed',async()=>{
 const source=read('functions/tariff-access.js');
 const start=source.indexOf("    if(tariffId==='view-lots-prices')");
 const end=source.indexOf('    const def=Object.hasOwn(TARIFFS',start);
 assert.ok(start>=0&&end>start,'price branch must exist before generic PDF routing');
 async function request({sessionToken,client,agent=false}={}){
  const res={headers:{},code:200,set(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(body){this.body=body;return this}};
  const req={body:{purchasePriceMultiplier:0.1}};
  const handler=vm.runInNewContext('(async()=>{'+source.slice(start,end)+'})',{
   tariffId:'view-lots-prices',res,req,sessionToken,
   readPromoPrices:async()=>fixture,clientFromSessionToken:async()=>client?{client}:null,getAgentFromRequest:async()=>agent,
   clientCanAccess:(c,p)=>c.partenaires.includes(p),require:p=>{assert.equal(p,'./view-lot-prices.cjs');return {viewLotPrices};},
  });
  return handler();
 }
 assert.equal((await request()).code,401);
 assert.equal((await request({sessionToken:'expired',agent:true})).code,401);
 assert.equal((await request({sessionToken:'valid',client:{partenaires:['bilt']}})).code,403);
 assert.equal((await request({agent:true})).body.prices['fixture-30x60'],17.2);
 const adjusted=await request({sessionToken:'valid',agent:true,client:{partenaires:['view-ceramica'],purchasePriceMultiplier:1.8}});
 assert.equal(adjusted.body.prices['fixture-30x60'],30.96);
 assert.equal(adjusted.headers['Cache-Control'],'private, no-store, max-age=0');
 assert.doesNotMatch(JSON.stringify(adjusted.body),/\b11\.9\b/);
});
