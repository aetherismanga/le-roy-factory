const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const { readFile } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const {createStudioApplicationLoader,readStudioAsset} = require('../functions/neobath-anima-access-core.cjs');
const root=resolve(__dirname,'..');
const bundle=process.env.ANIMA_STUDIO_DIST || resolve(root,'functions/neobath-anima/studio-dist');
const load=createStudioApplicationLoader({readAsset:name=>readStudioAsset(bundle,name)});
const origin='https://native-neobath-test.invalid';
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const stubGif=Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64');
const agent={uid:'native-test-agent',email:'jerome@leroyfactory.fr'};
const cors={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST, OPTIONS'};
async function fixture(page) {
 const calls=[],images=[];
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()),p=u.pathname;
  if(u.hostname==='www.gstatic.com'&&p.includes('firebase-')){
   const body=p.endsWith('auth.js')?`const user={...${JSON.stringify(agent)},getIdToken:async()=>'fixture-token'};export const getAuth=()=>({currentUser:user});export const signOut=async()=>{};export const onIdTokenChanged=(_,fn)=>{queueMicrotask(()=>fn(user));return()=>{}};`:'export const getApps=()=>[], initializeApp=()=>({});';
   return r.fulfill({body,contentType:'text/javascript',headers:cors});
  }
  if(p.endsWith('/neobathAnimaApplication')){
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
   assert.equal(r.request().headers().authorization,'Bearer fixture-token');
   const body=r.request().postDataJSON();calls.push(body);
   if(body.action==='authorize')return r.fulfill({json:{success:true},headers:cors});
   if(body.action==='application')return r.fulfill({json:{...load(body.view),success:true,engine:'studio-one',view:body.view,identity:agent},headers:cors});
   return r.fulfill({status:403,json:{error:'No external action in this test'},headers:cors});
  }
  if(u.origin===origin||['studio-one-beta-test-v2.vercel.app','leroyfactory.fr','www.leroyfactory.fr'].includes(u.hostname)) {
   if(p.includes('material-rovere-alba-vertical-panel'))images.push(p);
   if(p.includes('20261022/alba-')) images.push(p);
   for(const base of u.origin===origin?[root]:[root,resolve(root,'studio-one'),resolve(root,'studio-one/dist')]){
    try{return await r.fulfill({body:await readFile(resolve(base,'.'+p)),contentType:mime[extname(p)]||'application/octet-stream',headers:cors});}catch{}
   }
  }
  if(r.request().resourceType()==='image')return r.fulfill({body:stubGif,contentType:'image/gif',headers:cors});
  return r.abort();
 });
 return {calls,images};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 for(const [name,opts] of [['PC',{viewport:{width:1366,height:850}}],['Android',devices['Pixel 7']]]) {
  const c=await browser.newContext({...opts,serviceWorkers:'block'}),p=await c.newPage();
  const result=await fixture(p);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/neobath-anima-configurateur.html',{waitUntil:'domcontentloaded',timeout:45000});
  const handle=await p.locator('#anima-private-host iframe[data-pilot="1"]').elementHandle({timeout:20000});
  const f=await handle.contentFrame();
  try{await f.waitForFunction(()=>window.studioOnePrototype?.getState().ready===true,{},{timeout:65000});}catch(err){console.error(errors,await f.locator('body').innerText().then(s=>s.slice(-2400)));throw err;}
  await f.locator('#neobath-studio-pilot').waitFor({state:'attached',timeout:20000});
  const get=()=>f.evaluate(()=>({state:studioOnePrototype.getState(),diagnostics:studioOnePrototype.getDiagnostics(),texture:window.__ANIMA_PILOT_ROVERE_READY__}));
  const begin=await get();
  assert.ok(begin.diagnostics.drawCalls>0&&begin.diagnostics.triangles>0);
  assert.equal(begin.texture,true);
  await f.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('material-rovere-alba-vertical-panel.webp')),{}, {timeout:30000});
  assert.ok(result.images.some(x=>x.includes('material-rovere-alba-vertical-panel.webp')));
  assert.equal(result.images.some(x=>x.includes('/20261022/alba-')),false);
  assert.equal(result.calls.filter(c=>c.action==='application').length,1);
  assert.deepEqual(begin.state.items.map(i=>i.type).sort(),['cabinet','mirror','worktop']);
  assert.equal(begin.state.items.find(i=>i.type==='cabinet').settings.width,60);
  assert.equal(begin.state.items.find(i=>i.type==='cabinet').settings.finish,'rovere-alba');
  const panel=f.locator('#neobath-studio-pilot');
  if(!await panel.evaluate(e=>e.open))await panel.locator('summary').click();
  await panel.locator('[data-pilot-width="80"]').evaluate(e=>e.click());
  const mid=await get();
  assert.equal(mid.state.items.find(i=>i.type==='cabinet').settings.width,80);
  const basin=mid.state.items.find(i=>i.type==='worktop');
  assert.match(basin.settings.top,/tk80/);
  const cab=mid.state.items.find(i=>i.type==='cabinet');
  const moved=await f.evaluate(({id,placement})=>{
     const x=studioOnePrototype.moveItem(id,{...placement,u:placement.u+15,height:placement.height+10,offset:placement.offset+4});
     return {error:x?.error||null,items:studioOnePrototype.getState().items};
   },{id:basin.id,placement:basin.placement});
  assert.equal(moved.error,null);
  assert.deepEqual(moved.items.find(i=>i.type==='cabinet').placement,cab.placement);
  assert.equal(moved.items.find(i=>i.type==='worktop').placement.height,basin.placement.height+10);
  assert.equal(moved.items.find(i=>i.type==='worktop').placement.u,basin.placement.u+15);
  assert.equal(moved.items.find(i=>i.type==='worktop').placement.offset,basin.placement.offset+4);
  await panel.locator('[data-pilot-mirror="sf8070-mirror"]').evaluate(e=>e.click());
  assert.equal((await get()).state.items.find(i=>i.type==='mirror').settings.mirrorModel,'sf8070-mirror');
  assert.ok(!result.calls.some(c=>['projects-order','projects-email','projects-save','quote'].includes(c.action)));
  console.log(name,begin.diagnostics.drawCalls,'WebGL draw calls',begin.diagnostics.triangles,'triangles, independent X/Y/Z moves, oak from NEOBATH, width/ceramic and mirror switching verified, no real actions');
  if(process.env.ANIMA_SCREENSHOTS)await p.screenshot({path:process.env.ANIMA_SCREENSHOTS+'-'+name+'.png',timeout:20000});
  await c.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
