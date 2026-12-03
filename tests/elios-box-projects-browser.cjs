'use strict';
const {chromium,webkit,devices}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),api='https://us-central1-le-roy-factory.cloudfunctions.net/eliosSamples',boxOrigin='https://studio-one-beta-test-v2.vercel.app';
const product={key:'ELIOS|TEST001',reference:'TEST001',collection:'Test collection',color:'Cream',format:'60x120',finish:'10 mm',packVerified:true,packArea:1.44,packPieces:2,vrac:true};
const catalogue={version:'project-fixture',products:[product],merchandising:[],documents:[]};
const base=title=>({version:2,title,items:[],room:{points:[[0,0],[240,0],[240,200],[0,200]],expoWalls:[{enabled:true},{enabled:true},{enabled:false},{enabled:true}]},floor:{},walls:[]});
const fakeBox=`<!doctype html><html><body><p id="width"></p><input id="title" aria-label="Nom du projet"><button id="archive">Sauvegarder le projet</button><button id="change">Modifier la largeur</button><button id="finish">Enregistrer dans la sélection</button><script>
let bridgeId='',project=null,savedProject=null;
const dirty=()=>savedProject?JSON.stringify(project)!==JSON.stringify(savedProject):!!project.title||project.room.points[1][0]!==240;
const send=()=>project&&parent.postMessage({type:'lrf-elios-box-draft',bridgeId,project,dirty:dirty()},'*');
addEventListener('message',e=>{
 const m=e.data;
 if(m.type==='lrf-elios-box-load'){bridgeId=m.bridgeId;window.testBridge=bridgeId;window.lastLoad=m;project=m.fresh?${JSON.stringify(base(''))}:m.project;savedProject=m.savedProject||null;document.querySelector('#width').textContent=project.room.points[1][0];document.querySelector('#title').value=project.title;send();}
 if(m.type==='lrf-elios-box-draft-request')send();
 if(m.type==='lrf-elios-box-saved'||m.type==='lrf-elios-box-error')window.lastReply=m;
 if(m.type==='lrf-elios-box-saved'){savedProject=m.project;project.title=m.title;document.querySelector('#title').value=m.title;}
});
document.querySelector('#change').onclick=()=>{project.room.points[1][0]+=70;document.querySelector('#width').textContent=project.room.points[1][0];};
document.querySelector('#title').oninput=e=>{project.title=e.target.value;send();};
document.querySelector('#archive').onclick=()=>parent.postMessage({type:'lrf-elios-box-save',bridgeId,requestId:'save-from-box',review:false,box:{project}},'*');
window.newBox=requestId=>parent.postMessage({type:'lrf-elios-box-new',bridgeId,requestId},'*');
document.querySelector('#finish').onclick=()=>parent.postMessage({type:'lrf-elios-box-save',bridgeId,review:false,box:{project,title:project.title,visual:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',report:{groups:[{brand:'ELIOS',catalogueKey:'ELIOS|TEST001',reference:'TEST001',needed:3,packVerified:true}],profiles:0}}},'*');
parent.postMessage({type:'lrf-elios-box-ready'},'*');</script></body></html>`;
const mimes={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp'};
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}if(req.url.startsWith('/assets/data/elios-samples.json')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(catalogue));return;}if(req.url.startsWith('/assets/js/pro-session-bridge.js')){res.setHeader('Content-Type','text/javascript');res.end("window.LRF_PRO_SESSION={read:()=>({sessionToken:'synthetic-token'}),restore:async()=>{},write:()=>{}};");return;}if(req.url.startsWith('/assets/js/agent-identity.mjs')){res.setHeader('Content-Type','text/javascript');res.end('export async function verifiedAgentProfile(){return null;}');return;}try{res.setHeader('Content-Type',mimes[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const variants=[['desktop',chromium,{viewport:{width:1440,height:1000}}],['iphone',webkit,{...devices['iPhone 13']}],['android',chromium,{...devices['Pixel 7']}]];
try{for(const [name,engine,options]of variants.filter(([name])=>!process.env.ELIOS_BOX_PROJECT_QA_VARIANT||name===process.env.ELIOS_BOX_PROJECT_QA_VARIANT)){
 const executablePath=engine===chromium?process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:undefined;
 const browser=await engine.launch({headless:true,executablePath});try{
 const context=await browser.newContext(options),page=await context.newPage(),errors=[];let owner='client:synthetic';page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://www.gstatic.com/firebasejs/**/firebase-app.js',r=>r.fulfill({contentType:'text/javascript',body:'export const getApps=()=>[];export const getApp=()=>({});export const initializeApp=()=>({});'}));
 await page.route('https://www.gstatic.com/firebasejs/**/firebase-auth.js',r=>r.fulfill({contentType:'text/javascript',body:'export const getAuth=()=>({currentUser:null,authStateReady:async()=>{}});export function onIdTokenChanged(auth,fn){setTimeout(fn,0);}'}));
 await page.route(api,async r=>{const action=r.request().postDataJSON().action;assert(['context','quote'].includes(action),'No production writes permitted');await r.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(action==='context'?{success:true,isAgent:false,owner,customer:{societe:owner,codeClient:'LRF-12345'}}:{success:true,quote:{catalogueVersion:catalogue.version,pricingVersion:'fixture',subtotalHT:0,rows:[]}})});});
 await page.route(boxOrigin+'/elios-box.html*',r=>r.fulfill({contentType:'text/html',body:fakeBox}));
 await page.goto(origin+'/echantillons-elios.html?mode=box');await page.waitForSelector('#es-workspace:not([hidden])');
 await page.evaluate(async({draft,other})=>{const {boxStore}=await import('/assets/js/elios-samples-core.mjs');await boxStore('put',draft.id,draft);await boxStore('put',other.id,other);},{draft:{id:'draft:client:synthetic',owner,project:base('Ancien brouillon'),title:'Ancien brouillon'},other:{id:'project:other',owner:'client:other',kind:'saved-box',title:'Autre compte',project:base('Autre compte')}});
 const ready=async()=>{await page.waitForSelector('#es-workspace:not([hidden])');await page.waitForFunction(()=>!document.querySelector('#es-box-projects').disabled);};
 await page.reload();await ready();await page.waitForFunction(()=>!document.querySelector('#es-save-box-project').disabled);
 const save=async(title,inside=false)=>{await page.click(inside?'#es-save-box-draft':'#es-save-box-project');await page.fill('#es-project-name',title);await page.click('#es-project-save-submit');await page.waitForFunction(()=>!document.querySelector('#es-project-save-dialog').open);};
 const list=async()=>{await page.click('#es-box-projects');await page.waitForFunction(()=>document.querySelector('#es-projects-dialog').open);};
 const card=title=>page.locator('.es-project-card').filter({has:page.getByRole('heading',{name:title,exact:true})});
 const closeList=()=>page.locator('#es-projects-dialog [data-close]').first().click();
 const frame=page.frameLocator('#es-box-frame');
 const child=async()=>await (await page.locator('#es-box-frame').elementHandle()).contentFrame();
 const confirm=async(accept,action)=>{
  const handled=new Promise((resolve,reject)=>page.once('dialog',async dialog=>{try{
   assert.match(dialog.message(),/modifications non sauvegardées/);
   if(accept)await dialog.accept();else await dialog.dismiss();resolve();
  }catch(error){reject(error);}}));
  await Promise.all([handled,action()]);
 };
 const stored=()=>page.evaluate(async()=>{const {boxStore}=await import('/assets/js/elios-samples-core.mjs');return boxStore('list','client:synthetic');});
 await save('Premier box');await list();assert.equal(await page.locator('.es-project-card').count(),1);await closeList();
 await page.click('#es-open-box');await frame.locator('#change').waitFor();await frame.locator('#change').click();
 await frame.locator('#archive').click();await (await child()).waitForFunction(()=>window.lastReply?.type==='lrf-elios-box-saved'&&window.lastReply.requestId==='save-from-box');
 assert.equal(await page.locator('#es-box-dialog').isVisible(),true,'menu save keeps the box open');
 assert.equal((await stored()).find(r=>r.title==='Premier box').project.room.points[1][0],310,'the menu archives the latest state under the active name');
 await frame.locator('#change').click();await page.click('#es-close-box');
 await confirm(false,()=>page.click('#es-new-box'));await page.waitForFunction(()=>!document.querySelector('#es-new-box').disabled);
 assert.equal(await page.locator('#es-box-dialog').isVisible(),false,'cancelling new keeps the current draft');
 await page.click('#es-open-box');await frame.locator('#width').filter({hasText:'380'}).waitFor();
 const firstBridge=await (await child()).evaluate(()=>testBridge);
 await (await child()).evaluate(()=>newBox('new-from-box'));
 await (await child()).waitForFunction(()=>window.lastLoad?.requestId==='new-from-box');
 assert.notEqual(await (await child()).evaluate(()=>testBridge),firstBridge);
 assert.equal(await frame.locator('#title').inputValue(),'');
 await frame.locator('#width').filter({hasText:'240'}).waitFor();
 assert.equal((await stored()).find(r=>r.title==='Premier box').project.room.points[1][0],310,'starting fresh discards only the unsaved changes');
 await frame.locator('#change').click();await frame.locator('#change').click();await frame.locator('#change').click();await save('Deuxième box',true);await page.click('#es-close-box');
 await page.reload();await ready();await list();assert.equal(await page.locator('.es-project-card').count(),2);assert.equal(await card('Premier box').count(),1);assert.equal(await card('Deuxième box').count(),1);
 await card('Premier box').locator('[data-open]').click();await frame.locator('#width').filter({hasText:'310'}).waitFor();
 await frame.locator('#finish').click();await page.waitForFunction(()=>!document.querySelector('#es-box-dialog').open);await page.waitForFunction(()=>document.querySelector('#es-cart').textContent.includes('Premier box'));
 await list();assert.equal(await page.locator('.es-project-card').count(),2,'finalized selections are not duplicated in the library');
 await card('Premier box').locator('[data-delete]').click();await page.locator('#es-project-delete-dialog [data-close]').click();assert.equal(await card('Premier box').count(),1,'cancel preserves the project');
 await card('Premier box').locator('[data-delete]').click();await page.click('#es-project-delete-confirm');await page.waitForFunction(()=>!document.querySelector('#es-project-delete-dialog').open);assert.equal(await page.locator('.es-project-card').count(),1);assert.equal(await card('Deuxième box').count(),1);await closeList();assert(!await page.locator('#es-cart').textContent().then(s=>s.includes('Premier box')));
 await page.reload();await ready();await list();assert.equal(await page.locator('.es-project-card').count(),1,'deleted selected boxes do not reappear after reload');await closeList();
 owner='client:other';await page.evaluate(()=>dispatchEvent(new Event('lrf-pro-session-changed')));await page.waitForFunction(()=>document.querySelector('#es-account').textContent==='client:other');await list();assert.equal(await page.locator('.es-project-card').count(),1);assert.equal(await card('Autre compte').count(),1);assert.equal(await card('Deuxième box').count(),0);await closeList();
 owner='client:synthetic';await page.evaluate(()=>dispatchEvent(new Event('lrf-pro-session-changed')));await page.waitForFunction(()=>document.querySelector('#es-account').textContent==='client:synthetic');await list();await card('Deuxième box').locator('[data-open]').click();await frame.locator('#width').filter({hasText:'450'}).waitFor();const stale=await frame.locator('body').evaluate(()=>window.testBridge);await frame.locator('#change').click();await page.click('#es-close-box');
 await page.evaluate(()=>{const original=IDBObjectStore.prototype.delete;IDBObjectStore.prototype.delete=function(...args){if(window.failBoxDelete)throw new DOMException('Suppression simulée','QuotaExceededError');return original.apply(this,args);};window.failBoxDelete=true;});
 await confirm(true,()=>page.click('#es-new-box'));await page.waitForFunction(()=>!document.querySelector('#es-new-box').disabled);
 assert.equal(await page.locator('#es-box-dialog').isVisible(),false,'failed draft deletion must stop new project creation');
 assert.equal((await stored()).find(r=>r.title==='Deuxième box').project.room.points[1][0],450,'the archived version remains accessible');
 const draft=await page.evaluate(async()=>{const {boxStore}=await import('/assets/js/elios-samples-core.mjs');return boxStore('get','draft:client:synthetic');});
 assert.equal(draft.project.room.points[1][0],520,'the unsaved draft also remains accessible after a failed deletion');
 await page.evaluate(()=>{window.failBoxDelete=false;});
 await list();await card('Deuxième box').locator('[data-delete]').click();await page.click('#es-project-delete-confirm');await page.waitForFunction(()=>!document.querySelector('#es-project-delete-dialog').open);await closeList();
 await frame.locator('body').evaluate(({bridgeId,project})=>parent.postMessage({type:'lrf-elios-box-draft',bridgeId,project},'*'),{bridgeId:stale,project:base('Stale deleted box')});
 await page.reload();await ready();await list();assert.equal(await page.locator('.es-project-card').count(),0,'stale frame messages cannot resurrect a deleted draft');await closeList();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal page overflow');assert.deepEqual(errors,[]);
 console.log('PASS '+name+': legacy draft, named menu save, discard confirmation, fresh box, selection, reload, owner isolation, draft deletion failure and stale bridge.');
 }finally{await browser.close();}
}}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);server.closeAllConnections();server.close();process.exitCode=1;});
