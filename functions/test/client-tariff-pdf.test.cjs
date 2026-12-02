'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {PDFDocument}=require('pdf-lib');
const sources=require('../client-tariff-sources.json');
const {renderClientTariff}=require('../client-tariff-pdf.cjs');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const client={purchasePriceMultiplier:1.8};

test('ordinary clients and agents retain the original PDF without reading personalized resources',async()=>{
  const original=Buffer.from('%PDF-synthetic-original');
  const result=await renderClientTariff(original,'synthetic',null,{read(){throw Error('must not read');}});
  assert.equal(result.bytes,original);assert.equal(result.factor,1);
});

test('only a pinned original plus the matching private redacted template can produce a client PDF',async()=>{
  const document=await PDFDocument.create();document.addPage([600,800]);
  const template=Buffer.from(await document.save()),original=Buffer.from('%PDF-synthetic-prices');
  const digest=sha(original),manifest={version:1,sourceSha256:digest,templateSha256:sha(template),pages:1,entries:[{page:0,rect:[450,100,480,112],amount:100,size:10,font:'Helvetica',color:0,baseline:110}]};
  sources.synthetic={sha256:digest,mode:'money',count:1};
  const read=async path=>path.endsWith('.json')?Buffer.from(JSON.stringify(manifest)):template;
  try{
    const result=await renderClientTariff(original,'synthetic',client,{read});
    assert.equal(result.factor,1.8);assert.equal(result.sourceSha256,digest);
    const parsed=await PDFDocument.load(result.bytes);assert.equal(parsed.getPageCount(),1);assert.equal(parsed.getSubject(),'Tarif professionnel personnalisé');
    await assert.rejects(renderClientTariff(Buffer.from('%PDF-different-revision'),'synthetic',client,{read}),/revision/);
    manifest.templateSha256='0'.repeat(64);await assert.rejects(renderClientTariff(original,'synthetic',client,{read}),/layout/);
    manifest.templateSha256=sha(template);manifest.entries[0].page=99;await assert.rejects(renderClientTariff(original,'synthetic',client,{read}),/cell/);
  }finally{delete sources.synthetic;}
});
