// Explicit compatibility only. A collection photo alone does not identify a reference colour/finish.
// Each filename is from the source gallery in the public catalogue; predicates match its documented
// surface and application. The same stone/finish can be shown installed without claiming its format.
const filename = url => String(url || '').split('/').pop();
const type = (v, ...types) => types.includes(v.productType);
const code = v => String(v?.reference || '').match(/^([A-Z]{2})\s*(\d{3})\s*([ZM]?)(?:\s|$)/i)?.slice(1).join('').toUpperCase() || '';
const rules = [
  ['sakkara-exterieur','rouchy-sakkara-grey-ambience.webp',v=>v.colour==='Grey'&&v.finish==='Adouci · Vieilli'&&type(v,'tile'),'Sakkara Grey · adouci et vieilli'],
  ['desert-light-exterieur','desert-light-terrasse.webp',v=>v.finish==='Adouci et vieilli'&&type(v,'tile','opus'),'Desert Light · adouci et vieilli'],
  ['moka-exterieur','outdoor-floor-Sakkara-moka-segati-1.webp',v=>v.finish==='Flammé'&&type(v,'sawn-tile'),'Moka · flammé, côtés sciés'],
  [/^polar-white-(?:exterieur|interieur)$/,'Linea-Electa-Polar-White-fiammata-1.webp',v=>v.finish==='Flammé'&&type(v,'tile'),'Polar White · flammé'],
  [/^polar-white-(?:exterieur|interieur)$/,'Linea-Electa-Polar-White-fiammata-spazzolata-1.webp',v=>v.finish==='Brossé · Flammé'&&type(v,'tile'),'Polar White · flammé et brossé'],
  ['metal-grey-exterieur','Linea-Electa-Metal-Grey-naturale-2.webp',v=>v.finish==='Naturel'&&type(v,'tile'),'Metal Grey · naturel'],
  ['perla-nera-exterieur','Linea-Electa-Perla-Nera-fiammata-spazzolata-1-1.webp',v=>v.finish==='Brossé · Flammé'&&type(v,'tile'),'Perla Nera · flammé et brossé'],
  ['atlantic-silver-exterieur','Linea-Electa-Atlantic-Silver-fiammata-spazzolata-1.webp',v=>v.finish==='Brossé · Flammé'&&type(v,'tile'),'Atlantic Silver · flammé et brossé'],
  ['atlantic-silver-exterieur','Linea-Electa-Atlantic-Silver-fiammata-spazzolata2-1.webp',v=>v.finish==='Brossé · Flammé'&&type(v,'tile'),'Atlantic Silver · flammé et brossé'],
  ['granit-exterieur','outdoor-floor-Granito-G603-fiammato-1.webp',v=>v.colour==='G603'&&v.finish==='Flammé'&&type(v,'flamed-tile'),'Granit G603 · flammé'],
  ['granit-exterieur','outdoor-floor-Granito-G654-fiammato-1.webp',v=>v.colour==='G654'&&v.finish==='Flammé'&&type(v,'flamed-tile'),'Granit G654 · flammé'],
  ['basalte-exterieur','outdoor-floor-Basalto-cubetti-1.webp',v=>type(v,'cobble'),'Basalte · pavés'],
  ['cristallo-blu-exterieur','outdoor-floor-Cristallo-blu-mosaico.webp',v=>v.colour==='Blu'&&type(v,'crazy-paving'),'Cristallo Blu · opus incertum'],
];
const codeRules = [
  ['indoor-wall-Quarzite-mista-muretti-CG001-1.webp',['CG001','CG101'],'Quartzite mixte'],
  ['indoor-wall-Ardesia-multicolor-CG002-1.webp',['CG002','CG102'],'Ardoise multicolore'],
  ['indoor-wall-Ardesia-nera-CG003-1.webp',['CG003','CG103'],'Ardoise noire'],
  ['indoor-wall-Quarzite-verde-muretti-CG006Z-1.webp',['CG006Z','CG106Z'],'Quartzite verte'],
  ['indoor-wall-Quarzite-rosa-muretti-CG009Z-1.webp',['CG009Z','CG109Z'],'Quartzite rose'],
  ['indoor-wall-Quarzite-gialla-muretti-CG005-1.webp',['CG005','CG105'],'Quartzite jaune'],
  ['indoor-wall-Quarzite-ghiaccio-muretti-CG011-1.webp',['CG011'],'Quartzite Glace'],
  ['indoor-wall-Ardesia-nera-CG010.webp',['CG010'],'Ardoise noire'],
  ['indoor-wall-Quarzite-bianca-muretti-CG014-1.webp',['CG014','CG114'],'Quartzite blanche'],
  ['indoor-wall-Quarzite-nero-mix-muretti-CG019-1.webp',['CG019','CG119'],'Quartzite noire mixte'],
  ['indoor-wall-Limestone-Desert-Sand-muretti-CG032.webp',['CG032'],'Calcaire Desert Sand'],
  ['indoor-wall-Ardesia-nera-muretti-cemento-CG027Z-2.webp',['CG027Z','CG127Z'],'Ardoise noire sur ciment'],
  ['indoor-wall-Quarzite-bianca-listelli-LG014-1.webp',['LG014'],'Quartzite blanche · lamelles'],
  ['indoor-wall-Ardesia-nera-LG043-1.webp',['LG043'],'Ardoise noire · lamelles'],
  ['indoor-wall-Ardesia-fogli-d-autunno-LG042-1.webp',['LG042'],'Ardoise Feuilles d’automne · lamelles'],
  ['indoor-wall-Quarzite-nera-listelli-LG070-1.webp',['LG070'],'Quartzite noire · lamelles'],
];
const multicolorAmbience = {
  url:'assets/img/saxso-hd/official/outdoor-wall-Ardesia-multicolor-muretti-cemento-CG028Z-1.webp',
  preview:'assets/img/saxso-hd/official/outdoor-wall-Ardesia-multicolor-muretti-cemento-CG028Z-1.webp',
  width:1600,height:900,kind:'photo',sourceType:'official',
  sourceUrl:'https://www.saxso.it/wp/wp-content/uploads/2018/07/outdoor-wall-Ardesia-multicolor-muretti-cemento-CG028Z-1.jpg',
  sourcePage:'https://www.saxso.it/product_category/outdoor-wall-ardesia/'
};
function identified(photo, label, reference) {
  return {...photo, label:label+' · mise en situation', note:/^[A-Z]{2}1\d{2}/.test(reference)
    ? 'Même pierre, même finition. Le format de la pièce d’angle est visible dans Produit.'
    : 'Vue posée dans ce coloris et cette finition. Le format présenté peut différer de la référence.'};
}
export function verifiedAmbiences(collection, variant) {
  if (!collection || !variant) return [];
  const reference=code(variant);
  const pictures=new Map((collection.images||[]).map(photo=>[filename(photo.url),photo]));
  const result=[];
  if (collection.id==='parements-ardoise-et-gneiss-sur-ciment-parement' && ['CG028Z','CG128Z'].includes(reference)) {
    result.push(identified(multicolorAmbience,'Ardoise multicolore sur ciment',reference));
  }
  for(const [id,file,matches,label] of rules){
    if((typeof id==='string'?id===collection.id:id.test(collection.id))&&pictures.has(file)&&matches(variant))result.push(identified(pictures.get(file),label,reference));
  }
  for(const [file,codes,label] of codeRules){
    if(pictures.has(file)&&codes.includes(reference))result.push(identified(pictures.get(file),label,reference));
  }
  return result;
}
