const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const { readFileSync } = require('node:fs');
const { readFile } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const { gunzipSync } = require('node:zlib');
const origin = 'https://neobath-fixture.invalid';
const root = resolve(__dirname, '..');
const mime = { '.js':'text/javascript', '.mjs':'text/javascript', '.html':'text/html', '.css':'text/css', '.json':'application/json' };
const agent = {uid:'synthetic-agent',email:'jerome@leroyfactory.fr'};
const release = resolve(root, 'functions/neobath-anima/studio-dist');
const studioModule = view => gunzipSync(readFileSync(resolve(release, view === 'atelier' ? 'app.js.gz' : 'accueil.js.gz'))).toString('utf8');
const readAsset = path => readFileSync(resolve(release,path),'utf8');

async function prepare(page,{mode='agent'}={}){
 const calls=[];
 const isAgent=mode!=='public';
 const cors={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST, OPTIONS'};
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()), pathname=u.pathname;
  if(u.origin===origin){
   assert.doesNotMatch(pathname,/neobath-anima-guided/,'The former guided assets must not be loaded.');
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
   await new Promise(x=>setTimeout(x,120));
   if(mode==='denied')return r.fulfill({status:403,json:{error:'Accès de test refusé.'},headers:cors});
   if(body.action==='authorize')return r.fulfill({json:{success:true},headers:cors});
   if(body.action!=='application')return r.fulfill({json:{success:true},headers:cors});
   const view=body.view;
   const page = view==='atelier' ? 'atelier' : 'accueil';
   const data={success:true,engine:'studio-one',view,html:readAsset(page+'.html'),css:readAsset(page+'.css'),module:studioModule(view),catalogue:JSON.parse(readAsset('catalogue.json')),visuals:JSON.parse(readAsset('visuals.json')),identity:agent};
   return r.fulfill({json:data,headers:cors});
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
   await page.addInitScript(()=>{ if(window===window.top){ localStorage.setItem('test-legacy-neobath-draft','keep'); sessionStorage.setItem('test-legacy-neobath-session','keep'); }});
   await page.goto(origin+'/configurateurs.html',{waitUntil:'domcontentloaded'});
   await page.getByRole('link',{name:'Ouvrir le studio ANIMA'}).click();
   const frame=page.locator('#anima-private-host iframe');
   await frame.waitFor();
   assert.equal(await page.locator('#anima-private-shell').isVisible(),false);
   assert.deepEqual(calls.map(x=>[x.action,x.view]),[['authorize',undefined],['application','atelier']]);
   const studio = await frame.evaluate(async node => {
     const child=node.contentWindow;
     const doc=child.document;
     if(!doc.querySelector('script[type=module]'))await new Promise(r=>node.addEventListener('load',r,{once:true}));
     const script=child.document.querySelector('script[type=module]');
     const bundle=await (await child.fetch(script.dataset.nativeSrc || script.src)).text();
     const legacyUntouched=child.localStorage.getItem('test-legacy-neobath-draft')===null && child.sessionStorage.getItem('test-legacy-neobath-session')===null;
     child.localStorage.setItem('test-legacy-neobath-draft','pilot');
     child.sessionStorage.clear();
     let denied='';
     try{await child.animaAPI('projects-save',{});}catch(error){denied=error.message;}
     return {view:child.__ANIMA_VIEW__, route:child.__ANIMA_ROUTE_URL__, native:bundle.length, secret:child.document.documentElement.outerHTML.includes('fixture-id-token'), denied, legacyUntouched, isolated:child.__ANIMA_PILOT_STORAGE_READY__};
   });
   assert.equal(studio.view,'atelier');
   assert.equal(new URL(studio.route).searchParams.get('pilot'),'1');
   assert.equal(studio.native,studioModule('atelier').length);
   assert.equal(studio.secret,false);
   assert.equal(studio.isolated,true);
   assert.equal(studio.legacyUntouched,true);
   assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('test-legacy-neobath-draft'),sessionStorage.getItem('test-legacy-neobath-session')]),['keep','keep']);
   assert.match(studio.denied,/pilote/);
   assert.equal(calls.length,2,'Pilot mutations never reach the API');
   await page.goto(origin+'/neobath-anima-configurateur.html',{waitUntil:'domcontentloaded'});
   await frame.waitFor();
   assert.equal(calls.at(-1).view,'atelier');
   assert.equal(await frame.getAttribute('data-pilot'),'1');
   if(name==='PC'){
    await page.goto(origin+'/neobath-anima-configurateur.html?studioView=home',{waitUntil:'domcontentloaded'});
    await frame.waitFor();
    assert.equal(calls.at(-1).view,'home');
    assert.equal(await frame.getAttribute('data-pilot'),null,'Existing projects remain separate from the pilot.');
   }
   await context.close();
   console.log(name+': one click, actual protected atelier assets and isolated pilot.');
 }
 for(const mode of ['denied','public']){
   const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();
   page.setDefaultTimeout(9000);
   const calls=await prepare(page,{mode});
   await page.goto(origin+'/neobath-anima-configurateur.html',{waitUntil:'domcontentloaded'});
   await page.locator('#anima-private-shell .private-actions').waitFor();
   if(mode==='public'){
    assert.equal(calls.length,0);
    assert.match(await page.locator('#anima-access-status').textContent(),/compte autorisé/);
   } else {
    assert.equal(calls.length,1);
    assert.equal(await page.locator('#anima-access-status').textContent(),'Accès de test refusé.');
   }
   assert.equal(await page.locator('#anima-private-host iframe').count(),0);
   await context.close();
 }
 console.log('Anonymous and refused access remain locked.');
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
