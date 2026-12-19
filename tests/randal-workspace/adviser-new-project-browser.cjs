const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const repo=process.cwd();
const {chromium,devices}=require(path.join(repo,'node_modules','playwright'));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||chromium.executablePath(),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 let externalOrders=0,passed=[];
 try{
 for(const [variant,host] of [['studio-one','studio-one-beta-test-v2.vercel.app'],['randal-general','randal-catalogue-general-3d.vercel.app']]){
  const dist=path.join(repo,variant,'dist');
  const {initialDraft,draftProject}=await import(path.join(repo,variant,'src/commerce/guided.js'));
  const original=draftProject(initialDraft());
  const writes=[];
  assert.ok(original?.items?.length);
  const stores={
   'LRF-00003':new Map(),
   'LRF-00001':new Map([
    ['project-fixture001',{id:'project-fixture001',title:'Meuble de recette A',kind:'bathroom',customer:{name:'Chantier A',site:'Résidence Érables'},data:original,number:'LRF-RECETTE-01',variant,status:'draft',revision:1,updatedAt:'2026-12-15T10:00:00Z'}],
    ['project-fixture002',{id:'project-fixture002',title:'Projet validé antérieur',kind:'bathroom',customer:{name:'Chantier B'},data:original,number:'LRF-VALID-02',variant,status:'validated',revision:1,updatedAt:'2026-11-15T10:00:00Z'}]
   ]),
   'LRF-00002':new Map([['project-fixture003',{id:'project-fixture003',title:'Dossier confidentiel du second client',kind:'bathroom',customer:{name:'Chantier privé'},data:original,number:'LRF-PRIVATE-03',variant,status:'draft',revision:1,updatedAt:'2026-12-16T10:00:00Z'}]])
  };
  async function context(role,mobile=false){
   const ctx=await browser.newContext(mobile?{...devices['Pixel 7']}:{viewport:{width:1365,height:900}});
   const code=role==='adviser'?null:role;
   const client=code?{codeClient:code,societe:'Magasin '+code,partenaires:['randal-pro'],randalAllowed:true}:{codeClient:'',societe:'Conseiller de recette',email:'agent@example.invalid',contact:'Administrateur'};
   const response={known:true,pending:false,client,isAdmin:role==='adviser',randalAllowed:true,referenceAllowed:!!client,proRows:[],...(client?{privateCode:code}:{})};
   await ctx.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.hostname==='leroyfactory.fr')return r.fulfill({contentType:'text/html',body:`<iframe id="embed" src="https://${host}/index.html" style="border:0;width:100%;height:100vh"></iframe><script>window.addEventListener('message',e=>{if(e.origin==='https://${host}'&&(e.data?.type==='lrf-configurator-ready'||e.data?.type==='lrf-configurator-session-needed'))e.source.postMessage({type:'lrf-configurator-session',sessionToken:'${'qa'.repeat(32)}'},e.origin);});</script>`});
    if(url.hostname!==host)return r.fulfill({status:404,body:''});
    if(url.pathname==='/api/commercial'){if(role==='adviser')console.log('admin commerce',r.request().postDataJSON().action);return r.fulfill({json:response});}
    if(url.pathname==='/api/projects'){
     const b=r.request().postDataJSON();if(role==='adviser')console.log('admin projects',b.action);if(b.action==='adviser-access')return r.fulfill({status:role==='adviser'?200:403,json:{adviser:role==='adviser'}});
     if(b.action==='adviser-lookup'&&role==='adviser'){
      const client={code:'LRF-00001',store:'Mondial Carrelage',city:'Vendargues',randalAllowed:true};
      if(b.query==='LRF-00003')return r.fulfill({json:{success:true,client:{code:'LRF-00003',store:'Dossier vide de recette',city:'Montpellier',randalAllowed:true}}});
      if(b.query==='LRF-00001')return r.fulfill({json:{success:true,client}});
      if(b.query==='Mondial')return r.fulfill({json:{success:true,clients:[client,{code:'LRF-00002',store:'Mondial Bains',city:'Lunel',randalAllowed:false,email:'must-not-render@example.invalid'}]}});
      return r.fulfill({status:404,json:{error:'Aucun dossier client trouvé.'}});
     }
     const id=role==='adviser'?b.adviserClientCode:code,docs=stores[id];
     if(!docs)return r.fulfill({status:403,json:{error:'Compte non autorisé'}});
     if(['list','save'].includes(b.action))assert.equal(b.detailsVersion,1);
     if(b.action==='list')return r.fulfill({json:{projects:[...docs.values()],deletedIds:[]}});
     if(b.action==='save'){writes.push({role,code:id,id:b.record.id});const before=docs.get(b.record.id);const record={...b.record,variant,number:before?.number||'LRF-RECETTE-NEW',status:'draft',revision:(before?.revision||0)+1,createdAt:before?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};docs.set(record.id,record);return r.fulfill({json:{success:true,record}});}
     if(/order|email|administrator/.test(b.action))externalOrders++;
     return r.fulfill({status:403,json:{error:'Action non disponible dans cette recette'}});
    }
    const filename=url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname),file=path.join(dist,filename);
    if(!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''});
    const ct={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpeg':'image/jpeg','.jpg':'image/jpeg'}[path.extname(file)];
    return r.fulfill({path:file,...(ct?{contentType:ct}:{})});
   });
   await ctx.addInitScript(({host,variant,role})=>{if(location.hostname===host&&role==='adviser'){window.addEventListener('focus',e=>{if(e.target===window)e.stopImmediatePropagation();},true);sessionStorage.setItem(variant+':adviser-target',JSON.stringify({code:'LRF-00003',expires:Date.now()+3600000}));}},{host,variant,role});
   const p=await ctx.newPage();p.setDefaultTimeout(13000);
   const errors=[];p.on('pageerror',err=>errors.push(err.message));
   await p.goto('https://leroyfactory.fr/fixture-randal',{waitUntil:'domcontentloaded'});
   const frame=await p.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith('https://'+host),timeout:12000}).catch(()=>p.frames().find(f=>f.url().startsWith('https://'+host)));
   await frame.waitForFunction(()=>window.LRF_VERIFIED_IDENTITY?.known&&!window.LRF_VERIFIED_IDENTITY?.pending,null,{timeout:15000}).catch(async e=>{console.log('diag',p.url(),errors,(await p.locator('body').innerText()).slice(0,1600));throw e;});
   // Only needed on minimal Chromium hosts with no usable system font.
   if(process.env.QA_FONT_TTF){
    const font=fs.readFileSync(process.env.QA_FONT_TTF).toString('base64');
    await frame.addStyleTag({content:"@font-face{font-family:QA;src:url(data:font/ttf;base64,"+font+") format('truetype')}html body *{font-family:QA!important}"});
    await frame.evaluate(()=>document.fonts.load('14px QA').catch(()=>[]));
   }
   return {p:frame,ctx,errors};
  }
  for(const mobile of [false,true]){
   stores['LRF-00003'].clear();
   const fresh=await context('adviser',mobile), workspace=fresh.p.locator('#lrf-project-workspace');
   await workspace.locator('h2').filter({hasText:'Projets du client'}).waitFor({state:'attached'});
   await workspace.getByText('Aucun projet synchronisé sur ce compte.',{exact:true}).waitFor({state:'attached'});
   const create=workspace.getByRole('button',{name:'Nouveau projet',exact:true});
   const box=await create.boundingBox();
   assert.ok(box?.height>=44);
   assert.equal(stores['LRF-00003'].size,0);
   await workspace.getByRole('button',{name:'Fermer',exact:true}).click();
   await fresh.p.locator('#lrf-adviser-rail').getByRole('button',{name:'Projets',exact:true}).click();
   await create.click();
   await workspace.waitFor({state:'hidden'});
   assert.match(await fresh.p.locator('#lrf-adviser-rail').textContent(),/LRF-00003/);
   if(variant==='randal-general')await fresh.p.locator('#general-collections [data-collection]:visible').first().click();
   await fresh.p.locator('#next').waitFor();
   assert.equal(stores['LRF-00003'].size,0);
   await fresh.p.locator('#next').click();
   await fresh.p.getByRole('button',{name:'Projets',exact:true}).click();
   await workspace.locator('h2').filter({hasText:'Projets du client'}).waitFor({state:'attached'});
   await workspace.getByRole('button',{name:'Reprendre',exact:true}).evaluate(button=>button.click());
   await fresh.p.locator('#save-composition').click({timeout:35000});
   const saveForm=workspace.locator('form');
   assert.equal(await saveForm.locator('[name=title]').count(),0);
   assert.equal(await saveForm.locator('details[open]').count(),0);
   assert.equal(await saveForm.locator('summary').textContent(),'Plus d’options');
   await saveForm.evaluate(form=>{
    form.elements.followedBy.value='Alix';
    form.elements.site.value='Nouveau pour le client vide';
    form.querySelector('summary').click();
    form.elements.final_firstName.value='Camille';
    form.elements.final_lastName.value='Recette';
    form.elements.final_city.value='Vendargues';
    form.elements.final_email.value='camille@example.invalid';
    form.requestSubmit();
   });
   await fresh.p.waitForFunction(()=>document.body.textContent.includes('Projet enregistré sur votre compte LRF.'),null,{timeout:13000});
   assert.equal(stores['LRF-00003'].size,1);
   const id=[...stores['LRF-00003'].keys()][0];
   const saved=stores['LRF-00003'].get(id);
   assert.equal(saved.title,'Nouveau pour le client vide');
   assert.equal(saved.customer.site,'Nouveau pour le client vide');
   assert.equal(saved.projectDetails.followedBy,'Alix');
   assert.equal(saved.projectDetails.finalCustomer.email,'camille@example.invalid');
   assert.equal(saved.projectDetails.finalCustomer.firstName,'Camille');
   assert.equal(saved.customer.email,'');
   const rawStorage=await fresh.p.evaluate(()=>Object.keys(window.localStorage).filter(key=>key.includes('-projects')).map(key=>window.localStorage.getItem(key)).join('\n'));
   assert.equal(rawStorage.includes('camille@example.invalid'),false);
   assert.equal(rawStorage.includes('projectDetails'),false);
   const rail=fresh.p.locator('#lrf-adviser-rail');
   await rail.getByRole('button',{name:'Projets',exact:true}).evaluate(button=>button.click());
   await workspace.locator('h2').filter({hasText:'Projets du client'}).waitFor({state:'attached'});
   const card=workspace.locator('.lrf-project-row').filter({hasText:'Nouveau pour le client vide'});
   await card.waitFor({state:'attached'});
   assert.match(await card.textContent(),/Suivi par : Alix.*Client final : Camille Recette/s);
   assert.equal((await card.textContent()).includes('camille@example.invalid'),false);
   await card.getByRole('button',{name:'Reprendre',exact:true}).evaluate(button=>button.click());
   await fresh.p.locator('#save-composition').evaluate(button=>button.click());
   const replay=workspace.locator('form');
   assert.equal(await replay.locator('[name=followedBy]').inputValue(),'Alix');
   assert.equal(await replay.locator('[name=final_email]').inputValue(),'camille@example.invalid');
   if(mobile){
    await fresh.p.evaluate(()=>{
     const state={known:true,pending:false,client:null,isAdmin:false,error:'Session de recette expirée'};
     window.LRF_VERIFIED_IDENTITY=state;
     window.dispatchEvent(new CustomEvent('lrf-identity',{detail:state}));
    });
   }else{
    await workspace.getByRole('button',{name:'Annuler',exact:true}).evaluate(button=>button.click());
    await rail.getByRole('button',{name:'Quitter le dossier client',exact:true}).evaluate(button=>button.click());
   }
   await fresh.p.waitForFunction(()=>document.querySelector('#lrf-adviser-rail')?.hidden===true);
   assert.equal(await workspace.locator('input[name^=final_]').count(),0);
   assert.equal((await workspace.textContent()).includes('Camille Recette'),false);
   assert.ok(writes.some(row=>row.code==='LRF-00003'&&row.role==='adviser'&&row.id===id));
   assert.ok(writes.filter(row=>row.id===id).every(row=>row.code==='LRF-00003'));
   assert.equal([...stores['LRF-00001'].values(),...stores['LRF-00002'].values()].some(row=>row.id===id),false);
   await fresh.ctx.close();
  }
  passed.push(variant);
  console.log(variant+': empty adviser dossier → fresh project → saved to selected client, desktop and Android');
 }
 assert.equal(externalOrders,0);console.log(JSON.stringify({passed,externalOrders}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
