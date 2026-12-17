'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {createHash}=require('node:crypto');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../tariff-access.js'),'utf8');
const readSite=file=>fs.readFileSync(path.join(__dirname,'../..',file),'utf8');

function handler({client=null,agent=null,propamsaData=null,promoData={version:1,eliosR11:10,view:{fixture:12}}}={}){
  const module={exports:{}};
  const bytes=Buffer.from(JSON.stringify(propamsaData||promoData));
  const file={exists:async()=>[true],download:async()=>[bytes]};
  const mock={
    'firebase-functions/v2/https':{onRequest:(_options,fn)=>fn},
    'firebase-admin':{firestore:()=>({}),storage:()=>({bucket:()=>({file:()=>file})})},
    'google-auth-library':{},
    './auth':{getAgentFromRequest:async()=>agent},
    './pro-session':{clientFromSessionToken:async token=>token==='test-session'&&client?{client}:null},
    './lrf-analytics-core':{writeClientActivity:async()=>{}},
    './pro-client-access.cjs':{findEligibleProClient:async()=>null},
    './elios-tariff-release.cjs':{},
    './view-lot-prices.cjs':require('../view-lot-prices.cjs'),
    './pro-client-pricing.cjs':require('../pro-client-pricing.cjs')
  };
  // Replace only the stored source hash for the synthetic tariff fixture.
  const hash=createHash('sha256').update(bytes).digest('hex');
  const source=propamsaData?src.replace(/("propamsa-net-2026":.*?"pdfSha256": ")[0-9a-f]{64}(")/,(_,a,b)=>a+hash+b):src.replace(/(const PROMO_SOURCE=[\s\S]*?pdfSha256:')[0-9a-f]{64}(')/,(_,a,b)=>a+hash+b);
  vm.runInNewContext(source,{module,Buffer,console,require(name){return Object.hasOwn(mock,name)?mock[name]:require(name);}});
  return async (tariffId,sessionToken='test-session',extra={})=>{
    const state={status:200,headers:{}};
    const res={set(k,v){state.headers[k]=v;return this;},status(n){state.status=n;return this;},json(data){state.data=data;return this;},send(data){state.data=data;return this;}};
    await module.exports.getTariffPdf({method:'POST',headers:{origin:'https://leroyfactory.fr'},body:{tariffId,sessionToken,...extra}},res);
    return state;
  };
}

test('ELIOS promo uses verified partner and authoritative HT factor, not request pricing',async()=>{
  const id='elios-r11-promo-prices';
  const client={partenaires:['Elios Ceramica'],purchasePriceMultiplier:1.8};
  const personal=await handler({client})(id,'test-session',{purchasePriceMultiplier:.2,unitHT:1});
  assert.equal(personal.data.unitHT,18);
  assert.match(personal.headers['Cache-Control'],/private, no-store/);
  assert.equal((await handler({client})(id,'incorrect')).status,401);
  assert.equal((await handler({client:{partenaires:['View Ceramica']}})(id)).status,403);
  assert.equal((await handler({client:{...client,purchasePriceMultiplier:1}})(id)).data.unitHT,10);
  assert.equal((await handler({agent:{uid:'agent'},client})(id)).data.unitHT,10);
  assert.doesNotMatch(readSite('elios-rentree-r11-2026.html'),/\b8,00\s*€/);
});

test('Propamsa returns only adjusted cents without modifying the source or default price',async()=>{
  const id='propamsa-net-2026';
  const propamsaData={version:1,effectiveDate:'2026-07-01',currency:'EUR',rows:[['P0020','Fixture','colle',1295,'Sac de 25 kg']]};
  const client={partenaires:['Propamsa'],purchasePriceMultiplier:1.8};
  const personal=await handler({client,propamsaData})(id);
  assert.equal(personal.status,200);
  assert.equal(personal.data.rows[0][3],2331);
  assert.equal((await handler({agent:{uid:'agent'},propamsaData})(id)).data.rows[0][3],1295);
  assert.equal((await handler({client,propamsaData})(id,'incorrect')).status,401);
  assert.equal((await handler({client:{partenaires:[]},propamsaData})(id)).status,403);
  assert.equal(propamsaData.rows[0][3],1295);
});

test('expired Fenice promotion pages no longer embed net rates or an active participation form',()=>{
  const archive=readSite('promo-fenice-participation.html');
  assert.match(archive,/10 novembre 2026/);
  assert.doesNotMatch(archive,/baseProducts|<input|mailto:|data-price/);
  assert.doesNotMatch(readSite('promo-cersaie.html'),/data-price=|promo-fenice-participation\.html/);
});
