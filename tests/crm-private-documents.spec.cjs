const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');
const { resolve, extname } = require('node:path');
if(process.env.LRF_TEST_CHROMIUM)test.use({launchOptions:{executablePath:process.env.LRF_TEST_CHROMIUM}});
const root=resolve(__dirname,'..'),origin='https://crm-documents.invalid';
const bytes=Buffer.from('donnees fictives');
const ID='00000000-0000-4000-8000-000000000001';
const fixtureClient={societe:'Client de test',ville:'Testville',responsable:'Contact de test',codeLRF:'LRF-test',siret:'00000000000000',documents:[]};
const initialClients={fixture:fixtureClient,unrelated:{societe:'Autre client',ville:'Autreville',documents:[]}};
const firebaseWrapper=`
const profile={uid:'test-agent',email:'agent@fixture.invalid',name:'Agent de test'};
export const auth={currentUser:{getIdToken:async()=> 'fixture-agent-token'}};
export const db={}; export const getAgentProfile=()=>profile; export const verifiedAgentProfile=async user=>user?profile:null;
`;
const authStub='export function onAuthStateChanged(auth, fn){queueMicrotask(()=>fn(auth.currentUser));return ()=>{}}';
const firestoreStub=`
const collections={clients:${JSON.stringify(initialClients)},clientDocuments:{},usineDocuments:{}};
const listeners={};let counter=0;
const snapshot=name=>({docs:Object.entries(collections[name]).map(([id,value])=>({id,data:()=>value}))});
const show=name=>{for(const fn of listeners[name]||[])fn(snapshot(name))};
export const collection=(_db,name)=>({name});
export const query=ref=>ref;
export const orderBy=()=>null;
export const serverTimestamp=()=> 'utc-fixture';
export const onSnapshot=(ref,fn)=>{(listeners[ref.name]??=[]).push(fn);queueMicrotask(()=>fn(snapshot(ref.name)));return ()=>{}};
export function doc(first,name,id){return id?{name,id}:{name:first.name,id:'added-'+(++counter)}}
export function arrayUnion(entry){return {action:'union',entry}}
export function arrayRemove(...entry){return {action:'remove',entry}}
export async function addDoc(ref,data){collections[ref.name]['added-'+(++counter)]=data;show(ref.name)}
export function writeBatch(){
 let writes=[];
 return {
  set:(ref,value)=>{writes.push(()=>{collections[ref.name][ref.id]=value});},
  update:(ref,value)=>{writes.push(()=>{ const row=collections[ref.name][ref.id];const op=value.documents;
     if(op?.action==='union') row.documents.push(op.entry);
     if(op?.action==='remove')row.documents=row.documents.filter(r=>!op.entry.some(v=>JSON.stringify(r)===JSON.stringify(v)));
  });},
  delete:(ref)=>writes.push(()=>{delete collections[ref.name][ref.id]}),
  async commit(){writes.forEach(fn=>fn());window.fixtureWrites=JSON.parse(JSON.stringify(collections));show('clients');show('clientDocuments')}
 }
}
`;
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css'};
async function fixture(page,{failSecure=false}={}) {
  const calls=[];
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url()), pathname=url.pathname;
    if(url.hostname==='www.gstatic.com'&&/firebase-(firestore|auth)\.js$/.test(pathname)){
      return route.fulfill({contentType:'text/javascript',body:pathname.endsWith('auth.js')?authStub:firestoreStub,headers:{'access-control-allow-origin':'*'}});
    }
    if(url.hostname==='us-central1-le-roy-factory.cloudfunctions.net'){
      const hdr={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,content-type'};
      expect(pathname).toBe('/crmFilesPrivate');
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:hdr});
      const p=route.request().postDataJSON();calls.push(p);
      expect(route.request().headers().authorization).toBe('Bearer fixture-agent-token');
      expect(p.protocol).toBe(2);
      if(failSecure)return route.fulfill({status:404,json:{error:'Service de test indisponible'},headers:hdr});
      if(p.action==='upload'){
        expect(Buffer.from(p.base64,'base64')).toEqual(bytes);
        return route.fulfill({json:{success:true,file:{documentProtocol:2,name:p.fileName,type:p.contentType,path:`crm-private-v2/${p.scope}/${p.parentId}/${ID}`,size:bytes.length,uploadedAt:'utc-fixture'}},headers:hdr});
      }
      if(p.action==='download'){
        expect(p.path).toBe(`crm-private-v2/${p.scope}/${p.parentId}/${ID}`);
        expect(Object.hasOwn(p,'url')).toBe(false);
        return route.fulfill({contentType:'application/pdf',body:bytes,headers:hdr});
      }
      throw Error('Unexpected request');
    }
    if(url.origin!==origin)return route.abort();
    if(pathname==='/assets/js/firebase.js')return route.fulfill({contentType:'text/javascript',body:firebaseWrapper});
    if(pathname==='/assets/js/randal-activity-settings.js')return route.fulfill({contentType:'text/javascript',body:''});
    const inside=resolve(root,'.'+pathname);
    if(!inside.startsWith(root+'/')||!mime[extname(inside)])return route.abort();
    try{return route.fulfill({contentType:mime[extname(inside)],body:readFileSync(inside)})}
    catch{return route.abort()}
  });
  await page.goto(origin+'/parametres.html');
  return calls;
}

