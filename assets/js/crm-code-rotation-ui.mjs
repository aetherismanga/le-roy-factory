import {auth} from './firebase.js';

const endpoint='https://us-central1-le-roy-factory.cloudfunctions.net/crmRotateClientCode';
const codePattern=/^LRF-\d{5}$/;
let current=null,busy=false,controls=null;
function setup(){
 if(controls)return controls;
 const anchor=document.getElementById('edit-code-client')?.closest('.form-field')||document.getElementById('edit-societe')?.closest('.form-field');
 if(!anchor)return null;
 const row=document.createElement('div');row.hidden=true;
 const button=document.createElement('button');button.type='button';button.textContent='Remplacer le code LRF';
 button.style.cssText='padding:.55rem .85rem;border:1px solid #8c6f2e;border-radius:.45rem;background:#fff9e8;color:#403319;font:inherit;cursor:pointer';
 const status=document.createElement('p');status.setAttribute('role','status');
 row.append(button,status);anchor.after(row);
 controls={row,button,status};
 button.onclick=rotateCurrent;
 return controls;
}
window.addEventListener('lrf-client-opened',({detail})=>{
 const ui=setup();if(!ui)return;
 const client=detail?.client;
 const old=String(client?.codeClient||'').trim().toUpperCase();
 current=detail?.clientId&&codePattern.test(old)&&old!=='LRF-00001'&&!client.archived&&!client.archive&&!client.duplicateOf?{id:detail.clientId,old,name:client.societe||'ce client'}:null;
 ui.row.hidden=!current;
 ui.button.disabled=busy;
 ui.status.textContent='';
});
window.addEventListener('lrf-client-closed',()=>{current=null;if(controls)controls.row.hidden=true;});

async function rotateCurrent(){
 const request=current;
 if(busy||!request||!auth.currentUser)return;
 if(!window.confirm('Remplacer '+request.old+' pour '+request.name+' ? La fiche et son historique sont conservés. Les appareils actuellement connectés à ce compte devront se reconnecter.'))return;
 busy=true;controls.button.disabled=true;
 controls.status.textContent='Remplacement en cours. Les anciennes sessions vont être fermées…';
 try{
  const actorToken=await auth.currentUser.getIdToken();
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+actorToken},
   body:JSON.stringify({clientId:request.id,expectedCode:request.old,confirmed:true}),signal:AbortSignal.timeout(130000)});
  const result=await response.json();
  if(!response.ok||result.success!==true||!codePattern.test(String(result.code||'')))throw Error(result.error||'Le nouveau code n’a pas été confirmé.');
  if(current!==request)return;
  current=null;
  const input=document.getElementById('edit-code-client');
  if(input)input.value=result.code;
  controls.button.hidden=true;
  controls.status.textContent='Nouveau code : '+result.code+' · Ancien code désactivé · '+result.revokedSessions+' session(s) fermée(s).';
 }catch(error){if(current===request)controls.status.textContent=error.message||'Vérifiez la fiche avant de réessayer.';}
 finally{busy=false;controls.button.disabled=!current;}
}
