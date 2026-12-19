const fields=[
 ['firstName','Prénom','given-name',100],
 ['lastName','Nom','family-name',120],
 ['company','Société','organization',160],
 ['address','Adresse','street-address',240],
 ['postcode','Code postal','postal-code',20],
 ['city','Ville','address-level2',100],
 ['telephone','Téléphone','tel',40],
 ['email','E-mail','email',254]
];
const value=(form,key,max)=>String(form.get(key)||'').trim().slice(0,max);
export function bathroomProjectFields(record,esc,{importing=false,privateEnabled=true}={}){
 const p=record.projectDetails||{},c=p.finalCustomer||{};
 const ref=record.customer?.site||record.data?.siteReference||(importing?record.title:'')||'';
 const input=(key,label,max,current,extra='')=>'<label>'+label+'<input name="'+key+'" maxlength="'+max+'" value="'+esc(current||'')+'" '+extra+'></label>';
 return '<div class="lrf-bathroom-project-fields"><div>'+
   (privateEnabled?input('followedBy','Suivi par',120,p.followedBy,'autocomplete="off"'):'')+
   input('site','Réf. chantier',200,ref,'required autocomplete="off"')+
   '</div><details class="lrf-project-private-options"><summary>Plus d’options</summary>'+(privateEnabled?'<p>Coordonnées du client final, propres à ce projet.</p><div class="lrf-project-fields">'+
   fields.map(([key,label,auto,max])=>input('final_'+key,label,max,c[key],
     'autocomplete="section-final-customer '+auto+'"'+(key==='email'?' type="email"':key==='telephone'?' type="tel"':''))).join('')+
   '</div>':'<p>Connectez le compte LRF pour enregistrer des coordonnées privées dans ce projet.</p>')+'</details></div>';
}
export function readBathroomProjectDetails(record,form){
 const site=value(form,'site',200);
 if(!site)return null;
 const old=record.projectDetails;
 const referenceAsTitle=old?old.referenceAsTitle===true:!record.remote&&!record.revision&&!record.customer?.site&&!record.data?.siteReference;
 const finalCustomer=Object.fromEntries(fields.map(([key,,,max])=>[key,value(form,'final_'+key,max)]));
 const projectDetails={followedBy:value(form,'followedBy',120),referenceAsTitle,finalCustomer};
 return {...record,title:referenceAsTitle?site.slice(0,120):record.title||site.slice(0,120),
   customer:{...record.customer,site},...(form.has('followedBy')?{projectDetails}:{})};
}
export function projectDisplayTitle(record){
 return record.kind==='house'||globalThis.ANIMA_PROJECT_COMPOSITION_ONLY===true?record.title:record.customer?.site||record.data?.siteReference||record.title;
}
export function finalCustomerName(record){
 const c=record.projectDetails?.finalCustomer;
 return c?[c.firstName,c.lastName,c.company].filter(Boolean).join(' '):'';
}
