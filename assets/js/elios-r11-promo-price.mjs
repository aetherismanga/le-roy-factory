const API='https://gettariffpdf-5m3lsyu7bq-uc.a.run.app';
const AUTH_BASE='https://us-central1-le-roy-factory.cloudfunctions.net/';
const session=()=>window.LRF_PRO_SESSION?.read?.()||null;
const validToken=t=>typeof t==='string' && /^[A-Za-z0-9_-]{43}$/.test(t);
async function request(url,body,headers={},signal){
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body),credentials:'omit',cache:'no-store',signal});
  const data=await res.json().catch(()=>({}));
  if(!res.ok||data.success!==true)throw Error(data.error||'Tarif momentanément indisponible.');
  return data;
}
async function verifiedAgentToken(){
  const [apps,auths]=await Promise.all([import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js')]);
  const app=apps.getApps().find(a=>a.options.projectId==='le-roy-factory')||apps.initializeApp({apiKey:'AIzaSyA3iuK5Ua8kFccURSqLihLshHnhA4rm2is',authDomain:'le-roy-factory.firebaseapp.com',projectId:'le-roy-factory'},'elios-r11-promo');
  const auth=auths.getAuth(app);
  await auth.authStateReady();
  return await auth.currentUser?.getIdToken()||'';
}
export async function connectPromoClient(codeClient,departement){
  const data=await request(AUTH_BASE+'createProSession',{codeClient,departement});
  if(!data.client||!validToken(data.sessionToken))throw Error('Connexion professionnelle non vérifiée.');
  return window.LRF_PRO_SESSION.write({...data.client,codeClient,departement,sessionToken:data.sessionToken});
}
export async function loadPromoPrice(profile,{signal}={}){
  const body={tariffId:'elios-r11-promo-prices'};
  const headers={};
  if(validToken(profile?.sessionToken))body.sessionToken=profile.sessionToken;
  else if(profile?.isAdmin){
    const token=await verifiedAgentToken();
    if(!token)throw Error('Reconnectez-vous à l’espace Agent.');
    headers.Authorization='Bearer '+token;
  }else throw Error('Connexion professionnelle requise.');
  const result=await request(API,body,headers,signal);
  if(!Number.isFinite(result.unitHT)||result.unitHT<=0)throw Error('Tarif momentanément indisponible.');
  return result.unitHT;
}
export {session as currentPromoSession};
