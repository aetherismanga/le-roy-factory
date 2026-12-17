import {ANIMA_GUIDED, compatibleBasins, getAnimaPreview} from './neobath-anima-guided-catalogue.mjs?v=20261217-guided1';

import {animaCompositionPreview} from './neobath-anima-guided-preview.mjs?v=20261217-guided1';

const STEPS=['Caisson','Finition','Vasque céramique','Miroir','Récapitulatif'];
const OPENING={'1-drawer':'1 tiroir','2-drawers':'2 tiroirs','2-doors':'2 portes'};
const MIRROR_SHAPES={all:'Tous',round:'Ronds',oval:'Ovales',rect:'Rectangulaires'};
const INITIAL={collection:'',step:0,cabinetId:'',finishId:'',basinId:'',mirrorId:null};
const $=(root,selector)=>root.querySelector(selector);
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const byId=(list,id)=>list.find(item=>item.id===id);
const dimensions=item=>[item.width,item.depth,item.height].filter(Number.isFinite).join(' × ')+' cm';
const familyLabel=key=>key==='RIBELLE'?'Ribelle':key==='PURA'?'Pura':key||'';
const keyFor=cabinet=>cabinet?[cabinet.facade,cabinet.opening].join('|'):'';
const fallbackHero={src:'assets/img/neobath-anima-2026/gallery-hd/composition-04-native.webp',alt:'Ambiance de la collection ANIMA',kind:'reference'};

