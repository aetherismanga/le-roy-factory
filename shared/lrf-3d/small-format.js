import commercial from './commercial-surfaces.json' with {type:'json'};
import manufacturer from './manufacturer-surfaces.json' with {type:'json'};
import {generateGeometry,labelForFormat,layouts,smallFormatDimensions,variants} from './small-format-geometry.mjs';

const collectionFormats = {
  Tropical:['6x25'], Domus:['4.8x45'], Glow:['4.8x45'],
  'Golden Hour':['4.8x20'], 'Azuli Mood':['5x15','10x10']
};
const collections = new Map(manufacturer.filter(item=>collectionFormats[item.name]).map(item=>[item.name,item]));
const products = commercial.products.filter(product=>product.brand==='ELIOS'&&!product.legacy&&product.reference&&
  product.packVerified&&product.packArea>0&&Number.isInteger(product.packPieces)&&product.packPieces>0&&
  collectionFormats[product.collection]?.includes(product.format));
const byKey = new Map(products.map(product=>[product.key,product]));
const modeFor = ['','single','duo','trio','quartet'];

export const smallFormatProduct = key => byKey.get(key)||null;

export function smallFormatProductFinish(product) {
  return {collection:product.collection,color:product.colorId,sourceColorId:product.colorId,
    format:product.format,reference:product.reference,catalogueKey:product.key,finish:product.finish,
    pack:{collection:product.collection,color:product.colorId,format:product.format,
      pcsBox:product.packPieces,m2Box:product.packArea,source:product.packSource}};
}

export function smallFormatOptions(collection,format,kind) {
  if(kind&&!collections.get(collection)?.surfaces?.includes(kind))return [];
  return products.filter(product=>product.collection===collection&&(!format||product.format===format));
}

export function smallFormatLayouts(format) {
  const dimensions=smallFormatDimensions(format);
  if(!dimensions)return [];
  return layouts.filter(style=>dimensions.short!==dimensions.long||style.squareLabel)
    .map(style=>({...style,label:labelForFormat(format,style)}));
}

export const smallFormatVariants = count => variants[modeFor[count]]||[];
export const smallFormatVariant = selection => smallFormatVariants(selection?.palette?.length)
  .find(item=>item.id===selection?.variantId)||null;

function normalizedSelection(selection,kind) {
  if(!selection||!Array.isArray(selection.palette))return null;
  const {collection,format,layoutId,variantId,palette}=selection;
  const dimensions=smallFormatDimensions(format),style=layouts.find(item=>item.id===layoutId);
  if(!smallFormatVariant(selection)||!dimensions||!style||(dimensions.short===dimensions.long&&!style.squareLabel))return null;
  if(kind&&!collections.get(collection)?.surfaces?.includes(kind))return null;
  for(const key of palette){
    const product=smallFormatProduct(key);
    if(product?.collection!==collection||product?.format!==format)return null;
  }
  return {collection,format,layoutId,variantId,palette:[...palette]};
}

export const smallFormatSelection = layout =>
  layout?.pattern==='small-format'?normalizedSelection(layout.smallFormat):null;

export function smallFormatCellProduct(cell,overrides,options) {
  const override=overrides?.[cell.key];
  const selected=override&&options.find(product=>product.colorId===override);
  return selected||smallFormatProduct(cell.smallFormatKey);
}

export function smallFormatLayout(layout,choice,kind) {
  const selection=normalizedSelection(choice,kind);
  if(!selection)throw Error('Choisissez un motif et des références compatibles avec cette collection, ce format et cette surface.');
  const {long,short}=smallFormatDimensions(selection.format);
  return {...layout,width:long/100,height:short/100,shape:'rectangle',direction:'horizontal',
    pattern:'small-format',smallFormat:selection,opus:undefined,segmento:undefined};
}

const presetColors = {
  Tropical:['bianco','petrolio','ocra','blu'],
  Domus:['moon-white','forest-green','sandstone-beige','clay-red'],
  Glow:['washington','oregon','arizona','florida'],
  'Golden Hour':['white-lady','mojito','bellini','blue-lagoon'],
  'Azuli Mood':['chalk','bottle-green','sand','blue']
};

export function smallFormatPresets(collection,format) {
  const options=smallFormatOptions(collection,format);
  const palette=presetColors[collection]?.map(color=>options.find(item=>item.colorId===color)?.key);
  if(!palette?.every(Boolean))return [];
  const square=format==='10x10';
  const base={collection,format};
  return [
    {...base,id:'grid',label:'Grille unie',layoutId:'aligned-h',variantId:'plain',palette:palette.slice(0,1)},
    {...base,id:'offset',label:'Décalée bicolore · ⅔ / ⅓',layoutId:'third-h',variantId:'dominant',palette:palette.slice(0,2)},
    {...base,id:'graphic',label:square?'Damier à quatre couleurs':'Chevron à quatre couleurs',
      layoutId:square?'checker-v':'chevron',variantId:'balanced',palette}
  ];
}

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export function smallFormatProductPreview(product) {
  const color=collections.get(product?.collection)?.colors.find(item=>item.id===product.colorId);
  return color?.textureVariantsByReference?.[product.reference]?.textureVariants?.balanced?.[0]
    ||product?.preview||color?.file||'';
}

export function smallFormatPreview(choice,urlFor=value=>value) {
  const selection=normalizedSelection(choice);
  if(!selection)return '';
  const geometry=generateGeometry(selection.format,selection.layoutId,smallFormatVariant(selection));
  const images=selection.palette.map(key=>smallFormatProductPreview(smallFormatProduct(key)));
  const grout=.3;
  const tiles=geometry.tiles.map(tile=>{
    const src=images[tile.role];if(!src)return '';
    const vertical=tile.rotation===90,width=(vertical?tile.fullHeight:tile.fullWidth)-grout;
    const height=(vertical?tile.fullWidth:tile.fullHeight)-grout;
    const x=tile.cx??tile.fullX+tile.fullWidth/2,y=tile.cy??tile.fullY+tile.fullHeight/2;
    return `<image href="${esc(urlFor(src))}" x="${-width/2}" y="${-height/2}" width="${width}" height="${height}" preserveAspectRatio="none" transform="translate(${x} ${y}) rotate(${tile.rotation})"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${geometry.width} ${geometry.height}" overflow="hidden" aria-hidden="true"><rect width="100%" height="100%" fill="#d5cbba"/>${tiles}</svg>`;
}
