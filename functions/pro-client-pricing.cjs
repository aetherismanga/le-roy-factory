'use strict';

// Call only with a CRM record or a profile returned by the live session
// authority. Request bodies and browser-stored profiles are never authoritative.
function purchasePriceMultiplier(client) {
  const value = client?.purchasePriceMultiplier;
  return typeof value === 'number' && Number.isFinite(value) && value >= .01 && value <= 10 ? value : 1;
}

function adjustedAmount(value, client, decimals = 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return value;
  const factor = purchasePriceMultiplier(client);
  if (factor === 1) return value;
  const scale = 10 ** decimals;
  return Math.round((value * factor + Number.EPSILON) * scale) / scale;
}

function adjustedPrices(prices, client, decimals = 2) {
  return Object.fromEntries(Object.entries(prices).map(([key, value]) => [key, adjustedAmount(value, client, decimals)]));
}

function adjustedFields(value, client, fields) {
  if (Array.isArray(value)) return value.map(item => adjustedFields(item, client, fields));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key,
    Object.hasOwn(fields, key) ? adjustedAmount(item, client, fields[key]) : adjustedFields(item, client, fields)]));
}

function adjustedEliosRates(data, client) {
  if (purchasePriceMultiplier(client) === 1) return data;
  const elios = Object.fromEntries(Object.entries(data.elios).map(([key, row]) => {
    const amount = adjustedAmount(row.amount, client);
    let label = row.label;
    if (typeof label === 'string' && typeof row.amount === 'number') {
      // Only a monetary token is replaced, never a format, SKU or tariff code.
      label = label.replace(/\d[\d\s.,]*\s*€/g, amount.toLocaleString('fr-FR', {minimumFractionDigits:2, maximumFractionDigits:2}) + ' €');
    }
    return [key, {...row, amount, ...(label === undefined ? {} : {label})}];
  }));
  return {...data, elios, eliosExact:adjustedPrices(data.eliosExact, client)};
}

module.exports = {purchasePriceMultiplier, adjustedAmount, adjustedPrices, adjustedEliosRates, adjustedFields};
