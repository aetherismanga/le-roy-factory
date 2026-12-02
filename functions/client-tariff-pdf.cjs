'use strict';
const {createHash}=require('node:crypto');
const {PDFDocument,rgb}=require('pdf-lib');
const {purchasePriceMultiplier,adjustedAmount}=require('./pro-client-pricing.cjs');
const sources=require('./client-tariff-sources.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const PREFIX='private-tariffs/client-pricing-v1/';

async function privateBytes(bucket,path,maxBytes){
  const file=bucket.file(path),[metadata]=await file.getMetadata();
  if(!(Number(metadata.size)>0&&Number(metadata.size)<=maxBytes)||metadata.metadata?.firebaseStorageDownloadTokens)throw Error('Invalid private tariff object');
  const [bytes]=await bucket.file(path,{generation:metadata.generation}).download({validation:'crc32c'});
  if(bytes.length!==Number(metadata.size))throw Error('Invalid private tariff length');
  return bytes;
}

async function renderClientTariff(original,tariffId,client,{read}={}){
  const factor=purchasePriceMultiplier(client),sourceSha256=sha(original);
  if(factor===1)return {bytes:original,sourceSha256,factor};
  const spec=sources[tariffId];
  if(!spec||sourceSha256!==spec.sha256)throw Error('Personalized tariff revision unavailable');
  if(spec.mode==='no-prices')return {bytes:original,sourceSha256,factor};
  const [manifestBytes,template]=await Promise.all([read(PREFIX+sourceSha256+'/layout.json',4*1024*1024),read(PREFIX+sourceSha256+'/template.pdf',40*1024*1024)]);
  const manifest=JSON.parse(manifestBytes.toString('utf8'));
  if(manifest.version!==1||manifest.sourceSha256!==sourceSha256||manifest.templateSha256!==sha(template)||!Array.isArray(manifest.entries)||manifest.entries.length!==spec.count)throw Error('Invalid personalized tariff layout');
  const document=await PDFDocument.load(template,{updateMetadata:false}),pages=document.getPages(),fonts=new Map();
  if(pages.length!==manifest.pages)throw Error('Invalid personalized tariff pagination');
  for(const item of manifest.entries){
    if(!Number.isInteger(item.page)||!pages[item.page]||!Number.isFinite(item.amount)||item.amount<0||!Number.isFinite(item.size)||item.size<=0||item.size>100||!Number.isFinite(item.baseline)||!Array.isArray(item.rect)||item.rect.length!==4||!item.rect.every(Number.isFinite)||!['Helvetica','Times-Roman'].includes(item.font))throw Error('Invalid personalized tariff cell');
    if(!fonts.has(item.font))fonts.set(item.font,await document.embedFont(item.font));
    const font=fonts.get(item.font),page=pages[item.page],value=adjustedAmount(item.amount,client);
    const text=value.toFixed(2).replace('.',','),width=item.rect[2]-item.rect[0];
    const size=Math.min(item.size,width/font.widthOfTextAtSize(text,item.size)*item.size);
    const color=Number(item.color)||0;
    const box=page.getCropBox();
    page.drawText(text,{x:box.x+item.rect[2]-font.widthOfTextAtSize(text,size),y:box.y+box.height-item.baseline,size,font,color:rgb((color>>16&255)/255,(color>>8&255)/255,(color&255)/255)});
  }
  document.setTitle('Tarif professionnel HT');
  document.setSubject('Tarif professionnel personnalisé');
  return {bytes:Buffer.from(await document.save()),sourceSha256,factor};
}

async function clientTariffPdf(bucket,original,tariffId,client){
  return renderClientTariff(original,tariffId,client,{read:(path,max)=>privateBytes(bucket,path,max)});
}
module.exports={clientTariffPdf,renderClientTariff,PREFIX};
