const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const { readFileSync } = require('node:fs');
const { readFile, mkdir } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const { gunzipSync } = require('node:zlib');
const origin = 'https://neobath-fixture.invalid';
const root = resolve(__dirname, '..');
const mime = { '.js':'text/javascript', '.mjs':'text/javascript', '.html':'text/html', '.css':'text/css', '.json':'application/json', '.webp':'image/webp' };
const agent = {uid:'synthetic-agent',email:'jerome@leroyfactory.fr'};
const release = resolve(process.env.ANIMA_STUDIO_DIST || resolve(root, 'functions/neobath-anima/studio-dist'));
const artifactDir=process.env.ANIMA_BROWSER_ARTIFACTS;
async function screenshot(page,name){if(artifactDir){await mkdir(artifactDir,{recursive:true});await page.screenshot({path:resolve(artifactDir,name+'.png')});}}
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
  if(u.hostname==='leroyfactory.fr'&&/^(?:\/review-studio)?\/assets\//.test(pathname)){
   try{return await r.fulfill({body:await readFile(resolve(root,'.'+pathname)),headers:cors});}catch{return r.fulfill({status:404,headers:cors});}
  }
  if(u.hostname==='studio-one-beta-test-v2.vercel.app'&&pathname.startsWith('/assets/')){
   try{return await r.fulfill({body:await readFile(resolve(root,'studio-one/dist','.'+pathname)),headers:cors});}catch{return r.fulfill({status:404,headers:cors});}
  }
  return r.abort();
 });
 return calls;
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
 try {
  for(const [name,options] of [['PC',{viewport:{width:1366,height:850}}],['Android',devices['Pixel 7']],['iPhone',devices['iPhone 13']]]){
   const context=await browser.newContext({...options,serviceWorkers:'block'}),page=await context.newPage();
   await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(/^webgl/i.test(type)){window.animaWebGL=(window.animaWebGL||0)+1;throw Error('WebGL must not be used by the guided client');}return original.call(this,type,...args);};});
   page.setDefaultTimeout(11000);
   const failures=[];page.on('pageerror',e=>failures.push(e.message));
   const calls=await prepare(page);
   await page.goto(origin+'/configurateurs.html',{waitUntil:'domcontentloaded'});
   await page.getByRole('link',{name:'Ouvrir le studio ANIMA'}).click();
   const studio=page.frameLocator('#anima-private-host iframe');
   const button=(key)=>studio.getByRole('button',{name:key,exact:true});
   const click=key=>options.hasTouch?studio.locator(key).tap():studio.locator(key).click();
   const next=()=>click('#next');
   const step=async text=>{await studio.locator('body[data-view="wizard"]').waitFor();assert.equal(await studio.locator('#step-title').textContent(),text);};
   await button('Nouveau projet').waitFor();
   assert.equal(await studio.locator('#direct-atelier').isVisible(),false);
   await button('Nouveau projet').click();
   await step('Le modèle');
   assert.equal(await studio.locator('[data-model]').count(),3);
   assert.equal(await studio.locator('[data-model=pura-base-door]').count(),0);
   await studio.locator('.official-photo[data-photo-ready=true]').first().waitFor();
   await screenshot(page,'anima-2d-depart-'+name);
   await click('[data-model=pura-one]');
   await click('[data-anima-siphon=with]');
   await next();
   await step('Dimensions & finition');
   await click('[data-width="80"]');
   await click('[data-anima-towel=right]');
   await studio.locator('#towelFinish').selectOption('chrome');
   await next();await step('Le plan & la vasque');
   await click('[data-anima-top-mode=recessed]');
   await click('[data-choice=tk80-integrated-top]');
   await click('[data-anima-add-cabinet]');
   await step('Le modèle');
   assert.equal(await studio.locator('[data-model]').count(),4);
   await click('[data-model=pura-base-door]');
   assert.match(await studio.locator('[data-anima-siphon=without]').textContent(),/APUR-BA4052/);
   assert.equal(await studio.locator('[data-anima-siphon=with]').isEnabled(),false);
   await click('[data-anima-facade=RIBELLE]');
   assert.match(await studio.locator('[data-anima-siphon=without]').textContent(),/ARIB-BA4052/);
   assert.equal(await studio.locator('[data-anima-siphon=with]').isEnabled(),false);
   if(name==='Android'&&artifactDir)await studio.locator('fieldset.anima-plumbing').screenshot({path:resolve(artifactDir,'anima-2d-caisson-bas-P46-Android.png')});
   await click('[data-model=ribelle-two]');
   await click('[data-anima-siphon=without]');
   await next();await step('Dimensions & finition');
   await click('[data-width="100"]');
   await click('[data-swatch="finish"][data-value="terra-rossa"]');
   await next();await step('Le plan (sans vasque)');
   await click('[data-anima-top-mode=plain]');
   await click('[data-choice=tpc100-cover]');
   await click('[data-anima-move-unit="1"][data-direction="-1"]');
   assert.match(await studio.locator('.anima-extra-units li').first().textContent(),/RIBELLE.*100 cm/);
   assert.match(await studio.locator('.anima-elevation ol').first().locator('li').first().textContent(),/Ribelle.*100.*Terra Rossa/);
   if(artifactDir)await studio.locator('.anima-elevation-wall svg').first().screenshot({path:resolve(artifactDir,'anima-2d-composition-'+name+'.png')});
   await click('[data-anima-edit-unit="0"]');
   assert.equal(await studio.locator('[data-choice=tk80-integrated-top]').getAttribute('aria-pressed'),'true');
   await page.reload({waitUntil:'domcontentloaded'});
   await step('Le plan & la vasque');
   assert.equal(await studio.locator('[data-choice=tk80-integrated-top]').getAttribute('aria-pressed'),'true');
   assert.match(await studio.locator('.anima-extra-units li').first().textContent(),/RIBELLE.*100 cm/);
   await next();await step('Les rangements');
   await next();await step('Le miroir');
   await next();
   await studio.locator('body[data-view="quote"]').waitFor();
   const quote=await studio.locator('#quote-lines').textContent();
   assert.match(quote,/ARIB-BA10052[\s\S]*TPC100[\s\S]*APUR-PL8026[\s\S]*TK80[\s\S]*SIDEBAR/);
   assert.equal(await studio.locator('#open-3d').isVisible(),false);
   assert.equal(await studio.locator('#quote-photoreal').isVisible(),false);
   await page.evaluate(()=>{const frame=document.querySelector('#anima-private-host iframe');frame.contentWindow.animaNavigate('atelier','?guided=1','');});
   await page.waitForTimeout(100);
   assert.equal(await studio.locator('body[data-view="quote"]').isVisible(),true);
   assert.equal(await studio.locator('#preview-canvas canvas').count(),0);
   assert.equal(await page.evaluate(()=>document.querySelector('#anima-private-host iframe').contentWindow.animaWebGL||0),0);
   assert.equal(calls.some(x=>x.action==='application'&&x.view!=='home'),false);
   assert.equal(calls.some(x=>/projects-(?:save|order|email|delete)/.test(x.action)),false);
   assert.deepEqual(failures,[]);
   if(name==='PC'){
    await page.goto(origin+'/neobath-anima-configurateur.html?studioView=atelier&pilot=1',{waitUntil:'domcontentloaded'});
    await button('Nouveau projet').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('studioView'),'home');
    await button('Configurer la collection DNA').click();
    assert.match(await studio.locator('#dna-guided').textContent(),/pas un rendu 3D/);
    await click('[data-dna-action=new]');
    assert.equal(await studio.locator('.dna-model').count(),2);
   }
   console.log(name+' : deux caissons séparés, plans propres, ordre conservé, résumé sans atelier ni WebGL.');
   await context.close();
  }
  {
   const context=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'block'}),page=await context.newPage();
   const calls=await prepare(page);
   await page.goto(origin+'/neobath-anima-configurateur.html',{waitUntil:'domcontentloaded'});
   const studio=page.frameLocator('#anima-private-host iframe');
   await studio.locator('#new-project').tap();
   await studio.locator('[data-anima-wall-plan]').tap();
   for(let i=0;i<2;i++)await studio.locator('#next').tap();
   assert.match(await studio.locator('#step-title').textContent(),/Le plan-vasque suspendu/);
   assert.match(await studio.locator('#step-description').textContent(),/sans meuble porteur/);
   assert.match(await studio.locator('#preview-label').textContent(),/1 élément/);
   assert.equal(await studio.locator('#preview-canvas canvas').count(),0);
   if(artifactDir)await studio.locator('.anima-elevation-wall svg').first().screenshot({path:resolve(artifactDir,'anima-2d-suspendu-Android.png')});
   for(let i=0;i<3;i++)await studio.locator('#next').tap();
   const quote=await studio.locator('#quote-lines').textContent();
   assert.match(quote,/TFX12[\s\S]*VASCA A50[\s\S]*STF40/);
   assert.doesNotMatch(quote,/APUR-|ARIB-/);
   await studio.locator('#edit-choices').dispatchEvent('click');
   assert.match(await studio.locator('#step-title').textContent(),/Le modèle/);
   assert.equal(await studio.locator('[data-anima-wall-plan]').getAttribute('aria-pressed'),'true');
   assert.equal(calls.some(x=>x.action==='application'&&x.view!=='home'),false);
   await context.close();
  }
  for(const mode of ['denied','public']){
   const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();
   const calls=await prepare(page,{mode});
   await page.goto(origin+'/neobath-anima-configurateur.html',{waitUntil:'domcontentloaded'});
   await page.locator('#anima-private-shell .private-actions').waitFor();
   if(mode==='public'){assert.equal(calls.length,0);assert.match(await page.locator('#anima-access-status').textContent(),/compte autorisé/);}
   else{assert.equal(calls.length,1);assert.match(await page.locator('#anima-access-status').textContent(),/refusé/);}
   assert.equal(await page.locator('#anima-private-host iframe').count(),0);
   await context.close();
  }
  console.log('Anonymous and refused access remain locked.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
