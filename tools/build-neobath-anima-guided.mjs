/*
 * Build the public-safe product/visual projection used by the private guided
 * ANIMA experience. Do not copy the catalog's prices, scripts or private PDFs.
 * Product data and original published manufacturer pictures are separate;
 * a family picture does not show all widths or finishes.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';
const data = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const catalog = data('functions/neobath-anima/catalogue.json');
const visuals = data('assets/data/neobath-anima-visuals.json');
const picturesRoot = '/assets/img/neobath-anima-2026/';
const photo = (entry, kind, alt, dims) => {
  if (!entry?.image) return null;
  const src = new URL(entry.image, 'https://leroyfactory.fr').pathname;
  assert(src.startsWith(picturesRoot) && existsSync(fileURLToPath(new URL('..' + src, import.meta.url))), 'Missing approved visual: ' + src);
  const [width,height] = dims || [entry.width,entry.height];
  assert(width > 0 && height > 0, 'Missing native pixel dimensions: ' + src);
  return {src,kind,width,height,alt};
};
const verified = p => /^verified-/.test(p.codeStatus||'');
const dimensioned = p => ({
  id:p.id,ref:p.ref,label:p.label,width:p.width,height:p.height,depth:p.depth??null,
});
const asTitle = facade => ({PURA:'Pura',RIBELLE:'Ribelle'})[facade];

const cabinets = catalog.products
  .filter(p=>p.category==='module' && p.subtype==='vanity' && verified(p))
  .map(p=>({
    ...dimensioned(p),facade:p.facade,opening:p.opening,drawers:p.drawers,doors:p.doors,
    finishIds:p.allowedFinishIds,sourcePage:p.source.pdfPage,
    image:photo(visuals.products[p.id],'manufacturer-family',
      `${asTitle(p.facade)} · ${p.drawers ? p.drawers+' tiroir'+(p.drawers===1?'':'s') : p.doors+' portes'} · photo de famille Neobath`)
  }))
  .sort((a,b)=>a.facade.localeCompare(b.facade)||a.height-b.height||a.width-b.width||a.ref.localeCompare(b.ref));

const finishes=catalog.finishes.map(f=>{
  const v=visuals.finishes[f.id];
  return {id:f.id,name:f.name,label:f.name,type:f.type,color:v.hex||f.color,
    image:photo(v,'manufacturer-swatch',`Échantillon photographique Neobath · ${f.name}`,v.swatchSize),
    materialImage:photo({image:v.texture},'manufacturer-texture',`Texture Neobath · ${f.name}`,v.textureSize),
    sourcePage:v.source.pdfPage,
  };
});

const basins=catalog.products
  .filter(p=>p.category==='worktop' && p.subtype==='integrated' && p.material==='ceramic' &&
    p.prices?.some(x=>x.key==='white-gloss') && verified(p) && p.compatibleWidths?.length &&
    (p.depth===46 || p.depth===46.5))
  .map(p=>({
    ...dimensioned(p),label:String(p.label).replace(/^Ceramique\s*/,'').trim(),
    finish:'Blanc brillant',material:'Céramique',glossy:true,basinCount:p.basinCount,position:p.basinPosition||'center',
    compatibleWidths:p.compatibleWidths,compatibleDepths:[46],sourcePage:p.source.pdfPage,
    image:photo(visuals.products[p.id],'manufacturer-family',`Vasque céramique ${p.label} · illustration de la famille ${p.ref.replace(/\d.*$/,'')}`)
  }))
  .sort((a,b)=>a.compatibleWidths[0]-b.compatibleWidths[0]||a.ref.localeCompare(b.ref,'fr',{numeric:true}));

const mirrors=catalog.products.filter(p=>p.category==='mirror' && verified(p)).map(p=>({
  ...dimensioned(p),shape:p.shape||p.subtype,backlit:p.backlit===true,sourcePage:p.source.pdfPage,
  image:photo(visuals.products[p.id],'manufacturer-family',`Miroir Neobath ${p.label} · photo de la famille`)
})).sort((a,b)=>a.label.localeCompare(b.label,'fr')||a.width-b.width||a.height-b.height);
const cabinetIds=new Set(cabinets.map(item=>item.id)), basinIds=new Set(basins.map(item=>item.id)), mirrorIds=new Set(mirrors.map(item=>item.id));

