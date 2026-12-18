// Build-only data and branding adaptations of the real Studio One source.
import {transformContinuousPlans,transformContinuousPreview} from './continuous-plan-transform.mjs';
import {transformPremiumAtelier,transformPremiumPreview} from './premium-transform.mjs';
import {transformPremiumRendering} from './premium-render-transform.mjs';
import {transformAnimaCabinetUI} from './cabinet-ui-transform.mjs';
import {transformAnimaMirrorUI} from './mirror-ui-transform.mjs';
import {transformWorktopInteraction} from './worktop-transform.mjs';
import {transformCabinetRoles} from './cabinet-role-transform.mjs';
import {transformAnimaBasinDragAtelier,transformAnimaBasinDragShared} from './basin-drag-transform.mjs';
import {transformStandaloneSource} from './standalone-transform.mjs';
import {transformBasinUnitSource} from './basin-unit-transform.mjs';
import {transformFurnitureAccessoryAtelier,transformFurnitureAccessoryPreview} from './accessories-transform.mjs';
import {transformCatalogueExtras} from './catalogue-extras-transform.mjs';
import {transformAnimaQuoteDisplay} from './quote-display-transform.mjs';
import {transformAnimaTapUI} from './tap-ui-transform.mjs';
import {transformAnimaTapCompatibility,transformAnimaTapPreview} from './tap-compatibility-transform.mjs';
const STUDIO_ORIGIN='https://studio-one-beta-test-v2.vercel.app/';
const PRIVATE_URL='https://leroyfactory.fr/neobath-anima-configurateur.html';
const navigationPrelude=`
function __animaLocation(){return new URL(window.__ANIMA_ROUTE_URL__||${JSON.stringify(PRIVATE_URL)});}
const __animaHistory={state:null,pushState(state,_title,url){this.state=state;window.__ANIMA_ROUTE_URL__=new URL(url,__animaLocation()).href;window.animaHistory?.(window.__ANIMA_ROUTE_URL__,false);},replaceState(state,_title,url){this.state=state;window.__ANIMA_ROUTE_URL__=new URL(url,__animaLocation()).href;window.animaHistory?.(window.__ANIMA_ROUTE_URL__,true);}};
function __animaGo(path){const url=new URL(path,${JSON.stringify(STUDIO_ORIGIN)});window.animaNavigate?.(url.pathname.endsWith('/atelier.html')?'atelier':'home',url.search,url.hash);}
document.addEventListener('click',event=>{if(event.defaultPrevented)return;const a=event.target.closest?.('a[href]');if(!a||a.hasAttribute('download')||a.target==='_blank')return;const href=a.getAttribute('href');if(!href||href.startsWith('#')||href.startsWith('mailto:')||href.startsWith('blob:')||href.startsWith('data:'))return;const u=new URL(href,${JSON.stringify(STUDIO_ORIGIN)});if(u.origin===${JSON.stringify(new URL(STUDIO_ORIGIN).origin)}&&/\\/(?:index|accueil|atelier)\\.html$/.test(u.pathname)){event.preventDefault();__animaGo(u.href);}});
`;
const assetPrelude=`const __animaAsset=value=>/^(?:https?:|data:|blob:)/i.test(String(value))?String(value):new URL(String(value).replace(/^\\//,''),${JSON.stringify(STUDIO_ORIGIN+'assets/')}).href;\n`;
const topPrelude="import {isIntegratedTop as __animaIntegrated,isVesselTop as __animaVessel,topSelection as __animaTopSelection} from '@anima-adapter/anima-data.js';\n";
const routePrelude=`
function __animaLocation(){return new URL(window.__ANIMA_ROUTE_URL__||${JSON.stringify(PRIVATE_URL)});}
const __animaHistory={state:null,replaceState(state,_title,url){this.state=state;window.__ANIMA_ROUTE_URL__=new URL(url,__animaLocation()).href;window.animaHistory?.(window.__ANIMA_ROUTE_URL__,true);},pushState(state,_title,url){this.state=state;window.__ANIMA_ROUTE_URL__=new URL(url,__animaLocation()).href;window.animaHistory?.(window.__ANIMA_ROUTE_URL__,false);}};
`;

