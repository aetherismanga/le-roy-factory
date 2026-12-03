import {openElementPanel,closeElementPanel} from './element-panels.js';
import {isItemPositionLocked,setItemPositionLock,setCompositionPositionLock} from './position-lock.js';
import {surfaceSeries,availableColors,renderSurfacePicker} from './surface-picker.js';
import {surfaceAssetURL} from './texture-loader.js';
import {resolveSurfaceTexture} from './surface-texture-selection.js';
import {enhanceVisualSelect} from './visual-choice.js';
import {nicheSurfaceFinish,nicheWallFinish,validateNiches} from './niches.js';
import {sameNichePosition} from './niche-editing.js';
import {NICHE_PROFILE_FINISHES,nicheProfileEdges,nicheProfilesEnabled,nicheMetalFinish,withDefaultNicheProfiles,nicheNeedsProfileDefaults,nichePerimeterFinish,withNichePerimeterProfiles} from './niche-profile-options.js';
import * as T from 'three';
import {COLLECTIONS,tileFormat,formatsForColor,layoutPatterns,normalizeLayout,defaultSurfacePattern} from './surface-catalog.js';
import {packagingFor,packagingKey} from './quantities.js';
import {optimizeLayout} from './tile-layout.js';
import {pickSelection} from './picking.js';
import {newTiledZone,zoneEditorCSS} from './tiled-zone-controls.js';
import {floorWallAlignment,calepinagePanelCSS} from './floor-wall-alignment.js';

