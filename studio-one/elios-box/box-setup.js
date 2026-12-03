import {COLLECTIONS,normalizeLayout,defaultSurfacePattern} from '../../shared/lrf-3d/surface-catalog.js';
import products from '../../shared/lrf-3d/commercial-surfaces.json' with {type:'json'};
import samples from '../../assets/data/elios-samples.json' with {type:'json'};
import {enhanceVisualSelect} from '../../shared/lrf-3d/visual-choice.js';
import {smallFormatLayout,smallFormatSelection} from '../../shared/lrf-3d/small-format.js';
import {renderSmallFormatPicker} from '../../shared/lrf-3d/small-format-picker.js';
import {esc,money} from '../../assets/js/elios-samples-core.mjs';

const WALLS=[0,1,3];
const emptySelection=()=>({floor:'',walls:['','',''],poses:{floor:null,walls:[null,null,null]}});
export const exhibitionWallIndices=settings=>Number(settings.count)===2&&settings.returnSide==='left'?[0,3]:WALLS.slice(0,Number(settings.count));
export function exhibitionSteps(settings){return [{kind:'dimensions'},...(settings.includeFloor===false?[]:[{kind:'floor'}]),...exhibitionWallIndices(settings).map((wall,index)=>({kind:'wall',wall,index})),{kind:'summary'}];}
export function exhibitionRoom(settings){
 const count=Number(settings.count),width=Number(settings.width),depth=Number(settings.depth),left=count===3?Number(settings.left):depth,heights=[Number(settings.height1),Number(settings.height2||settings.height1),Number(settings.height3||settings.height1)];
 if(![1,2,3].includes(count)||![width,depth,left].every(n=>Number.isFinite(n)&&n>=50&&n<=1000)||!heights.slice(0,count).every(n=>Number.isFinite(n)&&n>=180&&n<=400))throw Error('Vérifiez les dimensions : 50 à 1 000 cm, hauteurs de 180 à 400 cm.');
 if(width*(depth+left)/20000<1)throw Error('Le sol du box doit mesurer au moins 1 m².');
 const height=Math.max(...heights.slice(0,count)),expoWalls=Array.from({length:4},()=>({enabled:false,height,label:'Ouverture'}));exhibitionWallIndices(settings).forEach((index,i)=>{expoWalls[index]={enabled:true,height:heights[i],label:'Mur '+(i+1)};});
 return {height,points:[[0,0],[width,0],[width,depth],[0,left]],expoWalls};
}
export function exhibitionProject(settings,selection,base={}){
 const priorIndices=base.room?.expoWalls?.filter(w=>w.enabled).length===2&&base.room.expoWalls[3]?.enabled?[0,3]:WALLS;
 const sourceIndex=index=>{const pos=exhibitionWallIndices(settings).indexOf(index);return pos>=0?priorIndices[pos]??index:index;};
 const room={...base.room,...exhibitionRoom(settings)},paint={collection:'Peinture',color:'grey',paintHex:'#e8e5dc'},layout={width:1.2,height:.6,pattern:'straight',direction:'horizontal',x:0,y:0,groutWidth:2};delete room.expoComplete;
 const loss=Number(settings.loss);if(!Number.isFinite(loss)||loss<0||loss>30)throw Error('Choisissez une marge de sécurité entre 0 et 30 %.');
 const same=(a,b)=>a?.collection===b?.collection&&a?.color===b?.color&&a?.format===b?.format&&a?.catalogueKey===b?.catalogueKey;
 const finish=(key,previous)=>{if(!key)return previous?.collection==='Peinture'?{...previous}:{...paint};const p=products.products.find(p=>p.key===key&&p.brand==='ELIOS');if(!p)throw Error('Référence Elios inconnue.');return {...(previous?.catalogueKey===key?previous:{}),collection:p.collection,color:p.colorId,format:p.format,catalogueKey:p.key,reference:p.reference,finish:p.finish,groutColor:previous?.groutColor||'Beige'};};
 const withFloor=settings.includeFloor!==false,floor=withFloor?finish(selection.floor,base.floor):{...paint},walls=Array.from({length:Math.max(4,base.walls?.length||0)},(_,i)=>i>=4?{...base.walls[i]}:{...paint});exhibitionWallIndices(settings).forEach((index,i)=>{walls[index]=finish(selection.walls[i],base.walls?.[sourceIndex(index)]);});
 const tileLayout=(f,previous,prior,pose,kind)=>{
  const normal={...layout,pattern:defaultSurfacePattern(f.collection,f.color,f.format)};
  if(pose&&pose.collection===f.collection&&pose.format===f.format&&pose.palette[0]===f.catalogueKey){
   return smallFormatLayout(same(f,previous)&&prior?prior:normal,pose,kind);
  }
  const keep=same(f,previous)&&prior&&!(pose===null&&smallFormatSelection(prior));
  return normalizeLayout(keep?prior:normal,f.collection,f.format,f.color);
 };
 const activeWalls=exhibitionWallIndices(settings);
 const layouts={floor:tileLayout(floor,base.floor,base.layouts?.floor,selection.poses?.floor,'floor'),
  walls:walls.map((f,i)=>tileLayout(f,base.walls?.[sourceIndex(i)],base.layouts?.walls?.[sourceIndex(i)],selection.poses?.walls[activeWalls.indexOf(i)],'wall'))};
 return {...base,version:2,title:base.title??'Mon box expo Elios',room,floor:{...floor,expoEnabled:withFloor,zones:withFloor?base.floor?.zones||[]:[],jointProfiles:withFloor?base.floor?.jointProfiles||[]:[]},walls,items:base.items||[],renovation:base.renovation||{locked:false},plinths:{enabled:false,...base.plinths,walls:{...base.plinths?.walls,...Object.fromEntries(room.expoWalls.flatMap((w,i)=>w.enabled?[]:[['boundary-'+i,false]]))}},profiles:base.profiles||{enabled:false,internalCorners:false,color:'Argent',walls:[]},tileLoss:loss,lighting:base.lighting||'day',brightness:base.brightness??100,temperature:base.temperature||4700,layouts};
}
export function exhibitionSurfaceStep(settings,target){
 const wall=typeof target==='string'&&/^wall:\d+$/.test(target)?Number(target.slice(5)):null;
 return exhibitionSteps(settings).findIndex(part=>target==='floor'?part.kind==='floor':wall!==null&&part.kind==='wall'&&part.wall===wall);
}
export function mountBoxSetup({api,load,requestQuote,onFinish,onFocus,getTitle,setTitle}){
 const panel=document.createElement('section');panel.id='elios-box-setup';panel.className='setting-section';document.querySelector('#settings').prepend(panel);
 const initialSettings=()=>({count:3,returnSide:'right',includeFloor:true,width:240,depth:200,left:200,height1:240,height2:240,height3:240,loss:10});
 let settings=initialSettings(),selection=emptySelection(),step=0,active=false,quoteTimer=null,revision=0,pickers=[],dimensionsValid=true;
 function choose(kind,index,key,pose=null){if(kind==='floor'){selection.floor=key;selection.poses.floor=pose;}else{selection.walls[index]=key;selection.poses.walls[index]=pose;}}
 const sampleByKey=new Map(samples.products.map(p=>[p.key,p]));
 const eligible=kind=>products.products.filter(p=>{const c=COLLECTIONS[p.collection],co=c?.colors.find(c=>c.id===p.colorId);return !p.legacy&&p.brand==='ELIOS'&&p.packVerified&&co?.available3d&&(!c.surfaces||c.surfaces.includes(kind))&&(!co.formats?.length||co.formats.includes(p.format));});
 const current=()=>exhibitionSteps(settings)[step];
 function focus(){const part=current();api.boxScene?.frame(part.kind==='floor'?'floor':part.kind==='wall'?'wall':'all',part.wall??null);}
 function update(){const next=exhibitionProject(settings,selection,api.exportProject());if(!load(next))throw Error('Le box ne peut pas être affiché avec ces dimensions.');dimensionsValid=true;revision++;focus();renderQuantities();}
 function scheduleQuote(){clearTimeout(quoteTimer);const turn=revision;quoteTimer=setTimeout(async()=>{try{if(!api.quantityReport().groups.length)return;const q=await requestQuote();if(turn===revision&&active){const el=panel.querySelector('[data-setup-total]');if(el)el.textContent=(q.incomplete?'Sous-total HT connu : ':'Total HT : ')+money(q.subtotalHT);}}catch(error){if(turn===revision&&active){const el=panel.querySelector('[data-setup-total]');if(el)el.textContent=error.message;}}},600);}
 function renderQuantities(){const host=panel.querySelector('[data-setup-quantities]');if(!host)return;const groups=api.quantityReport().groups;host.innerHTML=groups.length?groups.map(g=>`<div class="eb-metric"><strong>${esc(g.collection+' · '+g.color+' · '+g.format)}</strong><span>${Number(g.area).toFixed(2)} m² nets · ${Number(g.cutWaste||0).toFixed(2)} m² de chutes</span><b>${g.boxes??'À confirmer'} boîte(s) · ${Number(g.orderArea||0).toFixed(2)} m² à commander</b></div>`).join(''):'<p>Les quantités apparaissent avec vos premiers choix.</p>';scheduleQuote();}
 function number(label,key){return `<label>${label}<input type="number" inputmode="numeric" name="${key}" value="${settings[key]}" min="${key==='loss'?0:key.startsWith('height')?180:50}" max="${key==='loss'?30:key.startsWith('height')?400:1000}" step="1" required></label>`;}
 function picker(kind,index){const key=kind==='floor'?selection.floor:selection.walls[index],all=eligible(kind),chosen=all.find(p=>p.key===key),cols=[...new Set(all.map(p=>p.collection))].sort((a,b)=>a.localeCompare(b,'fr'));return `<div class="eb-picker"><label>Collection<select data-collection><option value="">Choisir une collection</option>${cols.map(c=>`<option ${chosen?.collection===c?'selected':''}>${esc(c)}</option>`).join('')}</select></label><label>Coloris<select data-color></select></label><label>Format disponible<select data-format></select></label><label>Référence / finition<select data-reference></select></label></div><section data-eb-small-formats hidden></section>`;}
 function wirePicker(kind,index){
  const all=eligible(kind),get=()=>all.find(p=>p.key===(kind==='floor'?selection.floor:selection.walls[index])),collection=panel.querySelector('[data-collection]'),color=panel.querySelector('[data-color]'),format=panel.querySelector('[data-format]'),reference=panel.querySelector('[data-reference]'),visual={};
  const entry=(p,value,label,detail='')=>({value,label,detail,image:(sampleByKey.get(p?.key)?.thumbnail||sampleByKey.get(p?.key)?.image||p?.preview||''),...(!p?{disabled:true}:{})});
  const enhance=(select,label)=>enhanceVisualSelect(select,{label,hoverPreviews:false,urlFor:src=>new URL(src,'https://leroyfactory.fr/').href});
  function sync(group,colored,rows){visual.collection.sync([...new Set(all.map(p=>p.collection))].map(c=>entry(all.find(p=>p.collection===c),c,c)));visual.color.sync([...new Map(group.map(p=>[p.colorId,p])).values()].map(p=>entry(p,p.colorId,p.color,p.collection)));visual.format.sync([...new Map(colored.map(p=>[p.format,p])).values()].map(p=>entry(p,p.format,p.format,p.color)));visual.reference.sync(rows.map(p=>entry(p,p.key,p.reference,p.finish)));}
  function refill(level=0){const chosen=get(),group=all.filter(p=>p.collection===collection.value),colors=[...new Map(group.map(p=>[p.colorId,p.color])).entries()];if(level<=0){color.replaceChildren(new Option('Choisir un coloris',''),...colors.map(([id,name])=>new Option(name,id)));color.value=chosen?.collection===collection.value?chosen.colorId:'';}const colored=group.filter(p=>p.colorId===color.value);if(level<=1){format.replaceChildren(new Option('Choisir un format',''),...[...new Set(colored.map(p=>p.format))].map(f=>new Option(f,f)));format.value=colored.some(p=>p.key===chosen?.key)?chosen.format:'';}const rows=colored.filter(p=>p.format===format.value);if(level<=2){reference.replaceChildren(new Option('Choisir une référence',''),...rows.map(p=>new Option(p.reference+' · '+p.finish,p.key)));reference.value=rows.some(p=>p.key===chosen?.key)?chosen.key:'';if(rows.length===1)reference.value=rows[0].key;}color.disabled=!group.length;format.disabled=!colored.length;reference.disabled=!rows.length;if(visual.reference)sync(group,colored,rows);}
  const currentPose=()=>kind==='floor'?selection.poses.floor:selection.poses.walls[index];
  function showPoses(){
   renderSmallFormatPicker(panel.querySelector('[data-eb-small-formats]'),{kind,collection:collection.value,format:format.value,color:color.value,
    layout:currentPose()?{pattern:'small-format',smallFormat:currentPose()}:undefined,
    urlFor:path=>new URL(path,'https://leroyfactory.fr/').href,
    onApply:pose=>{
     const oldKey=reference.value,oldPose=currentPose();
     choose(kind,index,pose.palette[0],pose);
     try{update();}catch(error){choose(kind,index,oldKey,oldPose);throw error;}
     refill();renderButtons();panel.querySelector('[data-setup-status]').textContent='';
    }});
  }
  function changed(level){refill(level);choose(kind,index,reference.value);try{update();panel.querySelector('[data-setup-status]').textContent='';}catch(error){panel.querySelector('[data-setup-status]').textContent=error.message;}showPoses();renderButtons();}
  collection.onchange=()=>changed(0);color.onchange=()=>changed(1);format.onchange=()=>changed(2);reference.onchange=()=>changed(3);for(const [name,select,label]of [['collection',collection,'Collection'],['color',color,'Coloris'],['format',format,'Format disponible'],['reference',reference,'Référence / finition']]){visual[name]=enhance(select,label);pickers.push(visual[name]);}refill();showPoses();
 }
 function ready(){
  const part=current();
  if(!getTitle().trim())return false;
  if(part.kind==='dimensions')return dimensionsValid;
  if(part.kind==='floor')return !!selection.floor;
  if(part.kind==='wall')return !!selection.walls[part.index];
  return (settings.includeFloor===false||!!selection.floor)&&selection.walls.slice(0,Number(settings.count)).every(Boolean);
 }
 function syncTitle(){
  const input=panel.querySelector('#eb-project-title');
  if(input&&input.value!==getTitle())input.value=getTitle();
  if(active)renderButtons();
 }
 function focusTitle(){
  if(!active)return false;
  if(current().kind!=='dimensions'){step=0;render();}
  panel.querySelector('#eb-project-title')?.focus();
  panel.querySelector('[data-setup-status]').textContent='Indiquez le nom du projet.';
  return true;
 }
 function renderButtons(){const next=panel.querySelector('[data-next]');if(next)next.disabled=!ready();}
 function render(){pickers.forEach(p=>p.destroy());pickers=[];const parts=exhibitionSteps(settings),part=parts[step],title=part.kind==='dimensions'?'Les dimensions de votre box':part.kind==='floor'?'Choisissez votre sol':part.kind==='wall'?'Choisissez le mur '+(part.index+1):'Votre base est prête';
  panel.innerHTML=`<p class="commerce-label">ÉTAPE ${step+1} / ${parts.length}</p><h2>${title}</h2>${part.kind==='dimensions'?`<label class="eb-project-title">Nom du projet<input id="eb-project-title" type="text" maxlength="80" value="${esc(getTitle())}" placeholder="Ex. Box Elios Lyon" autocomplete="off" required></label><fieldset class="eb-types"><legend>Nombre de pans</legend>${[1,2,3].map(n=>`<button type="button" data-pans="${n}" aria-pressed="${Number(settings.count)===n}">${n===1?'1 mur':n+' pans'}</button>`).join('')}</fieldset>${Number(settings.count)===2?`<fieldset class="eb-types"><legend>Position du mur 2</legend><button type="button" data-return="left" aria-pressed="${settings.returnSide==='left'}">Retour à gauche</button><button type="button" data-return="right" aria-pressed="${settings.returnSide!=='left'}">Retour à droite</button></fieldset>`:''}<fieldset class="eb-floor-choice"><legend>Revêtement au sol</legend><label><input type="radio" name="includeFloor" value="yes" ${settings.includeFloor?'checked':''}> Avec sol</label><label><input type="radio" name="includeFloor" value="no" ${!settings.includeFloor?'checked':''}> Sans sol</label></fieldset><form id="eb-dimensions" class="eb-dimensions">${number('Mur 1 · largeur (cm)','width')}${number('Mur 1 · hauteur (cm)','height1')}${Number(settings.count)>1||settings.includeFloor?number(Number(settings.count)>1?'Mur 2 · longueur (cm)':'Profondeur du sol (cm)','depth'):''}${Number(settings.count)>1?number('Mur 2 · hauteur (cm)','height2'):''}${Number(settings.count)===3?number('Mur 3 · longueur (cm)','left')+number('Mur 3 · hauteur (cm)','height3'):''}<details class="eb-margin"><summary>Marge pour les chutes · ${settings.loss} %</summary>${number('Marge de sécurité (%)','loss')}</details></form>`:part.kind!=='summary'?picker(part.kind,part.index):`<p>${settings.count} pan${settings.count>1?'s':''} · ${settings.includeFloor?'avec sol':'sans sol'}. Vous pouvez ajouter les niches, colonnes, tapis et autres finitions.</p>`}<p data-setup-status role="status"></p><div class="eb-navigation"><button data-back ${step===0?'hidden':''}>← Précédent</button><button data-next class="primary">${part.kind==='summary'?'Accéder aux finitions →':'Continuer →'}</button></div><p data-setup-total class="eb-total" role="status">Chiffrage au fil de vos choix</p><details class="eb-quantity-details"><summary>Métré, chutes et boîtage</summary><div data-setup-quantities class="eb-quantities"></div></details>`;
  for(const b of panel.querySelectorAll('[data-pans]'))b.onclick=()=>{settings.count=Number(b.dataset.pans);try{update();render();}catch(error){panel.querySelector('[data-setup-status]').textContent=error.message;}};
  for(const b of panel.querySelectorAll('[data-return]'))b.onclick=()=>{settings.returnSide=b.dataset.return;try{update();render();}catch(error){panel.querySelector('[data-setup-status]').textContent=error.message;}};
  for(const b of panel.querySelectorAll('[name=includeFloor]'))b.onchange=()=>{settings.includeFloor=b.value==='yes';update();render();};
  if(part.kind==='dimensions'){
   const titleInput=panel.querySelector('#eb-project-title');
   titleInput.oninput=()=>{setTitle(titleInput.value);if(dimensionsValid)panel.querySelector('[data-setup-status]').textContent='';};
   panel.querySelector('#eb-dimensions').oninput=event=>{
    settings[event.target.name]=Number(event.target.value);
    const status=panel.querySelector('[data-setup-status]');
    try{update();dimensionsValid=true;status.textContent='';}
    catch(error){dimensionsValid=false;status.textContent=error.message;}
    renderButtons();
   };
  }
  else if(part.kind!=='summary')wirePicker(part.kind,part.index);
  panel.querySelector('[data-back]').onclick=()=>{step--;render();panel.parentElement.scrollTop=0;};
  panel.querySelector('[data-next]').onclick=()=>{try{if(!ready())return;setTitle(getTitle().trim());update();if(part.kind==='summary'){finish();api.setQualityMode('auto');onFinish?.();}else{step++;render();panel.parentElement.scrollTop=0;}}catch(error){panel.querySelector('[data-setup-status]').textContent=error.message;}};
  renderButtons();renderQuantities();focus();
 }
 function start(project){onFocus?.();active=true;step=0;dimensionsValid=true;panel.hidden=false;document.body.classList.add('elios-setup-active');document.dispatchEvent(new Event('elios-setup-change'));if(project?.room?.expoWalls){const r=project.room,indices=r.expoWalls.filter(w=>w.enabled).length===2&&r.expoWalls[3].enabled?[0,3]:WALLS;settings={...initialSettings(),returnSide:indices[1]===3?'left':'right',includeFloor:project.floor?.expoEnabled!==false,count:r.expoWalls.filter(w=>w.enabled).length,width:r.points[1][0],depth:r.points[2][1],left:r.points[3][1],height1:r.expoWalls[0].height,height2:r.expoWalls[indices[1]].height,height3:r.expoWalls[3].height,loss:project.tileLoss||0};selection={floor:project.floor?.catalogueKey||'',walls:indices.map(i=>project.walls[i]?.catalogueKey||''),poses:{floor:smallFormatSelection(project.layouts?.floor),walls:indices.map(i=>smallFormatSelection(project.layouts?.walls?.[i]))}};}else{settings=initialSettings();selection=emptySelection();}update();render();}
 function finish(){active=false;clearTimeout(quoteTimer);pickers.forEach(p=>p.close());panel.hidden=true;document.body.classList.remove('elios-setup-active');document.dispatchEvent(new Event('elios-setup-change'));}
 panel.hidden=true;return {start,finish,syncTitle,focusTitle,validDimensions:()=>!active||dimensionsValid,isActive:()=>active,inspectSurface(target){
  if(!active)return false;const index=exhibitionSurfaceStep(settings,target);
  if(index<0)return target==='floor'||typeof target==='string'&&target.startsWith('wall:');
  if(!getTitle().trim()){focusTitle();return true;}
  if(!dimensionsValid)return true;
  onFocus?.();step=index;render();panel.parentElement.scrollTop=0;return true;
 },chooseProduct(key){const p=products.products.find(p=>p.key===key);if(!p)return;if(current().kind==='wall'&&eligible('wall').some(p=>p.key===key))choose('wall',current().index,key);else if(settings.includeFloor&&eligible('floor').some(p=>p.key===key))choose('floor',0,key);else choose('wall',0,key);update();render();}};
}
