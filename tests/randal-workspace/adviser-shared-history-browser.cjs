const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const repo=process.cwd();
const {chromium,devices}=require(path.join(repo,'node_modules','playwright'));
const broker=fs.readFileSync(path.join(repo,'assets/js/randal-project-handoff.js'),'utf8');
const specs={
 'studio-one':{host:'studio-one-beta-test-v2.vercel.app',wrapper:'/studio-one-configurateur.html'},
 'randal-general':{host:'randal-catalogue-general-3d.vercel.app',wrapper:'/randal-configurateur.html'}
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||chromium.executablePath(),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 let externalOrders=0;
 try{
 const fixture={};
 for(const [variant] of Object.entries(specs)){
  const {initialDraft,draftProject}=await import(path.join(repo,variant,'src/commerce/guided.js'));
  fixture[variant]={id:'project-fixture-'+variant,variant,title:'Titre historique '+variant,kind:'bathroom',customer:{site:variant==='studio-one'?'Résidence Atlas':'Projet Silex'},data:draftProject(initialDraft()),number:variant==='studio-one'?'LRF-2026-765432':'LRF-2026-765433',status:'draft',revision:4,updatedAt:'2026-12-19T13:00:00Z',projectDetails:{followedBy:variant==='studio-one'?'Alix':'Sam',finalCustomer:{firstName:'Camille',lastName:'Recette',email:'private@example.invalid'}}};
 }
 const scope='LRF-00003';
 const cleanGeneral=structuredClone(fixture['randal-general']);
 for(const mobile of [false,true]){
  fixture['randal-general']=structuredClone(cleanGeneral);
  const requests=[],ctx=await browser.newContext(mobile?{...devices['Pixel 7']}:{viewport:{width:1365,height:900}});
  await ctx.addInitScript(({host,scope})=>{if(location.hostname!==host)return;
   window.addEventListener('focus',e=>{if(e.target===window)e.stopImmediatePropagation();},true);
   sessionStorage.setItem('studio-one:adviser-target',JSON.stringify({code:scope,expires:Date.now()+3600000}));
  },{host:specs['studio-one'].host,scope});
  await ctx.route('**/*',async r=>{
   const url=new URL(r.request().url()), rule=Object.entries(specs).find(([,x])=>x.host===url.hostname);
   if(url.hostname==='leroyfactory.fr'){
    const [variant,{host}]=Object.entries(specs).find(([,x])=>x.wrapper===url.pathname)||[];
    if(!variant)return r.fulfill({status:404,body:''});
    const origin='https://'+host;
    const support=`window.addEventListener('message',e=>{if(e.origin===${JSON.stringify(origin)}&&(e.data?.type==='lrf-configurator-ready'||e.data?.type==='lrf-configurator-session-needed'))e.source.postMessage({type:'lrf-configurator-session',sessionToken:'${'qa'.repeat(32)}'},e.origin);});`;
    return r.fulfill({contentType:'text/html',body:`<meta charset="utf-8"><iframe id="${variant}" data-configurator-origin="${origin}" src="${origin}/index.html" style="border:0;width:100%;height:100vh"></iframe><script>${support}</script><script>${broker}</script>`});
   }
   if(!rule)return r.fulfill({status:404,body:''});
   const [variant]=rule;
   if(url.pathname==='/api/commercial')return r.fulfill({json:{known:true,pending:false,client:{codeClient:'',societe:'Conseiller de recette',email:'agent@example.invalid'},isAdmin:true,randalAllowed:true,referenceAllowed:true,proRows:[]}});
   if(url.pathname==='/api/projects'){
    const b=r.request().postDataJSON();requests.push({variant,...b});
    if(b.action==='adviser-access')return r.fulfill({json:{adviser:true}});
    if(b.action==='adviser-lookup'&&b.query===scope)return r.fulfill({json:{client:{store:'Dossier fictif',code:scope,randalAllowed:true}}});
    if(b.adviserClientCode!==scope)return r.fulfill({status:403,json:{error:'Compte non autorisé'}});
    if(b.action==='list')return r.fulfill({json:{projects:[fixture[variant]],deletedIds:[]}});
    if(b.action==='list-shared'){
     const query=String(b.query||'').toLowerCase(), f=b.filters||{};
     const first=[fixture['studio-one']],second=[fixture['randal-general']];
     const rows=(b.cursor?second:first).filter(p=>(!f.variant||f.variant===p.variant)&&(!f.followedBy||p.projectDetails.followedBy===f.followedBy)&&(!f.finalCustomer||'Camille Recette'.includes(f.finalCustomer))&&(!query||[p.title,p.number,p.customer.site].join(' ').toLowerCase().includes(query)));
     return r.fulfill({json:{projects:rows.map(p=>({id:p.id,variant:p.variant,title:p.title,siteReference:p.customer.site,kind:p.kind,number:p.number,status:p.status,followedBy:p.projectDetails.followedBy,finalCustomerName:'Camille Recette',...(p.variant==='randal-general'?{previewRoomOutline:[[0,0],[2,0],[2,2],[0,2]]}:{})})),nextCursor:b.cursor?null:'fixture-page-2'}});
    }
    if(b.action==='save'&&b.record?.id===fixture[variant].id){fixture[variant]={...fixture[variant],...b.record,revision:fixture[variant].revision+1};return r.fulfill({json:{record:fixture[variant]}});}
    if(b.action==='get'&&b.id===fixture[variant].id)return r.fulfill({json:{record:fixture[variant]}});
    if(/order|email|administrator/.test(b.action))externalOrders++;
    return r.fulfill({status:403,json:{error:'Action inactive dans cette recette'}});
   }
   const filename=url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname),file=path.join(repo,variant,'dist',filename);
   if(!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''});
   const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpeg':'image/jpeg','.jpg':'image/jpeg'};
   return r.fulfill({path:file,...(types[path.extname(file)]?{contentType:types[path.extname(file)]}:{})});
  });
  const page=await ctx.newPage();page.setDefaultTimeout(18000);
  await page.goto('https://leroyfactory.fr'+specs['studio-one'].wrapper,{waitUntil:'domcontentloaded'});
  const src=page.frameLocator('#studio-one'), d=src.locator('#lrf-project-workspace');
  const history=d.locator('[data-adviser-project-directory]');
  await d.locator('[data-adviser-new-project]').waitFor({state:'attached'});
  assert.equal(await d.getByRole('button',{name:'Composition Le Roy FACTORY',exact:true}).count(),0);
  assert.equal(await d.getAttribute('data-randal-adviser'),'true');
  assert.equal(await d.locator('[data-adviser-new-project]').evaluate(button=>getComputedStyle(button).backgroundColor),'rgb(41, 39, 34)');
  await history.getByText('Résidence Atlas',{exact:true}).waitFor({state:'attached'});
  assert.equal((await history.textContent()).includes('private@example.invalid'),false);
  assert.equal(await history.locator('.lrf-project-row').count(),1);
  await d.locator('[data-adviser-refresh]').evaluate(button=>button.click());
  await d.getByText('Les deux configurateurs sont synchronisés. D’autres projets sont disponibles plus bas.',{exact:true}).waitFor({state:'attached'});
  await d.locator('[data-adviser-more]').waitFor({state:'visible'});
  await d.locator('[data-adviser-more]').evaluate(button=>button.click());
  await history.getByText('Projet Silex',{exact:true}).waitFor({state:'attached'});
  assert.equal(await history.locator('.lrf-project-row').count(),2);
  await d.locator('form.lrf-adviser-project-controls').evaluate(form=>{form.querySelector('[data-adviser-project-search]').value='Titre historique randal-general';form.querySelector('[data-adviser-source]').value='randal-general';form.querySelector('[data-adviser-followed-by]').value='Sam';form.querySelector('[data-adviser-final-customer]').value='Camille';form.requestSubmit();});
  await d.getByText('Aucun projet ne correspond à la recherche.',{exact:true}).waitFor({state:'attached'});
  await d.locator('[data-adviser-more]').evaluate(button=>button.click());
  const target=history.getByRole('button',{name:'Ouvrir Projet Silex dans Catalogue général',exact:true});
  await target.waitFor({state:'attached'});
  assert.match(await history.textContent(),/Projet Silex.*LRF-2026-765433.*Suivi par : Sam.*Client final : Camille Recette.*Catalogue général/s);
  assert.equal(await history.locator('img[alt="Plan schématique de Projet Silex"]').count(),1);
  await target.evaluate(button=>button.click());
  await page.waitForURL('https://leroyfactory.fr'+specs['randal-general'].wrapper);
  const dst=page.frameLocator('#randal-general');
  await dst.locator('body[data-view=quote]').waitFor({state:'attached'});
  assert.match(await dst.locator('#lrf-adviser-rail').textContent(),/LRF-00003/);
  assert.ok(requests.some(r=>r.variant==='randal-general'&&r.action==='get'&&r.id===fixture['randal-general'].id&&r.adviserClientCode===scope));
  assert.ok(!page.url().includes(scope)&&!page.url().includes(fixture['randal-general'].id));
  assert.equal(requests.filter(r=>r.action==='save').length,0);
  assert.match(await dst.locator('#quote-customer').textContent(),/Dossier fictif.*LRF-00003/s);
  assert.doesNotMatch(await dst.locator('#quote-customer').textContent(),/Conseiller de recette/);
  assert.equal(await dst.locator('label.project-title-label').isVisible(),false);
  assert.equal(await dst.locator('#quote-site').inputValue(),'Projet Silex');
  assert.equal(await dst.locator('.lrf-quote-project-details input[name=followedBy]').inputValue(),'Sam');
  const more=dst.locator('.lrf-quote-project-details summary');
  await more.evaluate(e=>e.click());
  const hiddenEmail=dst.locator('.lrf-quote-project-details input[name=final_email]');
  assert.equal(await hiddenEmail.inputValue(),'private@example.invalid');
  const editedEmail=(mobile?'android':'desktop')+'@example.invalid';
  await hiddenEmail.fill(editedEmail);
  await dst.locator('.lrf-quote-project-details input[name=followedBy]').fill('Suivi de recette');
  await dst.locator('#save-composition').evaluate(e=>e.click());
  await dst.getByText('Projet enregistré sur votre compte LRF.',{exact:true}).waitFor({state:'attached'});
  const write=requests.find(r=>r.action==='save'&&r.variant==='randal-general');
  assert.equal(write.adviserClientCode,scope);
  assert.equal(write.record.projectDetails.finalCustomer.email,editedEmail);
  assert.equal(write.record.title,'Titre historique randal-general');
  assert.equal(write.record.customer.site,'Projet Silex');
  assert.equal(await dst.locator('body').evaluate((node,email)=>Object.values(localStorage).some(v=>v.includes(email)),editedEmail),false);
  await dst.locator('#lrf-adviser-rail button').first().evaluate(e=>e.click());
  const reopenedCard=dst.locator('#lrf-project-workspace .lrf-project-row').filter({hasText:'Projet Silex'});
  await reopenedCard.waitFor({state:'attached'});
  const reopen=reopenedCard.getByRole('button',{name:'Reprendre',exact:true});
  await reopen.evaluate(e=>e.click());
  await dst.locator('#lrf-project-workspace').waitFor({state:'hidden'});
  assert.equal(await dst.locator('.lrf-quote-project-details input[name=final_email]').inputValue(),editedEmail);
  await dst.getByRole('button',{name:'Quitter le dossier client',exact:true}).evaluate(e=>e.click());
  assert.equal(await dst.locator('.lrf-quote-project-details input[name=final_email]').count(),0);
  assert.equal(await dst.locator('body').evaluate((node,email)=>Object.values(localStorage).some(v=>v.includes(email)),editedEmail),false);
  await ctx.close();
 }
 assert.equal(externalOrders,0);console.log('Historique commun : filtres, pagination vide, origine, réouverture au même compte et aucun envoi — bureau + Android.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
