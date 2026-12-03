const mobileQuery='(max-width:760px), (pointer:coarse) and (max-width:1024px)';

function mountMobileWorkspace(api,media){
 const main=document.querySelector('#atelier'),stage=document.querySelector('#viewer'),settings=document.querySelector('#settings');
 const nativeWalls=document.querySelector('#wall-target');
 const toolbar=document.createElement('nav');toolbar.id='eb-mobile-toolbar';toolbar.className='lrf-workspace-overlay';toolbar.setAttribute('aria-label','Taille de la vue');
 toolbar.innerHTML='<button type="button" data-box-view aria-controls="settings" aria-expanded="true">Agrandir le box</button><button type="button" data-box-settings aria-controls="settings" aria-pressed="false">Agrandir les réglages</button>';
 stage.after(toolbar);
 const viewButton=toolbar.querySelector('[data-box-view]'),settingsButton=toolbar.querySelector('[data-box-settings]');
 const tools=document.createElement('section');tools.id='eb-mobile-tools';tools.setAttribute('aria-labelledby','eb-mobile-tools-title');
 tools.innerHTML=`<div class="eb-mobile-tools-heading"><h2 id="eb-mobile-tools-title">Finitions</h2><label>Mur à modifier<select></select></label></div>
 <div class="eb-mobile-tiles">
  <button type="button" data-box-tool="niche">Ajouter une niche</button>
  <button type="button" data-box-tool="wall-layout">Calepinage du mur</button>
  <button type="button" data-box-tool="wall">Revêtement du mur</button>
  <button type="button" data-box-tool="column">Colonne carrelée</button>
  <button type="button" data-box-tool="floor-layout" data-box-floor>Calepinage du sol</button>
  <button type="button" data-box-tool="floor" data-box-floor>Revêtement du sol</button>
  <button type="button" data-box-tool="rug" data-box-floor>Tapis de carrelage</button>
 </div>`;
 settings.prepend(tools);
 const wallSelect=tools.querySelector('select'),wallField=wallSelect.parentElement,floorActions=[...tools.querySelectorAll('[data-box-floor]')];
 const editorSelector='#object-editor:not([hidden]), #calepinage-editor, #tile-zone-editor, dialog.element-side-panel[open]';
 let mode='balanced',editor=null,frameRequest=0,wallOptions='';
 const guideActive=()=>document.body.classList.contains('elios-setup-active');
 function resizeView(){
  cancelAnimationFrame(frameRequest);
  frameRequest=requestAnimationFrame(()=>{
   const focus=api.boxScene?.diagnostics();
   if(focus)api.boxScene.frame(focus.kind,focus.index);
   else dispatchEvent(new Event('resize'));
  });
 }
 function setMode(next){
  const changed=mode!==next;mode=next;
  const sceneOnly=next==='scene',expanded=next==='settings';
  main.dataset.boxPane=next;
  if(sceneOnly&&settings.contains(document.activeElement))viewButton.focus({preventScroll:true});
  settings.inert=sceneOnly;
  viewButton.textContent=sceneOnly?'Afficher les réglages':'Agrandir le box';viewButton.setAttribute('aria-expanded',String(!sceneOnly));
  settingsButton.textContent=expanded?'Vue partagée':'Agrandir les réglages';settingsButton.setAttribute('aria-pressed',String(expanded));settingsButton.hidden=sceneOnly;
  if(changed)resizeView();
 }
 viewButton.onclick=()=>setMode(mode==='scene'?'balanced':'scene');
 settingsButton.onclick=()=>setMode(mode==='settings'?'balanced':'settings');
 function syncTools(){
  const hasGuide=guideActive(),mobile=media.matches,available=mobile&&!hasGuide;
  toolbar.hidden=!available;
  const visibleEditor=settings.querySelector(editorSelector);
  if(visibleEditor&&visibleEditor!==editor){
   if(mode==='scene')setMode('balanced');
   settings.scrollTop=0;
  }
  editor=visibleEditor;
  if(!available&&mode!=='balanced')setMode('balanced');
  tools.hidden=!(available&&['room','finishes'].includes(settings.dataset.workspace))||!!editor||stage.classList.contains('niche-placement-active');
  if(tools.hidden)return;
  const options=[...nativeWalls.options].filter(option=>!option.disabled),signature=JSON.stringify(options.map(option=>[option.value,option.text]));
  if(signature!==wallOptions){wallSelect.replaceChildren(...options.map(option=>new Option(option.text,option.value)));wallOptions=signature;}
  wallField.hidden=options.length<2;
  wallSelect.value=options.some(option=>option.value===nativeWalls.value)?nativeWalls.value:options[0]?.value??'';
  const hasFloor=!document.body.classList.contains('elios-without-floor');
  for(const button of floorActions)button.hidden=!hasFloor;
 }
 wallSelect.onchange=()=>api.boxScene.frame('wall',Number(wallSelect.value));
 const actions={
  wall:index=>{api.boxScene.frame('wall',index);api.handleObjectTap({editTarget:'wall:'+index});},
  floor:()=>{api.boxScene.frame('floor');api.handleObjectTap({editTarget:'floor'});},
  'wall-layout':index=>{api.boxScene.frame('wall',index);api.renovation().showCalepinage('wall',index);},
  'floor-layout':()=>{api.boxScene.frame('floor');api.renovation().showCalepinage('floor');},
  niche:index=>{setMode('balanced');api.boxScene.frame('wall',index);api.renovation().startNichePlacement();},
  column:index=>{api.boxScene.frame('wall',index);api.renovation().showZone('wall',index);},
  rug:()=>{api.boxScene.frame('floor');api.renovation().showZone('floor');}
 };
 tools.addEventListener('click',event=>{
  const action=actions[event.target.closest('[data-box-tool]')?.dataset.boxTool];
  if(action)action(Number(wallSelect.value));
 });
 matchMedia('(min-width:540px) and (max-height:500px)').addEventListener('change',()=>{if(media.matches)resizeView();});
 const observer=new MutationObserver(syncTools);
 observer.observe(settings,{attributes:true,attributeFilter:['class','data-workspace'],childList:true});
 observer.observe(stage,{attributes:true,attributeFilter:['class']});
 observer.observe(document.querySelector('#object-editor'),{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('elios-box-view',syncTools);
 document.addEventListener('elios-setup-change',syncTools);
 document.addEventListener('elios-box-inspector-open',()=>{if(media.matches&&!guideActive()&&mode==='scene')setMode('balanced');});
 syncTools();
 return {syncTools,resizeView};
}

export function mountBoxMobileControls(api){
 const header=document.querySelector('body>header'),drawer=document.createElement('dialog'),toggle=document.createElement('button'),title=document.createElement('span'),viewLabel=document.createElement('span');
 drawer.id='elios-box-menu';drawer.className='elios-box-menu';drawer.setAttribute('aria-labelledby','elios-menu-title');drawer.innerHTML='<div class="eb-menu-heading"><h2 id="elios-menu-title">Options du box</h2><button type="button" data-menu-close aria-label="Fermer le menu">×</button></div><section data-menu-project><h3>Mon projet</h3></section><section data-menu-view><h3>Vue et cotes</h3></section><section data-menu-workspace><h3>Aménagement et finitions</h3></section>';
 toggle.type='button';toggle.id='elios-box-menu-toggle';toggle.textContent='Options ☰';toggle.setAttribute('aria-label','Ouvrir le menu du box');toggle.setAttribute('aria-controls',drawer.id);toggle.setAttribute('aria-expanded','false');title.className='eb-mobile-title';title.textContent='Box expo';header.append(title,toggle);document.body.append(drawer);
 viewLabel.className='eb-view-label';viewLabel.textContent='Votre box';document.querySelector('#viewer').append(viewLabel);document.addEventListener('elios-box-view',e=>{viewLabel.textContent=e.detail.label;});
 const items=[],remember=(node,section)=>{if(!node)return;const marker=document.createComment('Elios mobile control');node.before(marker);items.push({node,marker,section});};
 for(const node of [...header.children])if(node!==toggle&&node!==title&&!node.classList.contains('brand'))remember(node,'project');
 for(const selector of ['.viewer-top','.view-commands','.walk-toggle','#scene-position-lock','#view-walk'])remember(document.querySelector(selector),'view');remember(document.querySelector('.workspace-nav'),'workspace');
 const close=()=>{drawer.close();toggle.setAttribute('aria-expanded','false');};const open=()=>{if(media.matches&&!drawer.open){drawer.showModal();toggle.setAttribute('aria-expanded','true');}};toggle.onclick=open;drawer.querySelector('[data-menu-close]').onclick=close;drawer.addEventListener('close',()=>toggle.setAttribute('aria-expanded','false'));drawer.addEventListener('click',event=>{if(event.target===drawer){const r=drawer.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();}else if(event.target.closest('.workspace-nav button,.viewer-top button,.view-commands button,.walk-toggle,#view-walk'))close();});
 const media=matchMedia(mobileQuery),workspace=mountMobileWorkspace(api,media);
 function layout(){const mobile=media.matches;document.body.classList.toggle('elios-mobile-shell',mobile);toggle.hidden=title.hidden=!mobile;for(const item of items)if(mobile)drawer.querySelector('[data-menu-'+item.section+']').append(item.node);else item.marker.after(item.node);if(!mobile)close();workspace.syncTools();workspace.resizeView();}
 media.addEventListener('change',layout);document.addEventListener('elios-setup-change',()=>{drawer.querySelector('[data-menu-workspace]').hidden=document.body.classList.contains('elios-setup-active');});layout();return {close,open};
}
