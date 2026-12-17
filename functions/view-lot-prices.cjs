'use strict';
const {adjustedAmount}=require('./pro-client-pricing.cjs');
const validAmount=amount=>Number.isFinite(amount)&&amount>0&&amount<=10000;
function validatePromoPrices(data){
  if(data?.version!==1||!validAmount(data.eliosR11)||!data.view||Array.isArray(data.view)||typeof data.view!=='object')throw new Error('Tarif promotionnel indisponible.');
  const rows=Object.entries(data.view);
  if(!rows.length||rows.length>300||rows.some(([id,amount])=>!/^[a-z0-9][a-z0-9-]{0,80}$/.test(id)||['constructor','prototype'].includes(id)||!validAmount(amount)))throw new Error('Lignes promotionnelles invalides.');
  return data;
}
function viewLotPrices(data,client){
  return Object.fromEntries(Object.entries(validatePromoPrices(data).view).map(([id,amount])=>[id,adjustedAmount(amount,client)]));
}
module.exports={validatePromoPrices,viewLotPrices};
