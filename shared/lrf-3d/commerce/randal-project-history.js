const variants={'studio-one':'STUDIO ONE','randal-general':'Catalogue général'};
export function verifiedProjectKey(row){
 if(!Object.hasOwn(variants,row?.variant)||!/^project-[a-zA-Z0-9-]{6,80}$/.test(row.id||''))return '';
 return row.variant+':'+row.id;
}
const el=(tag,txt,cls)=>{const node=document.createElement(tag);if(txt)node.textContent=txt;if(cls)node.className=cls;return node;};
const selectStatus=s=>s==='validated'?'Validé':s==='sending'?'Transmission en cours':'En cours';
export const sharedProjectHistoryMarkup=`<form class="lrf-shared-project-filters">
 <label>Rechercher un projet<input name="query" type="search" placeholder="Réf. chantier, numéro ou ancien titre" maxlength="160" autocomplete="off"></label>
 <label>Suivi par<input name="followedBy" type="search" maxlength="120" autocomplete="off"></label>
 <label>Client final<input name="finalCustomer" type="search" maxlength="160" autocomplete="off"></label>
 <label>Source<select name="variant"><option value="">Tous les configurateurs</option><option value="studio-one">STUDIO ONE</option><option value="randal-general">Catalogue général</option></select></label>
 <button type="submit" class="primary">Filtrer les projets</button>
 </form><p data-shared-status role="status" aria-live="polite"></p><ul data-shared-list class="lrf-shared-project-list"></ul><div class="lrf-dialog-actions"><button type="button" data-shared-more hidden>Afficher la suite</button></div>`;
export function mountSharedProjectHistory(root,{requestPage,openProject,current}){
 const form=root.querySelector('.lrf-shared-project-filters'), status=root.querySelector('[data-shared-status]'),
       rows=root.querySelector('[data-shared-list]'), more=root.querySelector('[data-shared-more]');
 let serial=0, cursor='', filter={}, items=new Map(), reading=false;
 const pageSize=25;
 function paint(){
  const view=[];
  for(const item of items.values()){
   const row=el('li',null,'lrf-shared-project-row'), info=el('div'), label=el('strong',item.siteReference||item.title||'Projet RANDAL');
   label.translate=false;info.append(label);
   const meta=el('span',[item.number,selectStatus(item.status)].filter(Boolean).join(' · '));info.append(meta);
   if(item.followedBy)info.append(el('span','Suivi par : '+item.followedBy));
   if(item.finalCustomerName)info.append(el('span','Client final : '+item.finalCustomerName));
   const action=el('button','Ouvrir','primary');action.type='button';
   action.setAttribute('aria-label','Ouvrir '+(item.siteReference||item.title||'le projet')+' dans '+variants[item.variant]);
   action.onclick=async()=>{if(!current()||action.disabled)return;action.disabled=true;
    try{await openProject(item);}
    catch{if(current())status.textContent='Impossible d’ouvrir ce projet. Vérifiez que vous êtes sur le bon dossier puis réessayez.';}
    finally{if(current())action.disabled=false;}
   };
   const aside=el('div',null,'lrf-shared-project-origin');aside.append(el('span',variants[item.variant]),action);
   row.append(info,aside);view.push(row);
  }
  rows.replaceChildren(...view);
  status.textContent=items.size?(items.size+' projet'+(items.size>1?'s':'')+' affiché'+(items.size>1?'s':'')):(cursor?'Aucune correspondance dans cette page.':'Aucun projet ne correspond aux filtres.');
  more.hidden=!cursor;more.disabled=false;
 }
 async function load(reset=false){
  if(!current()||(!reset&&reading))return;
  const token=++serial;
  if(reset){items=new Map();rows.replaceChildren();cursor='';}
  reading=true;more.disabled=true;
  status.textContent='Chargement des projets…';
  try{
   const result=await requestPage({...filter,limit:pageSize,...(cursor?{cursor}:{})});
   if(!current()||serial!==token)return;
   if(!Array.isArray(result?.projects))throw Error('Réponse indisponible');
   for(const row of result.projects){const key=verifiedProjectKey(row);if(key&&row.kind!=='house')items.set(key,row);}
   cursor=typeof result.nextCursor==='string'?result.nextCursor:'';
   paint();
  }catch{if(current()&&serial===token){status.textContent='Impossible de charger l’historique commun. Vos projets ne sont pas modifiés.';more.hidden=!cursor;more.disabled=false;}}
  finally{if(serial===token)reading=false;}
 }
 form.onsubmit=e=>{e.preventDefault();const f=new FormData(form);const val=k=>String(f.get(k)||'').trim();
  filter={query:val('query'),filters:{variant:val('variant'),followedBy:val('followedBy'),finalCustomer:val('finalCustomer')}};
  void load(true);
 };
 more.onclick=()=>load(false);
 void load(true);
}
