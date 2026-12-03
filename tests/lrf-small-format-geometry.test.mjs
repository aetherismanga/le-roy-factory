import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {MeshStandardMaterial} from 'three';
import {COLLECTIONS,normalizeLayout} from '../shared/lrf-3d/surface-catalog.js';
import {smallFormatLayout,smallFormatOptions,smallFormatPresets,smallFormatProduct,smallFormatProductFinish,
 smallFormatSelection} from '../shared/lrf-3d/small-format.js';
import {buildTileGeometry,tileModules} from '../shared/lrf-3d/tile-layout.js';
import {applyTileColors,coloredQuantityRows} from '../shared/lrf-3d/tile-colors.js';
import {summarizeQuantities} from '../shared/lrf-3d/quantities.js';
import {finishForSurface,resolveSurfaceTexture,smallFormatTextureFinishes} from '../shared/lrf-3d/surface-texture-selection.js';
import {surfaceColorIssue} from '../shared/lrf-3d/surface-quality.js';
import {normalizeProjectSurfaceIdentities} from '../shared/lrf-3d/surface-identity.mjs';

const families=[['Tropical','6x25',7],['Domus','4.8x45',7],['Glow','4.8x45',10],
 ['Golden Hour','4.8x20',8],['Azuli Mood','5x15',11],['Azuli Mood','10x10',11]];
const outline=[[0,0],[2.4,0],[2.4,1.7],[0,1.7]],hole=[[.65,.55],[1.25,.55],[1.25,1.25],[.65,1.25]];
const outlineArea=2.4*1.7-(1.25-.65)*(1.25-.55);

test('all small formats offer real Box references, exact packs and a usable source for their 18 presets',()=>{
 const box=JSON.parse(readFileSync(new URL('../functions/elios-samples-catalogue.json',import.meta.url)));
 const physical=new Map(box.products.map(product=>[product.key,product]));
 for(const [collection,format,count]of families){
  const options=smallFormatOptions(collection,format,'wall');
  assert.equal(options.length,count);
  for(const product of options){
   const entry=physical.get(product.key);
   assert.equal(entry?.format,format);
   assert.equal(entry.packArea,product.packArea);
   assert.equal(entry.packPieces,product.packPieces);
   const face=COLLECTIONS[collection].colors.find(choice=>choice.id===product.colorId);
   assert.equal(surfaceColorIssue(collection,face),null,product.key);
   const finish=smallFormatProductFinish(product);
   const texture=resolveSurfaceTexture(collection,product.colorId,'max',finish);
   assert.ok(texture.files.length,product.key);
   if(['Tropical','Glow','Azuli Mood'].includes(collection))assert.equal(texture.reference,product.reference);
  }
  const presets=smallFormatPresets(collection,format);
  assert.deepEqual(presets.map(preset=>preset.palette.length),[1,2,4]);
  for(const preset of presets){
   const first=smallFormatProduct(preset.palette[0]);
   const layout=smallFormatLayout({x:8,y:4,groutWidth:3},preset,'wall');
   const revived=normalizeLayout(JSON.parse(JSON.stringify(layout)),collection,format,first.colorId);
   assert.deepEqual(smallFormatSelection(revived),smallFormatSelection(layout));
   assert.deepEqual([revived.x,revived.y,revived.groutWidth],[8,4,3]);
  }
 }
 assert.deepEqual(smallFormatOptions('Tropical','6x25','floor'),[]);
 assert.deepEqual(smallFormatOptions('Tropical','20x20'),[]);
});

test('four-colour herringbone uses unmitred rectangles and counts clipped tiles by exact SKU',()=>{
 const preset=smallFormatPresets('Tropical','6x25')[2],layout=smallFormatLayout({groutWidth:3},preset,'wall');
 const modules=tileModules({minX:0,maxX:2.4,minY:0,maxY:1.7},layout);
 const dot=([a,b],[c,d])=>a*c+b*d;
 const angles=new Set();
 for(const tile of modules){
  assert.equal(tile.width,.25);assert.equal(tile.height,.06);
  const [a,b,c]=tile.polygon,first=[b[0]-a[0],b[1]-a[1]],next=[c[0]-b[0],c[1]-b[1]];
  assert.ok(Math.abs(dot(first,next))<1e-12);
  angles.add(Math.round(Math.atan2(first[1],first[0])*180/Math.PI));
 }
 assert.deepEqual([...angles].sort(),[-45,45]);
 const geometry=buildTileGeometry(outline,layout,[hole]),surface={polygon:outline,holes:[hole],layout,
  tiles:{geometry},material:new MeshStandardMaterial()};
 const finish=smallFormatProductFinish(smallFormatProduct(preset.palette[0]));
 const loaded=finishForSurface('Tropical',finish.color,layout,finish);
 assert.deepEqual(smallFormatTextureFinishes(loaded).map(item=>item.catalogueKey),preset.palette);
 const materialSku=new Set([finish.catalogueKey]);
 applyTileColors(surface,loaded,(_color,_index,tileFinish)=>{
  materialSku.add(tileFinish.catalogueKey);
  return new MeshStandardMaterial();
 });
 assert.deepEqual(materialSku,new Set(preset.palette));
 assert.ok([...geometry.attributes.uv.array].every(value=>Number.isFinite(value)&&value>=0&&value<=1));
 const rows=coloredQuantityRows(surface,loaded,layout,10,'Mur 1');
 const totals=summarizeQuantities(rows);
 assert.deepEqual(new Set(totals.map(row=>row.catalogueKey)),new Set(preset.palette));
 assert.ok(Math.abs(totals.reduce((sum,row)=>sum+row.area,0)-outlineArea)<1e-8);
 assert.equal(totals.reduce((sum,row)=>sum+row.tileCount,0),geometry.userData.cells.length);
 for(const row of totals){
  assert.equal(row.pcsBox,32);assert.equal(row.m2Box,.48);assert.equal(row.customPack,false);
  assert.ok(row.cut>0&&row.boxes>0);assert.match(row.label,/Mur 1 · Petits formats/);
 }
});

test('a saved composition preserves duplicate slots while rejecting cross-collection references and wall-only floor use',()=>{
 const preset=smallFormatPresets('Tropical','6x25')[1];
 const first=smallFormatProduct(preset.palette[0]),same={...preset,palette:[first.key,first.key]};
 const finish=smallFormatProductFinish(first),layout=smallFormatLayout({},same,'wall');
 const project={walls:[finish],layouts:{walls:[layout]}};
 assert.deepEqual(normalizeProjectSurfaceIdentities(project).layouts.walls[0].smallFormat.palette,same.palette);
 assert.throws(()=>normalizeProjectSurfaceIdentities({floor:finish,layouts:{floor:layout}}),/compatibles/);
 assert.throws(()=>smallFormatLayout({}, {...preset,palette:[first.key,'ELIOS|04D4570']},'wall'),/compatibles/);
 const geometry=buildTileGeometry(outline,layout,[]),surface={polygon:outline,layout,tiles:{geometry}};
 const totals=summarizeQuantities(coloredQuantityRows(surface,finish,layout,10,'Mur 1'));
 assert.equal(totals.length,1);
 assert.equal(totals[0].catalogueKey,first.key);
});