test('Paramètres → Documents usine → Agence/Véhicules: dépôt et téléchargement sans URL publique',async({page})=>{
  const calls=await fixture(page);
  await page.getByRole('link',{name:'Ouvrir Documents usine'}).click();
  const section=page.locator('.factory').filter({has:page.getByRole('heading',{name:'Agence · Véhicules',exact:true})});
  await section.getByRole('button',{name:'+ Ajouter des documents',exact:true}).click();
  await page.locator('#files').setInputFiles({name:'Vehicule-fictif.pdf',mimeType:'application/pdf',buffer:bytes});
  await page.getByRole('button',{name:'Enregistrer',exact:true}).click();
  const button=section.getByRole('button',{name:'Vehicule-fictif.pdf',exact:true});
  await expect(button).toBeVisible();
  expect(await section.getByRole('link',{name:'Vehicule-fictif.pdf'}).count()).toBe(0);
  const event=page.waitForEvent('download');await button.click();
  const download=await event;
  expect(download.suggestedFilename()).toBe('Vehicule-fictif.pdf');
  expect(readFileSync(await download.path())).toEqual(bytes);
  expect(calls.map(x=>[x.action,x.scope,x.parentId])).toEqual([['upload','usine-documents','agence-vehicules'],['download','usine-documents','agence-vehicules']]);
});
test('Paramètres → Documents clients: le fichier reste dans une seule fiche et les deux index n’enregistrent aucun lien',async({page})=>{
  const calls=await fixture(page);
  await page.getByRole('link',{name:'Ouvrir Documents clients'}).click();
  const search=page.locator('#search');
  await search.fill('Client de test');
  await page.getByRole('button',{name:/Client de test/}).click();
  await expect(page.locator('#clientMeta')).toContainText('Contact de test');
  await page.locator('#files').setInputFiles({name:'Piece-fictive.pdf',mimeType:'application/pdf',buffer:bytes});
  await page.getByRole('button',{name:'Enregistrer les fichiers'}).click();
  const button=page.getByRole('button',{name:'Piece-fictive.pdf'});
  await expect(button).toHaveCount(1);
  await expect(button).toBeVisible();
  const data=await page.evaluate(()=>window.fixtureWrites);
  const registered=Object.values(data.clientDocuments)[0],mirrored=data.clients.fixture.documents[0];
  expect(registered.path).toBe(mirrored.path);
  expect(registered.url).toBeUndefined();expect(mirrored.url).toBeUndefined();
  expect(data.clients.unrelated.documents).toEqual([]);
  const event=page.waitForEvent('download');await button.click();expect((await event).suggestedFilename()).toBe('Piece-fictive.pdf');
  expect(calls.map(x=>[x.action,x.scope,x.parentId])).toEqual([['upload','client-documents','fixture'],['download','client-documents','fixture']]);
  await search.fill('Autre client');await page.getByRole('button',{name:/Autre client/}).click();
  await expect(button).toHaveCount(0);
});
test('si le service privé est absent, l’interface ne tente jamais le dépôt public',async({page})=>{
  const calls=await fixture(page,{failSecure:true});
  await page.getByRole('link',{name:'Ouvrir Documents usine'}).click();
  const section=page.locator('.factory').filter({has:page.getByRole('heading',{name:'Agence · Véhicules',exact:true})});
  await section.getByRole('button',{name:'+ Ajouter des documents',exact:true}).click();
  await page.locator('#files').setInputFiles({name:'Vehicule-fictif.pdf',mimeType:'application/pdf',buffer:bytes});
  const handled=new Promise(resolve=>page.once('dialog',async dialog=>{const message=dialog.message();await dialog.accept();resolve(message)}));
  await page.getByRole('button',{name:'Enregistrer',exact:true}).click();
  expect(await handled).toMatch(/indisponible/);
  await expect(section.getByText('Aucun document pour le moment.')).toBeVisible();
  expect(calls).toHaveLength(1);
});
