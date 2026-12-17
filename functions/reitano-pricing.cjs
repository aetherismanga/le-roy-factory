'use strict';

const {adjustedAmount}=require('./pro-client-pricing.cjs');

const STANDARD_TERMS = new Set([40, 45, 50]);

function validSource(product) {
  return Number.isFinite(product?.sourceHT) && product.sourceHT > 0;
}

// An agent records evidence of the rate agreed for this account, not its
// general LRF price coefficient and not a browser-supplied rate.
function confirmedDiscount(client, today = new Date().toISOString().slice(0, 10)) {
  const agreement = client?.reitanoPricing;
  if (!STANDARD_TERMS.has(agreement?.discountPercent) || agreement.revoked === true) return null;
  if (typeof agreement.evidenceRef !== 'string' || !agreement.evidenceRef.trim()) return null;
  const start = agreement.validFrom;
  const end = agreement.validUntil;
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(start ?? '') || !iso.test(end ?? '') || start > today || end < today) return null;
  return agreement.discountPercent;
}

function purchaseAmount(product, discountPercent, client) {
  // Extracted estimates must never flow to a purchase order until the exact
  // supplier row (reference + finish) is reconciled visually.
  if (!validSource(product) || product.verifiedTariff2026 !== true || !STANDARD_TERMS.has(discountPercent)) return null;
  const sourceCents = Math.round(product.sourceHT * 100);
  return adjustedAmount(Math.round(sourceCents * (100 - discountPercent) / 100) / 100,client);
}

function pricesFor(products, discountPercent, client) {
  return Object.fromEntries(Object.values(products).flatMap(product => {
    const price = purchaseAmount(product, discountPercent, client);
    return price === null ? [] : [[product.key, price]];
  }));
}

module.exports = { validSource, confirmedDiscount, purchaseAmount, pricesFor };