export function available(state,catalogue=ANIMA_GUIDED,basinsFor=compatibleBasins){
  const cabinet=byId(catalogue.cabinets,state.cabinetId);
  const finishes=cabinet?catalogue.finishes.filter(f=>cabinet.finishIds.includes(f.id)):[];
  const basins=cabinet?basinsFor(cabinet).filter(b=>b.glossy===true):[];
  return {cabinet,finishes,basins,finish:byId(finishes,state.finishId),basin:byId(basins,state.basinId),mirror:byId(catalogue.mirrors,state.mirrorId)};
}
export function normalizeDraft(value,catalogue=ANIMA_GUIDED,basinsFor=compatibleBasins){
  const next={...INITIAL,...value};
  const {cabinet,finish,basin,mirror}=available(next,catalogue,basinsFor);
  next.collection=['anima','dna'].includes(next.collection)?next.collection:'';
  next.cabinetId=cabinet?.id||'';
  next.finishId=finish?.id||'';
  next.basinId=basin?.id||'';
  next.mirrorId=mirror?.id||(next.mirrorId===''?'':null);
  const maxStep=!cabinet?0:!finish?1:!basin?2:next.mirrorId===null?3:4;
  next.step=Math.max(0,Math.min(maxStep,Number.isInteger(next.step)?next.step:0));
  return next;
}
export function selectOption(state,kind,id,catalogue=ANIMA_GUIDED,basinsFor=compatibleBasins){
  const next={...state};
  if(kind==='cabinet'&&byId(catalogue.cabinets,id)&&id!==state.cabinetId){
    next.cabinetId=id;
    next.finishId='';
    next.basinId='';
  }else if(kind==='finish')next.finishId=id;
  else if(kind==='basin')next.basinId=id;
  else if(kind==='mirror')next.mirrorId=id;
  return normalizeDraft(next,catalogue,basinsFor);
}
function getDraft(scope){
  if(!scope)return INITIAL;
  try{return JSON.parse(sessionStorage.getItem('neo-guided-v1:'+scope)||'null')||INITIAL;}catch{return INITIAL;}
}
function saveDraft(scope,state){
  if(!scope)return;
  try{sessionStorage.setItem('neo-guided-v1:'+scope,JSON.stringify(state));}catch{/* local preview still works */}
}
const assetSource=(image)=>image?.src?(image.src.startsWith('https://leroyfactory.fr/')?image.src.slice('https://leroyfactory.fr/'.length):image.src):'';
function photo(image,extra=''){
  const url=assetSource(image);
  return url?'<img src="'+esc(url)+'" alt="'+esc(image.alt||'')+'" decoding="async" '+extra+'>':'';
}
function option(kind,item,selected,{subtitle='',swatch=false}={}){
  const visual=item.image?photo(item.image,'loading="lazy"'):'';
  return '<button class="ng-choice'+(swatch?' ng-swatch':'')+'" type="button" data-choice="'+esc(kind)+'" data-id="'+esc(item.id)+'" aria-pressed="'+(selected===item.id)+'">'+(visual?'<span class="ng-option-picture">'+visual+'</span>':swatch&&/^#[a-f0-9]{6}$/i.test(item.color||'')?'<span class="ng-option-picture ng-color" style="--finish:'+item.color+'"></span>':'')+'<span><strong>'+esc(item.label||item.name)+'</strong>'+(subtitle?'<small>'+esc(subtitle)+'</small>':'')+'</span><span class="ng-select-marker" aria-hidden="true"></span></button>';
}

export function mountNeobathGuided(host,{openAdvanced,scope=''}={}){
  let state=normalizeDraft(getDraft(scope));
  let selectedFamily=keyFor(available(state).cabinet);
  let mirrorShape='all';
  let visualMode='';
  const root=document.createElement('main');root.className='ng-app';root.id='neobath-guided';
  host.replaceChildren(root);
  let stop=false;
  function paint({focus=false}={}){
    if(stop)return;
    const {cabinet,finish,basin,mirror,finishes,basins}=available(state);
    const step=state.step;
    const flow=state.collection==='anima';
    const hero=ANIMA_GUIDED.hero?.image||fallbackHero;
    const preview=flow?getAnimaPreview(state):null;
    const image=preview?.image||hero;
    const visualCaption=preview?.image?preview.caption:(ANIMA_GUIDED.hero?.label||'Photographie du catalogue ANIMA. Visuel d’inspiration.');
    const illustration=flow?animaCompositionPreview({cabinet,finish,basin,mirror}):'';
    const hasExact=preview?.match==='exact';
    const showIllustration=Boolean(illustration&&(visualMode==='drawing'||!hasExact&&visualMode!=='photo'));
    const hdLink=!showIllustration&&Number(image?.width)>=1200&&assetSource(image)?'<a class="ng-photo-link" target="_blank" rel="noopener" href="'+esc(assetSource(image))+'">Voir la photo HD ↗</a>':'';
    const photoTag=hasExact?'Composition exacte':preview?.image?'Référence catalogue':'Inspiration ANIMA';
    const visualSwitch=illustration?'<div class="ng-preview-switch" role="group" aria-label="Mode d’aperçu"><button type="button" data-visual-mode="drawing" aria-pressed="'+showIllustration+'">Ma composition</button><button type="button" data-visual-mode="photo" aria-pressed="'+!showIllustration+'">Photo catalogue</button></div>':'';

    const ready=[Boolean(cabinet),Boolean(finish),Boolean(basin),state.mirrorId!==null,true][step];
    const maxStep=!cabinet?0:!finish?1:!basin?2:state.mirrorId===null?3:4;
    let controls='';
    if(!state.collection){
      controls='<div class="ng-intro"><p class="ng-kicker">01 · Choisir une collection</p><h1 tabindex="-1">Créez votre meuble.</h1><p>Choisissez une collection pour commencer. Avec ANIMA, composez votre meuble du caisson au miroir.</p><div class="ng-collections"><button class="ng-collection" type="button" data-collection="anima">'+photo(hero,'loading="eager"')+'<span><strong>ANIMA</strong><small>Commencer la composition</small></span><b aria-hidden="true">→</b></button><button class="ng-collection ng-collection-text" type="button" data-collection="dna"><span><strong>DNA</strong><small>Découvrir le catalogue</small></span><b aria-hidden="true">→</b></button></div><div class="ng-legacy"><button class="ng-text" type="button" data-advanced="home">Retrouver mes projets existants ↗</button></div></div>';
    }else if(state.collection==='dna'){
      controls='<div class="ng-intro"><button class="ng-text" type="button" data-collections>← Collections</button><p class="ng-kicker">NEOBATH · DNA</p><h1 tabindex="-1">Collection DNA</h1><p>Le catalogue DNA est disponible. La composition guidée DNA n’est pas encore prête.</p><a class="ng-primary ng-link" href="neobath-dna-interactif.html">Consulter le catalogue DNA ↗</a></div>';
    }else{
      const selector='<ol class="ng-steps" aria-label="Étapes de la composition">'+STEPS.map((label,i)=>'<li><button type="button" data-step="'+i+'"'+(i===step?' aria-current="step"':'')+(i>maxStep?' disabled':'')+'><span>'+String(i+1).padStart(2,'0')+'</span><span>'+esc(label)+'</span></button></li>').join('')+'</ol>';
      const titles=['Choisissez votre caisson.','Choisissez la finition.','Choisissez votre vasque.','Choisissez le miroir.','Votre composition.'];
      let options='';
      if(step===0){
        const groups=[...new Map(ANIMA_GUIDED.cabinets.map(c=>[keyFor(c),c])).entries()];
        if(!groups.some(([k])=>k===selectedFamily))selectedFamily=groups[0]?.[0]||'';
        options='<div class="ng-families" role="group" aria-label="Styles de caisson">'+groups.map(([k,c])=>'<button type="button" data-family="'+esc(k)+'" aria-pressed="'+(k===selectedFamily)+'">'+esc(familyLabel(c.facade)+' · '+(OPENING[c.opening]||''))+'</button>').join('')+'</div><p class="ng-hint">Dimensions : largeur × profondeur × hauteur.</p><div class="ng-choices">'+ANIMA_GUIDED.cabinets.filter(c=>keyFor(c)===selectedFamily).map(c=>option('cabinet',{...c,label:dimensions(c)},state.cabinetId,{subtitle:c.ref})).join('')+'</div>';
      }else if(step===1){
        options='<p class="ng-hint">Les finitions proposées correspondent au caisson choisi. Les échantillons de surface servent de repère de teinte.</p><div class="ng-choices">'+finishes.map(f=>option('finish',f,state.finishId,{swatch:true})).join('')+'</div>';
      }else if(step===2){
        options='<p class="ng-hint">Uniquement des vasques en céramique brillante compatibles avec votre caisson.</p><div class="ng-choices">'+basins.map(b=>option('basin',b,state.basinId,{subtitle:b.ref})).join('')+'</div>'+(basins.length?'':'<p class="ng-notice">Aucune vasque compatible n’est vérifiée pour ce caisson. Revenez au choix du caisson.</p>');
      }else if(step===3){
        const mirrors=ANIMA_GUIDED.mirrors.filter(m=>mirrorShape==='all'||m.shape===mirrorShape).sort((a,b)=>Math.abs(a.width-cabinet.width)-Math.abs(b.width-cabinet.width)||a.label.localeCompare(b.label,'fr'));
        options='<p class="ng-hint">Les largeurs les plus proches du caisson apparaissent en premier.</p><div class="ng-families" role="group" aria-label="Forme du miroir">'+Object.entries(MIRROR_SHAPES).map(([id,label])=>'<button type="button" data-mirror-shape="'+id+'" aria-pressed="'+(id===mirrorShape)+'">'+label+'</button>').join('')+'</div><div class="ng-choices">'+option('mirror',{id:'',label:'Sans miroir'},state.mirrorId)+mirrors.map(m=>option('mirror',m,state.mirrorId,{subtitle:[m.ref,m.width?m.width+' cm':''].filter(Boolean).join(' · ')})).join('')+'</div>';
      }else{
        options='<dl class="ng-summary">'+[
          ['Caisson',cabinet?[familyLabel(cabinet.facade),OPENING[cabinet.opening],dimensions(cabinet),cabinet.ref].filter(Boolean).join(' · '):''],
          ['Finition',finish?.label||finish?.name],
          ['Vasque',basin?[basin.label,basin.ref].filter(Boolean).join(' · '):''],
          ['Miroir',mirror?[mirror.label,mirror.ref].filter(Boolean).join(' · '):'Sans miroir']
        ].map(([label,value],i)=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd><button class="ng-text" type="button" data-step="'+i+'" aria-label="Modifier '+esc(label)+'">Modifier</button></div>').join('')+'</dl><p class="ng-hint">Composition de travail. Aucun devis ni commande n’est envoyé.</p><button class="ng-text" type="button" data-advanced="atelier">Ouvrir l’atelier 3D séparément ↗</button><p class="ng-hint">Les choix ci-dessus ne sont pas transférés à l’atelier 3D.</p>';
      }
      controls='<div class="ng-wizard"><button class="ng-text" type="button" data-collections>← Collections</button>'+selector+'<p class="ng-kicker">ANIMA · Étape '+(step+1)+' sur 5</p><h1 tabindex="-1">'+titles[step]+'</h1>'+options+'<footer class="ng-nav">'+(step>0?'<button class="ng-secondary" type="button" data-step="'+(step-1)+'">Précédent</button>':'')+(step<4?'<button class="ng-primary" type="button" data-step="'+(step+1)+'"'+(ready?'':' disabled')+'>'+(step===3?'Voir le récapitulatif':'Continuer')+' →</button>':'')+'</footer></div>';
    }
    const focusPrevious=document.activeElement?.dataset;
    const dna=state.collection==='dna';
    root.innerHTML='<header class="ng-header"><a href="index.html" aria-label="Accueil Le Roy Factory" class="ng-wordmark">NEOBATH <span>ATELIER PRIVÉ</span></a><a href="configurateurs.html" class="ng-text">Retour aux configurateurs</a></header><div class="ng-shell"><section class="ng-controls">'+controls+'</section><figure class="ng-preview" aria-label="Aperçu de la collection">'+visualSwitch+(dna?'<div class="ng-dna-visual"><span>COLLECTION</span><strong>DNA</strong></div>':showIllustration?'<div class="ng-illustration">'+illustration+'</div>':photo(image,'loading="eager"'))+'<figcaption>'+(dna?'NEOBATH · Catalogue DNA':'<span class="ng-preview-tag">'+(showIllustration?'Illustration de la composition':photoTag)+'</span><span>'+esc(showIllustration?'Aperçu indicatif des dimensions, de la finition et des éléments choisis. Ce n’est pas une photo.':visualCaption||'')+'</span>'+hdLink)+'</figcaption></figure></div>';
    root.dataset.collection=state.collection;
    if(focus){$(root,'h1')?.focus({preventScroll:true});root.scrollIntoView({block:'start'});}
    else if(focusPrevious){
      const choice=[...root.querySelectorAll('button')].find(button=>focusPrevious.choice&&button.dataset.choice===focusPrevious.choice&&button.dataset.id===focusPrevious.id||focusPrevious.family&&button.dataset.family===focusPrevious.family||focusPrevious.mirrorShape&&button.dataset.mirrorShape===focusPrevious.mirrorShape||focusPrevious.visualMode&&button.dataset.visualMode===focusPrevious.visualMode);
      choice?.focus({preventScroll:true});
    }
  }
  function handle(event){
    const button=event.target.closest('button');
    if(!button||button.disabled||!root.contains(button))return;
    if(button.dataset.advanced){
      openAdvanced?.({view:button.dataset.advanced,search:button.dataset.advanced==='atelier'?'?guided=1':'',hash:''});
      return;
    }
    let focus=false;
    const {choice,id,collection,family,step}=button.dataset;
    if(collection){state={...state,collection};focus=true;}
    else if(button.hasAttribute('data-collections')){state={...state,collection:''};focus=true;}
    else if(family){selectedFamily=family;}
    else if(button.dataset.mirrorShape){mirrorShape=button.dataset.mirrorShape;}
    else if(choice){state=selectOption(state,choice,id);visualMode='';}
    else if(button.dataset.visualMode){visualMode=button.dataset.visualMode;}
    else if(step!==undefined){state=normalizeDraft({...state,step:Number(step)});focus=true;}
    else return;
    saveDraft(scope,state);
    paint({focus});
  }
  root.addEventListener('click',handle);
  paint();
  return ()=>{stop=true;root.removeEventListener('click',handle);root.remove();};
}
