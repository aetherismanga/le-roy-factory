'use strict';
// Run in GitHub CI only, with synthetic sessions and no production services.
const {chromium,webkit,devices}=require('@playwright/test');
const {readFileSync}=require('node:fs');
const {resolve,extname}=require('node:path');
const http=require('node:http'),assert=require('node:assert/strict');
const root=resolve(__dirname,'..');
const applicationFixture=readFileSync(resolve(__dirname,'fixtures/fenice-black-week.html'),'utf8');
const session={clientId:'synthetic-independent',sessionToken:'synthetic-session-only-for-tests-00000000'};
const customer={societe:'Synthetic independent shop',codeClient:'LRF-99999',email:'synthetic@example.invalid',name:'Synthetic contact'};
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const server=http.createServer((req,res)=>{
  const path=new URL(req.url,'http://fixture').pathname;
  if(path==='/assets/js/pro-session-bridge.js'){
    res.setHeader('Content-Type','text/javascript');return res.end(`window.testSession=localStorage.getItem('qa-agent')?{isAdmin:true,email:'jerome@leroyfactory.fr'}:${JSON.stringify(session)};window.LRF_PRO_SESSION={read:()=>window.testSession,restore:async()=>new Promise(r=>setTimeout(r,150)),write:()=>{}};`);
  }
  if(path==='/dashboard.html'){res.setHeader('Content-Type','text/html');return res.end('<h1>Authenticated synthetic agent dashboard</h1>');}
  if(path==='/assets/js/firebase.js'){res.setHeader('Content-Type','text/javascript');return res.end("import{getAuth}from'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';export const auth=getAuth();export async function verifiedAgentProfile(user){return user?.emailVerified?{uid:user.uid,email:user.email,name:'Synthetic Agent'}:null;}");}
  if(path==='/assets/js/agent-identity.mjs'){res.setHeader('Content-Type','text/javascript');return res.end('export async function verifiedAgentProfile(){return null;}');}
  if(path==='/assets/data/elios-samples.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({version:'synthetic',products:[],merchandising:[],documents:[]}));}
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(root+'/')){res.writeHead(403).end();return;}
  try{
    let body=readFileSync(file);
    if(path==='/agent.html')body=body.toString().replace(/<script(?![^>]*type="module")[^>]*>[\s\S]*?<\/script>/gi,'');
    if(path==='/'||path==='/index.html')body=body.toString().replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>','<script defer src="assets/js/pro-session-bridge.js"></script><script defer src="assets/js/fenice-black-week-access.js"></script></body>');
    res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream');res.end(body);
  }catch{res.writeHead(404).end();}
});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
  try{for(const [name,engine,options] of [
    ['desktop-chrome',chromium,{viewport:{width:1440,height:1000}}],
    ['mac-webkit',webkit,{...devices['Desktop Safari']}],
    ['iphone-webkit',webkit,{...devices['iPhone 13']}]
  ]){
    const browser=await engine.launch({headless:true});
    try{
      const context=await browser.newContext(options),page=await context.newPage();let requests=0,group=false,unavailable=false;const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await context.route('**/*',async route=>{
        const url=new URL(route.request().url());
        if(url.origin===origin||url.protocol==='data:'||url.protocol==='blob:')return route.continue();
        if(url.hostname==='www.gstatic.com'&&url.pathname.endsWith('/firebase-app.js'))return route.fulfill({contentType:'text/javascript',body:'let apps=[];export const getApps=()=>apps;export const getApp=()=>apps[0];export const initializeApp=()=>{apps.push({});return apps[0];};'});
        if(url.hostname==='www.gstatic.com'&&url.pathname.endsWith('/firebase-auth.js'))return route.fulfill({contentType:'text/javascript',body:`const user=localStorage.getItem('qa-agent')?{uid:'synthetic-agent',email:'jerome@leroyfactory.fr',emailVerified:true,getIdToken:async()=> 'synthetic-agent-token'}:null;export const getAuth=()=>({currentUser:user,authStateReady:async()=>new Promise(r=>setTimeout(r,200))});export const onIdTokenChanged=(auth,fn)=>setTimeout(fn,0);export const onAuthStateChanged=(auth,fn)=>setTimeout(()=>fn(auth.currentUser),0);export async function setPersistence(){}export const browserLocalPersistence={},browserSessionPersistence={};export async function signInWithEmailAndPassword(){throw Error('Unexpected sign-in in existing-session test');}export async function sendPasswordResetEmail(){throw Error('Unexpected reset');}export async function signOut(){throw Error('Unexpected logout');}`});
        const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization'};
        if(url.pathname==='/api/access'){
          if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
          requests++;await wait(300);const body=route.request().postDataJSON();
          if(unavailable)return route.fulfill({status:503,headers,contentType:'application/json',body:JSON.stringify({success:false,error:'Synthetic service unavailable'})});
          if(group)return route.fulfill({status:403,headers,contentType:'application/json',body:JSON.stringify({success:false,error:'Synthetic group denied'})});
          const html=applicationFixture;
          const banners=Object.fromEntries(['desktop','mobile'].map(type=>[type,'<a class="fenice-bw-'+type+'" data-fenice-bw-generated href="la-fenice-black-week.html">Synthetic authorized offer</a>']));
          return route.fulfill({headers,contentType:'application/json',body:JSON.stringify({success:true,...(body.action==='application'?{html}:{banners})})});
        }
        if(url.pathname.endsWith('/eliosSamples')){
          if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
          const body=route.request().postDataJSON();assert.equal(body.action,'context');await wait(300);
          return route.fulfill({headers,contentType:'application/json',body:JSON.stringify({success:true,isAgent:false,owner:'client:synthetic',customer})});
        }
        return route.abort(); // No real account, analytics, email or request write.
      });
      await page.goto(origin+'/');
      const banner=page.locator('[data-fenice-bw-generated]:visible');await banner.waitFor();
      await page.evaluate(()=>{window.removedOffers=0;new MutationObserver(records=>{for(const record of records)for(const n of record.removedNodes)if(n.nodeType===1&&n.matches('[data-fenice-bw-generated]'))window.removedOffers++;}).observe(document.body,{childList:true,subtree:true});});
      const before=requests;await page.evaluate(()=>dispatchEvent(new Event('focus')));
      while(requests===before)await wait(10);assert.equal(await banner.isVisible(),true);await wait(350);
      await page.evaluate(()=>{dispatchEvent(new StorageEvent('storage',{key:'lrfProSession'}));dispatchEvent(new CustomEvent('lrf-pro-session-changed',{detail:window.testSession}));});
      await wait(550);assert.equal(await page.evaluate(()=>window.removedOffers),0,'app resume must not remove an authorized banner');
      await banner.click();await page.locator('#fenice-private-frame').waitFor({state:'visible'});
      assert.equal(await page.locator('#fenice-access-status').isVisible(),false);
      assert.equal(await page.locator('#fenice-access-loading').isVisible(),false);
      const old=requests;await page.evaluate(()=>dispatchEvent(new Event('focus')));while(requests===old)await wait(10);
      assert.equal(await page.locator('#fenice-private-frame').isVisible(),true,'reauthorization must keep the authorized page visible');
      assert.equal(await page.locator('#fenice-access-status').isVisible(),false);await wait(350);
      const privateFrame=page.frameLocator('#fenice-private-frame');
      await privateFrame.getByRole('link',{name:'Découvrir les collections',exact:true}).click();
      await privateFrame.getByRole('heading',{name:'Les collections',exact:true}).waitFor();
      assert.equal(page.frames().filter(f=>f.url()==='about:srcdoc').length,1);
      assert.equal(page.frames().some(f=>/la-fenice-black-week\.html#/.test(f.url())),false,'fragment links must not navigate to the LRF authentication shell');
      await privateFrame.getByRole('button',{name:'Voir Collection Synthétique : visuels et références',exact:true}).click();
      await privateFrame.locator('#gallery').waitFor({state:'visible'});
      await privateFrame.getByRole('button',{name:'Fermer la vue agrandie',exact:true}).click();
      await privateFrame.getByRole('link',{name:'Voir les conditions',exact:true}).click();
      assert.equal(page.frames().some(f=>/la-fenice-black-week\.html#/.test(f.url())),false);
      unavailable=true;await page.evaluate(()=>dispatchEvent(new Event('focus')));await wait(700);
      assert.equal(await page.locator('#fenice-private-frame').isVisible(),true,'temporary validation failure must not look like a logout');unavailable=false;
      await privateFrame.getByRole('link',{name:'Accueil',exact:true}).click();await page.waitForURL(origin+'/index.html');
      await page.goto(origin+'/la-fenice-black-week.html');await page.locator('#fenice-private-frame').waitFor({state:'visible'});
      await page.frames().find(f=>f.url()==='about:srcdoc').evaluate(path=>{location.href=path;},origin+'/la-fenice-black-week.html#collections');
      await page.waitForURL(origin+'/index.html');assert.equal(page.frames().length,1,'stale nested shells must recover at top level without initializing embedded auth');
      await page.goto(origin+'/la-fenice-black-week.html');await page.locator('#fenice-private-frame').waitFor({state:'visible'});
      group=true;await page.evaluate(()=>dispatchEvent(new CustomEvent('lrf-pro-session-changed',{detail:window.testSession})));
      await page.locator('#fenice-access-status').waitFor({state:'visible'});assert.equal(await page.locator('#fenice-private-frame').isVisible(),false);assert.equal(await page.locator('#fenice-private-frame').getAttribute('srcdoc'),null);group=false;
      await page.goto(origin+'/la-fenice-black-week.html',{waitUntil:'domcontentloaded'});
      await page.locator('#fenice-private-frame').waitFor({state:'visible'});
      await page.evaluate(()=>{window.testSession=null;dispatchEvent(new CustomEvent('lrf-pro-session-changed',{detail:null}));});
      await page.locator('#fenice-access-status').waitFor({state:'visible'});assert.equal(await page.locator('#fenice-private-frame').isVisible(),false);
      await page.goto(origin+'/echantillons-elios.html',{waitUntil:'domcontentloaded'});
      assert.equal(await page.locator('#es-access').isVisible(),false,'the samples sign-in panel must not flash while checking');
      assert.equal(await page.locator('#es-loading').isVisible(),true);await page.locator('#es-workspace').waitFor({state:'visible'});
      assert.equal(await page.locator('#es-loading').isVisible(),false);assert.equal(await page.locator('#es-access').isVisible(),false);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'no horizontal page overflow');
      await page.evaluate(()=>localStorage.setItem('qa-agent','1'));await page.goto(origin+'/');
      await page.locator('[data-fenice-bw-generated]:visible').waitFor();await page.locator('[data-fenice-bw-generated]:visible').click();
      await page.locator('#fenice-private-frame').waitFor({state:'visible'});
      await page.frameLocator('#fenice-private-frame').getByRole('link',{name:'Découvrir les collections',exact:true}).click();
      await page.frameLocator('#fenice-private-frame').getByRole('button',{name:'Voir Collection Synthétique : visuels et références',exact:true}).click();
      await page.frameLocator('#fenice-private-frame').getByRole('button',{name:'Fermer la vue agrandie',exact:true}).click();
      await page.frameLocator('#fenice-private-frame').getByRole('link',{name:'Accueil',exact:true}).click();await page.waitForURL(origin+'/index.html');
      await page.goto(origin+'/agent.html');await page.waitForURL(origin+'/dashboard.html');
      assert.equal(page.frames().length,1,'agent dashboard must be top-level and must keep the existing sign-in');
      assert.deepEqual(errors,[]);console.log('PASS '+name+': stable resume, minimal initial loading, logout/group rejection, samples and home navigation.');
      await context.close();
    }finally{await browser.close();}
  }}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exit(1);});
