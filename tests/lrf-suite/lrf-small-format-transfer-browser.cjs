const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');

const root=path.resolve(__dirname,'../..');
const dist=path.join(root,'studio-one/dist');
const site='https://leroyfactory.fr';
const studio='https://studio-one-beta-test-v2.vercel.app';
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'};

const host=`<!doctype html><meta charset="utf-8"><iframe style="width:100%;height:940px;border:0" id="box" src="${studio}/elios-box.html"></iframe><script>
const box=document.querySelector('#box').contentWindow;
addEventListener('message',event=>{
 if(event.origin!=='${studio}'||event.source!==box)return;
 if(event.data?.type==='lrf-elios-box-session-needed'||event.data?.type==='lrf-configurator-session-needed')box.postMessage({type:'lrf-configurator-session',sessionToken:'small-formats-fixture'},'${studio}');
 if(event.data?.type==='lrf-elios-box-ready')box.postMessage({type:'lrf-elios-box-load',bridgeId:'small-formats-qa',fresh:true},'${studio}');
});</script>`;

function read(dir,relative){
 const file=path.resolve(dir,'.'+relative);
 if(!file.startsWith(dir+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return null;
 return {body:fs.readFileSync(file),contentType:mime[path.extname(file)]||'application/octet-stream'};
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:960},acceptDownloads:true});
  await context.addInitScript(()=>{
   window.__LRF_STANDALONE_PREVIEW__=true;
   localStorage.setItem('studio-one-render-quality','fluid');
  });
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url()),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};
   if(url.origin===site&&url.pathname==='/qa-box-transfers')return route.fulfill({body:host,contentType:'text/html',headers});
   if(url.pathname==='/eliosSamples'){
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    return route.fulfill({json:{success:true,customer:{societe:'Fixture'},quote:{subtotalHT:123.45,incomplete:false}},headers});
   }
   if(url.pathname.startsWith('/api/'))return route.fulfill({status:401,json:{success:false},headers});
   const dir=url.origin===studio?dist:url.origin===site?root:null;
   const asset=dir&&read(dir,decodeURIComponent(url.pathname));
   return asset?route.fulfill({...asset,headers}):route.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(45000);
  await page.goto(site+'/qa-box-transfers');
  const box=page.frameLocator('#box'),guide=box.locator('#elios-box-setup');
  await guide.getByRole('heading',{name:'Les dimensions de votre box'}).waitFor({timeout:90000});
  await guide.getByRole('button',{name:'1 mur',exact:true}).click();
  await guide.getByRole('radio',{name:'Sans sol'}).check();
  await guide.locator('[data-next]').click();
  for(const [field,value] of [['collection','Azuli Mood'],['color','chalk'],['format','10x10']]){
   await guide.locator('[data-'+field+'] + [data-visual-choice] [data-visual-choice-trigger]').click();
   await box.locator('[data-visual-choice-popup]:visible [data-visual-choice-value='+JSON.stringify(value)+']').click();
  }
  await guide.locator('[data-small-format-preset=graphic]').click();
  await guide.locator('[data-next]').click();
  await guide.getByRole('button',{name:'Accéder aux finitions →'}).click();
  const configured=await box.locator('body').evaluate(()=>({project:studioOnePrototype.exportProject(),report:studioOnePrototype.quantityReport()}));
  const palette=configured.project.layouts.walls[0].smallFormat.palette;
  assert.equal(new Set(palette).size,4);
  assert.deepEqual(configured.report.groups.filter(line=>line.collection==='Azuli Mood').map(line=>line.catalogueKey).sort(),[...palette].sort());

  const fromBox=async(label,chooseSource)=>{
   await box.locator('#project-menu summary').click();
   const download=page.waitForEvent('download');
   await box.getByRole('button',{name:label,exact:true}).click();
   if(chooseSource)await box.locator('dialog.lrf-box-pose-transfer').getByRole('button',{name:'Mur 1',exact:true}).click();
   const item=await download;
   const file=await item.path();
   return {name:item.suggestedFilename(),mimeType:'application/json',buffer:fs.readFileSync(file)};
  };
  const boxFile=await fromBox('Exporter le box',false);
  const poseFile=await fromBox('Exporter une pose',true);
  assert(boxFile.name.endsWith('.lrf3d.json'));assert(poseFile.name.endsWith('.lrfpose.json'));

  const workshop=await context.newPage();workshop.setDefaultTimeout(45000);
  await workshop.goto(studio+'/atelier.html?standalone=1');
  await workshop.waitForFunction(()=>window.studioOnePrototype?.exportProject);
  await workshop.waitForFunction(()=>!document.querySelector('.randal-workshop-check'));
  const project=()=>workshop.evaluate(()=>studioOnePrototype.exportProject());
  const prior=await project();
  await workshop.locator('#import-project').setInputFiles(boxFile);
  await workshop.getByRole('button',{name:'Importer ce projet',exact:true}).click();
  await workshop.waitForFunction(()=>studioOnePrototype.exportProject().room.expoComplete===true);
  const imported=await project();
  assert.deepEqual(imported.room.points,configured.project.room.points);
  assert.deepEqual(imported.room.expoWalls,configured.project.room.expoWalls);
  assert.deepEqual(imported.layouts.walls[0].smallFormat.palette,palette);

  await workshop.evaluate(value=>{if(!studioOnePrototype.restoreProject(value))throw Error('Échec de la reprise du projet cible.');},prior);
  await workshop.locator('#import-box-pose').setInputFiles(poseFile);
  const destination=workshop.locator('dialog.lrf-box-pose-transfer[open]');
  assert.equal(await destination.locator('[data-pose-destination=floor]').count(),0,'Azuli Mood stays on eligible surfaces');
  await destination.locator('[data-pose-destination=wall][data-pose-wall="0"]').click();
  const changed=await project();
  assert.deepEqual(changed.room,prior.room);
  assert.deepEqual(changed.items,prior.items);
  assert.deepEqual(changed.layouts.walls[0].smallFormat.palette,palette);
  assert.deepEqual(changed.layouts.walls[1],prior.layouts.walls[1]);
  console.log('Box Expo → Studio One: guide, 4 SKU, 2 fichiers, 2 imports et application au mur validés.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
