const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const { readFile } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const origin = 'https://tariff-fixture.invalid';
const root = resolve(__dirname, '..');
const mime = { '.js':'text/javascript', '.mjs':'text/javascript', '.html':'text/html', '.css':'text/css', '.json':'application/json' };
const fixture = { codeClient:'LRF-99999', departement:'34', societe:'Fixture', partenaires:['neobath','view-ceramica'], sessionToken:'fixture-token' };
const firebaseAuth = `const auth={currentUser:null,authStateReady:async()=>{}}; export const getAuth=()=>auth; export function onAuthStateChanged(_auth,callback){queueMicrotask(()=>callback(null));return ()=>{}}`;
const fakePdf = `window.pdfjsLib={GlobalWorkerOptions:{},getDocument(){return {promise:Promise.resolve({numPages:81,getPage:async n=>({getTextContent:async()=>({items:[{str:n===61?'Composition 03 - tarif de test':'Autre prix'}]}),getViewport:({scale})=>({width:540*scale,height:730*scale}),render:()=>({promise:Promise.resolve(),cancel(){}}),cleanup(){}}),destroy:async()=>{}})}}}`;
async function prepare(page,{authorized=true, pdfDenied=false}={}){
 let calls=[];
 await page.addInitScript(({authorized, fixture})=>{
   sessionStorage.setItem('lrfProSession',JSON.stringify(authorized?fixture:{...fixture,partenaires:[]}));
   sessionStorage.setItem('lrfProSessionToken','fixture-token');
 },{authorized,fixture});
 await page.route('**/*',async function(route){
   const url=new URL(route.request().url()), pathname=url.pathname;
   if(url.origin===origin){
      const file=resolve(root,'.'+pathname);
      try{return await route.fulfill({body:await readFile(file),contentType:mime[extname(file)]||'application/octet-stream'});}catch{return route.fulfill({status:404});}
   }
   const cors={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type'};
   if(url.hostname==='www.gstatic.com'&&/firebase-(app|auth)\.js$/.test(pathname)){
     const body=pathname.endsWith('auth.js')?firebaseAuth:'export const getApps=()=>[], initializeApp=()=>({}),getApp=()=>({});';
     return route.fulfill({body,contentType:'text/javascript',headers:cors});
   }
   if(pathname.endsWith('/validateProSession'))return route.fulfill({json:{success:true,client: authorized?fixture:{...fixture,partenaires:[]}},headers:cors});
   if(url.hostname.startsWith('gettariffpdf-')){
     if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
     calls.push(route.request().postDataJSON());
     if(pdfDenied)return route.fulfill({status:403,json:{error:'Accès refusé (test)'},headers:cors});
     return route.fulfill({body:'%PDF-'+ ' '.repeat(1200),contentType:'application/pdf',headers:cors});
   }
   if(pathname.endsWith('/pdf.min.js'))return route.fulfill({body:fakePdf,contentType:'text/javascript'});
   return route.abort();
 });
 return calls;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.LRF_TEST_CHROMIUM||undefined,args:['--no-sandbox']});
 try{
 for(const [name,options] of [['PC',{viewport:{width:1366,height:850}}],['smartphone',devices['Pixel 7']]]) {
   const context=await browser.newContext(options),page=await context.newPage();
   const calls=await prepare(page);
   page.on("pageerror", e=>console.error(name+" browser:",e.message)); page.setDefaultTimeout(7500);
   await page.goto(origin+'/univers.html?category=meubles&partner=Neobath');
   const product=page.locator('#partner-products').getByText('ANIMA 03',{exact:true});
   await product.click({timeout:10000});
   const link=page.getByRole('link',{name:'Ouvrir le tarif ANIMA 03'});
   assert.equal(await link.getAttribute('href'),'neobath-anima-interactif.html?composition=03#page=60');
   await link.click();
   await page.waitForFunction(()=>document.querySelector('#caption')?.textContent==='Page 61 sur 81');
   await page.locator('#mount canvas').waitFor();
   assert.equal(calls[0].tariffId,'neobath-anima');
   await page.goto(origin+'/tarifs-pro.html?partner=View%20Ceramica');
   const heading=page.getByRole('heading',{name:'View Ceramica',exact:true});
   await heading.waitFor();
   assert.equal(await heading.evaluate(h=>h.closest('.card-premium').querySelector('.pro-access-badge').textContent),'✓ Tarif accessible');
   await page.waitForFunction(()=>[...document.querySelectorAll('#grid-tarifs h3')].some(h=>h.textContent==='View Ceramica'&&h.closest('.card-premium').style.scrollMarginTop==='110px'&&h.getBoundingClientRect().y>0&&h.getBoundingClientRect().y<250));
   const target=await heading.boundingBox();
   assert(target.y>0&&target.y<250,'View card is in view: '+target.y);
   await context.close();
   console.log(name+': ANIMA 03 opens matched tariff page; View links scroll directly to supplier card.');
 }
 const context=await browser.newContext(),page=await context.newPage();
 await prepare(page,{authorized:false,pdfDenied:true});
 await page.goto(origin+'/univers.html?category=meubles&partner=Neobath');
 await page.locator('#partner-products').getByText('ANIMA 03',{exact:true}).click();
 assert.equal(await page.getByRole('link',{name:'Ouvrir le tarif ANIMA 03'}).count(),0);
 await page.goto(origin+'/neobath-anima-interactif.html?composition=03#page=60');
 await page.getByText('Accès refusé (test)').waitFor();
 assert.equal(await page.locator('#mount canvas').count(),0);
 await context.close();
 console.log('Unauthorized session: no link or PDF.');
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
