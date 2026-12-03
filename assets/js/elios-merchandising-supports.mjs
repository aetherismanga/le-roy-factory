const imageDirectory = 'assets/img/elios-merchandising-2027/socles/';

const supports = new Map([
  ['E99127', ['Socle modulaire', 'Panneaux 60 × 120 cm · 12 logements']],
  ['E99159', ['Présentoir 60 × 120 cm', 'Panneaux 60 × 120 cm · 12 logements']],
  ['E99030', ['Présentoir double face 60 × 120 cm', 'Panneaux 60 × 120 cm · 5 logements']],
  ['E99154', ['Présentoir double face 100 × 100 cm', 'Panneaux 100 × 100 cm · 6 logements']],
  ['E99023', ['Présentoir 100 × 100 cm', 'Panneaux 100 × 100 cm · 5 logements · Selon disponibilité']],
  ['E99128', ['Présentoir double face 120 × 120 cm', 'Panneaux 120 × 120 cm · 6 logements']],
  ['E99113', ['Socle extérieur 20 mm', 'Carreaux de 20 mm · 6 logements']],
  ['E99157', ['Présentoir de comptoir Mysterium', 'Échantillons 10 × 20 cm']]
]);

const kitLabels = new Map([
  ['EDNS01', 'Kit Dynasty 3D Honed · 60 × 120 et 30 × 30 cm · R10B'],
  ['EDNS14', 'Kit de décors Dynasty · 30 × 30 cm']
]);

// Paired references shown together by the manufacturer, Merchandising Elios 2027.
// Pages with several groups are matched by the printed kit, never by the entire page.
const compatibility = new Map([
  ...['EALL12', 'EBRK35', 'EDLM13', 'EMLQ13', 'EMST05'].map(reference =>
    [reference, ['E99127', 'E99159', 'E99030']]),
  ...['ECRT13', 'EDNS01', 'EDNS14', 'EMNB01', 'ESDM28', 'ESDM29', 'ESDM49', 'ESHL01', 'ESLT10', 'EVNR15'].map(reference =>
    [reference, ['E99127', 'E99159']]),
  ...['EBRK30', 'EBRK34'].map(reference => [reference, ['E99154', 'E99023']]),
  ...['E99161', 'EMNB06', 'ESDM32'].map(reference => [reference, ['E99128']]),
  ...['EDSG09', 'ESLT19', 'EMLQ14', 'EBRK26', 'EBRK31', 'EDLM17', 'ERMA06', 'ESDM18', 'EMNB07'].map(reference =>
    [reference, ['E99113']]),
  ['ESTI01', ['E99159']]
]);

export const isMerchandisingSupport = product => supports.has(product?.reference);

export function merchandisingPresentation(product) {
  const support = supports.get(product?.reference);
  if (support) {
    const [supportLabel, supportDetails] = support;
    const image = `${imageDirectory}${product.reference.toLowerCase()}.webp`;
    return { ...product, supportLabel, supportDetails, description: `${supportLabel} · ${supportDetails}`, image, thumbnail: image };
  }
  const description = kitLabels.get(product?.reference);
  return description ? { ...product, description } : product;
}

export function merchandisingBaseChoices(catalogue, productKey) {
  const items = catalogue?.merchandising || [];
  const chosen = items.find(item => item.id === productKey && item.orderable !== false);
  const references = compatibility.get(chosen?.reference) || [];
  return references.flatMap(reference => {
    const base = items.find(item => item.reference === reference && item.orderable !== false);
    return base ? [merchandisingPresentation(base)] : [];
  });
}