export function transformCommonStudioSource(input,relativePath){
 let source=input.replaceAll(' TTC','').replace(/(['"])studio-one(?=[-'"])/g,'$1neobath-anima-studio').replaceAll('STUDIO ONE','NEOBATH ANIMA').replaceAll('RANDAL','NEOBATH').replaceAll("'ROBLE'","'rovere-alba'").replaceAll('https://leroyfactory.fr/configurateurs-randal.html','https://leroyfactory.fr/configurateurs.html');
 if(relativePath==='composition.js'){
  const start='validate(item,p=item.placement,d=item.dimensions,items=this.items,room=this.room){';
  if(!source.includes(start))throw Error('Anima wall mixer lock guard contract changed.');
  source=source.replace(start,start+"if(item.type==='tap'&&item.settings?.use==='basin-wall'&&this.items.some(live=>live.id===item.id)&&p&&['wall','u','height','offset','rotation'].some(key=>(p[key]||0)!==(this.items.find(live=>live.id===item.id)?.placement?.[key]||0))&&this.items.some(host=>['cabinet','worktop'].includes(host.type)&&host.settings.tapWallIds?.includes(item.id)&&isItemPositionLocked(this,host)))return 'Déverrouillez la vasque avant de déplacer son mitigeur mural.';");
 }
 if(relativePath==='cabinet-combinations.js')source=source.replace('cabinetCombinations(total){',"cabinetCombinations(total,format='two'){").replace('const count=Math.ceil(total/120),common=',"const stock=WIDTH_PRESETS.filter(width=>validWidth(width,format));if(!stock.length)return [];const count=Math.ceil(total/Math.max(...stock)),common=").replace('.filter(validWidth)','.filter(width=>validWidth(width,format))');
 if(relativePath==='commerce/appearance.js'){
  source=source.replace("';background-image:url(assets/'+f.texture+');background-size:cover'","';background-image:url('+__animaAsset(f.texture)+');background-size:cover'");source=assetPrelude+source;
 }
 if(relativePath==='commerce/live-preview.js'){
  source=source.replace("scene.background=new T.Color('#eae6dc')","scene.background=new T.Color('#ffffff')")
   .replace('floor.receiveShadow=true;scene.add(floor);','floor.receiveShadow=true;floor.visible=false;scene.add(floor);')
   .replace('wall.receiveShadow=true;scene.add(wall);','wall.receiveShadow=true;wall.visible=false;scene.add(wall);')
   .replace("'assets/'+(definition.textureVariants?.[profile]||definition.texture)","__animaAsset(definition.textureVariants?.[profile]||definition.texture)")
   .replace(')).then(t=>{',')).then(async t=>{')
   .replace('const front=t.clone();','const front=definition.frontTexture?await new T.TextureLoader().loadAsync(__animaAsset(definition.frontTexture)):t.clone();front.colorSpace=T.SRGBColorSpace;front.wrapS=front.wrapT=T.RepeatWrapping;')
   .replaceAll("[item.asset.frontWood,item.type==='cabinet']","[item.asset.frontWood,['cabinet','column'].includes(item.type)]");source=assetPrelude+source;
 }
 if(relativePath==='commerce/preview-model.js'){
  source="import {animaColumnDimensions} from '@anima-adapter/configuration.js';\n"+source.replace("raw.type==='column'?.28","raw.type==='column'?animaColumnDimensions(s).base").replace("else if(raw.type==='column')asset=makeColumn();","else if(raw.type==='column')asset=makeColumn(s);");
  source=transformContinuousPreview(source);
 }
 if(relativePath==='commerce/visuals.js'){
  source=source.replace("if(!m)return '';","if(!m)return '';width=m.allowedWidths?.includes(width)?width:m.allowedWidths?.[0]||width;")
   .replace("const n=m.id==='three'?3:m.id==='one-xl'?1:2,","const n=m.doors||m.trueDrawers||m.drawers||1,")
   .replace('dx=30,dy=18;','dx=30*(m.depth||46)/46,dy=18*(m.depth||46)/46;')
   .replace('const top=y+i*H/n,h=H/n;return', 'const top=m.doors?y:y+i*H/n,h=m.doors?H:H/n,left=m.doors?frontX+i*frontW/n:frontX,wide=m.doors?frontW/n:frontW;const ribs=m.facade===\'RIBELLE\'?Array.from({length:Math.floor(wide/3)},(_,k)=>`<path d="M${left+2+k*3} ${top+2}v${h-4}" stroke="#88765e" stroke-width=".6"/>`).join(\'\'):\'\';return')
   .replace('M${frontX} ${top+2}h${frontW}v${h-4}H${frontX}Z','M${left} ${top+2}h${wide}v${h-4}H${left}Z')
   .replaceAll('M${frontX+1} ${top+','M${left+1} ${top+').replaceAll('h${frontW-2}', 'h${wide-2}')
   .replace('stroke-width="1.7"/>`;}).join', 'stroke-width="1.7"/>${ribs}`;}).join')
   .replaceAll('profondeur 46 cm','profondeur ${m.depth||46} cm')
   .replace("range?'L. 40–120 cm'", "range?'L. '+(m.allowedWidths||[40,120]).join(' / ')+' cm'")
   .replace('text-anchor="middle">46</text>','text-anchor="middle">${m.depth||46}</text>')
   .replace('largeur 38, hauteur 132, profondeur 27 cm','largeur 40, hauteur 140, profondeur 22 cm')
   .replace('>132</text>','>140</text>').replace('>38</text>','>40</text>').replace('>27</text>','>22</text>');
 }
 if(relativePath==='composition.js'){
  const old="type==='cabinet'?cabinetDimensions(settings):type==='column'?{width:.38,height:1.32,depth:.27,base:.28}:";
  if(!source.includes(old))throw Error('Studio One composition dimensions changed; review Anima adapter.');
  source="import {animaCabinetDimensions,animaColumnDimensions} from '@anima-adapter/configuration.js';\n"+source.replace(old,"type==='cabinet'?animaCabinetDimensions(settings):type==='column'?animaColumnDimensions(settings):");
 }
 if(relativePath==='app.js')source=transformAtelierSource(source);
 if(relativePath==='app.js'||relativePath==='commerce/home.js'){
  source=source.replace(/location\.href\s*=\s*(demoRoute\([^;\n]+)\s*;/g,'__animaGo($1);').replaceAll('location.replace(demoRoute(','__animaGo(demoRoute(')
   .replace(/\blocation\.(href|search|hash|pathname)\b/g,'__animaLocation().$1').replace(/\bhistory(?=\.|\[)/g,'__animaHistory');source=navigationPrelude+source;
 }
 if(relativePath==='app.js'){
  source=transformPremiumAtelier(source);
  source=transformAnimaCabinetUI(source);
  source=transformAnimaMirrorUI(source);
  source=transformWorktopInteraction(source);
  source=transformCabinetRoles(source);
  source=transformAnimaBasinDragAtelier(source);
  source=source.replace('choices=cabinetCombinations(total);','choices=cabinetCombinations(total,composition?.selected?.settings.format);')
   .replace('widths.some(w=>!validWidth(w))','widths.some(w=>!validWidth(w,selected.settings.format))')
   .replace("format:form.id,width,topSpan:width,topOffset:0,top:topAvailable(selected.settings.top,width,form.id)?selected.settings.top:'bare',","format:form.id,width,topSpan:width,topOffset:0,top:'bare',topPlanId:'',topLength:width,topShift:0,topDepth:undefined,basinOffsetX:0,basinOffsetZ:0,topSurfaceId:'',topSurfaceNcs:'',topPriceKey:'',basinPriceKey:'',")
   .replace("const settings={...selected.settings,width,top:topAvailable(selected.settings.top,width)?selected.settings.top:'plain',drawers:[...selected.settings.drawers]}","const settings={...selected.settings,width,top:'bare',topSpan:width,topOffset:0,topPlanId:'',topLength:width,topShift:0,topDepth:undefined,basinOffsetX:0,basinOffsetZ:0,topSurfaceId:'',topSurfaceNcs:'',topPriceKey:'',basinPriceKey:'',drawers:[...selected.settings.drawers]}")
   .replace("invalidate();placementStatus(total+' cm · '+widths.join(' + ')+' cm · caissons indépendants.');return true;}","invalidate();scheduleProjectCheckpoint();placementStatus(total+' cm · '+widths.join(' + ')+' cm · caissons indépendants. Choisissez ensuite un plan continu.');return true;}");

  // AquaHome taps follow the actual usable holes of the chosen Anima bowl.
  // A vessel which requires wall mounting must never receive a deck tap
  // intersecting its shell or a tap floating above a plan without a bowl.
  const tapCenters='const centers=asset.getBasinCenters(item.settings.top);';
  if(!source.includes(tapCenters))throw Error('Studio One tap positioning contract changed.');
  source=source.replace(tapCenters,"const tapPositions=asset.getTapPositions?.(),centers=tapPositions?tapPositions.map(point=>point.x):asset.getBasinCenters(item.settings.top);if(tapPositions&&!tapPositions.length){asset.aquaTap.visible=false;if(asset.aquaTapExtra)asset.aquaTapExtra.visible=false;return;}")
   .replace("__animaVessel(item.settings.top)?-.19:-.173);asset.aquaTap.visible=","(tapPositions?.[0]?.z??(__animaVessel(item.settings.top)?-.19:-.173)));asset.aquaTap.rotation.y=tapPositions?.[0]?.rotationY||0;asset.aquaTap.visible=")
   .replace('asset.aquaTapExtra.position.x=centers[1];asset.aquaTapExtra.visible=true;','asset.aquaTapExtra.position.x=centers[1];asset.aquaTapExtra.position.z=tapPositions?.[1]?.z??asset.aquaTap.position.z;asset.aquaTapExtra.rotation.y=tapPositions?.[1]?.rotationY||0;asset.aquaTapExtra.visible=true;');
 }
 if(relativePath==='commerce/preview-model.js')source=transformPremiumPreview(source);
 source=transformStandaloneSource(source,relativePath);
 source=transformBasinUnitSource(source,relativePath);
 if(relativePath==='app.js'){source=transformFurnitureAccessoryAtelier(source);source=transformCatalogueExtras(source,relativePath);source=transformAnimaTapCompatibility(source);source=transformAnimaTapUI(source,relativePath);}
 if(relativePath==='commerce/preview-model.js'){source=transformFurnitureAccessoryPreview(source);source=transformAnimaTapPreview(source);}
 source=transformAnimaQuoteDisplay(source,relativePath);
 return transformPremiumRendering(source,relativePath);
}

function transformAtelierSource(source){
 source="import {animaColumnDimensions as __animaColumnDimensions} from '@anima-adapter/configuration.js';\n"+topPrelude+source.replaceAll('integratedTop(s.top)','__animaIntegrated(s.top)').replace(/\['sella','tampa'\]\.includes\(([^)]+)\)/g,'__animaIntegrated($1)').replace(/\['neris','torne'\]\.includes\(([^)]+)\)/g,'__animaVessel($1)');
 for(const value of ['state.top','wantedTop'])source=source.replaceAll(`${value}==='sella'||${value}==='tampa'`,`__animaIntegrated(${value})`);
 source=source.replace("const remembered=id==='tampa'?state.tampaColor:id==='neris'||id==='torne'?state.vesselColor:'gloss';","const offered=basinColors(id,state.width,state.format,state.basinLayout);const remembered=offered.some(c=>c.id===state.basinColor)?state.basinColor:offered[0]?.id||'standard';")
  .replaceAll("defaultBasinColor(id)","'standard'").replaceAll("state.basinColor=color?.id||'gloss'","state.basinColor=color?.id||'standard'").replaceAll("state.top==='neris'||state.top==='torne'","__animaVessel(state.top)")
  .replaceAll("selectTop('sella')","selectTop('bare')").replace('const front=map.clone();','const front=f.frontTexture?await loadTexture(tileAssetURL(f.frontTexture),profile):map.clone();front.wrapS=front.wrapT=T.RepeatWrapping;');
 source=source.replaceAll('topAvailable(id,state.width)','topAvailable(id,state.width,state.format)').replaceAll('topAvailable(b.dataset.top,state.width)','topAvailable(b.dataset.top,state.width,state.format)')
  .replaceAll("topAvailable('sella',state.width)","topAvailable(TOP_OPTIONS.find(o=>o.category==='integrated')?.id,state.width,state.format)").replaceAll('topAvailable(wantedTop,cm)','topAvailable(wantedTop,cm,state.format)')
  .replaceAll('topAvailable(s.top,s.width)','topAvailable(s.top,s.width,s.format)').replaceAll('validWidth(s.width)','validWidth(s.width,s.format)').replaceAll('validWidth(cm)','validWidth(cm,state.format)');
 source=source.replaceAll("type==='column'?makeColumn()","type==='column'?makeColumn(s)").replaceAll("raw.type==='column'?makeColumn()","raw.type==='column'?makeColumn(s)")
  .replace("'tampaColor','vesselColor'];","'tampaColor','vesselColor','grass','ncsCode'];");
 source=source.replace("{width:60,height:60,mirrorModel:'round'}","{width:MIRRORS[0].sizes[0][0],height:MIRRORS[0].sizes[0][1],mirrorModel:MIRRORS[0].id}")
  .replace("composition.add('mirror',{root:frame,reflector:mirror},{},{wall:","composition.add('mirror',{root:frame,reflector:mirror},{mirrorModel:MIRRORS[0].id,width:MIRRORS[0].sizes[0][0],height:MIRRORS[0].sizes[0][1],mirrorFinish:'Argent',led:!!MIRRORS[0].led},{wall:")
  .replace("if(type==='cabinet')settings.topDrawer=", "if(type==='cabinet'){const form=cabinetFormat(settings.format);if(!form.allowedWidths.includes(settings.width))settings.width=form.allowedWidths[0];}if(type==='cabinet')settings.topDrawer=")
  .replace("mirrorFinish:'Noir'","mirrorFinish:'Argent'")
  .replace("if(spec.metal)field(parent,'Cadre',item.settings.mirrorFinish||'Noir',['Noir','Argent','Doré','Bronze'].map", "if(spec.metal)field(parent,'Cadre',item.settings.mirrorFinish||'Argent',['Argent'].map")
  .replace('colors[item.settings.mirrorFinish]||colors.Noir','colors[item.settings.mirrorFinish]||colors.Argent')
  .replace("[asset.frontWood,type==='cabinet']", "[asset.frontWood,['cabinet','column'].includes(type)]")
  .replace('asset.spec.bottom+asset.spec.height+.024','asset.spec.bottom+asset.spec.height+(asset.spec.topHeight||.018)+.006');
 source=source.replace("type==='cabinet'?cabinetFormat(settings.format).base*100:28","type==='cabinet'?cabinetFormat(settings.format).base*100:type==='column'?__animaColumnDimensions(settings).base*100:28");
 source=source.replace("selected.type==='column'?'Colonne · 1 porte'","selected.type==='column'?((selected.settings.columnModel||'').includes('half-column')?'Demi-colonne · 1 porte':'Colonne · 1 porte')");
 source=source.replace("]:[{name:{column:'Colonne · 1 porte'", "]:type==='column'?StudioOneCatalog.columns.map(c=>({name:c.name,description:c.width+' × '+c.height+' × '+c.depth+' cm · '+(c.glassShelves===1?'1 étagère verre':c.glassShelves+' étagères verre'),options:{columnModel:c.id,facade:c.facade},icon:'column'})):[{name:{column:'Colonne · 1 porte'");
 source=source.replace('settings={...item.settings,format:id,drawers:Array(form.drawers).fill(0)}',"settings=(()=>{const value={...item.settings,format:id,drawers:Array(form.drawers).fill(0)};if(!form.allowedWidths.includes(value.width))value.width=form.allowedWidths[0];if(!topAvailable(value.top,value.width,id))value.top='bare';return value;})()");
 source=source.replace("if(!validCompositionWidth(cm,state.format)){$('#width-status').textContent='Choisissez une largeur entière de 40 à 120 cm ou la composition de 140 cm (2 × 70 cm).';","if(!validWidth(cm,state.format)){$('#width-status').textContent='Largeurs disponibles : '+cabinetFormat(state.format).allowedWidths.join(', ')+' cm.';")
  .replace('const active=Number(b.dataset.width)===state.width;b.classList','const allowed=cabinetFormat(state.format).allowedWidths.includes(Number(b.dataset.width));b.hidden=!allowed;b.disabled=!allowed;const active=Number(b.dataset.width)===state.width;b.classList');
 source=source.replaceAll("selected.asset.drawers.length===1?'Tiroir XL'","cabinetFormat(selected.settings.format).doors?(i===0?'Porte gauche':'Porte droite'):selected.asset.drawers.length===1?'Tiroir'")
  .replaceAll("item.asset.drawers.length===1?'Tiroir XL'","cabinetFormat(item.settings.format).doors?(i===0?'Porte gauche':'Porte droite'):item.asset.drawers.length===1?'Tiroir'");
 source=source.replace("'+f.name+' · prises de main à 45°'","'+f.name+' · façades '+f.facade");
 source=source.replace('name.textContent=option.name;const description',"name.textContent=option.name;if(option.image){const image=document.createElement('img');image.src=option.image;image.alt=option.name;image.loading='lazy';image.style.cssText='width:100%;height:86px;object-fit:contain';b.append(image);}const description");
 source=source.replaceAll("cabinetHeightLabel(f)+' · P 46 cm'",'cabinetHeightLabel(f)')
  .replaceAll("selected.type==='column'?'38 × 132 × 27 cm'","selected.type==='column'?'40 × '+Math.round(__animaColumnDimensions(selected.settings).height*100)+' × 22 cm'").replaceAll("item.type==='column'?' · 38 cm'","item.type==='column'?' · 40 cm'")
  .replace("(cabinetFormat(selected.settings.format).height*100)+' × 46 cm'","(cabinetFormat(selected.settings.format).height*100)+' × '+Math.round(cabinetFormat(selected.settings.format).depth*100)+' cm'")
  .replace('`${state.width} × ${cabinetFormat(state.format).height*100} × 46 cm`','`${state.width} × ${cabinetFormat(state.format).height*100} × ${Math.round(cabinetFormat(state.format).depth*100)} cm`')
  .replace("cabinetFormat(state.format).height*100+' × 46 cm'","cabinetFormat(state.format).height*100+' × '+Math.round(cabinetFormat(state.format).depth*100)+' cm'")
  .replace("$('#detail-top-size').textContent=`${state.width} × 46 × 2 cm`;","$('#detail-top-size').textContent=__animaTopSize();")
  .replace(/\$\('#basin-description'\)\.textContent=[^;]+;/,"$('#basin-description').textContent=state.top==='bare'?'Caisson seul · sans plan de travail ni vasque':__animaTopSize();")
  .replace("+' · '+selected?.name","+(selected?.name?' · '+selected.name:'')").replace("+' · '+selected.name","+(selected?.name?' · '+selected.name:'')")
  .replace("cm===40?'Format 40 cm à confirmer auprès du fabricant.':''","''").replace("if(cm===40)notices.push('Format 40 cm à confirmer auprès du fabricant.');",'')
  .replace("+(widths.includes(40)?' · 40 cm à confirmer':'')",'')
  .replace("facadeChoice.dataset.objectControl='cabinet-facade-mode';","facadeChoice.dataset.objectControl='cabinet-facade-mode';facadeChoice.closest('label').hidden=true;")
  .replace("facadeNote.textContent='Chants gauche et droit visibles de 19 mm, dans la finition du meuble.';","facadeNote.hidden=true;facadeNote.textContent='';")
  .replace("note.textContent='P 46 cm · au-delà de 120 cm : plusieurs caissons';","note.textContent='P '+Math.round(cabinetFormat(item.settings.format).depth*100)+' cm · plusieurs caissons contigus pour un plan de 140 ou 160 cm';")
  .replace(/compatibility\.textContent=topAvailable\([^;]+;/,"compatibility.textContent='Plans et vasques Neobath compatibles avec les caissons. Les plans de 140 et 160 cm sont disponibles sur des caissons contigus de même profondeur et de même hauteur.';");
 source="function __animaTopSize(){const s=__animaTopSelection(state.top,state.width,state.format,state.basinLayout,state.topSpan);return s?.top?`${s.topWidth} × ${s.top.depth} × ${s.top.height} cm · ${s.top.label}`:'Sans plan ni vasque';}\n"+source;
 source=transformContinuousPlans(source).replaceAll('basinColors(','__animaTopColors(')
  .replace("const nextTop=chooseDouble?'tampa':", "let nextTop=chooseDouble?'tampa':")
  .replace("?wantedTop:'plain'","?wantedTop:'bare'")
  .replace('selectFinish(state.finish);selectTop(nextTop);refreshWidthUI();',"nextTop=__animaTopContext(wantedTop)?wantedTop:'bare';selectFinish(state.finish);selectTop(nextTop);refreshWidthUI();")
  .replace("top:topAvailable(selected.settings.top,width)?selected.settings.top:'plain'","top:topAvailable(selected.settings.top,width,selected.settings.format)?selected.settings.top:'bare'")
  .replace("if(color){model.ceramic.color.set(color.hex);","if(color&&color.ceramic!==false){model.ceramic.color.set(color.hex);")
  .replace("if(c){item.asset.ceramic.color.set(c.hex);","if(c&&c.ceramic!==false){item.asset.ceramic.color.set(c.hex);")
  .replace("'Neris nécessite au moins 50 cm : le plan assorti est sélectionné.'","'Le plan précédent ne correspond pas à cette largeur. Le caisson est conservé sans plan ni vasque.'")
  .replace('`En ${cm} cm, le plan assorti remplace la vasque encastrée.`','`En ${cm} cm, choisissez un plan et une vasque compatibles avec ce caisson.`');
 return `function __animaTopColors(top,width,format,layout,span){const colors=basinColors(top,width,format,layout,span);if(colors.length)return colors;const selection=__animaTopSelection(top,width,format,layout,span),product=selection?.product;return (product?.prices||[]).map(entry=>({id:entry.key,name:entry.label||entry.key,hex:/black|noir/i.test(entry.key+' '+entry.label)?'#292c2a':'#f6f5f1',roughness:.56,clearcoat:0,ceramic:false}));}\n`+source;
}

export function transformSharedStudioSource(input,path){
 let source=input;
 if(path==='shared/lrf-3d/i18n/index.js')source=routePrelude+source.replace('🇫🇷 Français</option>','FR</option>').replace('🇪🇸 Español</option>','ES</option>').replace(/\blocation\.(href|search|hash|pathname|origin)\b/g,'__animaLocation().$1').replace(/\bhistory(?=\.|\[)/g,'__animaHistory');
 if(path==='shared/lrf-3d/drawer-options.js')source="import {TOP_OPTIONS as __animaDrawerTops} from '@anima-adapter/anima-data.js';\n"+source.replace("export const fullTopDrawerAvailable=top=>['plain','neris','torne'].includes(top);","export const fullTopDrawerAvailable=top=>top==='bare'||top==='plain'||__animaDrawerTops.some(option=>option.id===top&&['cover','countertop'].includes(option.category));");
 if(path==='shared/lrf-3d/product-placement-drag.js'){source=transformAnimaBasinDragShared(source);source=transformStandaloneSource(source,path);source=transformBasinUnitSource(source,path);}
 if(path==='shared/lrf-3d/public-compositions.js')return 'export const PUBLIC_COMPOSITIONS=Object.freeze([]);export const publicComposition=()=>null;export const publicCompositionProject=()=>null;\n';
 if(path==='shared/lrf-3d/cabinet-options-ui.js'){
  source=source.replace("export const topOptionPhoto=id=>['sella','tampa','neris','torne'].includes(id)?media+'basin-'+id+'.webp':null;","export const topOptionPhoto=id=>{const v=globalThis.NEOBATH_ANIMA_VISUALS?.products?.[id];return typeof v==='string'?v:v?.image||v?.photo||null;};")
   .replace(/const groups=\[[^;]+;/,"const groups=[{title:'Sans vasque',kind:'cover'},{title:'Vasque intégrée au plan',kind:'integrated'},{title:'Plan avec vasque à poser',kind:'countertop'}];")
   .replace('group.ids.includes(option.id)',"group.kind==='cover'?['bare','none','plain'].includes(option.id)||option.category==='cover':option.category===group.kind").replaceAll('Visuel catalogue RANDAL','Visuel catalogue NEOBATH ANIMA');
 }
 if(path==='shared/lrf-3d/commerce/navigation.js')source=source.replace(/export function returnToRandal\(\)\{[\s\S]*?\nexport function createProjectNavigation/,"export function returnToRandal(){try{window.top.location.href='https://leroyfactory.fr/configurateurs.html';}catch{window.location.assign('https://leroyfactory.fr/configurateurs.html');}}\nexport function createProjectNavigation");
 return source;
}

export function studioBody(source,formats=[]){
 const body=source.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1];if(body===undefined)throw Error('Studio One template body not found.');
 let html=body.replaceAll(' TTC','').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  .replace(/<img\b[^>]*class="randal-partner-logo"[^>]*>\s*<svg\b[^>]*class="studio-logo"[\s\S]*?<\/svg>/gi,'<span class="anima-maker">NEOBATH</span><span class="anima-collection">ANIMA</span>')
  .replaceAll('STUDIO ONE','NEOBATH ANIMA').replaceAll('Studio One','Anima').replaceAll('RANDAL','NEOBATH').replaceAll('configurateurs-randal.html','configurateurs.html');
 html=html.replaceAll('NEOBATH NEOBATH ANIMA','NEOBATH ANIMA').replace('<span class="loading-mark">s<span>o</span></span>','<span class="loading-mark">n<span>a</span></span>');
 html=html.replace('<h1 id="landing-title"><span>Votre sur-mesure</span><br>en 3 minutes.</h1>','<h1 id="landing-title"><span>Votre meuble Anima.</span><br>Votre atelier 3D.</h1>')
  .replace('<p class="landing-description">Créez votre salle de bains de A à Z<br>avec Le Roy Factory.</p>','<p class="landing-description">Composez vos meubles, choisissez les matières<br>et personnalisez vos plans dans l’atelier.</p>')
  .replace('<button id="direct-atelier">','<button id="direct-atelier" hidden>');
 if(formats.length){const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));html=html.replace(/(<select\b[^>]*id="cabinet-format"[^>]*>)[\s\S]*?<\/select>/,(_,start)=>start+formats.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.name)+' · H '+Math.round(f.height*100)+' cm</option>').join('')+'</select>');}
 html=html.replace('<label class="full-field">Façade du meuble<select id="cabinet-facade-mode">','<label class="full-field" hidden>Façade du meuble<select id="cabinet-facade-mode">')
  .replace('<p class="control-note">Chants gauche et droit visibles de 19 mm, dans la finition du meuble.</p>','')
  .replace(/<p>Atelier expérimental indépendant\.[\s\S]*?<\/p>/,'<p>Collection NEOBATH ANIMA : façades Pura et Ribelle, 42 modules et six finitions fabricant. Dimensions actuelles : <span id="about-current-size"></span>.</p>')
  .replace(/<dl>[\s\S]*?<\/dl>/,'<dl><div><dt>Plan et vasque Anima</dt><dd id="detail-sella-ref">Référence de la sélection</dd></div><div><dt>Dimensions du plan</dt><dd id="detail-top-size"></dd></div></dl>');
 html=html.replace('H 54 cm · P 46 cm','H 52 cm · P 46 cm')
  .replace('id="size-summary">80 × 54 × 46 cm','id="size-summary">80 × 52 × 46 cm')
  .replace('class="section-meta">H 54 · P 46 cm','class="section-meta">H 52 · P 46 cm')
  .replace('<strong>Meuble</strong><small>4 formats</small>','<strong>Meuble</strong><small>Exemple ANIMA · 4 formats</small>')
  .replace('id="model-size-title">2 tiroirs · 80 cm','id="model-size-title">Pura · 2 tiroirs · 80 cm')
  .replace('id="finish-counter">1 / 8','id="finish-counter">6 / 6')
  .replace('aria-label="Huit finitions NEOBATH ANIMA"','aria-label="Six finitions NEOBATH ANIMA"')
  .replace('id="selected-finish">Roble Amazona','id="selected-finish">Rovere Alba')
  .replace('id="selected-description">Meuble suspendu · 2 tiroirs · prises de main à 45°','id="selected-description">Pura · sous-vasque · 2 tiroirs · façade lisse')
  .replace('id="basin-summary">Sella blanc brillant','id="basin-summary">Meuble seul — sans plan')
  .replace('id="basin-description">Vasque encastrée · miroir rond Ø 60','id="basin-description">Caisson seul · sans plan de travail ni vasque')
  .replace('id="add-menu-mirror" type="button">Miroir rond · Ø 60 cm','id="add-menu-mirror" type="button">Miroirs Neobath Anima')
  .replace('<strong>Miroir</strong><small>Ø 60 cm</small>','<strong>Miroir</strong><small>Formats catalogue</small>')
  .replace('<strong>Meuble</strong><small>4 formats</small>','<strong>Meuble</strong><small>5 modèles · rôle automatique</small>')
  .replace(/Les six familles de miroirs NEOBATH[^<]+/,'Les miroirs NEOBATH ANIMA sont proposés selon les modèles et les dimensions du catalogue. Les dispositifs électroniques d’antibuée ou de capteur ne sont pas simulés.')
  .replace('cette expérience n’écrit ni sur le site de production, ni dans Firebase, ni dans le CRM.','les projets Anima sont enregistrés dans votre espace privé.')
  .replace(/<p>Les bois utilisent les échantillons d’origine[\s\S]*?<\/p>/,'<p>Les finitions utilisent les visuels HD NEOBATH ANIMA et leur sens de fil adapté aux façades et côtés. Les couleurs doivent être validées sur les échantillons du fabricant. Les miroirs reflètent la scène ; le rendu interactif conserve les éclairages et ombres de Studio One.</p>');
 return html;
}
export const brandCSS='\n/* Studio One cards, sized for the eight source models in each Anima facade. */\n#about{display:none!important}.anima-maker{font:600 20px/1 Arial,sans-serif;letter-spacing:2px;margin-right:14px}.anima-collection{font:400 26px/1 Georgia,serif;letter-spacing:3px}.brand{display:flex;align-items:center}.brand-signature{margin-left:12px}body[data-view=wizard][data-step="0"] .step-content.model-step{overflow-y:auto;overflow-x:hidden}.model-step>.model-grid{height:auto;flex:none;grid-template-rows:none;grid-auto-rows:200px}@media(max-width:700px){.model-step>.model-grid{grid-auto-rows:205px}}@media(max-width:620px){.anima-maker{font-size:14px;margin-right:8px;letter-spacing:1px}.anima-collection{font-size:20px;letter-spacing:2px}}\n';

// The guided family cards use full-size manufacturer photography and scannable
// dimensions. All rules are scoped to the Anima skin; Studio One is untouched.
export const animaFamilyCSS = `
body[data-view=wizard][data-step="0"] .anima-family-grid{grid-auto-rows:auto;gap:14px;align-items:stretch}
.anima-family-grid .model-card{display:grid;grid-template-rows:auto auto 1fr;min-width:0;background:#fffdfa;border-color:#dad1c6}
.anima-family-grid .model-card[aria-pressed=true]{border-color:#825b3f}
.anima-family-grid .official-photo{aspect-ratio:1.55;display:block;position:relative;overflow:hidden;background:#e8dfd3}
.anima-family-grid .official-photo .anima-lifestyle-photo{width:100%;height:100%;display:block;object-fit:cover;object-position:50% 72%;background:none}
.anima-family-grid .anima-photo-caption{position:absolute;inset:auto 0 0;padding:16px 8px 5px;text-align:left;background:linear-gradient(transparent,#22170ce0);color:#fff;font-size:10px;line-height:1.2}
.anima-family-grid .model-art{min-height:84px;max-height:122px}
.anima-family-grid .model-caption{padding:9px;min-height:43px;gap:6px;flex-wrap:wrap}
.anima-family-grid .model-caption small{color:#66574b}
.anima-plumbing{width:100%;min-width:0;max-width:1100px;margin:0 auto 13px;padding:8px 10px 10px;border:1px solid #d5c9bb;border-radius:12px;background:#fffdfa;color:#503b2d}
.anima-plumbing legend{padding:0 6px;font-weight:700;font-size:13px}
.anima-plumbing-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.anima-plumbing button{min-height:48px;padding:7px 8px;border:1px solid #d5c9bb;border-radius:8px;background:#fff;color:#503b2d;display:grid;gap:3px;text-align:left;font-size:12px}
.anima-plumbing button[aria-pressed=true],.anima-facade-choice button[aria-pressed=true]{background:#eee1d4;border-color:#8c674a;color:#402d20}
.anima-plumbing small,.anima-plumbing p{font-size:10px;line-height:1.33;color:#66574b}
.anima-plumbing p{margin:6px 3px 0}
.anima-facade-choice{border-color:#d5c9bb}
@media(max-width:700px){body[data-view=wizard][data-step="0"] .anima-family-grid{gap:7px}.anima-family-grid .model-card{min-height:0}.anima-family-grid .model-caption small{font-size:8px}.anima-family-grid .anima-photo-caption{font-size:8px}.anima-family-grid .model-art{min-height:67px;max-height:102px}}
`;
