import {bathroomProjectFields} from './randal-project-details.js';
export function mountQuoteProjectDetails(quote,esc,onSubmit){
 const oldTitle=quote.querySelector('.project-title-label'),site=quote.querySelector('#quote-site'),oldSite=site.closest('label');
 oldTitle.hidden=true;oldTitle.style.display='none';oldSite.firstChild.textContent='Réf. chantier';
 site.name='site';site.maxLength=200;
 const form=document.createElement('form');form.className='lrf-quote-project-details';
 form.style.cssText='display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:.5rem 1rem;align-items:start;margin:.65rem 0 1rem';
 oldTitle.after(form);let signature=null;
 function paint(context,locked){
  const key=JSON.stringify([context.key,context.enabled,context.details]);
  if(signature!==key){
   signature=key;const previous=form.querySelector('details')?.open&&context.enabled;
   const tmp=document.createElement('div');tmp.innerHTML=bathroomProjectFields({projectDetails:context.details},esc,{privateEnabled:context.enabled});
   const primary=tmp.querySelector('.lrf-bathroom-project-fields>div');
   primary.querySelector('[name=site]').closest('label').replaceWith(oldSite);
   primary.style.minWidth='0';
   for(const input of primary.querySelectorAll('input'))input.style.width='100%';
   const details=tmp.querySelector('details');details.open=!!previous;details.style.minWidth='0';details.querySelector('summary').style.cursor='pointer';
   for(const input of details.querySelectorAll('input'))input.style.width='100%';
   form.replaceChildren(primary,details);
  }
  for(const field of form.querySelectorAll('input'))field.disabled=locked||(!context.enabled&&field.name!=='site');
 }
 form.addEventListener('submit',e=>{e.preventDefault();onSubmit?.();});
 form.addEventListener('invalid',e=>{const panel=e.target.closest('details');if(panel)panel.open=true;},true);
 return {paint,read:()=>form.reportValidity()?new FormData(form):null};
}
