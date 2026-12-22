'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {createHash}=require('node:crypto');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../tariff-access.js'),'utf8');
const readSite=file=>fs.readFileSync(path.join(__dirname,'../..',file),'utf8');

function handler({client=null,agent=null,propamsaData=null,documentPdf=null,glueData=null,now='2026-12-17T13:45:00Z',promoData={version:1,eliosR11:10,view:{fixture:12}}}={}){
  const module={exports:{}};
  const bytes=documentPdf||Buffer.from(JSON.stringify(propamsaData||promoData));
  const glue=require('../propamsa-glue-release.cjs');
  const glueBytes=glueData?Buffer.from(JSON.stringify(glueData)):null;
  const file={exists:async()=>[true],download:async()=>[bytes]};
  const overlayFile={exists:async()=>[true],download:async()=>{
    if(!glueBytes)throw Error('Missing fixture overlay');return [glueBytes];
  }};
  const clock=class extends Date{static now(){return Date.parse(now);}};
  const mock={
    'firebase-functions/v2/https':{onRequest:(_options,fn)=>fn},
    'firebase-admin':{firestore:()=>({}),storage:()=>({bucket:()=>({file:key=>key===glue.GLUE_SOURCE.storagePath?overlayFile:file})})},
    'google-auth-library':{},
    './auth':{getAgentFromRequest:async()=>agent},
    './pro-session':{clientFromSessionToken:async token=>token==='test-session'&&client?{client}:null},
    './lrf-analytics-core':{writeClientActivity:async()=>{}},
    './pro-client-access.cjs':{findEligibleProClient:async()=>null},
    './elios-tariff-release.cjs':{},
    './view-lot-prices.cjs':require('../view-lot-prices.cjs'),
    './propamsa-glue-release.cjs':{...glue,GLUE_SOURCE:{...glue.GLUE_SOURCE,pdfSha256:glueBytes?createHash('sha256').update(glueBytes).digest('hex'):glue.GLUE_SOURCE.pdfSha256}},
    './pro-client-pricing.cjs':require('../pro-client-pricing.cjs')
  };
  // Replace only the stored source hash for the synthetic tariff fixture.
  const hash=createHash('sha256').update(bytes).digest('hex');
  const source=documentPdf?src.replace(/("propamsa-(?:public-202[67]|depart-usine-2026)":.*?"pdfSha256": ")[0-9a-f]{64}(")/g,(_,a,b)=>a+hash+b):propamsaData?src.replace(/("propamsa-net-2026":.*?"pdfSha256": ")[0-9a-f]{64}(")/,(_,a,b)=>a+hash+b):src.replace(/(const PROMO_SOURCE=[\s\S]*?pdfSha256:')[0-9a-f]{64}(')/,(_,a,b)=>a+hash+b);
  vm.runInNewContext(source,{module,Buffer,console,Date:clock,require(name){return Object.hasOwn(mock,name)?mock[name]:require(name);}});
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

test('Molins keeps live prices until the French cutoff, then updates glue before client adjustment',async()=>{
  const id='propamsa-net-2026',client={partenaires:['Propamsa'],purchasePriceMultiplier:1.8};
  const glueData={version:1,effectiveDate:'2027-02-01',currency:'EUR',rows:[
    ['P0020',1000,1050],['P1171',2000,null],
    ...Array.from({length:23},(_,i)=>['P'+String(8510+i).padStart(4,'0'),1200,1230])
  ]};
  const propamsaData={version:1,effectiveDate:'2026-07-01',currency:'EUR',rows:[
    ['P0020','Fixture','colle',450,'Sac de 25 kg'],
    ['P1171','Fixture','colle',900,'Sac de 25 kg'],
    ['P0555','Joint','joint',300,'Carton']
  ]};
  const before=await handler({client,propamsaData,glueData,now:'2027-01-31T22:59:59Z'})(id,'test-session',{previewGlue2027:true});
  assert.equal(before.data.rows[0][3],810);
  assert.equal(before.data.glueEffectiveDate,undefined);
  assert.equal(before.data.rows.length,3);
  const next=await handler({client,propamsaData,glueData,now:'2027-01-31T23:00:00Z'})(id);
  assert.equal(next.data.glueEffectiveDate,'2027-02-01');
  assert.equal(next.data.rows.find(x=>x[0]==='P0020')[3],851);
  assert.equal(next.data.rows.find(x=>x[0]==='P0555')[3],540);
  assert.ok(next.data.unpricedGlue.includes('P1171'));
  assert.ok(!next.data.rows.some(x=>x[0]==='P1171'));
  const preview=await handler({agent:{uid:'agent'},propamsaData,glueData})(id,null,{previewGlue2027:true});
  assert.equal(preview.data.glueCount,1);
  assert.equal(preview.data.rows,undefined);
});


test('Molins official PDFs use the verified session and private agent conditions never go to clients',async()=>{
 const documentPdf=Buffer.from('%PDF-1.7\nSynthetic fixture');
 const client={partenaires:['Propamsa'],purchasePriceMultiplier:1.8};
 for(const id of ['propamsa-public-2026','propamsa-public-2027']){
  const result=await handler({client,documentPdf})(id);assert.equal(result.status,200);assert.equal(result.data,documentPdf);assert.equal(result.headers['Content-Type'],'application/pdf');assert.match(result.headers['Cache-Control'],/private, no-store/);
  assert.equal((await handler({client,documentPdf})(id,'incorrect')).status,401);assert.equal((await handler({client:{partenaires:[]},documentPdf})(id)).status,403);
 }
 const condition='propamsa-depart-usine-2026';assert.equal((await handler({client,documentPdf})(condition)).status,403);assert.equal((await handler({agent:{uid:'agent'},documentPdf})(condition)).data,documentPdf);
 assert.equal((await handler({agent:{uid:'agent'},documentPdf})('propamsa-franco-camion-2026')).status,404);
});
