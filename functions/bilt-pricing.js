'use strict';

const { purchasePriceMultiplier, adjustedAmount } = require('./pro-client-pricing.cjs');

const SEGMENT_RATES = {segment_group:5,segment_negoce:10};
const normalize = value => String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,'-');
function segmentFor(client) {
  // The newer explicit CRM classification is authoritative; legacy category
  // is a fallback, not an override of a deliberately reclassified account.
  const category = normalize(client?.categorieActivite) || normalize(client?.sousCategorie);
  if (category==='groupe') return 'segment_group';
  if (category==='negoce-independant') return 'segment_negoce';
  return null;
}
function commercialPricing(client, legacy) {
  const source = segmentFor(client);
  const priceMultiplier = purchasePriceMultiplier(client);
  if (source) return {source, percent:SEGMENT_RATES[source], expiresAt:null, priceMultiplier};
  const percent = [5,10].includes(legacy?.percent) ? legacy.percent : 0;
  return {source:percent?'legacy_offer':'none',percent,expiresAt:legacy?.expiresAt||null,priceMultiplier};
}
function orderPricing(order, legacyDecision) {
  const snapshot = order?.commercialPricing;
  // Use only the server-side snapshot taken from the CRM when the order was placed.
  // Previously saved orders (with no multiplier) keep the prices they agreed to.
  const priceMultiplier = purchasePriceMultiplier({purchasePriceMultiplier:snapshot?.priceMultiplier});
  const source = snapshot?.source;
  if (Object.hasOwn(SEGMENT_RATES,source)) return {source,percent:SEGMENT_RATES[source],priceMultiplier};
  const percent = [5,10].includes(legacyDecision) ? legacyDecision : 0;
  return {source:percent?'legacy_offer':'none',percent,priceMultiplier};
}
const fixed = (x, decimals) => Number(x.toFixed(decimals));
const percentToCents = (value, percent) => Math.round(Math.round(value*100)*(100-percent)/100)/100;
function priceLine(product, quantity, selection = 0) {
  const {percent = 0, source = 'none', priceMultiplier = 1} = typeof selection === 'number' ? {percent:selection} : selection;
  const isTaloxKit=product.ref==='BSA203';
  const excluded=isTaloxKit||product.discountEligible===false;
  const discountPercent=excluded?0:percent;
  const clientPricing={purchasePriceMultiplier:priceMultiplier};
  const netPrice=adjustedAmount(Number(product.net),clientPricing);
  const packageQty=Number(product.packQty||1);
  const unitNet=adjustedAmount(Number(product.unitNet??product.net),clientPricing);
  // The ordered unit is the carton (or kit), not its contents. Apply the rate
  // to that payable amount before rounding; inner pack prices are indicative.
  const segment=Object.hasOwn(SEGMENT_RATES,source);
  const finalUnit=(segment||priceMultiplier!==1)&&!excluded?percentToCents(netPrice,discountPercent):fixed(netPrice*(1-discountPercent/100),4);
  const finalPackageUnit=packageQty>1?Math.round(finalUnit*100/packageQty)/100:finalUnit;
  const packagePriceIndicative=packageQty>1;
  const freeQuantity=isTaloxKit?Math.floor(quantity/10):0;
  return {
    ...product,quantity,net:netPrice,netPrice,unitNet,discountPercent,finalUnit,finalPackageUnit,packagePriceIndicative,freeQuantity,
    deliveredQuantity:quantity+freeQuantity,lineNet:fixed(netPrice*quantity,2),lineFinal:fixed(finalUnit*quantity,2)
  };
}
function catalogFor(catalog, pricing) {
  return {...catalog,products:catalog.products.map(product=>{
    const row=priceLine(product,1,pricing);
    return {...product,net:row.netPrice,unitNet:row.unitNet,finalUnit:row.finalUnit,finalPackageUnit:row.finalPackageUnit,packagePriceIndicative:row.packagePriceIndicative,discountPercent:row.discountPercent};
  })};
}
module.exports={priceLine,segmentFor,commercialPricing,orderPricing,catalogFor};
