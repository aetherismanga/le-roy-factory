const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const { readFile } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const origin = 'https://neobath-fixture.invalid';
const root = resolve(__dirname, '..');
const mime = { '.js':'text/javascript', '.mjs':'text/javascript', '.html':'text/html', '.css':'text/css', '.json':'application/json' };
const agent = {uid:'synthetic-agent',email:'jerome@leroyfactory.fr'};

async function prepare(page,{mode='agent',rejectAtelier=false}={}){
 const calls=[];
 const isAgent=mode!=='public';
 const cors={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST, OPTIONS'};
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()), pathname=u.pathname;
  if(u.origin===origin){
   if(pathname.endsWith('/neobath-anima-guided.mjs')) {
    if(mode==='denied'||mode==='public') throw Error('Unauthorized client should never load the guided module.');
    return r.fulfill({contentType:'text/javascript',body:`export function mountNeobathGuided(host,{openAdvanced}){const b=document.createElement('button');b.textContent='Tester atelier 3D';b.onclick=()=>openAdvanced({view:'atelier',search:'?guide=1',hash:'#projet=test'});host.append(b);}`});
   }
   try{return await r.fulfill({body:await readFile(resolve(root,'.'+pathname)),contentType:mime[extname(pathname)]||'application/octet-stream'});}catch{return r.fulfill({status:404});}
  }
  if(u.hostname==='www.gstatic.com'&&/firebase-(app|auth)\.js$/.test(pathname)){
   const body = pathname.endsWith('auth.js')
     ? `const user=${isAgent?`{...${JSON.stringify(agent)},getIdToken:async()=>'fixture-id-token'}`:'null'}; export const getAuth=()=>({currentUser:user}); export const signOut=async()=>{}; export function onIdTokenChanged(_,callback){queueMicrotask(()=>callback(user));queueMicrotask(()=>callback(user));return ()=>{}}`
     : 'export const getApps=()=>[], initializeApp=()=>({});';
   return r.fulfill({body,contentType:'text/javascript',headers:cors});
  }
  if(pathname.endsWith('/neobathAnimaApplication')){
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
   const body=r.request().postDataJSON();calls.push(body);
   assert.equal(r.request().headers().authorization, 'Bearer fixture-id-token');
   await new Promise(x=>setTimeout(x,body.view==='atelier'?600:160));
   if(mode==='denied'||(rejectAtelier&&body.view==='atelier'))return r.fulfill({status:403,json:{error:'Accès de test refusé.'},headers:cors});
   const data={success:true,engine:'studio-one',view:body.view,html:'<main><h1>Atelier 3D privé de test</h1></main>',css:'main{}',module:'',catalogue:{},visuals:{},identity:agent};
   return r.fulfill({json:body.action==='authorize'?{success:true}:data,headers:cors});
  }
  return r.abort();
 });
 return calls;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
 try{
 for(const [name,options] of [['PC',{viewport:{width:1366,height:850}}],['Android',devices['Pixel 7']],['iPhone (viewport)',devices['iPhone 13']]]) {
   const context=await browser.newContext({...options,serviceWorkers:'block'}),page=await context.newPage();
   page.setDefaultTimeout(9000);
   const calls=await prepare(page);
   await page.goto(origin+'/configurateurs.html',{waitUntil:'domcontentloaded'});
   await page.getByRole('link',{name:'Ouvrir mon atelier privé'}).click();
   await page.getByRole('button',{name:'Tester atelier 3D'}).waitFor();
   assert.equal(await page.locator('#anima-private-shell').isVisible(),false);
   assert.equal(calls.filter(x=>x.action==='authorize').length,2); // Card preflight and fresh access check on entry.
   assert.equal(calls.filter(x=>x.action==='application').length,0); // Wizard opens without loading the studio.
   await page.getByRole('button',{name:'Tester atelier 3D'}).evaluate(b=>{b.click();b.click();});
   await page.locator('#anima-private-transition').waitFor();
   assert.equal(await page.locator('#anima-private-shell').isVisible(),false);
   await page.frameLocator('#anima-private-host iframe').locator('h1').waitFor({state:'attached'});
   assert.equal(await page.locator('#anima-private-host iframe').isVisible(),true);
   assert.equal(await page.locator('#anima-private-transition').isVisible(),false);
   assert.equal(calls.filter(x=>x.action==='application'&&x.view==='atelier').length,1);
   assert.equal(new URL(page.url()).searchParams.get('guide'),'1');
   assert.equal(new URL(page.url()).hash,'#projet=test');
   await page.goBack();
   await page.getByRole('button',{name:'Tester atelier 3D'}).waitFor();
   await context.close();
   console.log(name+': single click, retained protected view, no duplicate POST and intact project URL.');
 }
 for(const opts of [{mode:'denied'},{mode:'public'},{rejectAtelier:true}]){
   const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();
   page.setDefaultTimeout(9000);
   const calls=await prepare(page,opts);
   await page.goto(origin+'/neobath-anima-configurateur.html',{waitUntil:'domcontentloaded'});
   if(opts.rejectAtelier)await page.getByRole('button',{name:'Tester atelier 3D'}).click();
   await page.locator('#anima-private-shell .private-actions').waitFor();
   if(opts.mode==='public'){
    assert.equal(calls.length,0);
    assert.match(await page.locator('#anima-access-status').textContent(),/compte autorisé/);
   } else {
    assert.equal(calls.length,opts.rejectAtelier?2:1);
    assert.equal(await page.locator('#anima-access-status').textContent(),'Accès de test refusé.');
   }
   assert.equal(await page.locator('#anima-private-host iframe,#anima-private-host button').count(),0);
   await context.close();
 }
 console.log('Anonymous, refused and revoked access remain locked.');
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
