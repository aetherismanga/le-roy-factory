// The private wrapper loads this module only after successful authorization.
// Every project operation below is delegated to the deployed Studio One canvas.
const WIDTHS=Object.freeze([60,80,100]);
const MIRRORS=Object.freeze([
  {id:'spt60-mirror',ref:'SPT60',label:'Rond Ø 60 cm',width:60,height:60},
  {id:'sf8070-mirror',ref:'SF8070',label:'Rectangulaire 80 × 70 cm',width:80,height:70}
]);
const TYPE_LABELS={cabinet:'Caisson Pura',worktop:'Vasque céramique TK',mirror:'Miroir'};
const SOURCED_OAK='Rovere Alba';
const CABINET_FORMAT='pura-one';
const at=(type,id,settings,height,u=225)=>({id,type,settings,placement:{wall:0,u,height,offset:0,rotation:0}});
const cabinetSettings=width=>({format:CABINET_FORMAT,facadeMode:'overlay',width,finish:'rovere-alba',top:'bare',topDrawer:'siphon',basinColor:'standard',drawers:[0],grass:false,decor:false,tap:null});
const basinSettings=width=>{
  const id='tk'+width+'-integrated-top';
  return {format:'worktop',width,top:id,topPlanId:id,topLength:width,topSpan:width,topOffset:0,topShift:0,topPriceKey:'white-gloss',basinPriceKey:'white-gloss',basinColor:'white-gloss',basinLayout:'center',decor:false,tap:null};
};
const mirrorSettings=mirror=>({mirrorModel:mirror.id,width:mirror.width,height:mirror.height,mirrorFinish:'Argent',led:false,rotated:false});
export function animaPilotProject(base,{width=60,mirrorId=MIRRORS[0].id}={}){
  if(!WIDTHS.includes(width))throw Error('Largeur hors pilote ANIMA.');
  const mirror=MIRRORS.find(entry=>entry.id===mirrorId);
  if(!mirror)throw Error('Miroir hors pilote ANIMA.');
  if(!base||!base.room)throw Error('Pièce de démonstration indisponible.');
  return {...base,manufacturer:'neobath-anima',title:'ANIMA · Atelier pilote',client:{},comment:'',siteReference:'',views:[],lrfPlanPose:null,renovation:{locked:false},walls:(base.walls||[]).map(()=>({collection:'Peinture',color:'white'})),items:[
    at('cabinet','pilot-pura',cabinetSettings(width),56,125),
    at('worktop','pilot-ceramic',basinSettings(width),82,244),
    at('mirror','pilot-mirror',mirrorSettings(mirror),136,125),
  ]};
}
export function animaPilotReplace(project,{width,mirrorId}={}){
  if(width!==undefined&&!WIDTHS.includes(width))throw Error('Largeur hors pilote ANIMA.');
  const nextMirror=mirrorId===undefined?null:MIRRORS.find(entry=>entry.id===mirrorId);
  if(mirrorId!==undefined&&!nextMirror)throw Error('Miroir hors pilote ANIMA.');
  if(!project||!Array.isArray(project.items))throw Error('Composition ANIMA indisponible.');
  return {...project,items:project.items.map(item=>{
    if(width!==undefined&&item.type==='cabinet')return {...item,settings:{...item.settings,...cabinetSettings(width),drawers:[item.settings.drawers?.[0]||0]}};
    if(width!==undefined&&item.type==='worktop')return {...item,settings:{...item.settings,...basinSettings(width)}};
    if(nextMirror&&item.type==='mirror')return {...item,settings:{...item.settings,...mirrorSettings(nextMirror)}};
    return item;
  })};
}
function node(document,tag,text,klass){
  const element=document.createElement(tag);if(text!==undefined)element.textContent=text;if(klass)element.className=klass;return element;
}
function itemOf(studio,type){return studio.getState().items.find(item=>item.type===type);}
function itemLabel(item){return TYPE_LABELS[item.type]+(item.type==='cabinet'?' · '+item.settings.width+' cm':item.type==='worktop'?' · TK'+item.settings.width:'');}
function snap(value){return Math.round((Number(value)||0)*10)/10;}
function addChoice(parent,text,change,dataset){
  const b=node(parent.ownerDocument,'button',text);b.type='button';
  for(const [key,value] of Object.entries(dataset))b.dataset[key]=value;
  b.addEventListener('click',change);parent.append(b);return b;
}
export function mountAnimaStudioPilot(studio,document){
  const settings=document.getElementById('settings');
  if(!settings||document.getElementById('neobath-studio-pilot'))return false;
  const landing=animaPilotProject(studio.exportProject());
  if(!studio.restoreProject(landing))return false;
  studio.setView('front',true,true);
  const title=document.getElementById('project-title');if(title){title.value='ANIMA · Atelier pilote';title.readOnly=true;}
  const headline=document.querySelector('.scene-title h1');if(headline)headline.textContent='ANIMA en 3D';
  const eyebrow=document.querySelector('.scene-title .eyebrow');if(eyebrow)eyebrow.textContent='NEOBATH · ATELIER PILOTE';
  document.body.dataset.neobathStudioPilot='1';
  const panel=node(document,'details',undefined,'neopilot');panel.id='neobath-studio-pilot';
  panel.open=!document.defaultView?.matchMedia?.('(max-width:760px)').matches;
  const summary=node(document,'summary','ANIMA · Commandes du pilote');
  const content=node(document,'div',undefined,'neopilot-content');panel.append(summary,content);settings.prepend(panel);
  const info=node(document,'p','Pura 1 tiroir · Rovere Alba. La vasque TK blanche brillante est un objet séparé du meuble.','neopilot-info');content.append(info);
  const status=node(document,'p','Vue de test. Aucune commande ni sauvegarde en ligne.','neopilot-status');status.setAttribute('role','status');
  const widthGroup=node(document,'fieldset'),mirrorGroup=node(document,'fieldset');
  widthGroup.append(node(document,'legend','Largeur du meuble et de la vasque'));
  mirrorGroup.append(node(document,'legend','Miroir'));
  const axis=node(document,'fieldset');axis.append(node(document,'legend','Position indépendante'));
  const type=node(document,'select');type.id='neopilot-object';type.setAttribute('aria-label','Élément à déplacer');
  const labels=node(document,'div',undefined,'neopilot-axes');const inputs={};
  for(const [key,label] of [['u','X · le long du mur'],['height','Y · hauteur'],['offset','Z · écart du mur']]){
    const wrap=node(document,'label',label+' (cm)'),field=node(document,'input');
    field.type='number';field.step='0.1';field.inputMode='decimal';field.dataset.pilotAxis=key;
    inputs[key]=field;wrap.append(field);labels.append(wrap);
  }
  const axesHint=node(document,'p','Maintenez un objet dans la 3D pour le déplacer à la souris ou au doigt. Les champs permettent d’ajuster les trois axes.','neopilot-info');
  axis.append(type,labels);
  let lastPlacement='';
  const refresh=(overwrite=false)=>{
    const cabinet=itemOf(studio,'cabinet'),mirror=itemOf(studio,'mirror'),worktop=itemOf(studio,'worktop');
    for(const button of widthGroup.querySelectorAll('button[data-pilot-width]'))button.setAttribute('aria-pressed',String(Number(button.dataset.pilotWidth)===cabinet?.settings.width&&Number(button.dataset.pilotWidth)===worktop?.settings.width));
    for(const button of mirrorGroup.querySelectorAll('button[data-pilot-mirror]'))button.setAttribute('aria-pressed',String(button.dataset.pilotMirror===mirror?.settings.mirrorModel));
    const selected=itemOf(studio,type.value);
    const signature=selected?[selected.id,...Object.keys(inputs).map(key=>selected.placement[key])].join('|'):'';
    if(selected&&(overwrite||signature!==lastPlacement&&!Object.values(inputs).includes(document.activeElement))){
      lastPlacement=signature;
      for(const [key,field]of Object.entries(inputs))field.value=String(snap(selected.placement[key]));
    }
    return selected;
  };
  const replace=(spec)=>{
    try{
      const data=animaPilotReplace(studio.exportProject(),spec);
      if(!studio.restoreProject(data))throw Error('Cette largeur ne tient pas à cette position.');
      refresh(true);status.textContent='Composition mise à jour. Les trois objets restent indépendants.';
    }catch(error){status.textContent=error.message||'Cette composition ne peut pas être appliquée.';}
  };
  for(const width of WIDTHS)addChoice(widthGroup,width+' cm',()=>replace({width}),{pilotWidth:String(width)});
  for(const mirror of MIRRORS)addChoice(mirrorGroup,mirror.label,()=>replace({mirrorId:mirror.id}),{pilotMirror:mirror.id});
  for(const [value,label]of Object.entries(TYPE_LABELS)){const option=node(document,'option',label);option.value=value;type.append(option);}
  type.addEventListener('change',()=>{const item=refresh(true);if(item)studio.selectItem(item.id);});
  addChoice(axis,'Appliquer la position',()=>{
    const item=itemOf(studio,type.value);if(!item)return;
    const patch=Object.fromEntries(Object.entries(inputs).map(([key,field])=>[key,field.value.trim()===''?NaN:Number(field.value)]));
    if(Object.values(patch).some(value=>!Number.isFinite(value))){status.textContent='Renseignez trois valeurs en centimètres.';return;}
    const moved=studio.moveItem(item.id,patch);
    if(moved?.error)status.textContent=moved.error;
    else status.textContent=itemLabel(item)+' : position appliquée.';
    refresh(true);
  },{pilotApplyPosition:'1'});
  content.append(widthGroup,mirrorGroup,axis,axesHint,status);
  refresh(true);
  // Native drag updates this snapshot. No handler overlays or intercepts the canvas.
  const watcher=document.defaultView?.setInterval?.(()=>refresh(),300);
  document.defaultView?.addEventListener('pagehide',()=>document.defaultView.clearInterval(watcher),{once:true});
  // Native WebGL uses the genuine geometry and renderer. Marketing photograph
  // is a separate reference and is intentionally not painted into the scene.
  return true;
}
if(typeof window!=='undefined'){
  const url=window.__ANIMA_ROUTE_URL__;
  if(typeof url==='string'&&new URL(url,window.location.href).searchParams.get('pilot')==='1'){
    document.body.dataset.neobathStudioPilot='1';
    document.addEventListener('keydown',event=>{
      // The pre-pilot journal is legacy; prevent undo/redo from restoring its
      // initial scene, while retaining native undo inside numeric text input.
      if((event.ctrlKey||event.metaKey)&&/^[zy]$/i.test(event.key)&&!event.target.closest?.('input,textarea,[contenteditable]')){
        event.preventDefault();event.stopImmediatePropagation();
      }
    },{capture:true});

    const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('../css/neobath-anima-studio-pilot.css?v=20261218-studio1',import.meta.url).href;document.head.append(link);
    const start=Date.now();
    const boot=()=>{
      const studio=window.studioOnePrototype;
      if(studio?.getState&&studio?.restoreProject){
        try{
          if(!mountAnimaStudioPilot(studio,document))throw Error('La scène pilote ne peut pas être chargée avec ce moteur.');
        }catch(error){
          const status=document.createElement('p');status.id='neobath-pilot-error';status.setAttribute('role','alert');status.textContent=error.message||'Le moteur 3D ne permet pas de lancer ce pilote.';document.body.append(status);
        }
        return;
      }
      if(Date.now()-start<55000&&!document.getElementById('error')?.matches(':not([hidden])'))window.setTimeout(boot,80);
    };
    boot();
  }
}
