const {test, expect} = require('@playwright/test');
const {readFileSync} = require('node:fs');
const {resolve,extname} = require('node:path');
if(process.env.LRF_TEST_CHROMIUM)test.use({launchOptions:{executablePath:process.env.LRF_TEST_CHROMIUM}});
test.use({video:"off"});
const root=resolve(__dirname,'..');
const origin='https://crm-account-send.invalid';
const email='client@fixture.invalid';
const client={societe:'Client de test',codeClient:'LRF-01234',departement:'34',email};

async function fixture(page,{fail=false,opening=false}={}){
  const payloads=[];
  let release;
  const paused=new Promise(resolve=>{release=resolve});
  const clientsHtml=readFileSync(resolve(root,'clients.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
    .replace('</body>',`<script type="module">
    const ficha=document.getElementById('client-modal');
    ficha.dataset.clientId='fixture';
    ficha.style.display='flex';
    await import('/assets/js/account-form-send.js');
    </script></body>`);
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url()), pathname=url.pathname;
    if(url.hostname==='www.gstatic.com'&&pathname.endsWith('/firebase-firestore.js')){
      return route.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':origin},body:
        `export const collection=()=>({});export const onSnapshot=(_,cb)=>cb([{
          id:'fixture',data:()=>(${JSON.stringify(opening?{...client,type:'prospect'}:client)})
        }]);`});
    }
    if(url.hostname==='us-central1-le-roy-factory.cloudfunctions.net'&&pathname==='/sendGroupEmail'){
      const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,content-type'};
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
      expect(route.request().headers().authorization).toBe('Bearer fixture-token');
      payloads.push(route.request().postDataJSON());
      await paused;
      return route.fulfill(fail
        ? {status:500,headers,json:{success:false,error:'Service de test indisponible.'}}
        : {status:200,headers,json:{success:true,deliveryStatus:'smtp_accepted',sentCopy:{status:'saved',mailbox:'Sent'}}});
    }
    if(url.origin!==origin)return route.abort();
    if(pathname==='/clients.html')return route.fulfill({contentType:'text/html',body:clientsHtml});
    if(pathname==='/assets/js/firebase.js')return route.fulfill({contentType:'text/javascript',
      body:"export const db={};export const auth={currentUser:{getIdToken:async()=> 'fixture-token'}};"});
    const inside=resolve(root,'.'+pathname);
    const mime={'.js':'text/javascript','.css':'text/css'}[extname(inside)];
    if(!inside.startsWith(root+'/')||!mime)return route.abort();
    try{return route.fulfill({contentType:mime,body:readFileSync(inside)})}
    catch{return route.abort()}
  });
  await page.goto(origin+'/clients.html');
  await page.locator('#btn-send-account-form-client').click();
  await expect(page.locator('#account-send-email')).toHaveValue(email);
  return {payloads,release};
}

for(const opening of [true,false]){
  test(`fiche client : ${opening?'ouverture':'mise à jour'} confirmée sans rouvrir ni double-envoi`,async({page})=>{
    const {payloads,release}=await fixture(page,{opening});
    const expectedType=opening?'ouverture':'mise_a_jour';
    await expect(page.locator('#account-send-type')).toHaveValue(expectedType);
    const send=page.locator('#account-send-submit');
    const overlay=page.locator('#account-send-overlay');
    await send.click();
    await expect(send).toBeDisabled();
    await expect(send).toHaveText('Envoi…');
    await expect(overlay).toBeVisible();
    await send.evaluate(button=>button.click());
    await expect.poll(()=>payloads.length).toBe(1);
    expect(payloads[0]).toMatchObject({mailKind:'account-invitation',bccRecipients:[email],clientIds:['fixture']});
    release();
    await expect(overlay).toBeHidden();
    await expect(page.locator('#client-modal')).toBeVisible();
    await expect(page.locator('#account-send-confirmation')).toContainText('Demande envoyée');
    await expect(page.locator('#account-send-confirmation')).toBeInViewport();
  });
}

test('rejet SMTP simulé : erreur dans la fenêtre qui conserve le texte',async({page})=>{
  const {payloads,release}=await fixture(page,{fail:true});
  await page.locator('#account-send-message').fill('Message personnalisé.');
  const send=page.locator('#account-send-submit');
  await send.click();
  await expect.poll(()=>payloads.length).toBe(1);
  release();
  await expect(page.locator('#account-send-overlay')).toBeVisible();
  await expect(page.locator('#account-send-status')).toContainText('Service de test indisponible');
  await expect(page.locator('#account-send-status')).toBeInViewport();
  await expect(page.locator('#account-send-message')).toHaveValue('Message personnalisé.');
  await expect(send).toBeEnabled();
  await expect(page.locator('#account-send-confirmation')).toBeEmpty();
});
