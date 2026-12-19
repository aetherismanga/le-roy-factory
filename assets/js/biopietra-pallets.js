/* Fiches techniques Biopietra, 19/12/2026. Pour chaque collection, voir
   sourceUrl dans biopietra-catalogue.json, rubrique PALLET (IT, EN, FR ou DE).
   Les clés correspondent aux variantes de la fiche. Valeurs [cartons, m² ou ml].
   Aucun report automatique d'une série à ses mélanges ou d'un élément à un autre.
   Les plaques des MIX CRE 01-04 et STE 28 et les angles de Scaglia Montebello
   sont exclus : chiffres ou unités incompatibles avec les boîtages documentés. */
(() => {
  'use strict';
  const bySlug = new Map();
  const add = (slugs, values) => slugs.forEach(slug => bySlug.set(slug, values));
  add([
    'acropoli', 'bergamo', 'ciottolo-river', 'credaro', 'mix-acr-01', 'mix-ber-01',
    'mix-cio-01', 'mix-ort-17', 'mix-ort-18', 'mix-ort-19', 'mix-ort-20', 'mix-ort-21',
    'mix-ort-22', 'mix-ort-23', 'mix-ort-24', 'mix-ort-25', 'mix-ort-26', 'mix-ort-27',
    'mix-ort-28', 'mix-ort-29', 'mix-ort-30', 'mix-ort-31', 'mix-ort-32', 'mix-ort-33',
    'mix-roc-02', 'mix-roc-03', 'mix-roc-04', 'mix-roc-05', 'mix-roc-06', 'mix-sie-00',
    'mix-sie-19', 'mix-sie-20', 'mix-sie-21', 'mix-sie-22', 'mix-sie-23', 'mix-sie-30',
    'mix-sie-40', 'mix-ste-00', 'mix-ste-10', 'mix-ste-11', 'mix-ste-23', 'mix-ste-24',
    'mix-ste-25', 'mix-ste-26', 'mix-ste-27', 'mix-ste-29', 'mix-ste-30', 'mix-ste-31',
    'mix-ste-32', 'mix-ste-33', 'mix-ste-34', 'mix-ste-35', 'mix-ste-37', 'mix-ste-38',
    'mix-ste-39', 'mix-ste-41', 'mix-ste-42', 'mix-ste-43', 'mix-ste-44', 'mix-ste-45',
    'mix-ste-46', 'mix-ste-47', 'mix-ste-48', 'ortisei', 'roccia', 'sierra-nevada',
    'stelvio', 'stelvio-baleari', 'stelvio-mares'
  ], {"fondo":[24,24],"angle":[40,40]});
  add(['brick-design'], {"fondo":[28,22.4]});
  add(['classic-brick'], {"fondo":[60,57.6]});
  add(['cortina'], {"fondo":[32,16],"angle":[16,16]});
  add([
    'listello-liguria', 'listello-liguria-mix', 'listello-mattone-antico'
  ], {"fondo":[40,40],"angle":[60,60]});
  add(['listello-toscana'], {"fondo-1-50-cm":[40,40],"angle-1-50-cm":[60,60],"fondo-3-cm":[40,20],"angle-3-cm":[60,30]});
  add([
    'mix-cre-01', 'mix-cre-02', 'mix-cre-03', 'mix-cre-04'
  ], {"angle-3-4-00-cm":[40,40]});
  add([
    'mix-spc-01', 'mix-spc-02', 'mix-spc-03', 'spaccatello'
  ], {"fondo":[24,18]});
  add(['mix-ste-28'], {"angle":[40,40]});
  add([
    'roma', 'travertino'
  ], {"fondo":[24,40.8]});
  add(['scaglia-carsica'], {"fondo":[35,17.5],"angle":[28,28]});
  add(['scaglia-marmolada'], {"fondo":[24,20.4],"angle":[24,24]});
  add([
    'scaglia-montebello', 'vega-ecotufo'
  ], {"fondo":[24,19.2]});

  function card(product, variants = product?.variants) {
    if (!window.LRFPallets || !product) return '';
    const applicable = (variants || []).filter(v => v.unit === 'm²' || v.unit === 'ml');
    if (!applicable.length) return '';
    const rows = applicable.map(v => {
      const label = v.label || '';
      const pair = bySlug.get(product.slug)?.[v.id];
      if (!pair || !Number.isFinite(v.packQuantity) || Math.abs(v.packQuantity * pair[0] - pair[1]) > 1e-6 ||
          (v.component === 'angle' ? 'ml' : 'm²') !== v.unit) return {label};
      return {label, boxes:pair[0], m2:pair[1], unit:v.unit};
    });
    if (!rows.some(row => row.boxes)) {
      return window.LRFPallets.card([{message:product.composition ? 'Sur demande selon la composition' : 'Sur demande'}]);
    }
    return window.LRFPallets.card(rows);
  }
  window.LRFBiopietraPallets = Object.freeze({card});
})();
