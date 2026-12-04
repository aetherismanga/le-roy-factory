export const RANDAL_RATES = Object.freeze({standard:7, custom:10});
const currency = new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
export const asEuro = cents => currency.format(cents / 100);
export function commissionSplit(total, standard, custom) {
  if (![total,standard,custom].every(Number.isSafeInteger)) throw new Error('Montant invalide.');
  const remainder = total-standard-custom;
  if (remainder && (Math.sign(remainder) !== Math.sign(total) || Math.abs(remainder) > Math.abs(total))) {
    throw new Error('La ventilation dépasse le CA net du compte.');
  }
  const weighted = standard*RANDAL_RATES.standard+custom*RANDAL_RATES.custom;
  return {remainder, fee:Math.sign(weighted)*Math.round(Math.abs(weighted)/100)};
}
