const assert=require('node:assert/strict');
const {chromium,devices}=require('playwright');
const {readFile}=require('node:fs/promises');
const {resolve,extname}=require('node:path');
const origin='https://neobath-fixture.invalid';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml'};
const agent={uid:'guided-test',email:'jerome@leroyfactory.fr'};

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
 try{
  for(const [name,settings] of [['PC',{viewport:{width:1440,height:940}}],['Pixel 7',devices['Pixel 7']],['iPhone 13 viewport',devices['iPhone 13']]]){
   const context=await browser.newContext({...settings,serviceWorkers:'block'}),page=await context.newPage();
   page.setDefaultTimeout(9000);
   const actions=[],errors=[];
   const cors={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST, OPTIONS'};
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async r=>{
    const u=new URL(r.request().url()),path=u.pathname;
    if(u.origin===origin){
     try{return await r.fulfill({body:await readFile(resolve(__dirname,'..','.'+path)),contentType:mime[extname(path)]||'application/octet-stream'});}catch{return r.fulfill({status:404});}
    }
    if(u.hostname==='www.gstatic.com'&&/firebase-(app|auth)\.js$/.test(path)){
     const body=path.endsWith('auth.js')?`const user={...${JSON.stringify(agent)},getIdToken:async()=>'synthetic'}; export const getAuth=()=>({currentUser:user}); export const signOut=async()=>{}; export function onIdTokenChanged(_,cb){queueMicrotask(()=>cb(user));return ()=>{}}`:'export const getApps=()=>[], initializeApp=()=>({});';
     return r.fulfill({body,contentType:'text/javascript',headers:cors});
    }
    if(path.endsWith('/neobathAnimaApplication')){
     if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
     const body=r.request().postDataJSON();actions.push(body);
     return r.fulfill({json:body.action==='authorize'?{success:true,identity:agent}:{success:true,engine:'studio-one',view:body.view,html:'<main><h1>Atelier privé existant</h1></main>',css:'main{}',module:'',catalogue:{},visuals:{},identity:agent},headers:cors});
    }
    return r.abort();
   });
   await page.goto(origin+'/configurateurs.html',{waitUntil:'domcontentloaded'});
   await page.getByRole('link',{name:'Ouvrir mon atelier privé'}).click();
   await page.locator('#neobath-guided').waitFor();
   // Some stripped Linux Chromium hosts expose no fallback fonts. Embed
   // locally installed system fonts in test only so clicks and screenshots
   // exercise the same typography geometry as normal user browsers.
   if(process.env.NEOBATH_TEST_FONTS){
    const paths=[['FixtureSans','DejaVuSans.ttf'],['FixtureSerif','DejaVuSerif.ttf']];
    const definitions=await Promise.all(paths.map(async ([family,file])=>'@font-face{font-family:'+family+';src:url(data:font/ttf;base64,'+(await readFile(process.env.NEOBATH_TEST_FONTS+'/'+file)).toString('base64')+') format("truetype")}'));
    await page.addStyleTag({content:definitions.join('')+'#neobath-guided,#neobath-guided *{font-family:FixtureSans,sans-serif!important} #neobath-guided h1,.ng-collection strong,.ng-dna-visual strong{font-family:FixtureSerif,serif!important}'});
    await page.evaluate(()=>document.fonts.ready);
   }
   assert.equal(actions.filter(a=>a.action==='application').length,0);
   await page.getByText('Visuel du Pack Expo',{exact:true}).waitFor({state:'attached'});
   assert.match(await page.locator('.ng-preview img').getAttribute('src'),/expo-visuals\/pura-80-rovere-alba-tk80/);
   await page.waitForFunction(()=>document.querySelector('.ng-preview img')?.naturalWidth>=1200);

   assert.equal(await page.locator('#anima-private-host iframe').count(),0);
   await page.locator('[data-collection=dna]').click();
   await page.getByRole('heading',{name:'Collection DNA'}).waitFor({state:'attached'});
   assert.match(await page.getByRole('link',{name:/Consulter le catalogue DNA/}).getAttribute('href'),/neobath-dna-interactif/);
   await page.locator('[data-collections]').click();
   await page.locator('[data-collection=anima]').click();
   assert(await page.getByRole('button',{name:/Continuer/}).isDisabled());
   await page.locator('[data-family="PURA|2-drawers"]').click();
   await page.locator('[data-id="pura-vanity-2-drawers-60-52"]').click();
   await page.getByRole('button',{name:/Continuer/}).click();
   assert.equal(await page.locator('[data-choice=finish]').count(),6);
   await page.locator('[data-id=rovere-alba]').click();
   await page.getByText('Photo de référence',{exact:true}).waitFor({state:'attached'});
   await page.locator('.ng-preview img').waitFor();
   assert.equal(await page.locator('.ng-preview svg, .ng-preview [data-visual-mode]').count(),0);
   assert.match(await page.locator('.ng-preview img').getAttribute('src'),/composition-13-native/);
   await page.getByRole('button',{name:/Continuer/}).click();
   assert.equal(await page.locator('[data-id=tk120-integrated-top]').count(),0);
   await page.locator('[data-id=tk60-integrated-top]').click();
   await page.getByRole('button',{name:/Continuer/}).click();
   await page.getByRole('button',{name:'Ronds',exact:true}).click();
   assert.equal(await page.locator('[data-id=offset80-mirror]').count(),0);
   await page.locator('[data-id=spt60-mirror]').click();
   await page.getByRole('button',{name:/Voir le récapitulatif/}).click();
   await page.getByRole('heading',{name:'Votre composition.'}).waitFor({state:'attached'});
   await page.getByText('Composition exacte',{exact:true}).waitFor({state:'attached'});
   assert.match(await page.locator('.ng-preview img').getAttribute('src'),/composition-13-native/);
   assert.equal(await page.locator('.ng-preview svg, .ng-preview [data-visual-mode]').count(),0);
   if(name!=='PC'){
    await page.waitForFunction(()=>document.querySelector('.ng-preview img')?.complete);
    const geometry=await page.locator('.ng-preview img').evaluate(image=>{
     const imageBox=image.getBoundingClientRect(), container=image.parentElement.getBoundingClientRect();
     return {loaded:image.naturalWidth>0,gutter:Math.abs(container.width-imageBox.width),displayRatio:imageBox.width/imageBox.height,sourceRatio:image.naturalWidth/image.naturalHeight};
    });
    assert(geometry.loaded);
    assert(geometry.gutter<=2);
    assert(Math.abs(geometry.displayRatio-geometry.sourceRatio)<.02);
   }
   assert.equal(await page.locator('.ng-summary > div').count(),4);
   assert.equal(await page.locator('#anima-private-host iframe').count(),0);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));

   // Changing the composition changes visual truthfulness: Pura 80/Rovere Alba
   // uses the Expo asset, but a different basin never passes as that render.
   await page.getByRole('button',{name:'Modifier Caisson'}).click();
   await page.locator('[data-id="pura-vanity-2-drawers-80-52"]').click();
   await page.getByRole('button',{name:/Continuer/}).click();
   await page.locator('[data-id=rovere-alba]').click();
   assert.match(await page.locator('.ng-preview figcaption').textContent(),/Visuel du Pack Expo.*sans miroir/);
   assert.match(await page.locator('.ng-preview img').getAttribute('src'),/expo-visuals\/pura-80-rovere-alba-tk80/);
   await page.getByRole('button',{name:/Continuer/}).click();
   await page.locator('[data-choice=basin]:not([data-id=tk80-integrated-top])').first().click();
   assert.match(await page.locator('.ng-preview figcaption').textContent(),/Photo de référence/);
   await page.locator('[data-id=tk80-integrated-top]').click();
   assert.match(await page.locator('.ng-preview img').getAttribute('src'),/expo-visuals\/pura-80-rovere-alba-tk80/);
   assert.deepEqual(errors,[]);
   if(process.env.NEOBATH_SCREEN_DIR) await page.screenshot({path:process.env.NEOBATH_SCREEN_DIR+'/'+name.replace(/[^\w]+/g,'-')+'.png',fullPage:true});
   await context.close();
   console.log(name+': guided opening, DNA choice, complete compatible composition and exact source photo');
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
