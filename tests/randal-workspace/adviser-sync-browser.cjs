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
   const p=await ctx.newPage();p.setDefaultTimeout(13000);
   const errors=[];p.on('pageerror',err=>errors.push(err.message));
   await p.goto('https://leroyfactory.fr/fixture-randal',{waitUntil:'domcontentloaded'});
   const frame=await p.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith('https://'+host),timeout:12000}).catch(()=>p.frames().find(f=>f.url().startsWith('https://'+host)));
   await frame.waitForFunction(()=>window.LRF_VERIFIED_IDENTITY?.known&&!window.LRF_VERIFIED_IDENTITY?.pending,null,{timeout:15000}).catch(async e=>{console.log('diag',p.url(),errors,(await p.locator('body').innerText()).slice(0,1600));throw e;});
   return {p:frame,ctx,errors};
  }
  const pc=await context('LRF-00001');const phone=await context('LRF-00001',true);const other=await context('LRF-00002',true);const adviser=await context('adviser');const adviserMobile=await context('adviser',true);
  for(const entry of [pc,phone,other]){
   assert.equal(await entry.p.locator('#landing #lrf-adviser-start').isVisible(),false);
   await entry.p.locator('#saved-projects').click();
  }
  await pc.p.getByText('Meuble de recette A',{exact:true}).waitFor();await phone.p.getByText('Meuble de recette A',{exact:true}).waitFor();
  assert.equal(await other.p.getByText('Meuble de recette A',{exact:true}).count(),0);
  for(const [entry,query] of [[adviser,'Mondial'],[adviserMobile,'LRF-00001']]){
   const launch=entry.p.locator('#landing #lrf-adviser-start'), dialog=entry.p.locator('#lrf-project-workspace');
   await launch.waitFor();
   await entry.p.locator('#saved-projects').click();
   await dialog.getByRole('heading',{name:'Mes projets'}).waitFor();
   assert.equal(await dialog.getByRole('button',{name:'Intervenir pour un client',exact:true}).count(),0);
   await dialog.getByRole('button',{name:'Fermer',exact:true}).click();
   await launch.click();
   await dialog.getByRole('textbox',{name:'Nom du négoce ou code LRF'}).fill(query);
   // A parent credential/quote refresh can publish an equivalent new state while the dialog is open.
   await entry.p.evaluate(()=>{const state={...window.LRF_VERIFIED_IDENTITY};window.LRF_VERIFIED_IDENTITY=state;window.dispatchEvent(new CustomEvent('lrf-identity',{detail:state}));});
   await dialog.getByRole('button',{name:'Rechercher',exact:true}).click();
   const candidate=dialog.getByRole('button',{name:/Mondial Carrelage.*Vendargues.*LRF-00001/});
   await candidate.waitFor();
   if(query==='Mondial'){
    assert.equal(await dialog.getByRole('button',{name:/Mondial Bains/}).count(),0);
    await dialog.getByText('Sans accès RANDAL',{exact:true}).waitFor();
    assert.equal(await dialog.getByText(/must-not-render/).count(),0);
   }
   assert.equal(await entry.p.locator('#lrf-adviser-rail').isVisible(),false);
   await candidate.click();
   await dialog.getByText('Meuble de recette A',{exact:true}).waitFor();
   await dialog.getByRole('heading',{name:'Projets du client',exact:true}).waitFor();
   const searchProject=dialog.getByRole('searchbox',{name:'Rechercher un projet'}), sort=dialog.getByRole('combobox',{name:'Trier par date'});
   assert.equal(await dialog.locator('.lrf-project-row').count(),2);
   assert.equal(await dialog.getByRole('button',{name:'Nouveau projet',exact:true}).isVisible(),true);
   assert.equal(await searchProject.isVisible(),false);
   assert.match(await dialog.locator('.lrf-project-row').first().innerText(),/Meuble de recette A.*Reprendre/s);
   assert.match(await dialog.locator('.lrf-project-row').last().innerText(),/Projet validé antérieur.*Consulter/s);
   await dialog.getByRole('button',{name:'Validés',exact:true}).click();
   assert.match(await dialog.locator('.lrf-project-row').innerText(),/Projet validé antérieur/);
   await dialog.getByRole('button',{name:'En cours',exact:true}).click();
   assert.match(await dialog.locator('.lrf-project-row').innerText(),/Meuble de recette A/);
   await dialog.getByRole('button',{name:'Tous',exact:true}).click();
   await dialog.getByText('Rechercher ou trier',{exact:true}).click();
   await sort.selectOption('asc');
   await searchProject.fill('erables');assert.match(await dialog.locator('.lrf-project-row').innerText(),/Chantier : Résidence Érables/);
   await searchProject.fill('LRFRECETTE01');assert.match(await dialog.locator('.lrf-project-row').innerText(),/Meuble de recette A/);
   await searchProject.fill('Dossier confidentiel');await dialog.getByText('Aucun projet ne correspond à la recherche.',{exact:true}).waitFor();
   await searchProject.fill('');
   await entry.p.locator('#lrf-adviser-rail').getByRole('button',{name:'Quitter le dossier client',exact:true}).waitFor();
  }
  await adviserMobile.p.locator('#lrf-project-workspace').getByRole('button',{name:'Fermer',exact:true}).click();
  await adviserMobile.p.locator('#lrf-adviser-rail').getByRole('button',{name:'Projets',exact:true}).click();
  await adviserMobile.p.locator('#lrf-project-workspace').getByText('Meuble de recette A',{exact:true}).waitFor();
  await adviserMobile.p.locator('#lrf-project-workspace').getByRole('button',{name:'Quitter le dossier client',exact:true}).click();
  await adviserMobile.p.locator('#landing #lrf-adviser-start').waitFor();
  await adviserMobile.ctx.close();await other.ctx.close();
  for(const mobile of [false,true]){
   stores['LRF-00003'].clear();
   const fresh=await context('adviser',mobile), workspace=fresh.p.locator('#lrf-project-workspace');
   const launch=fresh.p.locator('#landing #lrf-adviser-start');
   await launch.click();
   await workspace.getByRole('textbox',{name:'Nom du négoce ou code LRF'}).fill('LRF-00003');
   await workspace.getByRole('button',{name:'Rechercher',exact:true}).click();
   await workspace.getByRole('button',{name:/Dossier vide de recette.*LRF-00003/}).click();
   await workspace.getByText('Aucun projet synchronisé sur ce compte.',{exact:true}).waitFor();
   const create=workspace.getByRole('button',{name:'Nouveau projet',exact:true});
   const box=await create.boundingBox();
   assert.ok(box?.height>=44);
   assert.equal(stores['LRF-00003'].size,0);
   await workspace.getByRole('button',{name:'Fermer',exact:true}).click();
   await fresh.p.locator('#lrf-adviser-rail').getByRole('button',{name:'Projets',exact:true}).click();
   await create.click();
   assert.equal(await workspace.isVisible(),false);
   assert.match(await fresh.p.locator('#lrf-adviser-rail').innerText(),/LRF-00003/);
   if(variant==='randal-general')await fresh.p.locator('#collections [data-collection]:visible').first().click();
   await fresh.p.locator('#next').waitFor();
   assert.equal(stores['LRF-00003'].size,0);
   await fresh.p.locator('#next').click();
   await fresh.p.getByRole('button',{name:'Projets',exact:true}).click();
   await workspace.getByRole('heading',{name:'Projets du client',exact:true}).waitFor();
   await workspace.getByRole('button',{name:'Reprendre',exact:true}).click();
   await fresh.p.locator('#save-composition').click({timeout:35000});
   await workspace.getByRole('textbox',{name:'Nom du projet',exact:true}).fill('Nouveau pour le client vide');
   await workspace.getByRole('textbox',{name:'Nom du client / chantier',exact:true}).fill('Chantier de recette');
   await workspace.getByRole('button',{name:'Enregistrer',exact:true}).click();
   await fresh.p.waitForFunction(()=>document.body.textContent.includes('Projet enregistré sur votre compte LRF.'),null,{timeout:13000});
   assert.equal(stores['LRF-00003'].size,1);
   const id=[...stores['LRF-00003'].keys()][0];
   assert.equal(stores['LRF-00003'].get(id).title,'Nouveau pour le client vide');
   assert.ok(writes.some(row=>row.code==='LRF-00003'&&row.role==='adviser'&&row.id===id));
   assert.ok(writes.filter(row=>row.id===id).every(row=>row.code==='LRF-00003'));
   assert.equal([...stores['LRF-00001'].values(),...stores['LRF-00002'].values()].some(row=>row.id===id),false);
   await fresh.ctx.close();
  }
  assert.equal(await adviser.p.getByRole('button',{name:'Transférer par e-mail',exact:true}).count(),0);
  assert.equal(await adviser.p.getByRole('button',{name:'Supprimer',exact:true}).count(),0);
  await adviser.p.locator('.lrf-project-row').filter({hasText:'Meuble de recette A'}).getByRole('button',{name:'Reprendre',exact:true}).click();
  await adviser.p.locator('#save-composition').click({timeout:35000});
  await adviser.p.locator('#lrf-project-workspace').getByRole('textbox',{name:'Nom du projet',exact:true}).fill('Meuble modifié en recette');
  await adviser.p.locator('#lrf-project-workspace').getByRole('button',{name:'Enregistrer',exact:true}).click();
  await adviser.p.waitForFunction(()=>document.body.textContent.includes('Projet enregistré sur votre compte LRF.'),null,{timeout:13000});
  assert.equal(stores['LRF-00001'].get('project-fixture001').title,'Meuble modifié en recette');
  await phone.p.getByRole('button',{name:'Actualiser les projets du compte',exact:true}).click();
  await phone.p.getByText('Meuble modifié en recette',{exact:true}).waitFor();
  await adviser.p.locator('#lrf-adviser-rail').getByRole('button',{name:'Quitter le dossier client',exact:true}).click();
  assert.equal(await adviser.p.getByText('Meuble modifié en recette',{exact:true}).isVisible(),false);
  for(const e of [pc,phone,adviser])await e.ctx.close();
  passed.push(variant);
  console.log(variant+' accessible on desktop + Android, second client isolated, saved adviser edit visible on phone');
 }
 assert.equal(externalOrders,0);console.log(JSON.stringify({passed,externalOrders}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