const previews=catalog.presets.flatMap(p=>{
  const cabinet=p.items.find(x=>cabinetIds.has(x.productId));
  const basin=p.items.find(x=>x.priceKey==='white-gloss' && basinIds.has(x.productId));
  const mirror=p.items.find(x=>mirrorIds.has(x.productId));
  if(!cabinet || !basin || !mirror || !cabinet.finishId) return [];
  const cabinetModel=cabinets.find(x=>x.id===cabinet.productId);
  const basinModel=basins.find(x=>x.id===basin.productId);
  const matchesWidth=basinModel.compatibleWidths.includes(cabinetModel.width);
  if(!matchesWidth) return []; // e.g. photo 04 is two 60 cm modules under one 120 cm plan
  const auxiliaryModule=p.items.some(x=>x!==cabinet && catalog.products.some(y=>y.id===x.productId && y.category==='module' && y.subtype==='base'));
  return [{
    id:p.id,label:p.name,cabinetId:cabinet.productId,finishId:cabinet.finishId,basinId:basin.productId,mirrorId:mirror.productId,
    exact:!auxiliaryModule,auxiliaryModule,
    image:photo(visuals.compositions[p.id],'manufacturer-composition',`${p.name} · photo originale Neobath`),
  }];
}).sort((a,b)=>a.id==='13'?-1:b.id==='13'?1:a.id.localeCompare(b.id));
const hero=previews.find(p=>p.id==='13');
assert(hero && previews.filter(p=>p.exact).length===4);

const blob = {
  source:{label:'NEOBATH · Catalogue ANIMA 2026',catalogueVersion:catalog.version,visualVersion:visuals.version,
    finishNote:'Échantillons photographiques Neobath : la teinte peut varier selon l’écran et l’éclairage.',
    previewNote:'Les photos fabricant montrent les compositions photographiées, pas toutes les combinaisons configurables.'},
  hero,cabinets,finishes,basins,mirrors,previews
};
const header='// Generated by tools/build-neobath-anima-guided.mjs. Public-safe projection: no prices or private files.\n';
const helpers=String.raw`
const cabinetMap = new Map(ANIMA_GUIDED.cabinets.map(row=>[row.id,row]));
const finishMap = new Map(ANIMA_GUIDED.finishes.map(row=>[row.id,row]));
export function compatibleBasins(cabinet){
  const row = cabinetMap.get(typeof cabinet==='string'?cabinet:cabinet?.id);
  if(!row) return [];
  return ANIMA_GUIDED.basins.filter(b=>b.compatibleWidths.includes(row.width) && b.compatibleDepths.includes(row.depth));
}
export function getAnimaPreview({cabinetId,finishId,basinId,mirrorId}={}){
  const row=cabinetMap.get(cabinetId);
  const finish=finishMap.get(finishId);
  if(!row) return {image:ANIMA_GUIDED.hero.image,match:'reference',caption:'Photo fabricant · ANIMA 13 · Exemple de composition'};
  const ranked=ANIMA_GUIDED.previews.filter(p=>p.cabinetId===cabinetId && (!finish || p.finishId===finishId))
    .sort((a,b)=>Number(b.basinId===basinId)*2+Number(b.mirrorId===mirrorId)-Number(a.basinId===basinId)*2-Number(a.mirrorId===mirrorId));
  const example=ranked[0];
  const exact=example?.exact && example.finishId===finishId && example.basinId===basinId && example.mirrorId===mirrorId;
  if(exact) return {image:example.image,match:'exact',caption:'Photo fabricant · '+example.label+' · Caisson, finition, vasque et miroir correspondants. Accessoires illustratifs.'};
  if(example && finish){
    const sameBasin=example.basinId===basinId;
    return {image:example.image,match:'partial',caption:'Photo fabricant · '+example.label+' · Même caisson et finition'+(sameBasin?' et même vasque':'')+' ; les autres éléments sont illustratifs.'};
  }
  return {image:row.image||ANIMA_GUIDED.hero.image,match:'reference',caption:'Photo de famille Neobath · Les dimensions et la finition choisies ne sont pas représentées à l’identique.'};
}
`;
const content = header+'export const ANIMA_GUIDED = '+JSON.stringify(blob,null,2)+';\n'+helpers;
const output = new URL('../assets/js/neobath-anima-guided-catalogue.mjs', import.meta.url);
if(process.argv.includes('--check')) assert.equal(readFileSync(output,'utf8'),content,'Regenerate the public projection.');
else writeFileSync(output,content);
