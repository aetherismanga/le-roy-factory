'use strict';
const {createHash}=require('node:crypto');
const {purchasePriceMultiplier,adjustedAmount}=require('./pro-client-pricing.cjs');
const DNA_TEXT_SHA256='c434f175f92ca4f973559157103bf8f9efe26dc52eda65373be84c7887934293';
function adjustedTariffText(text,client){
  return text.replace(/(?<![\w.,])\d+(?:\.\d{3})*,\d{2}(?![\w.,])/g,(token,index)=>{
    const adjacent=text.slice(Math.max(0,index-2),index)+text.slice(index+token.length,index+token.length+2);
    if(/[x×%]/i.test(adjacent))return token;
    return adjustedAmount(Number(token.replaceAll('.','').replace(',','.')),client).toFixed(2).replace('.',',');
  });
}
function clientDnaText(bytes,client){
  if(purchasePriceMultiplier(client)===1)return bytes;
  if(createHash('sha256').update(bytes).digest('hex')!==DNA_TEXT_SHA256)throw Error('Personalized DNA revision unavailable');
  return Buffer.from(adjustedTariffText(bytes.toString('utf8'),client),'utf8');
}
module.exports={clientDnaText,adjustedTariffText};
