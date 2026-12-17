'use strict';

const crypto = require('node:crypto');

const CARLES = 'carlesb@biltbs.com';
const JEROME = 'jerome@leroyfactory.fr';
const CORYNE = 'coryne@leroyfactory.fr';
const CC = Object.freeze([JEROME,CORYNE]);
const SHIPPING_EMAIL = Object.freeze({to:CARLES,from:JEROME,replyTo:CC.join(', ')});
const SHIPMENT_FROM = {name:'Jérôme & Coryne - Le Roy Factory',address:JEROME};

const ADDRESS_FIELDS = Object.freeze({street:180,complement:120,postalCode:20,city:100,country:80});
const REQUIRED = ['street','postalCode','city','country'];
const ISO_COUNTRY_NAME = new Intl.DisplayNames(['fr'],{type:'region'});

function cleanLine(value,limit) {
  return typeof value==='string' ? value.trim().replace(/\s+/gu,' ').slice(0,limit) : '';
}

function deliveryLabel(address) {
  if (!address) return '';
  const country = /^[A-Z]{2}$/.test(address.country||'') ? ISO_COUNTRY_NAME.of(address.country) : address.country;
  return [address.street,address.complement,[address.postalCode,address.city].filter(Boolean).join(' '),country].filter(Boolean).join(', ');
}

function crmDeliveryAddress(client) {
  const values = {
    street:client.adresse||client.address||'',
    complement:client.complementAdresse||client.addressComplement||'',
    postalCode:client.codePostal||client.cp||'',
    city:client.ville||client.city||'',
    country:client.pays||client.country||''
  };
  const clean=Object.fromEntries(Object.entries(ADDRESS_FIELDS).map(([field,limit])=>[field,cleanLine(values[field],limit)]));
  return deliveryLabel(clean)?clean:null;
}

function badRequest(message) {return Object.assign(new Error(message),{status:400});}

function deliveryOverride(raw) {
  if (raw==null) return null;
  if (typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(key=>!Object.hasOwn(ADDRESS_FIELDS,key)))
    throw badRequest('Adresse de livraison invalide.');
  const result={};
  for (const [field,limit] of Object.entries(ADDRESS_FIELDS)) {
    const value=raw[field]??'';
    if(typeof value!=='string'||value.trim().length>limit||/[\u0000-\u001f\u007f]/u.test(value))
      throw badRequest('Vérifiez les champs de l’adresse de livraison et leur longueur.');
    result[field]=cleanLine(value,limit);
  }
  if(REQUIRED.some(field=>!result[field])) throw badRequest('Renseignez la rue, le code postal, la ville et le pays de livraison.');
  return result;
}

function orderFulfilment(order) {
  const deliveryAddress=order.deliveryAddress??order.customer?.deliveryAddress??null;
  return {
    deliveryAddress,
    deliveryAddressLabel:deliveryLabel(deliveryAddress)||cleanLine(order.customer?.adresse,420),
    note:typeof order.note==='string'?order.note.slice(0,800):''
  };
}

function fulfilmentHtml(order,escape) {
  const {deliveryAddressLabel,note}=orderFulfilment(order);
  return (deliveryAddressLabel?`<p><strong>Adresse de livraison :</strong> ${escape(deliveryAddressLabel)}</p>`:'')
    +(note?`<p><strong>Commentaire :</strong> ${escape(note).replace(/\r?\n/g,'<br>')}</p>`:'');
}

function fingerprint(input) {return crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex');}
function acceptedRetry(prior,requestFingerprint) {
  if(prior.requestFingerprint && prior.requestFingerprint!==requestFingerprint)
    throw Object.assign(new Error('Ce numéro de confirmation correspond à une autre commande. Vérifiez l’historique avant de confirmer.'),{status:409});
  return prior.status==='sent'||prior.status==='pending_approval';
}

function verifyCheckoutReview(payload,clientId,cents,required) {
  if((required||payload.expectedClientId!=null)&&payload.expectedClientId!==clientId)
    throw Object.assign(new Error('Le compte client a changé. Vérifiez la commande.'),{status:409});
  if((required||payload.expectedTotalCents!=null)&&(!Number.isSafeInteger(payload.expectedTotalCents)||payload.expectedTotalCents!==cents))
    throw Object.assign(new Error('Le tarif a changé. Rechargez et vérifiez le panier.'),{status:409});
}

module.exports={CARLES,JEROME,CC,SHIPPING_EMAIL,SHIPMENT_FROM,crmDeliveryAddress,deliveryOverride,deliveryLabel,orderFulfilment,fulfilmentHtml,fingerprint,acceptedRetry,verifyCheckoutReview};