const clone=v=>JSON.parse(JSON.stringify(v)),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mobileEditorQuery='(max-width:760px),(pointer:coarse) and (max-width:1024px)';
export function mountRenovation(api,{validateZones,renderZones,zoneProfileSegments,jointProfileSegments,disposeObject}){
 const {canvas,camera,controls}=api;let dialog,drag=null,auto=false,syncing=false,profileGroup=null,profileSignature='',context=null,zoneEditor=null,layoutEditor=null,rugSelection=null,nicheEditorRefresh=null,nicheEditingId=null;
 document.addEventListener?.('lrf-element-panel-open',event=>{layoutEditor?.close();zoneEditor?.close();if(dialog?.open&&dialog!==event.detail?.dialog){setNicheEditing(null);dialog.close();}});
 const style=document.createElement('style');style.textContent=`.start-project-note{font:12px/1.6 Arial,sans-serif;color:#6c7469}.start-project-primary{background:#294b3f!important;color:#fff!important;min-height:56px!important;font-size:15px!important;font-weight:600!important}.renovation-actions{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.renovation-actions button{min-height:44px;border:1px solid #cdd1c4;border-radius:8px;padding:10px 12px;background:#faf9f2;color:#29483e;cursor:pointer}.renovation-actions button[aria-pressed=true]{background:#294b3f;color:#fff}.renovation-context{border-top:1px solid #d9dccf;padding-top:18px;margin-top:20px}.renovation-context h3{font:600 14px Arial,sans-serif}.renovation-dialog{box-sizing:border-box;width:820px;max-width:calc(100% - 24px);max-height:calc(100dvh - 24px);padding:26px;border:1px solid #cdd1c4;border-radius:16px;background:#fffdf7;color:#2b3c32;overflow:auto}.renovation-dialog::backdrop{background:#19352b88;backdrop-filter:blur(5px)}.renovation-dialog button{min-height:44px;border:1px solid #cdd1c4;border-radius:8px;padding:10px 12px;background:#faf9f2;color:#29483e;cursor:pointer;font:13px Arial,sans-serif}.renovation-dialog h2{font:32px/1.15 Georgia,serif}.renovation-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.renovation-dialog label{display:grid;gap:7px;font:12px Arial,sans-serif}.renovation-dialog input,.renovation-dialog select{min-height:45px;width:100%;box-sizing:border-box;border:1px solid #ccd2c3;border-radius:8px;padding:10px;background:white;color:#29483e}.renovation-dialog p{font:13px/1.6 Arial,sans-serif}.renovation-status{min-height:24px;color:#945332}.renovation-zone-card{padding:12px;background:#f1eee3;border-radius:9px;margin:8px 0}.renovation-zone-card button{margin:6px}.scene-position-lock{position:absolute;right:14px;top:116px;z-index:5;width:44px;height:44px;display:grid;place-items:center;border:1px solid #cbd2c4;border-radius:50%;background:#fffdf4;color:#29483e;font-size:20px;cursor:pointer;transition:background-color .16s ease,color .16s ease,border-color .16s ease}.scene-position-lock[aria-pressed=false]{background:#fffdf4;color:#29483e;border-color:#cbd2c4}.scene-position-lock[aria-pressed=true]{background:#29483e;color:#fff;border-color:#29483e}@media(max-width:620px){.renovation-dialog{padding:18px}.renovation-fields{grid-template-columns:1fr 1fr}.renovation-dialog button{min-height:44px;border:1px solid #cdd1c4;border-radius:8px;padding:10px 12px;background:#faf9f2;color:#29483e;cursor:pointer;font:13px Arial,sans-serif}.renovation-dialog h2{font-size:27px}.scene-position-lock{top:116px}}`;style.textContent+=zoneEditorCSS()+calepinagePanelCSS();document.head.append(style);
 function button(parent,label,fn,id){const b=document.createElement('button');b.type='button';b.textContent=label;if(id)b.id=id;b.onclick=()=>{try{fn();}catch(e){api.status(e.message);}};parent.append(b);return b;}
 function field(parent,label,value,type='number',name=null){const l=document.createElement('label'),input=document.createElement('input');l.append(document.createTextNode(label));input.type=type;input.value=value??'';if(name)input.name=name;if(type==='number'){input.step='.1';input.inputMode='decimal';}l.append(input);parent.append(l);return input;}
 function select(parent,label,values,value,name){const l=document.createElement('label'),el=document.createElement('select');if(name)el.name=name;l.append(document.createTextNode(label));for(const option of values){const o=document.createElement('option');o.value=typeof option==='string'?option:option.id;o.textContent=typeof option==='string'?option:option.name;o.disabled=!!option.disabled;el.append(o);}el.value=value;l.append(el);parent.append(l);return el;}
 function setNicheEditing(id){if(nicheEditingId===id)return;nicheEditingId=id;api.onNicheEditingChange?.({id});}
 function modal(title,{dockOnMobile=false}={}){setNicheEditing(null);layoutEditor?.close();if(!dialog){dialog=document.createElement('dialog');dialog.className='renovation-dialog';dialog.id='renovation-dialog';document.body.append(dialog);dialog.addEventListener?.('close',()=>{if(!dialog.open)setNicheEditing(null);});}if(dialog.open)dialog.close();dialog.replaceChildren();const close=button(dialog,'Fermer ×',()=>{setNicheEditing(null);dialog.close();});close.style.float='right';const h=document.createElement('h2');h.textContent=title;dialog.append(h);const status=document.createElement('p');status.className='renovation-status';status.setAttribute('role','status');dialog.append(status);openElementPanel(dialog,{dockOnMobile});return {dialog,status};}
 const room=()=>api.getRoom(),comp=()=>api.getComposition(),floor=()=>api.getFloorFinish();
 function touch(){api.refresh();api.invalidate();api.checkpoint();}
 function ready(){if(api.readonly())throw Error('Cette commande est validée. Dupliquez-la pour la modifier.');if(comp().locked)throw Error('Déverrouillez la composition pour modifier son implantation.');}
 function setLock(value,itemId=null){if(api.readonly())return false;const c=comp();if(itemId){const item=c.items.find(i=>i.id===itemId);if(!item)return false;setItemPositionLock(c,item,value);if(value&&['cabinet','column'].includes(item.type)){auto=true;autoCalepinage();}}else{setCompositionPositionLock(c,value);for(const finish of [floor(),...room().walls.map((_,i)=>api.getWallFinish(i))])for(const zone of finish.zones||[])delete zone.positionUnlocked;api.resetPartitionPositionUnlocks?.();if(value){auto=true;autoCalepinage();}}lockControls();nicheEditorRefresh?.();zoneEditor?.refreshMutability?.();touch();return true;}
 function lockControls(){
  const c=comp(),locked=!!c.locked,main=document.querySelector('#composition-position-lock'),quick=document.querySelector('#scene-position-lock');
  for(const b of [main,quick]){
   if(!b)continue;
   b.setAttribute('aria-pressed',String(locked));
   b.title=locked?'Composition verrouillée · appuyer pour déverrouiller':'Composition déverrouillée · appuyer pour verrouiller';
  }
  if(main)main.textContent=locked?'Déverrouiller la composition':'Verrouiller la composition';
  if(quick){
   quick.setAttribute('aria-label',locked?'Composition verrouillée : déverrouiller':'Composition déverrouillée : verrouiller');
   // Closed shackle and green surface when locked; separated shackle and light surface when unlocked.
   const shackle=locked?'M8 10V7a4 4 0 0 1 8 0v3':'M8 10V7a4 4 0 0 1 8 0';
   quick.innerHTML='<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="'+shackle+'"/><path d="M12 14v3"/></svg>';
  }
 }
 function surfaceFor(kind,index){return kind==='floor'?room().floor:room().walls[index];}
 function finishFor(kind,index){return kind==='floor'?floor():api.getWallFinish(index);}
 function calepinage(kind,index=api.getSelectedWall()){
  const surface=surfaceFor(kind,index),finish=finishFor(kind,index);if(!surface)return false;if(finish.collection==='Peinture'){api.status('Choisissez un carrelage pour préparer son calepinage.');return false;}
  const anchors=kind==='wall'?comp().items.filter(i=>i.placement.wall===index&&isItemPositionLocked(comp(),i)).map(i=>({u:i.placement.u/100,y:i.placement.height/100})):[];
  surface.setLayout(optimizeLayout(surface,surface.layout,anchors));surface.refreshTileColors?.();touch();return true;
 }
 function autoCalepinage(){for(const [i,w]of room().walls.entries()){const f=api.getWallFinish(i);for(const z of f.zones||[]){if(!z.alignFurniture||z.locked)continue;const item=comp().items.filter(item=>item.type==='cabinet'&&item.placement.wall===i).sort((a,b)=>Math.abs(a.placement.u-(z.x+z.width/2))-Math.abs(b.placement.u-(z.x+z.width/2)))[0];if(item){const next={...z,x:item.placement.u-item.dimensions.width*50,width:item.dimensions.width*100,y:0,height:w.height*100};if(!validateZones(w,f.zones.map(a=>a.id===z.id?next:a)))Object.assign(z,next);}}if(f.collection!=='Peinture')calepinage('wall',i);}sync();calepinage('floor');}
 function showCalepinage(kind,index=api.getSelectedWall()){
  const surface=surfaceFor(kind,index),finish=finishFor(kind,index);if(!surface||!finish)return false;
  const formats=formatsForColor(finish.collection,finish.color);if(!formats.length){api.status('Choisissez un carrelage pour préparer son calepinage.');return false;}
  closeElementPanel();layoutEditor?.close();zoneEditor?.close();if(dialog?.open)dialog.close();
  const boxExpo=document.body.classList.contains('elios-box');
  const d=document.createElement('aside');d.id='calepinage-editor';d.className='calepinage-panel lrf-workspace-overlay';d.setAttribute('role','region');d.setAttribute('aria-label',kind==='floor'?'Calepinage du sol':'Calepinage du mur');d.tabIndex=-1;d.dataset.kind=kind;d.dataset.wallIndex=String(index);
  const heading=document.createElement('div');heading.className='calepinage-heading';const title=document.createElement('h2');title.textContent=kind==='floor'?'Calepinage du sol':'Calepinage · '+api.wallLabel(index);heading.append(title);d.append(heading);
  const compact=button(heading,'Réduire',()=>{const reduced=d.classList.toggle('calepinage-minimized');compact.textContent=reduced?'Agrandir':'Réduire';compact.setAttribute('aria-expanded',String(!reduced));},'toggle-calepinage-editor');compact.className='calepinage-minimize';compact.setAttribute('aria-expanded','true');
  const close=button(heading,'×',()=>d.close(),'close-calepinage-editor');close.setAttribute('aria-label','Fermer le calepinage');
  const status=document.createElement('p');status.className='renovation-status';status.setAttribute('role','status');d.append(status);
  const hint=document.createElement('p');hint.className='calepinage-hint';hint.textContent='Les changements sont visibles immédiatement dans la pièce.';d.append(hint);
  const settings=document.querySelector('#settings'),scroll=settings?.scrollTop||0,view=api.stage.ownerDocument?.defaultView||globalThis.window;
  let rail=null,closed=false,updateCompactLayout;
  function dock(){
   if(closed)return;
   const desktop=typeof matchMedia==='function'?matchMedia('(min-width:761px)').matches:(globalThis.innerWidth||0)>760;
   const target=(desktop||boxExpo)&&!document.fullscreenElement&&!api.stage.classList.contains('expanded')&&settings&&settings.getBoundingClientRect().width>100?settings:null;
   if(rail&&rail!==target)rail.classList.remove('layout-editor-open');
   rail=target;d.classList.toggle('calepinage-docked',!!rail);
   const compactRail=Boolean(rail&&boxExpo&&view?.matchMedia?.(mobileEditorQuery)?.matches);
   d.classList.toggle('calepinage-compact-rail',compactRail);
   if(compactRail&&d.classList.contains('calepinage-minimized')){
    d.classList.remove('calepinage-minimized');compact.textContent='Réduire';compact.setAttribute('aria-expanded','true');
   }
   updateCompactLayout?.(compactRail);
   if(rail){rail.classList.add('layout-editor-open');if(d.parentElement!==rail){rail.append(d);rail.scrollTop=0;}}
   else if(d.parentElement!==api.stage)api.stage.append(d);
  }
  const resizeObserver=typeof MutationObserver==='function'?new MutationObserver(dock):null;
  d.close=()=>{if(closed)return;closed=true;if(layoutEditor?.element===d)layoutEditor=null;document.removeEventListener('fullscreenchange',dock);view?.removeEventListener?.('resize',dock);resizeObserver?.disconnect();api.stage.classList.remove('calepinage-open');rail?.classList.remove('layout-editor-open');if(settings)settings.scrollTop=scroll;d.remove();};
  d.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();d.close();}event.stopPropagation();});
  for(const type of ['pointerdown','pointerup','pointermove','click','wheel'])d.addEventListener(type,event=>event.stopPropagation());
  const collection=finish.collection,color=finish.color,l={...surface.layout},fields=document.createElement('div');fields.className='renovation-fields';d.append(fields);
  const currentFormat=formats.find(f=>f.id===finish.format)||formats.find(f=>Math.abs(f.width-l.width)<.001&&Math.abs(f.height-l.height)<.001)||formats[0];
  const format=select(fields,'Format du carreau',formats.map(f=>({id:f.id,name:f.label||f.id.replace('x',' × ')+' cm'})),currentFormat.id,'format');
  const direction=select(fields,'Sens de pose',[{id:'horizontal',name:'Horizontal'},{id:'vertical',name:'Vertical'}],l.direction,'direction'),pattern=select(fields,'Disposition',layoutPatterns(collection,color,format.value,l),l.pattern,'pattern');
  const reloadPatterns=()=>{const keep=pattern.value,values=layoutPatterns(collection,color,format.value,surface.layout);pattern.replaceChildren(...values.map(p=>new Option(p.name,p.id)));pattern.value=values.some(p=>p.id===keep)?keep:values[0]?.id;};reloadPatterns();
  const joint=field(fields,'Largeur des joints (mm)',l.groutWidth||2,'number','groutWidth');joint.min='1';joint.max='10';
  const x=field(fields,'Départ horizontal (cm)',l.x,'number','x'),y=field(fields,kind==='floor'?'Départ en profondeur (cm)':'Départ vertical (cm)',l.y,'number','y');for(const control of [x,y]){control.min='-1000';control.max='1000';}
  const packaging=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Conditionnement · quantités';packaging.append(summary);const packFields=document.createElement('div');packFields.className='renovation-fields';packaging.append(packFields);d.append(packaging);
  let pack=packagingFor(finish,format.value);const m2=field(packFields,'m² par boîte',pack.m2Box||'','number','m2Box'),pcs=field(packFields,'Pièces par boîte',pack.pcsBox||'','number','pcsBox');pcs.step='1';m2.min='0.001';pcs.min='1';
  let alignWall,alignButton,alignmentNote;
  const selectedLayout=()=>{const f=formats.find(f=>f.id===format.value);return f?normalizeLayout({...surface.layout,...f,x:Number(x.value),y:Number(y.value),direction:direction.value,pattern:pattern.value,groutWidth:Number(joint.value),shape:f.shape},collection,f.id,color):null;};
  function alignment(){const wallIndex=Number(alignWall?.value),wall=room().walls[wallIndex],wallFinish=api.getWallFinish(wallIndex),wallFormat=formatsForColor(wallFinish?.collection,wallFinish?.color).find(f=>f.id===wallFinish?.format)||formatsForColor(wallFinish?.collection,wallFinish?.color).find(f=>Math.abs(f.width-wall?.layout.width)<.001&&Math.abs(f.height-wall?.layout.height)<.001);return floorWallAlignment({floorLayout:selectedLayout(),wallLayout:wall?.layout,floorFormat:formats.find(f=>f.id===format.value),wallFormat,floorGroup:surface.group,wallGroup:wall?.group,wallTiled:wallFinish?.collection!=='Peinture'});}
  function updateAlignment(){if(!alignButton)return;const result=alignment();alignButton.disabled=!result.allowed||api.readonly()||comp().locked;alignmentNote.textContent=result.reason;return result;}
  let applying=false;
  function applyLayout({carton=false}={}){
   if(closed||layoutEditor?.element!==d||applying)return false;
   try{
    ready();if([x,y,joint].some(el=>String(el.value).trim()===''||!Number.isFinite(Number(el.value))))return false;
    if(Number(joint.value)<1||Number(joint.value)>10||[x,y].some(el=>Math.abs(Number(el.value))>1000))throw Error('Départ : −1000 à 1000 cm ; largeur des joints : 1 à 10 mm.');
    const next=selectedLayout();if(!next)throw Error('Choisissez un format disponible.');
    if(carton&&Boolean(m2.value)!==Boolean(pcs.value))throw Error('Renseignez les pièces et les m² par boîte, ou laissez les deux champs vides.');
    if(carton&&m2.value&&pcs.value&&!(Number(m2.value)>0&&Number.isInteger(Number(pcs.value))&&Number(pcs.value)>0))throw Error('Conditionnement invalide.');
    applying=true;
    if(finish.format&&finish.format!==format.value||Math.abs((surface.layout.width||0)-next.width)>.001||Math.abs((surface.layout.height||0)-next.height)>.001){for(const key of ['catalogueKey','reference','sourceColorId','colorId','fidelity','contractVersion','finish','pack'])delete finish[key];}
    finish.format=format.value;const mainFormat=document.querySelector('#'+kind+'-tile-format');if(mainFormat&&(kind==='floor'||index===api.getSelectedWall()))mainFormat.value=format.value;
    if(carton){if(m2.value&&pcs.value){finish.pack={format:format.value,collection,color,m2Box:Number(m2.value),pcsBox:Number(pcs.value),source:Number(m2.value)===pack.m2Box&&Number(pcs.value)===pack.pcsBox?pack.source||'Fiche fabricant':'Conditionnement renseigné dans le projet'};finish.packs={...finish.packs,[packagingKey(finish,format.value)]:{...finish.pack}};}else{if(finish.packs)delete finish.packs[packagingKey(finish,format.value)];if(finish.pack?.format===format.value)delete finish.pack;}}
    surface.setLayout(next);surface.refreshTileColors?.();touch();status.textContent='Calepinage actualisé.';updateAlignment();return true;
   }catch(error){status.textContent=error.message;return false;}finally{applying=false;}
  }
  let alignmentSection;
  if(kind==='floor'){
   const section=document.createElement('section');alignmentSection=section;section.className='calepinage-alignment';d.append(section);
   alignWall=select(section,'Aligner les joints sur',room().walls.map((wall,i)=>({id:String(i),name:api.wallLabel(i)})),String(api.getSelectedWall()),'alignWall');
   alignmentNote=document.createElement('p');alignmentNote.id='floor-wall-alignment-note';section.append(alignmentNote);
   alignButton=button(section,'Aligner sur ce mur',()=>{const result=updateAlignment();if(!result?.allowed)return;x.value=result.layout.x;y.value=result.layout.y;if(applyLayout())status.textContent='Joints du sol alignés sur '+api.wallLabel(Number(alignWall.value))+'.';},'align-floor-to-wall');alignWall.onchange=updateAlignment;
  }
  const actions=document.createElement('div');actions.className='renovation-actions';d.append(actions);
  button(actions,'Optimiser les coupes',()=>{if(!applyLayout())return;calepinage(kind,index);x.value=surface.layout.x;y.value=surface.layout.y;status.textContent='Départ optimisé. Les coupes et quantités sont actualisées.';updateAlignment();},'optimize-calepinage');
  const done=button(actions,'Terminer',()=>{if(applyLayout({carton:true}))d.close();},'apply-calepinage');
  button(actions,kind==='floor'?'Ajouter un tapis':'Ajouter une bande',()=>showZone(kind,index),'add-tile-zone');
  for(const z of finish.zones||[]){const card=document.createElement('div');card.className='renovation-zone-card';card.append(document.createTextNode((z.name||'Zone')+' · '+z.width+' × '+z.height+' cm'));button(card,'Modifier',()=>showZone(kind,index,z.id));d.append(card);}
  const live=()=>{applyLayout();updateAlignment();};
  format.onchange=()=>{pack=packagingFor(finish,format.value);m2.value=pack.m2Box||'';pcs.value=pack.pcsBox||'';reloadPatterns();live();};direction.onchange=live;pattern.onchange=live;for(const input of [x,y,joint])input.oninput=live;
  for(const input of [m2,pcs])input.onchange=()=>applyLayout({carton:true});
  const locked=api.readonly()||comp().locked;for(const control of [format,direction,pattern,x,y,joint,m2,pcs,done])control.disabled=!!locked;
  if(boxExpo){
   const advanced=document.createElement('details'),label=document.createElement('summary'),offsets=document.createElement('div');
   advanced.id='calepinage-advanced';label.textContent=kind==='floor'?'Départs et alignement':'Départs du carrelage';
   offsets.className='renovation-fields';advanced.append(label,offsets);
   const offsetLabels=[x.parentElement,y.parentElement];
   updateCompactLayout=compactRail=>{
    if(compactRail===d.contains(advanced))return;
    if(compactRail){
     offsets.append(...offsetLabels);
     if(alignmentSection)advanced.append(alignmentSection);
     fields.after(actions,advanced);
    }else{
     fields.append(...offsetLabels);
     if(alignmentSection)packaging.after(alignmentSection);
     const firstZone=d.querySelector('.renovation-zone-card');
     if(firstZone)firstZone.before(actions);else d.append(actions);
     advanced.remove();
    }
   };
  }
  layoutEditor={element:d,kind,index,surface,collection,color,close:()=>d.close(),refresh:updateAlignment};
  api.stage.classList.add('calepinage-open');dock();document.addEventListener('fullscreenchange',dock);view?.addEventListener?.('resize',dock);resizeObserver?.observe(api.stage,{attributes:true,attributeFilter:['class']});updateAlignment();
  return true;
 }

 function clearRugSelection(){rugSelection?.remove();rugSelection=null;}
 function refreshRugSelection(){
  const entry=zoneEditor&&zoneAt(zoneEditor.id);if(!entry||entry.kind!=='floor'||typeof document.createElementNS!=='function'){clearRugSelection();return;}
  const face=room().floor.decorativeZones?.find(face=>face.zone.id===entry.z.id);if(!face){clearRugSelection();return;}
  if(!rugSelection){rugSelection=document.createElementNS('http://www.w3.org/2000/svg','svg');rugSelection.classList.add('rug-selection-overlay');rugSelection.setAttribute('aria-hidden','true');rugSelection.append(document.createElementNS('http://www.w3.org/2000/svg','polygon'));api.stage.append(rugSelection);}
  const stage=api.stage.getBoundingClientRect(),r=canvas.getBoundingClientRect();rugSelection.setAttribute('viewBox','0 0 '+stage.width+' '+stage.height);
  const points=[[0,0],[entry.z.width/100,0],[entry.z.width/100,entry.z.height/100],[0,entry.z.height/100]].map(([x,y])=>{const p=face.group.localToWorld(new T.Vector3(x,y,0)).project(camera);return [r.left-stage.left+(p.x+1)*r.width/2,r.top-stage.top+(1-p.y)*r.height/2,p.z];});
  rugSelection.style.display=points.some(p=>p[2]<-1||p[2]>1)?'none':'';rugSelection.querySelector('polygon').setAttribute('points',points.map(p=>p.slice(0,2).join(',')).join(' '));
 }
 function zoneAt(id){for(const [kind,index,finish] of [['floor',0,floor()],...room().walls.map((_,i)=>['wall',i,api.getWallFinish(i)])]){const z=finish.zones?.find(z=>z.id===id);if(z)return {kind,index,finish,z};}return null;}
 function saveZone(kind,index,value){if(api.readonly())throw Error('Cette commande est validée. Dupliquez-la pour la modifier.');const active=zoneAt(value.id);if(comp().locked&&(!active||isItemPositionLocked(comp(),active.z)))throw Error('Déverrouillez cette zone pour la modifier.');if(kind==='wall')value={...value,profileEdges:{...value.profileEdges,top:'none',bottom:'none'}};const saved=finishFor(kind,index)?.zones?.find(z=>z.id===value.id),preserved=saved?.collection===value.collection&&saved?.color===value.color;const catalog=COLLECTIONS[value.collection],choice=catalog?.colors.find(c=>c.id===value.color);if(!choice||!preserved&&!availableColors(value.collection).some(c=>c.id===value.color)||!formatsForColor(value.collection,value.color).some(f=>f.id===value.format))throw Error('Choisissez un coloris et un format fabricant disponibles.');if(!layoutPatterns(value.collection,value.color,value.format).some(p=>p.id===(value.pattern||'straight')))throw Error('Cette pose n’est pas disponible pour ce coloris et ce format fabricant.');const surface=surfaceFor(kind,index),finish=finishFor(kind,index),zones=clone(finish.zones||[]),i=zones.findIndex(z=>z.id===value.id);if(i>=0&&isItemPositionLocked(comp(),zones[i]))throw Error('Déverrouillez cette zone pour la déplacer.');if(i>=0)zones[i]=value;else zones.push(value);const error=validateZones(surface,zones);if(error)throw Error(error);finish.zones=zones;sync();touch();return value;}

 // Snap dragged zones to the closest valid position instead of rejecting the drop.
 function nearestZonePosition(zone,kind,index,requestedX,requestedY){
  const surface=surfaceFor(kind,index),zones=finishFor(kind,index)?.zones||[];
  const xs=surface.polygon.map(p=>p[0]*100),ys=surface.polygon.map(p=>p[1]*100);
  const left=Math.min(...xs),right=Math.max(...xs)-zone.width,bottom=Math.min(...ys),top=Math.max(...ys)-zone.height;
  if(right<left||top<bottom)return null;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,Math.round(n)));
  const goalX=clamp(requestedX,left,right),goalY=clamp(requestedY,bottom,top);
  const choicesX=new Set([goalX,clamp(left,left,right),clamp(right,left,right)]);
  const choicesY=new Set([goalY,clamp(bottom,bottom,top),clamp(top,bottom,top)]);
  const obstacles=[
   ...(surface.openings||[]).map(o=>({left:o.left*100,right:o.right*100,bottom:o.bottom*100,top:o.top*100})),
   ...(kind==='floor'?[]:zones.filter(o=>o.id!==zone.id)).map(o=>({left:o.x,right:o.x+o.width,bottom:o.y,top:o.y+o.height})),
   ...(surface.baseHoles||[]).map(p=>({left:Math.min(...p.map(a=>a[0]))*100,right:Math.max(...p.map(a=>a[0]))*100,bottom:Math.min(...p.map(a=>a[1]))*100,top:Math.max(...p.map(a=>a[1]))*100}))
  ];
  for(const o of obstacles){choicesX.add(clamp(o.left-zone.width,left,right));choicesX.add(clamp(o.right,left,right));choicesY.add(clamp(o.bottom-zone.height,bottom,top));choicesY.add(clamp(o.top,bottom,top));}
  for(const point of surface.polygon){choicesX.add(clamp(point[0]*100,left,right));choicesX.add(clamp(point[0]*100-zone.width,left,right));choicesY.add(clamp(point[1]*100,bottom,top));choicesY.add(clamp(point[1]*100-zone.height,bottom,top));}
  const candidates=[];
  for(const x of choicesX)for(const y of choicesY)candidates.push({x,y,distance:(x-requestedX)**2+(y-requestedY)**2});
  candidates.sort((a,b)=>a.distance-b.distance);
  for(const p of candidates){
   const proposed={...zone,x:p.x,y:p.y};
   const next=zones.some(o=>o.id===zone.id)?zones.map(o=>o.id===zone.id?proposed:o):[...zones,proposed];
   if(!validateZones(surface,next))return {x:p.x,y:p.y,adjusted:p.x!==goalX||p.y!==goalY};
  }
  return null;
 }
 function showZone(kind,index=api.getSelectedWall(),id=null){
  const surface=surfaceFor(kind,index),finish=finishFor(kind,index);if(!surface||!finish)return false;
  const prior=finish.zones?.find(z=>z.id===id),z=clone(prior||{id:'zone-'+crypto.randomUUID(),...newTiledZone(surface,finish,kind)}),desktop=typeof matchMedia==='function'?matchMedia('(min-width:761px) and (pointer:fine)').matches:(globalThis.innerWidth||0)>760;
  const compact=desktop||kind==='floor',boxExpo=document.body.classList.contains('elios-box');
  closeElementPanel();layoutEditor?.close();if(zoneEditor)zoneEditor.close();if(dialog?.open)dialog.close();
  let editorClosed=false,hasCreated=!!prior;
  let d,status;if(compact){
   d=document.createElement('aside');d.id='tile-zone-editor';d.className='renovation-zone-panel lrf-workspace-overlay';d.setAttribute('role','region');d.setAttribute('aria-label',kind==='wall'?'Modifier la colonne carrelée':'Modifier le tapis de carrelage');d.dataset.zoneId=z.id;d.dataset.kind=kind;d.dataset.wallIndex=String(index);
   const heading=document.createElement('div');heading.className='zone-panel-heading';const title=document.createElement('h2');title.textContent=kind==='wall'?'Colonne carrelée':'Tapis de carrelage';heading.append(title);d.append(heading);
   const close=button(heading,'×',()=>d.close(),'close-tile-zone-editor');close.className='zone-panel-close';close.setAttribute('aria-label',kind==='floor'?'Fermer les options du tapis':'Fermer les options de la colonne');
   if(!desktop){const minimize=button(heading,'Réduire',()=>{const reduced=d.classList.toggle('zone-panel-minimized');minimize.textContent=reduced?'Agrandir':'Réduire';minimize.setAttribute('aria-expanded',String(!reduced));},'toggle-tile-zone-editor');minimize.className='zone-panel-minimize';minimize.setAttribute('aria-expanded','true');heading.append(close);}
   status=document.createElement('p');status.className='renovation-status';status.setAttribute('role','status');d.append(status);
   const settings=document.querySelector('#settings'),scroll=settings?.scrollTop||0,view=api.stage.ownerDocument?.defaultView||globalThis.window;let rail=null;
   function dock(){
    if(editorClosed)return;
    const desktop=typeof matchMedia==='function'?matchMedia('(min-width:761px) and (pointer:fine)').matches:(globalThis.innerWidth||0)>760;
    const target=(desktop||boxExpo)&&!document.fullscreenElement&&!api.stage.classList.contains('expanded')&&settings&&settings.getBoundingClientRect().width>100?settings:null;
    if(rail&&rail!==target)rail.classList.remove('zone-editor-open');
    rail=target;d.classList.toggle('zone-panel-docked',!!rail);
    if(rail&&boxExpo&&d.classList.contains('zone-panel-minimized')){
     d.classList.remove('zone-panel-minimized');const minimize=d.querySelector('.zone-panel-minimize');
     minimize.textContent='Réduire';minimize.setAttribute('aria-expanded','true');
    }
    const parent=rail||api.stage;if(d.parentElement!==parent){parent.append(d);if(rail)rail.scrollTop=0;}
    rail?.classList.add('zone-editor-open');
   }
   dock();document.addEventListener('fullscreenchange',dock);view?.addEventListener?.('resize',dock);const dockObserver=typeof MutationObserver==='function'?new MutationObserver(dock):null;dockObserver?.observe(api.stage,{attributes:true,attributeFilter:['class']});
   d.close=()=>{if(editorClosed)return;editorClosed=true;if(zoneEditor?.element===d)zoneEditor=null;document.removeEventListener('fullscreenchange',dock);view?.removeEventListener?.('resize',dock);dockObserver?.disconnect();rail?.classList.remove('zone-editor-open');if(settings)settings.scrollTop=scroll;d.remove();};
  }else{const modalState=modal(boxExpo?'Colonne carrelée':z.name||'Zone de carrelage',{dockOnMobile:boxExpo});d=modalState.dialog;status=modalState.status;}
  const fields=document.createElement('div');fields.className='renovation-fields';d.append(fields);
  if(boxExpo)fields.classList.add('eb-zone-fields');
  const seriesValues=(brand,selected)=>{const entries=surfaceSeries(brand,kind).map(([id])=>({id,name:id}));if(COLLECTIONS[selected]&&!entries.some(o=>o.id===selected))entries.unshift({id:selected,name:selected+' · référence enregistrée',disabled:true});return entries;};
  const brands=boxExpo?['ELIOS']:['ELIOS','VIEW'];
  const name=field(fields,'Nom',z.name,'text','name'),brand=select(fields,'Usine',brands,COLLECTIONS[z.collection]?.brand||'ELIOS','brand'),collection=select(fields,'Série',seriesValues(brand.value,z.collection),z.collection,'collection'),color=select(fields,'Couleur',[],null,'color'),format=select(fields,'Format',[],null,'format');
  if(boxExpo)brand.parentElement.hidden=true;
  let seriesVisual,colorVisual;
  // The stored SKU illustrates only its own colour and size. Browsing another
  // entry resolves its reviewed colour face without writing a new reference.
  function materialEntry(series,id,formatId,label,disabled=false){
   const definition=COLLECTIONS[series]?.colors.find(choice=>choice.id===id),saved=current(),same=saved.collection===series&&saved.color===id&&saved.format===formatId;
   const selection=resolveSurfaceTexture(series,id,'balanced',same?saved:{format:formatId}),file=selection.files[0];
   return {value:id,label,image:file?surfaceAssetURL(file):'',detail:[definition?.name||id,formatId&&formatId.replaceAll('x',' × ')+' cm',same&&saved.reference&&'Réf. '+saved.reference].filter(Boolean).join(' · '),disabled};
  }
  function visualEntries(){
   const series=seriesValues(brand.value,collection.value).map(choice=>{
    const colors=availableColors(choice.id),id=choice.id===collection.value?color.value:colors[0]?.id,formats=formatsForColor(choice.id,id),size=formats.some(item=>item.id===format.value)?format.value:formats[0]?.id;
    return {...materialEntry(choice.id,id,size,choice.name,choice.disabled),value:choice.id};
   });
   const colors=Array.from(color.children).map(option=>{const formats=formatsForColor(collection.value,option.value),size=formats.some(item=>item.id===format.value)?format.value:formats[0]?.id;return materialEntry(collection.value,option.value,size,option.textContent,option.disabled);});
   return {series,colors};
  }
  function syncVisualChoices(){
   if(!seriesVisual||!colorVisual)return;const entries=visualEntries();
   seriesVisual.sync(entries.series);colorVisual.sync(entries.colors);
  }
  function reloadColors(preferredColor,preferredFormat){
   const c=COLLECTIONS[collection.value],choices=availableColors(collection.value),saved=c?.colors.find(co=>co.id===preferredColor);
   color.replaceChildren(...choices.map(co=>new Option(co.name,co.id)));if(saved&&!choices.some(co=>co.id===saved.id)){const legacy=new Option(saved.name+' · référence enregistrée',saved.id,true,true);legacy.disabled=true;legacy.dataset.legacyMaterial='true';color.prepend(legacy);}color.value=saved?saved.id:choices[0]?.id||'';reloadFormats(preferredFormat);
  }
  function reloadFormats(preferred){const fs=formatsForColor(collection.value,color.value);format.replaceChildren(...fs.map(f=>new Option(f.label||f.id.replace('x',' × ')+' cm',f.id)));format.value=fs.some(f=>f.id===preferred)?preferred:fs[0]?.id||'';}
  reloadColors(z.color,z.format);
  const x=field(fields,'Position X (cm)',z.x,'number','x'),y=field(fields,kind==='floor'?'Position Y (cm)':'Départ en hauteur (cm)',z.y,'number','y'),width=field(fields,'Largeur (cm)',z.width,'number','width'),height=field(fields,kind==='floor'?'Profondeur (cm)':'Hauteur (cm)',z.height,'number','height'),direction=select(fields,'Sens du carreau',[{id:'horizontal',name:'Horizontal'},{id:'vertical',name:'Vertical'}],z.direction||surface.layout?.direction||'horizontal','direction'),pattern=select(fields,'Pose',[],z.pattern||'straight','pattern'),grout=field(fields,'Couleur du joint',z.groutColor,'color','groutColor'),joint=field(fields,'Joint (mm)',z.groutWidth||2,'number','groutWidth');
  const profile=select(fields,kind==='wall'?'Profils verticaux':'Profil de contour',[{id:'none',name:'Sans profil'},{id:'Argent',name:'Aluminium argent'},{id:'Noir',name:'Noir'},{id:'Doré',name:'Doré'},{id:'Bronze',name:'Bronze'}],z.profile?z.profileColor||'Argent':'none','profile');
  const edges=document.createElement('div');edges.className='renovation-fields';const profileEdges={};for(const [edge,label]of (kind==='wall'?[['left','Profil gauche'],['right','Profil droit']]:[['left','Profil gauche'],['right','Profil droit'],['top','Profil haut'],['bottom','Profil bas']]))profileEdges[edge]=select(edges,label,[{id:'none',name:'Sans profil'},'Argent','Noir','Doré','Bronze'],z.profileEdges?.[edge]??(z.profile?z.profileColor||'Argent':'none'),'profile-'+edge);
  if(kind==='wall'&&!boxExpo)d.append(edges);
  let advanced=null;
  if(compact||boxExpo){
   const options=document.createElement('details'),summary=document.createElement('summary');
   options.id='tile-zone-options';summary.textContent=boxExpo?'Position, joints et profilés':'Options · position, pose et joints';
   advanced=document.createElement('div');advanced.className='renovation-fields';
   const advancedControls=boxExpo?[name,x,y,direction,grout,joint,profile]:[name,x,y,direction,pattern,grout,joint,profile];
   for(const control of advancedControls)advanced.append(control.parentElement);
   if(boxExpo){
    options.className='eb-zone-options';
    for(const control of [collection,color,format,pattern])control.parentElement.classList.add('eb-zone-full');
    profile.parentElement.classList.add('eb-zone-full');
    if(kind==='wall'){edges.classList.add('eb-zone-full');advanced.append(edges);}
   }
   options.append(summary,advanced);d.append(options);
  }
  const allControls=[name,brand,collection,color,format,x,y,width,height,direction,pattern,grout,joint,profile,...Object.values(profileEdges)];
  const current=()=>zoneAt(z.id)?.z||z;
  function updateMutability(){const locked=api.readonly()||isItemPositionLocked(comp(),current());for(const control of allControls)control.disabled=!!locked;seriesVisual?.sync();colorVisual?.sync();return locked;}
  function reloadPatterns(reset=false){const keep=reset?defaultSurfacePattern(collection.value,color.value,format.value):pattern.value,items=layoutPatterns(collection.value,color.value,format.value);pattern.replaceChildren(...items.map(p=>new Option(p.name,p.id)));pattern.value=items.some(p=>p.id===keep)?keep:items[0]?.id||'straight';}reloadPatterns();
  function value(){
   const saved=current(),next={...clone(saved),name:name.value.slice(0,80),collection:collection.value,color:color.value,format:format.value,x:Number(x.value),y:Number(y.value),width:Number(width.value),height:Number(height.value),direction:direction.value,groutColor:grout.value,groutWidth:Number(joint.value),pattern:pattern.value,alignFurniture:!!z.alignFurniture,profile:profile.value!=='none',profileColor:profile.value,profileEdges:{...(kind==='wall'?{top:'none',bottom:'none'}:{}),...Object.fromEntries(Object.entries(profileEdges).map(([edge,control])=>[edge,control.value]))}};
   if(saved.collection!==next.collection||saved.color!==next.color||saved.format!==next.format)for(const key of ['catalogueKey','reference','sourceColorId','colorId','fidelity','contractVersion','finish','pack'])delete next[key];
   return next;
  }
  let persisting=false;
  function persist(){if(editorClosed||compact&&zoneEditor?.element!==d||!compact&&!d.open)return false;if(hasCreated&&!zoneAt(z.id)){d.close();return false;}if(persisting||updateMutability())return false;try{let next=value();if(![x,y,width,height,joint].every(control=>String(control.value).trim()!==''))return false;persisting=true;if(kind==='floor'){const saved=current(),resized=next.width!==saved.width||next.height!==saved.height,position=nearestZonePosition(next,kind,index,resized?saved.x+(saved.width-next.width)/2:next.x,resized?saved.y+(saved.height-next.height)/2:next.y);if(!position)throw Error('Aucun emplacement libre pour ces dimensions. Réduisez le tapis.');next={...next,...position};x.value=next.x;y.value=next.y;}saveZone(kind,index,next);hasCreated=true;Object.assign(z,clone(next));status.textContent=compact?(kind==='floor'?'Tapis enregistré · glissez-le dans la vue 3D.':'Modifications enregistrées · glissez la colonne dans la vue 3D.'):'Zone enregistrée.';return true;}catch(e){status.textContent=e.message;return false;}finally{persisting=false;}}
  const live=()=>{if(compact)persist();};
  for(const control of [name,x,y,width,height,grout,joint])control.oninput=live;
  brand.onchange=()=>{const entries=seriesValues(brand.value);collection.replaceChildren(...entries.map(v=>new Option(v.name,v.id)));collection.value=entries[0]?.id||'';reloadColors(null,null);reloadPatterns(true);syncVisualChoices();live();};
  collection.onchange=()=>{reloadColors(null,null);reloadPatterns(true);syncVisualChoices();live();};color.onchange=()=>{reloadFormats(format.value);reloadPatterns(true);syncVisualChoices();live();};format.onchange=()=>{reloadPatterns(true);syncVisualChoices();live();};direction.onchange=live;pattern.onchange=live;
  const visual=visualEntries();seriesVisual=enhanceVisualSelect(collection,{entries:visual.series,label:'Série du carrelage'});colorVisual=enhanceVisualSelect(color,{entries:visual.colors,label:'Couleur du carrelage'});
  if(seriesVisual?.element)seriesVisual.element.dataset.zoneVisual='collection';if(colorVisual?.element)colorVisual.element.dataset.zoneVisual='color';
  const disposeVisualChoices=()=>{seriesVisual?.destroy();colorVisual?.destroy();};
  if(compact){const close=d.close;d.close=()=>{disposeVisualChoices();close();};}else d.addEventListener?.('close',disposeVisualChoices,{once:true});
  profile.onchange=()=>{for(const control of Object.values(profileEdges))control.value=profile.value;live();};for(const control of Object.values(profileEdges))control.onchange=live;
  if(!boxExpo){const hint=document.createElement('p');hint.className='start-project-note';hint.textContent=kind==='floor'?'Le tapis est créé au centre du sol. Glissez-le avec la souris ; sur téléphone, maintenez le doigt puis glissez. Largeur et profondeur se modifient ici. Le dernier tapis ajouté apparaît au-dessus des précédents.':desktop?'Modifications visibles immédiatement. Maintenez le clic gauche sur la colonne pour la déplacer.':'Glissez la bande dans la vue 3D, ou indiquez ses dimensions et sa position.';d.append(hint);}
  const actions=document.createElement('div');actions.className='renovation-actions';d.append(actions);const positionActions=advanced?document.createElement('div'):actions;if(advanced){positionActions.className='renovation-actions zone-panel-full';advanced.append(positionActions);}
  const positionTo=(requestedX,requestedY)=>{const next=nearestZonePosition({...current(),width:Number(width.value),height:Number(height.value)},kind,index,requestedX,requestedY);if(!next){status.textContent='Pas d’emplacement libre pour cette bande.';return;}x.value=next.x;y.value=next.y;live();};
  button(positionActions,'← 5 cm',()=>positionTo(Number(x.value)-5,Number(y.value)),'zone-left');button(positionActions,'5 cm →',()=>positionTo(Number(x.value)+5,Number(y.value)),'zone-right');
  button(positionActions,'Centrer',()=>{const points=surfaceFor(kind,index).polygon,xs=points.map(p=>p[0]*100),ys=points.map(p=>p[1]*100);positionTo((Math.min(...xs)+Math.max(...xs)-Number(width.value))/2,kind==='floor'?(Math.min(...ys)+Math.max(...ys)-Number(height.value))/2:Number(y.value));},'zone-center');
  if(kind==='floor'){button(positionActions,'↑ 5 cm',()=>positionTo(Number(x.value),Number(y.value)+5),'zone-up');button(positionActions,'↓ 5 cm',()=>positionTo(Number(x.value),Number(y.value)-5),'zone-down');}
  if(kind==='wall'&&!boxExpo)button(positionActions,'Aligner sur le meuble',()=>{const item=comp().items.filter(i=>i.placement.wall===index&&i.type==='cabinet').sort((a,b)=>Math.abs(a.placement.u-(Number(x.value)+Number(width.value)/2))-Math.abs(b.placement.u-(Number(x.value)+Number(width.value)/2)))[0];if(!item){status.textContent='Placez d’abord un meuble sur ce mur.';return;}x.value=item.placement.u-item.dimensions.width*50;width.value=item.dimensions.width*100;y.value=0;height.value=surfaceFor(kind,index).height*100;z.alignFurniture=true;live();},'zone-align-furniture');
  const apply=button(actions,compact?'Terminer':'Appliquer cette zone',()=>{if(persist())d.close();},'apply-tile-zone');
  const lock=button(actions,isItemPositionLocked(comp(),current())?'Déverrouiller':'Verrouiller',()=>{if(api.readonly())return;const saved=zoneAt(z.id)?.z;if(!saved)return;setItemPositionLock(comp(),saved,!isItemPositionLocked(comp(),saved));touch();d.close();showZone(kind,index,z.id);},'zone-position-lock');lock.disabled=!!api.readonly();
  const remove=button(actions,'Supprimer',()=>{if(api.readonly())return;const saved=zoneAt(z.id)?.z;if(isItemPositionLocked(comp(),saved))throw Error('Déverrouillez cette zone.');const finish=finishFor(kind,index);finish.zones=(finish.zones||[]).filter(item=>item.id!==z.id);sync();touch();d.close();},'remove-tile-zone');
  function refreshMutability(){const locked=updateMutability();apply.disabled=!!locked;remove.disabled=!!locked;lock.textContent=isItemPositionLocked(comp(),current())?'Déverrouiller':'Verrouiller';}
  function refreshPosition(){const saved=zoneAt(z.id)?.z;if(!saved){d.close();return;}x.value=saved.x;y.value=saved.y;width.value=saved.width;height.value=saved.height;Object.assign(z,clone(saved));}
  if(compact)zoneEditor={element:d,close:()=>d.close(),id:z.id,refreshPosition,refreshMutability,hasCreated:()=>hasCreated};
  if(compact&&!prior&&!api.readonly()&&!comp().locked){const position=nearestZonePosition(z,kind,index,z.x,z.y);if(position){x.value=position.x;y.value=position.y;persist();}else status.textContent='Aucun emplacement libre. Réduisez la largeur ou la hauteur.';}
  const locked=updateMutability();apply.disabled=!!locked;remove.disabled=!!locked;refreshRugSelection();
  return true;
 }
 function saveNiche(value,{keepEditing=false,updateProfiles=true}={}){
  if(api.readonly())throw Error('Cette commande est validée. Dupliquez-la pour la modifier.');
  const config=api.getRoomConfig(),list=config.niches||[],index=list.findIndex(n=>n.id===value.id),prior=list[index];
  if(!prior)ready();else if(isItemPositionLocked(comp(),prior)&&!sameNichePosition(prior,value))throw Error('Déverrouillez cette niche pour modifier ses dimensions ou sa position.');
  if(updateProfiles||!prior){
   value=withDefaultNicheProfiles(value,api.getNicheMetalFinish?.({wallKey:value.wallKey,niche:value}),prior,api.getProfileSettings?.());
   value=withNichePerimeterProfiles(value);
  }
  if(prior){value={...value,locked:!!prior.locked};if(prior.positionUnlocked===true)value.positionUnlocked=true;else delete value.positionUnlocked;}
  if(value.covering&&!['inherit','all','split'].includes(value.covering.mode))throw Error('Revêtement de niche invalide.');
  for(const finish of value.covering?.mode==='split'?[value.covering.back,value.covering.reveal]:value.covering?.mode==='all'?[value.covering.back]:[]){
   const preserved=[prior?.covering?.back,prior?.covering?.reveal].some(f=>f&&f.collection===finish?.collection&&f.color===finish?.color&&f.format===finish?.format);
   if(preserved&&api.liveNiches)continue;
   if(!finish||!preserved&&!availableColors(finish.collection).some(c=>c.id===finish.color)||!formatsForColor(finish.collection,finish.color).some(f=>f.id===finish.format))throw Error('Choisissez un carrelage et un format fabricant disponibles pour la niche.');
  }
  const w=room().walls.find(w=>w.key===value.wallKey),a={x:(value.u-value.width/2)/100,y:value.bottom/100,width:value.width/100,height:value.height/100};
  if(api.liveNiches&&!sameNichePosition(prior,value)&&(!w||w.expoEnabled===false||value.bottom+value.height>w.height*100-2+1e-8))throw Error('La niche doit rester à 2 cm des bords du pan.');
  for(const o of w?.openings||[])if(a.x<o.right&&o.left<a.x+a.width&&a.y<o.top&&o.bottom<a.y+a.height)throw Error('La niche ne peut pas croiser une porte ou une fenêtre.');
  if(keepEditing&&JSON.stringify(prior)===JSON.stringify(value))return prior;
  if(index>=0)list[index]=value;else list.push(value);config.niches=list;const geometryError=validateNiches(config);if(geometryError)throw Error(geometryError);
  if(!api.applyRoom(config,false,null,prior?value.id:null))throw Error('Cette niche ne convient pas au mur : vérifiez sa profondeur et ses dimensions.');
  if(!keepEditing)setNicheEditing(null);touch();return value;
 }
 function finishEditor(parent,title,initial,fallback,onChange){
  const heading=document.createElement('h3');heading.textContent=title;parent.append(heading);const host=document.createElement('div');parent.append(host);
  const base=initial?.collection&&initial.collection!=='Peinture'?initial:fallback?.collection&&fallback.collection!=='Peinture'?fallback:{collection:'Creta',color:availableColors('Creta')[0]?.id};
  let draft={...clone(base),tiles:{}};draft.format=draft.format||formatsForColor(draft.collection,draft.color)[0]?.id;
  const clearReference=()=>{for(const key of ['catalogueKey','reference','sourceColorId','colorId','fidelity','contractVersion','finish'])delete draft[key];};
  const render=()=>renderSurfacePicker(host,{kind:'wall',allowPaint:false,collection:draft.collection,color:draft.color,format:draft.format,urlFor:surfaceAssetURL,
   onCollection:collection=>{if(onChange&&collection===draft.collection)return;draft={collection,color:availableColors(collection)[0]?.id};draft.format=formatsForColor(collection,draft.color)[0]?.id;render();onChange?.();},
   onColor:color=>{if(onChange&&color===draft.color)return;draft={...draft,color,format:formatsForColor(draft.collection,color).some(f=>f.id===draft.format)?draft.format:formatsForColor(draft.collection,color)[0]?.id};clearReference();render();onChange?.();},
   onFormat:format=>{if(format===draft.format)return;draft.format=format;if(onChange)clearReference();onChange?.();}});
  render();return {value:()=>clone(draft),setReadonly:value=>{host.inert=value;}};
 }
 function showNiche(id=null,index=api.getSelectedWall(),selectedEdge=null){
  const config=api.getRoomConfig(),prior=config.niches?.find(n=>n.id===id),w=prior?room().walls.find(w=>w.key===prior.wallKey):room().walls[index];if(!w)return;
  const live=api.liveNiches===true;
  const initialWidth=live?Math.min(60,Math.floor(w.length*1000-40)/10):60;
  const draft=prior||{id:'niche-'+crypto.randomUUID(),wallKey:w.key,u:w.length*50,bottom:Math.max(0,Math.min(100,Math.round(w.height*100)-40)),width:initialWidth,height:30,depth:Math.min(10,(w.totalThickness||.1)*100-2)},profileSettings=api.getProfileSettings?.(),automaticProfiles=nicheNeedsProfileDefaults(draft,profileSettings),n=withDefaultNicheProfiles(draft,api.getNicheMetalFinish?.({wallKey:w.key,niche:draft}),prior,profileSettings),{dialog:d,status}=modal(live?'Niche':'Niche intégrée au mur',{dockOnMobile:live}),fields=document.createElement('div');fields.className='renovation-fields';d.append(fields);
  const u=field(fields,'Centre depuis le début du mur (cm)',n.u,'number','u'),bottom=field(fields,'Hauteur sous la niche (cm)',n.bottom,'number','bottom'),width=field(fields,'Largeur (cm)',n.width,'number','width'),height=field(fields,'Hauteur (cm)',n.height,'number','height'),depth=field(fields,'Profondeur (cm)',n.depth,'number','depth');
  const dimensions={u,bottom,width,height,depth},legacyAll=live&&n.covering?.mode==='all';
  const modes=[{id:'inherit',name:'Assorti au mur'},...(!live?[{id:'all',name:'Même carrelage partout'}]:[]),{id:'split',name:live?'Personnaliser le fond et les contours':'Fond et contours différents'}];
  const mode=select(fields,'Revêtement de la niche',modes,legacyAll?'split':n.covering?.mode||'inherit','niche-covering-mode');
  const wallFinish=nicheWallFinish(n,api.getWallFinish(room().walls.indexOf(w))),backHost=document.createElement('section'),revealHost=document.createElement('section');
  d.append(backHost,revealHost);
  const back=finishEditor(backHost,live?'Fond':'Carrelage du fond / de toute la niche',n.covering?.back,wallFinish,live?changeCovering:undefined);
  const reveal=finishEditor(revealHost,live?'Contours':'Carrelage des contours intérieurs',legacyAll?n.covering.back:n.covering?.reveal,wallFinish,live?changeCovering:undefined);
  const updateMode=()=>{backHost.hidden=mode.value==='inherit';revealHost.hidden=mode.value!=='split';};
  mode.onchange=()=>{updateMode();if(live)changeCovering();};updateMode();
  const profileTitle=document.createElement('h3');profileTitle.textContent='Profilés de la niche';d.append(profileTitle);const options=document.createElement('div');options.className='renovation-fields';d.append(options);
  const installed=select(options,'Poser les profilés',[{id:'on',name:'Oui · quatre côtés'},{id:'off',name:'Non'}],nicheProfilesEnabled(n)?'on':'off','niche-profiles-enabled');
  const profileFinish=select(options,'Finition des profilés',[{id:'match',name:'Assortis au mitigeur'},...NICHE_PROFILE_FINISHES],automaticProfiles?'match':nichePerimeterFinish(n),'niche-profile-finish');
  const storedNiche=()=>api.getRoomConfig().niches?.find(value=>value.id===n.id);
  const currentNiche=()=>({...(storedNiche()||n),...Object.fromEntries(Object.entries(dimensions).map(([key,input])=>[key,Number(input.value)]))});
  const resolvedFinish=value=>profileFinish.value==='match'?nicheMetalFinish(api.getNicheMetalFinish?.({wallKey:w.key,niche:value})):profileFinish.value;
  const refreshProfileOptions=()=>{profileFinish.disabled=api.readonly()||installed.value==='off';};
  installed.onchange=()=>{refreshProfileOptions();if(live)changeProfiles();};refreshProfileOptions();
  if(live)profileFinish.onchange=changeProfiles;
  const note=document.createElement('p');
  const noteBase=live?'':'La niche reste entièrement encastrée dans la paroi. Cliquez dessus pour modifier ses dimensions, ses carreaux ou ses profilés. Le fond peut recevoir un carrelage différent de celui des quatre contours.';
  d.append(note);
  const actions=document.createElement('div');actions.className='renovation-actions';d.append(actions);
  if(live)fields.after(status);else actions.after(status);
  status.hidden=live;status.setAttribute('role','alert');
  const showError=e=>{status.hidden=false;status.textContent=e.message;if(!live)status.scrollIntoView?.({block:'nearest'});};
  let coveringChanged=false,profilesChanged=false,hasSaved=!!prior,geometryTimer,lock,remove;
  const active=()=>d.open&&d.contains(fields);
  const coveringFromPicker=()=>({mode:mode.value,...(mode.value!=='inherit'?{back:back.value()}:{}),...(mode.value==='split'?{reveal:reveal.value()}: {})});
  function candidate(){
   let value=currentNiche();
   if(!live||!hasSaved||profilesChanged)value=withNichePerimeterProfiles(value,{enabled:installed.value==='on',finish:resolvedFinish(value)});
   return live&&!coveringChanged?value:{...value,covering:coveringFromPicker()};
  }
  function changeCovering(){coveringChanged=true;applyLive();}
  function changeProfiles(){profilesChanged=true;applyLive();}
  function applyLive(){
   clearTimeout(geometryTimer);
   if(!active()||api.readonly())return;
   if(Object.values(dimensions).some(input=>!input.value.trim()||!Number.isFinite(Number(input.value)))){
    showError(Error('Renseignez les dimensions de la niche.'));return;
   }
   try{
    saveNiche(candidate(),{keepEditing:true,updateProfiles:profilesChanged});
    hasSaved=true;coveringChanged=false;profilesChanged=false;status.textContent='';status.hidden=true;nicheEditorRefresh?.();
   }catch(error){showError(error);}
  }
  const apply=live?null:button(actions,'Appliquer la niche',()=>{try{saveNiche(candidate());setNicheEditing(null);d.close();}catch(e){showError(e);}},'apply-niche');
  if(prior||live){lock=button(actions,'',()=>{try{if(toggleNicheLock(n.id)){d.close();showNiche(n.id);}}catch(e){showError(e);}},'niche-position-lock');remove=button(actions,'Supprimer la niche',()=>{try{removeNiche(n.id);d.close();}catch(e){showError(e);}});}
  nicheEditorRefresh=()=>{
   if(!active())return;
   const current=storedNiche();if(hasSaved&&!current){d.close();return;}
   const locked=current?isItemPositionLocked(comp(),current):!!comp().locked,readonly=!!api.readonly();
   for(const [key,control] of Object.entries(dimensions)){
    if(live&&locked&&current)control.value=String(current[key]);
    control.disabled=readonly||locked;
   }
   if(apply)apply.disabled=readonly;for(const control of [mode,installed])control.disabled=readonly;refreshProfileOptions();
   if(live){back.setReadonly(readonly);reveal.setReadonly(readonly);}
   if(lock){lock.hidden=!current;lock.textContent=locked?'Déverrouiller cette niche':'Verrouiller cette niche';lock.disabled=readonly;}
   if(remove){remove.hidden=!current;remove.disabled=readonly||locked;}
   note.textContent=noteBase+(locked?(live?'Dimensions verrouillées.':' Sa position est verrouillée ; vous pouvez modifier les carreaux ou déverrouiller cette niche seule pour la déplacer.'):'');note.hidden=live&&!locked;
  };nicheEditorRefresh();
  setNicheEditing(n.id);
  if(live){
   for(const input of Object.values(dimensions)){
    input.oninput=()=>{clearTimeout(geometryTimer);geometryTimer=setTimeout(applyLive,70);};
    input.onchange=applyLive;
   }
   d.addEventListener('close',()=>clearTimeout(geometryTimer),{once:true});
   if(!prior)applyLive();
  }
  if(selectedEdge){profileFinish.focus();profileFinish.scrollIntoView({block:'nearest'});}
 }
 function toggleNicheLock(id){if(api.readonly())return false;const next=api.getRoomConfig(),n=next.niches?.find(n=>n.id===id);if(!n)return false;setItemPositionLock(comp(),n,!isItemPositionLocked(comp(),n));if(!api.applyRoom(next,false,null,id))return false;touch();return true;}
 function removeNiche(id){if(nicheEditingId===id)setNicheEditing(null);if(api.readonly())return false;const next=api.getRoomConfig(),n=next.niches?.find(n=>n.id===id);if(!n)return false;if(isItemPositionLocked(comp(),n))throw Error('Déverrouillez la niche.');next.niches=next.niches.filter(n=>n.id!==id);if(!api.applyRoom(next,false,null,id))return false;touch();return true;}
 function duplicateNiche(id){ready();const source=api.getRoomConfig().niches?.find(n=>n.id===id);if(!source)return false;for(const step of [source.width+2,-source.width-2,source.width+10,-source.width-10]){try{return saveNiche({...clone(source),id:'niche-'+crypto.randomUUID(),locked:false,u:source.u+step});}catch{}}throw Error('Aucun emplacement libre sur ce mur pour une seconde niche.');}
 function contextActions(hit){
  const target=hit?.editTarget;if(target?.startsWith('niche:')){const id=target.slice(6),n=api.getRoomConfig().niches?.find(n=>n.id===id);if(!n)return [];return [{label:'Configurer la niche et ses finitions',run:()=>showNiche(id)},{label:'Dupliquer',run:()=>duplicateNiche(id),disabled:api.readonly()||comp().locked},{label:isItemPositionLocked(comp(),n)?'Déverrouiller':'Verrouiller',run:()=>toggleNicheLock(id),disabled:api.readonly()},{label:'Supprimer',run:()=>removeNiche(id),disabled:api.readonly()||isItemPositionLocked(comp(),n)}];}
  if(target?.startsWith('zone:')){const entry=zoneAt(target.slice(5));if(!entry)return [];const {kind,index,z,finish}=entry;return [{label:kind==='floor'?'Modifier le tapis et ses dimensions':'Finitions et profilés de la colonne carrelée',run:()=>showZone(kind,index,z.id)},{label:'Dupliquer',run:()=>{ready();const copy={...clone(z),id:'zone-'+crypto.randomUUID(),locked:false},position=nearestZonePosition(copy,kind,index,z.x+z.width,z.y);if(!position)throw Error('Aucun emplacement libre pour dupliquer cette zone.');saveZone(kind,index,{...copy,...position});},disabled:api.readonly()||comp().locked},{label:isItemPositionLocked(comp(),z)?'Déverrouiller':'Verrouiller',run:()=>{if(api.readonly())return;const current=zoneAt(z.id);if(!current)return;closeZoneEditorFor(z.id);setItemPositionLock(comp(),current.z,!isItemPositionLocked(comp(),current.z));sync();touch();},disabled:api.readonly()},{label:'Supprimer',run:()=>{if(api.readonly())return;const current=zoneAt(z.id);if(!current)return;if(isItemPositionLocked(comp(),current.z))throw Error('Déverrouillez cette zone.');closeZoneEditorFor(z.id);current.finish.zones=current.finish.zones.filter(v=>v.id!==z.id);sync();touch();},disabled:api.readonly()||isItemPositionLocked(comp(),z)}];}
  return [];
 }
 function renderContext(parent,target){
  const box=document.createElement('section');box.className='renovation-context';parent.append(box);const actions=document.createElement('div');actions.className='renovation-actions';box.append(actions);
  if(target==='wall'||target==='floor'){const kind=target;button(actions,'Calepinage',()=>showCalepinage(kind), 'context-calepinage');if(kind==='wall'){button(actions,'Ajouter une niche',()=>showNiche(), 'context-add-niche');}button(actions,'Profilé sur un joint',()=>addJointProfile(kind), 'context-joint-profile');button(actions,kind==='floor'?'Tapis de carrelage':'Bande de couleur',()=>showZone(kind), 'context-add-zone');return;}
  const item=comp().selected;if(!item)return;const toggle=button(actions,isItemPositionLocked(comp(),item)?'Déverrouiller cet élément':'Verrouiller cet élément',()=>setLock(!isItemPositionLocked(comp(),item),item.id),'item-position-lock');toggle.setAttribute('aria-pressed',String(isItemPositionLocked(comp(),item)));
  const lockNote=document.createElement('p');lockNote.className='start-project-note';lockNote.textContent=isItemPositionLocked(comp(),item)?'Position verrouillée. Déverrouillez cet élément pour le déplacer.':comp().locked?'Cet élément peut être déplacé ; le reste de la composition reste verrouillé.':'Position déverrouillée : maintenez cet élément pour le déplacer.';box.append(lockNote);
  const label=document.createElement('p');label.textContent='L '+Math.round(item.dimensions.width*100)+' · H '+Math.round(item.dimensions.height*100)+' · P '+Math.round(item.dimensions.depth*100)+' cm';box.append(label);
 }
 function addJointProfile(kind='wall',index=api.getSelectedWall()){
  ready();const w=surfaceFor(kind,index),finish=finishFor(kind,index);if(finish.collection==='Peinture')throw Error('Choisissez une surface carrelée.');
  const {dialog:d,status}=modal('Profil entre deux carreaux'),fields=document.createElement('div');fields.className='renovation-fields';d.append(fields);
  const orientation=select(fields,'Sens',[{id:'vertical',name:'Vertical'},{id:'horizontal',name:'Horizontal'}],'vertical','orientation'),offset=field(fields,'Position depuis le bord (cm)',60,'number','position'),color=select(fields,'Finition',['Argent','Noir','Doré','Bronze'],'Argent','color');
  const actions=document.createElement('div');actions.className='renovation-actions';d.append(actions);
  button(actions,'Ajouter le profil',()=>{if(w.layout.shape==='hexagon'||w.layout.pattern==='opus'||w.layout.pattern==='offset'&&orientation.value==='vertical'){status.textContent='Ce motif ne présente pas de joint droit continu dans ce sens. Utilisez le profil de contour d’une zone.';return;}if((finish.jointProfiles||[]).length>=64)throw Error('Maximum 64 profils par surface.');const l=w.layout,vertical=orientation.value==='vertical',coords=w.polygon.map(p=>p[vertical?0:1]),min=Math.min(...coords),max=Math.max(...coords),module=vertical?(l.direction==='vertical'?l.height:l.width):(l.direction==='vertical'?l.width:l.height),origin=(vertical?l.x:l.y)/100,n=origin+Math.round((min+Number(offset.value)/100-origin)/module)*module;if(!Number.isFinite(n)||n<=min||n>=max){status.textContent='Choisissez un joint à l’intérieur de la surface.';return;}finish.jointProfiles=[...(finish.jointProfiles||[]),{id:'joint-'+crypto.randomUUID(),orientation:orientation.value,position:n,color:color.value}];sync();touch();d.close();},'apply-joint-profile');
  for(const p of finish.jointProfiles||[])button(actions,'Supprimer '+Math.round(p.position*100)+' cm',()=>{finish.jointProfiles=finish.jointProfiles.filter(v=>v.id!==p.id);sync();touch();d.close();});
 }

 function paintNicheSurfaces(wall,index){
  for(const face of wall.nicheSurfaces||[]){
   const finish=nicheSurfaceFinish(face.niche,face.nichePart,nicheWallFinish(face.niche,api.getWallFinish(index))),format=finish.format||tileFormat(finish.collection)?.id;
   face.nicheFinish=finish;const paint=()=>{api.applySurface(face,finish.collection,finish.color,finish);const grouts={Blanc:'#f7f5ed','Gris clair':'#c5c5c2',Gris:'#858585',Anthracite:'#343638',Beige:'#c6ad89',Ivoire:'#e8dbc0'};face.grout.material.color.set(grouts[finish.groutColor]||(/^#[a-f0-9]{6}$/i.test(finish.groutColor||'')?finish.groutColor:grouts.Ivoire));};
   face.refreshTileColors=null;try{face.setLayout(normalizeLayout({...wall.layout,...tileFormat(finish.collection,format),groutWidth:finish.groutWidth||wall.layout.groutWidth},finish.collection,format,finish.color));}finally{face.refreshTileColors=paint;}paint();
  }
 }
 function sync(){if(syncing||!room())return;if(layoutEditor){const active=layoutEditor,finish=finishFor(active.kind,active.index);if(surfaceFor(active.kind,active.index)!==active.surface||finish?.collection!==active.collection||finish?.color!==active.color)active.close();else active.refresh();}if(zoneEditor&&zoneEditor.hasCreated?.()!==false&&!zoneAt(zoneEditor.id))zoneEditor.close();if(drag?.kind==='zone'&&!zoneAt(drag.value.id))cancelDrag();syncing=true;try{
  lockControls();nicheEditorRefresh?.();zoneEditor?.refreshMutability?.();for(const [index,wall]of room().walls.entries())wall.refreshNicheSurfaces=()=>paintNicheSurfaces(wall,index);const sources=[['floor',0,floor()],...room().walls.map((w,i)=>['wall',i,api.getWallFinish(i)])];
  const lines=[];
  for(const [kind,index,finish]of sources){const s=surfaceFor(kind,index),zones=finish.zones||[];const error=validateZones(s,zones);if(error){api.status(error);continue;}renderZones(s,zones,(face,z)=>api.applySurface(face,z.collection,z.color,z),z=>normalizeLayout({...tileFormat(z.collection,z.format),pattern:z.pattern||'straight',direction:z.direction||s.layout.direction,groutWidth:z.groutWidth||2},z.collection,z.format,z.color));if(kind==='floor')for(const line of zoneProfileSegments(s,zones))lines.push({...line,parent:s.group});for(const p of finish.jointProfiles||[])for(const line of jointProfileSegments(s,p))lines.push({...line,parent:s.group});}
  for(const wall of room().walls)wall.refreshNicheSurfaces();
  const axes=new Map();for(const line of lines){const vertical=Math.abs(line.a.x-line.b.x)<.000001,key=[line.parent.uuid,vertical?'v':'h',Math.round((vertical?line.a.x:line.a.y)*1e6),Math.round(line.a.z*1e6)].join('|');if(!axes.has(key))axes.set(key,[]);axes.get(key).push({...line,vertical,low:Math.min(vertical?line.a.y:line.a.x,vertical?line.b.y:line.b.x),high:Math.max(vertical?line.a.y:line.a.x,vertical?line.b.y:line.b.x)});}lines.length=0;for(const parts of axes.values()){const marks=[...new Set(parts.flatMap(p=>[p.low,p.high]))].sort((a,b)=>a-b);for(let i=1;i<marks.length;i++){const lo=marks[i-1],hi=marks[i],mid=(lo+hi)/2,line=parts.findLast(p=>mid>=p.low&&mid<=p.high);if(!line||hi-lo<.00001)continue;const a=line.a.clone(),b=line.b.clone();if(line.vertical){a.y=lo;b.y=hi;}else{a.x=lo;b.x=hi;}lines.push({...line,id:line.id+'-'+i,a,b});}}
  const signature=JSON.stringify(lines.map(l=>[l.id,l.color,l.a.toArray(),l.b.toArray(),l.parent.uuid]));if(signature!==profileSignature){if(profileGroup){profileGroup.removeFromParent();disposeObject(profileGroup);}profileGroup=new T.Group();room().root.add(profileGroup);let metres=0;for(const l of lines){const a=l.parent.localToWorld(l.a.clone()),b=l.parent.localToWorld(l.b.clone()),length=a.distanceTo(b);metres+=length;const mat=new T.MeshStandardMaterial({color:{Argent:'#b9bec0',Noir:'#252829',Doré:'#bfa15b',Bronze:'#88604a'}[l.color]||'#b9bec0',metalness:.88,roughness:.26}),mesh=new T.Mesh(new T.BoxGeometry(.008,length,.004),mat);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize());mesh.name='Profil_jonction_'+l.id;mesh.userData.sourceSurface=l.parent;mesh.userData.editTarget='wall:'+room().walls.findIndex(w=>w.group===l.parent);mesh.castShadow=mesh.receiveShadow=true;profileGroup.add(mesh);}profileGroup.userData.metres=metres;profileSignature=signature;}
 }finally{syncing=false;refreshRugSelection();}}
 function quantities(){const rows=[];for(const [kind,index,finish]of [['floor',0,floor()],...room().walls.map((w,i)=>['wall',i,api.getWallFinish(i)])]){const s=surfaceFor(kind,index);for(const face of s.decorativeZones||[])rows.push({surface:face,finish:face.zone,label:(kind==='floor'?'Sol':api.wallLabel(index))+' · '+(face.zone.name||'Zone')});for(const face of s.nicheSurfaces||[])rows.push({surface:face,finish:face.nicheFinish||finish,label:api.wallLabel(index)+' · niche · '+(face.nichePart==='back'?'fond':'contour')});}return {rows,profiles:profileGroup?.userData.metres||0};}
 function tap(hit){const target=hit?.editTarget;if(target?.startsWith('niche:')){const id=target.slice(6),n=api.getRoomConfig().niches?.find(n=>n.id===id),wall=n&&room().walls.find(w=>w.key===n.wallKey);let edge=null;if(wall&&hit.point){const p=wall.group.worldToLocal(hit.point.clone()),d=[['left',Math.abs(p.x-(n.u-n.width/2)/100)],['right',Math.abs(p.x-(n.u+n.width/2)/100)],['bottom',Math.abs(p.y-n.bottom/100)],['top',Math.abs(p.y-(n.bottom+n.height)/100)]].sort((a,b)=>a[1]-b[1]);if(d[0][1]<.035)edge=d[0][0];}showNiche(id,undefined,edge);return true;}if(target?.startsWith('zone:')){const z=zoneAt(target.slice(5));if(z)showZone(z.kind,z.index,z.z.id);return true;}return false;}
 function ray(e){const r=canvas.getBoundingClientRect(),v=new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),ray=new T.Raycaster();ray.setFromCamera(v,camera);return {ray:ray.ray,v};}
 // Capture on the viewport ancestor before the canvas furniture/tap handlers.
 // Otherwise their pointerup tap opens an editor before this drag can settle.
 const gestureTarget=api.stage?.addEventListener?api.stage:canvas;
 const resetDrag=active=>{if(active.kind==='niche')setNicheEditing(null);controls.enabled=active.wasEnabled;active.mesh.position.copy(active.origin);if(canvas.hasPointerCapture?.(active.id))canvas.releasePointerCapture(active.id);};
 function cancelDrag(){if(!drag)return;const active=drag;drag=null;resetDrag(active);api.invalidate(false);}
 document.addEventListener?.('keydown',event=>{if(event.key==='Escape'&&drag){cancelDrag();event.preventDefault();}},true);
 function closeZoneEditorFor(id){if(zoneEditor?.id===id)zoneEditor.close();if(drag?.kind==='zone'&&drag.value.id===id)cancelDrag();}
 gestureTarget.addEventListener('pointerdown',e=>{if(e.target&&e.target!==canvas)return;if(drag&&drag.id!==e.pointerId){resetDrag(drag);drag=null;api.invalidate(false);return;}if(e.button!==0||api.readonly())return;const {v}=ray(e),hit=pickSelection(api.scene,camera,v),target=hit?.editTarget;if(!/^niche:|^zone:/.test(target||''))return;let entry,mesh,surface;if(target.startsWith('niche:')){const n=api.getRoomConfig().niches.find(n=>n.id===target.slice(6));surface=room().walls.find(w=>w.key===n.wallKey);mesh=surface.nicheLining.getObjectByName('Niche_'+n.id);entry={kind:'niche',value:n};}else{const z=zoneAt(target.slice(5));surface=surfaceFor(z.kind,z.index);mesh=surface.decorativeZones.find(f=>f.zone.id===z.z.id).group;entry={...z,kind:'zone',surfaceKind:z.kind,value:z.z};}if(!entry||isItemPositionLocked(comp(),entry.value))return;const world=surface.group.getWorldPosition(new T.Vector3()),normal=new T.Vector3(0,0,1).applyQuaternion(surface.group.getWorldQuaternion(new T.Quaternion())),plane=new T.Plane().setFromNormalAndCoplanarPoint(normal,world),point=ray(e).ray.intersectPlane(plane,new T.Vector3());if(!point)return;drag={...entry,id:e.pointerId,x:e.clientX,y:e.clientY,plane,start:surface.group.worldToLocal(point),surface,mesh,origin:mesh.position.clone(),wasEnabled:controls.enabled,moved:false,preview:null};if(entry.kind==='niche')setNicheEditing(entry.value.id);controls.enabled=false;canvas.setPointerCapture(e.pointerId);e.preventDefault();e.stopImmediatePropagation();},true);
 gestureTarget.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;const p=ray(e).ray.intersectPlane(drag.plane,new T.Vector3());if(!p)return;const local=drag.surface.group.worldToLocal(p),delta=local.sub(drag.start);drag.delta=delta;drag.moved=true;
  if(drag.kind==='zone'){
   const next=nearestZonePosition(drag.value,drag.surfaceKind,drag.index,drag.value.x+delta.x*100,drag.value.y+delta.y*100);
   drag.preview=next;
   drag.mesh.position.copy(drag.origin);
   if(next)drag.mesh.position.add(new T.Vector3((next.x-drag.value.x)/100,(next.y-drag.value.y)/100,0));
  }else drag.mesh.position.copy(drag.origin).add(new T.Vector3(delta.x,delta.y,0));
  api.invalidate(false);e.preventDefault();e.stopImmediatePropagation();},true);
 const end=e=>{if(!drag||drag.id!==e.pointerId)return;const active=drag;drag=null;resetDrag(active);e.preventDefault();e.stopImmediatePropagation();if(e.type==='pointercancel'){api.invalidate(false);return;}if(!active.moved){tap({...pickSelection(api.scene,camera,ray(e).v),editTarget:active.kind+':'+active.value.id});return;}try{if(active.kind==='niche')saveNiche({...active.value,u:Math.round((active.value.u+active.delta.x*100)*10)/10,bottom:Math.round((active.value.bottom+active.delta.y*100)*10)/10});else if(active.preview){const current=zoneAt(active.value.id)?.z||active.value;saveZone(active.surfaceKind,active.index,{...current,x:active.preview.x,y:active.preview.y});zoneEditor?.refreshPosition();}else api.status('Aucun emplacement libre : réduisez la largeur de la bande ou modifiez les zones voisines.');}catch(error){api.status(error.message);api.invalidate();}};gestureTarget.addEventListener('pointerup',end,true);gestureTarget.addEventListener('pointercancel',end,true);
 const primary=document.querySelector('#room-open');primary.classList.add('start-project-primary');primary.textContent='Créer votre pièce';const title=primary.parentElement.querySelector('h3');if(title)title.textContent='Pour commencer';const note=document.createElement('p');note.className='start-project-note';note.textContent='Dessinez votre pièce, indiquez ses dimensions et placez portes, fenêtres et cloisons.';primary.after(note);const plans=document.querySelector('#bathroom-plans');if(plans)plans.textContent='Ou choisir un plan · salle de bains / maison';const lockSection=document.createElement('section');lockSection.className='setting-section';lockSection.id='room-layout-controls';lockSection.dataset.stepSection='room';lockSection.innerHTML='<h3>Implantation & calepinage</h3><div class="renovation-actions"></div><p class="start-project-note">Verrouillez les positions pour éviter un déplacement. Le calepinage s’équilibre automatiquement ; vous pouvez ensuite l’ajuster mur par mur.</p>';primary.parentElement.after(lockSection);
 const layoutActions=lockSection.querySelector('div');
 button(layoutActions,'Verrouiller la composition',()=>setLock(!comp().locked),'composition-position-lock');
 button(layoutActions,'Calepinage du mur',()=>showCalepinage('wall'),'room-calepinage-wall');
 button(layoutActions,'Calepinage du sol',()=>showCalepinage('floor'),'room-calepinage-floor');
 const quick=button(api.stage,'',()=>setLock(!comp().locked),'scene-position-lock');quick.className='scene-position-lock';quick.setAttribute('aria-label','Verrouiller ou déverrouiller la composition');lockControls();
 return {sync,contextActions,updateVisibility(){refreshRugSelection();for(const o of profileGroup?.children||[])o.visible=o.userData.sourceSurface?.visible!==false;},renderContext,tap,setLock,calepinage,autoCalepinage,showCalepinage,addJointProfile,showNiche,saveNiche,showZone,saveZone,quantities,getDiagnostics:()=>({niches:room().walls.flatMap(w=>(w.nicheSurfaces||[]).map(f=>({id:f.nicheId,part:f.nichePart,finish:f.nicheFinish?{collection:f.nicheFinish.collection,color:f.nicheFinish.color,format:f.nicheFinish.format}:null,mapped:!!f.material.map,painted:!!f.paint.visible,materialFaces:Array.isArray(f.tiles.material)?f.tiles.material.length:1,textureSourceKey:f.material.userData.lrfTextureSourceKey||null,width:f.length,height:f.height,...(()=>{const p=f.group.localToWorld(new T.Vector3(f.length/2,f.height/2,0)).project(camera),r=canvas.getBoundingClientRect();return {screen:{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2,z:p.z}};})()}))),zones:[room().floor,...room().walls].flatMap((s,surfaceIndex)=>(s.decorativeZones||[]).map(f=>{const r=canvas.getBoundingClientRect(),project=(x,y)=>{const p=f.group.localToWorld(new T.Vector3(x,y,0)).project(camera);return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2,z:p.z};};return {id:f.zone.id,kind:surfaceIndex?'wall':'floor',index:surfaceIndex?surfaceIndex-1:0,x:f.zone.x,y:f.zone.y,width:f.zone.width,height:f.zone.height,locked:!!f.zone.locked,profileEdges:f.zone.profileEdges||{},screen:project(f.zone.width/200,f.zone.height*.55/100),moveRight50:project(f.zone.width/200+.5,f.zone.height*.55/100),moveUp50:project(f.zone.width/200,f.zone.height*.55/100+.5),corners:[[0,0],[f.zone.width/100,0],[f.zone.width/100,f.zone.height/100],[0,f.zone.height/100]].map(([x,y])=>project(x,y)),tiles:f.tiles.geometry.userData.cells.length,faces:f.material.map?.image?1:0};})),wallMaterials:room().walls.map(w=>({faces:Array.isArray(w.tiles.material)?w.tiles.material.length:1,mapped:!!w.material.map,tiles:w.tiles.geometry.userData.cells.length})),profiles:profileGroup?.userData.metres||0}),getNicheEditingState:()=>({id:nicheEditingId}),getState:()=>({autoCalepinage:auto,locked:!!comp().locked}),restore(data,{sync:refresh=true}={}){setNicheEditing(null);if(dialog?.open)dialog.close();cancelDrag();zoneEditor?.close();layoutEditor?.close();auto=!!data?.autoCalepinage;comp().locked=!!data?.locked;if(refresh)sync();}};
}
