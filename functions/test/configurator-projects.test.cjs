'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {PDFDocument,PDFName,decodePDFRawStream}=require('pdf-lib');
const core=require('../configurator-projects-core');
const document=require('../configurator-projects-document.cjs');
const adviser=require('../randal-adviser.cjs');
function harness(){
 const documents=new Map(),messages=[];let failSend=false,pending=Promise.resolve();
 const snapshot=k=>({id:k.split('/').pop(),exists:documents.has(k),data:()=>documents.get(k)&&structuredClone(documents.get(k))});
 const ref=k=>({key:k,get:async()=>snapshot(k),create:async v=>{if(documents.has(k))throw Object.assign(Error('Already exists'),{code:6}); documents.set(k,structuredClone(v));},set:async v=>documents.set(k,structuredClone(v)),delete:async()=>documents.delete(k),update:async v=>{const next={...documents.get(k)};for(const [key,value]of Object.entries(v))if(value==='DELETE_FIELD')delete next[key];else next[key]=value;documents.set(k,next);}});
 const queries=[];
 const query=(name,conditions=[],fields=null,max=9999,sortById=false,after='')=>({
  where:(field,op,value)=>query(name,[...conditions,[field,value]],fields,max,sortById,after),
  select:(...keys)=>query(name,conditions,keys,max,sortById,after),
  limit:n=>query(name,conditions,fields,n,sortById,after),
  orderBy:field=>{assert.equal(field,'__name__');return query(name,conditions,fields,max,true,after);},
  startAfter:key=>{assert.ok(sortById);return query(name,conditions,fields,max,sortById,key);},
  get:async()=>{
   queries.push({name,conditions,fields,max,sortById,after});
   let rows=[...documents].filter(([k,v])=>k.startsWith(name+'/')&&conditions.every(([key,value])=>v[key]===value));
   if(sortById)rows=rows.sort(([a],[b])=>a<b?-1:a>b?1:0).filter(([k])=>!after||k.split('/').pop()>after);
   return {docs:rows.slice(0,max).map(([k])=>{const doc=snapshot(k);return fields?{...doc,data:()=>Object.fromEntries(Object.entries(doc.data()).filter(([key])=>fields.includes(key)))}:doc;})};
  }
 });
 const db={
  collection:name=>({doc:id=>ref(name+'/'+id),...query(name)}),
  runTransaction:callback=>{
   const run=pending.then(async()=>{const writes=[];
    const result=await callback({get:r=>r.get(),set:(r,v)=>writes.push(()=>documents.set(r.key,structuredClone(v))),
      create:(r,v)=>{if(documents.has(r.key))throw Error('Already exists');writes.push(()=>documents.set(r.key,structuredClone(v)));},
      delete:r=>writes.push(()=>documents.delete(r.key))});
    for(const commit of writes)commit();return result;
   });
   pending=run.catch(()=>{});return run;
  }
 };
 const firestore=()=>db;firestore.FieldValue={delete:()=> 'DELETE_FIELD'};firestore.Timestamp={fromMillis:ms=>ms};firestore.FieldPath={documentId:()=>'__name__'};
 const app={exports:{}};
 const fakeAgent=token=>{
  const [name,mode]=token.split('.');
  if(!['jerome','coryne','external'].includes(name)||mode==='expired')return null;
  const uid='uid-'+name,email=name+'@leroyfactory.fr';
  return {uid,email,token:{uid,email,lrfAgentUid:mode==='mismatch'?'other-uid':uid,email_verified:mode!=='unverified'}};
 };
 const reqModule=name=>name==='firebase-functions/v2/https'?{onRequest:(options,handler)=>handler}:name==='firebase-admin'?{firestore}:name==='nodemailer'?{createTransport:()=>({sendMail:async message=>{if(failSend)throw Object.assign(Error('SMTP refused'),{code:failSend===true?'EAUTH':failSend});messages.push(message);return {accepted:['receiver'],messageId:'test-message-'+messages.length};}})}:name==='./pro-session'?{clientFromSessionToken:async token=>token==='valid-a'||token==='valid-b'?{client:{id:token,societe:'Magasin '+token,codeClient:token==='valid-a'?'LRF-00003':'LRF-00004',partenaires:['Randal'],email:'client@example.com'}}:null}:name==='./auth'?{getAgentFromRequest:async req=>fakeAgent(String(req.headers.authorization).split(' ')[1])}:name==='./configurator-projects-core'?core:name==='./randal-adviser.cjs'?adviser:name==='./configurator-projects-document.cjs'?document:name==='./client-order-history-core.cjs'?require('../client-order-history-core.cjs'):require(name);
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../configurator-projects.js'),'utf8'),{require:reqModule,exports:app.exports,process:{env:{SMTP_PASSWORD_JEROME:'TEST_ONLY'}},console,Buffer,Date,Set},{filename:'configurator-projects.js'});
 const call=async(body,token='valid-a')=>{let status=200,response;const res={set(){return this;},status(n){status=n;return this;},json(data){response=data;return this;},send(data){response=data;return this;}};await app.exports.randalProjects({method:'POST',headers:{authorization:'Bearer '+token},body:{variant:'studio-one',...body}},res);return {status,...JSON.parse(JSON.stringify(response))};};
 return {call,documents,messages,queries,setFail:v=>failSend=v};
}
const record=()=>({id:'project-aaaaaaaa-bbbb-cccc',kind:'bathroom',title:'Salle de bains',revision:0,customer:{name:'Mme Exemple',email:'test@example.com'},data:{version:2,room:{points:[[0,0],[300,0],[300,250],[0,250]],height:260},items:[]}});
test('server validates bounded portable projects and forbids embedded credentials',()=>{assert.throws(()=>core.checkedInput({...record(),data:{...record().data,sessionToken:'secret'}}));assert.throws(()=>core.checkedInput({...record(),id:'../unsafe'}));assert.throws(()=>core.checkedInput({...record(),customer:{email:'bad\nBcc:test@example.com'}}));assert.throws(()=>core.assertEditable({status:'validated'}),/dupliquez/);assert.throws(()=>core.assertRevision({revision:3},2),/autre poste/);assert.notEqual(core.keyFor('a','studio-one','id'),core.keyFor('b','studio-one','id'));});
test('optional order comments preserve line breaks, normalize controls and stay within 1000 characters',()=>{
 assert.equal(core.checkedOrderComment(undefined),'');
 assert.equal(core.checkedOrderComment('  \r\n  '),'');
 assert.equal(core.checkedOrderComment('  Prévenir avant la livraison.\r\nPlan A\u0000.  '),'Prévenir avant la livraison.\nPlan A.');
 assert.equal(core.checkedOrderComment('A'.repeat(1200)).length,1000);
 assert.throws(()=>core.checkedOrderComment({note:'invalid'}),{status:422});
});
test('owner isolation, authoritative number, save revisions and irreversible draft deletion',async()=>{const h=harness();const s=await h.call({action:'save',record:record()});assert.equal(s.status,200);assert.match(s.record.number,/^LRF-\d{4}-\d{6}$/);assert.equal(s.record.status,'draft');assert.equal(s.record.revision,1);assert.equal(s.record.account.code,'LRF-00003');assert.equal(s.record.owner,undefined);
 const conflict=await h.call({action:'save',record:record()});assert.equal(conflict.status,409);
 const other=await h.call({action:'delete',id:s.record.id,revision:1},'valid-b');assert.equal(other.status,200);assert.equal((await h.call({action:'list'})).projects.length,1);
 const denied=await h.call({action:'list'},'fake');assert.equal(denied.status,401);
 const list=await h.call({action:'list'});assert.equal(list.projects.length,1);const removed=await h.call({action:'delete',id:s.record.id,revision:1});assert.equal(removed.status,200);assert.equal((await h.call({action:'list'})).projects.length,0);assert.equal((await h.call({action:'save',record:record()})).status,410);assert.deepEqual((await h.call({action:'list'})).deletedIds,[s.record.id]);
});
test('administrator/transfer sends carry store and LRF header plus portable project, without validation',async()=>{const h=harness(),s=await h.call({action:'save',record:record()});assert.equal((await h.call({action:'administrator',id:s.record.id})).delivered,true);assert.equal(h.messages[0].to,'jerome@leroyfactory.fr');assert.match(h.messages[0].subject,/Magasin valid-a · LRF-00003/);assert.match(h.messages[0].attachments[0].filename,/\.lrf3d.json$/);const attachment=JSON.parse(h.messages[0].attachments[0].content);assert.equal(attachment.record.status,'draft');assert.equal(attachment.record.owner,undefined);assert.equal((await h.call({action:'list'})).projects[0].status,'draft');assert.equal((await h.call({action:'email',id:s.record.id,recipient:'bad\nBcc:evil@example.com'})).status,400);});
test('accepted order becomes immutable, repeated order is idempotent, duplication gets a new number',async()=>{const h=harness(),s=await h.call({action:'save',record:record()});const order=await h.call({action:'order',id:s.record.id,revision:s.record.revision});assert.equal(order.record.status,'validated');assert.equal(h.messages.length,1);assert.equal((await h.call({action:'order',id:s.record.id,revision:1})).status,200);assert.equal(h.messages.length,1);assert.equal((await h.call({action:'delete',id:s.record.id,revision:2})).status,409);assert.equal((await h.call({action:'save',record:{...s.record,revision:2}})).status,409);const duplicate=await h.call({action:'save',record:{...record(),id:'project-duplicate-123456'}});assert.equal(duplicate.record.status,'draft');assert.notEqual(duplicate.record.number,s.record.number);});
test('SMTP rejection cannot mark the project validated',async()=>{const h=harness(),s=await h.call({action:'save',record:record()});h.setFail(true);assert.equal((await h.call({action:'order',id:s.record.id,revision:1})).status,503);assert.equal((await h.call({action:'list'})).projects[0].status,'draft');assert.equal(h.messages.length,0);});
test('bounded project images survive cloud synchronization, older clients and transfer files',async()=>{const h=harness(),thumbnail='data:image/webp;base64,UklGRg==';const saved=await h.call({action:'save',record:{...record(),thumbnail}});assert.equal(saved.record.thumbnail,thumbnail);assert.equal((await h.call({action:'list'})).projects[0].thumbnail,thumbnail);const updated=await h.call({action:'save',record:{...record(),revision:1}});assert.equal(updated.record.thumbnail,thumbnail);await h.call({action:'email',id:saved.record.id,recipient:'test@example.com'});assert.equal(JSON.parse(h.messages[0].attachments[0].content).record.thumbnail,thumbnail);assert.equal((await h.call({action:'save',record:{...record(),id:'project-unsafe-image-123',thumbnail:'data:image/svg+xml;base64,PHN2Zz4='}})).status,400);});


test('local-only projects are sent and ordered without project storage in Firestore',async()=>{
 const h=harness(),local={...record(),number:'LOCAL-20261022-AB12CD34'};
 const sent=await h.call({action:'local-administrator',record:local});
 assert.equal(sent.status,200);assert.equal(sent.delivered,true);
 assert.equal(h.messages[0].to,'jerome@leroyfactory.fr');
 assert.match(h.messages[0].subject,/LOCAL-20261022-AB12CD34/);
 assert.equal(JSON.parse(h.messages[0].attachments[0].content).record.number,local.number);
 assert.equal((await h.call({action:'list'})).projects.length,0);
 const forwarded=await h.call({action:'local-email',record:local,recipient:'recipient@example.com'});
 assert.equal(forwarded.delivered,true);assert.equal(h.messages[1].to,'recipient@example.com');
 const order=await h.call({action:'local-order',record:local});
 assert.equal(order.delivered,true);assert.match(h.messages[2].subject,/COMMANDE/);
 assert.match(h.messages[2].text,/^Bonjour,\n\nMerci de prendre en compte cette commande\.\n\n/);
 assert.doesNotMatch(h.messages[2].text,/Commentaire client/);
 assert.equal((await h.call({action:'list'})).projects.length,0);
 assert.equal([...h.documents.keys()].some(k=>k.startsWith('configurator_projects/')),false);
 assert.equal((await h.call({action:'local-email',record:local,recipient:'bad\nBcc:evil@example.com'})).status,400);
 assert.equal((await h.call({action:'local-order',record:{...local,customer:{}}})).status,400);
});

const snapshot='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/wAALCACQAPABAREA/8QAGgABAAMBAQEAAAAAAAAAAAAAAAMEBQYBAv/EACgQAQABAwEHBAMBAAAAAAAAAAABAgMEUxQVNJKisdEFEXKBEiExUf/aAAgBAQAAPwDpwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFe7m49q5NFy57VR/Y/GXzvHE1emfBvHE1emfBvHE1emfBvHE1emfBvHE1emfBvHE1emfBvHE1emfBvHE1emfD2jPxq64ppu+9VU+0R+MrIAAAAAAwfU+Pu/XaFQAATYvFWfnT3dGAAAAAAMH1Pj7v12hUAAE2LxVn5093RgAAAAADB9T4+79doVAABNi8VZ+dPd0YAAAAAAwfU+Pu/XaFQAATYvFWfnT3dGAAAAAAMT1CxerzblVFquqmfb9xTMx/IV9mv6Fzkk2a/oXOSTZr+hc5JNmv6Fzkk2a/oXOSTZr+hc5JNmv6Fzkk2a/oXOSUmNj36cm1M2bkRFcTMzTP8ArfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/9k=';
const summary=()=>({snapshot,rows:[
 {quantity:1,name:'Meuble sous-vasque Aruba rainuré',reference:'ARUBA-REF-TEST',details:'100 × 52 × 46 cm · Chêne'},
 {quantity:1,name:'Colonne Aruba',reference:'COL-REF-TEST',details:'35 × 160 × 33 cm · Chêne'},
]});
const generalRequest=(action,recordInput=record(),orderSummary=summary())=>({
 variant:'randal-general',action,record:{number:'LOCAL-20261126-TEST1234',...recordInput},orderSummary,
});
const pdfPageInstructions=(pdf,page)=>page.node.Contents().asArray()
 .map(ref=>Buffer.from(decodePDFRawStream(pdf.context.lookup(ref)).decode()).toString('ascii')).join('\n');
const pdfHasText=(instructions,value)=>instructions.includes(Buffer.from(value,'latin1').toString('hex').toUpperCase());

test('General order email includes readable references, a real PDF with the rendered image, and an importable project',async()=>{
 const h=harness(),orderComment='Prévenir avant livraison.\nAccès par le portail côté cour.';
 const request={...generalRequest('local-order-with-document'),orderComment},response=await h.call(request);
 assert.equal(response.status,200);
 assert.equal(response.documentAttached,true);
 assert.equal(h.messages.length,1);
 const [mail]=h.messages,[pdfFile,projectFile]=mail.attachments;
 assert.match(mail.subject,/COMMANDE/);
 assert.match(mail.text,/^Bonjour,\n\nMerci de prendre en compte cette commande\.\n\n/);
 assert.match(mail.text,/1 × Meuble sous-vasque Aruba rainuré — Réf. ARUBA-REF-TEST/);
 assert.match(mail.text,/1 × Colonne Aruba — Réf. COL-REF-TEST/);
 assert.ok(mail.text.includes('Commentaire client\n'+orderComment));
 assert.equal(pdfFile.contentType,'application/pdf');
 assert.match(pdfFile.filename,/LOCAL-20261126-TEST1234.*\.pdf$/);
 const pdf=await PDFDocument.load(pdfFile.content);
 assert.equal(pdf.getPageCount(),1);
 const [page]=pdf.getPages();
 const instructions=pdfPageInstructions(pdf,page);
 const {XObject}=page.node.normalizedEntries();
 const [imageRef]=XObject.values(),image=pdf.context.lookup(imageRef);
 assert.equal(image.dict.get(PDFName.of('Subtype')).toString(),'/Image');
 assert.equal(image.dict.get(PDFName.of('Width')).asNumber(),240);
 for(const {reference} of request.orderSummary.rows) {
  assert.ok(pdfHasText(instructions,'Réf. '+reference));
 }
 for(const line of ['Commentaire client',...orderComment.split('\n')])assert.ok(pdfHasText(instructions,line));
 assert.equal(JSON.parse(projectFile.content).record.id,request.record.id);
 assert.equal(JSON.parse(projectFile.content).record.owner,undefined);
 assert.doesNotMatch(projectFile.content,/Prévenir avant livraison/);
 assert.doesNotMatch(JSON.stringify([...h.documents]),/Prévenir avant livraison/);
});

test('Studio One sends one order with its own PDF and optional client comment',async()=>{
 const h=harness(),request={...generalRequest('local-order-with-document'),variant:'studio-one',orderComment:'Prévoir une livraison le matin.'};
 const result=await h.call(request);
 assert.equal(result.status,200);
 assert.equal(result.documentAttached,true);
 const [message]=h.messages,[pdfFile]=message.attachments;
 assert.match(message.text,/^Bonjour,\n\nMerci de prendre en compte cette commande\.\n\nCommande RANDAL — Studio One/);
 assert.match(message.text,/Commentaire client\nPrévoir une livraison le matin\./);
 assert.match(pdfFile.filename,/-Randal-Studio-One\.pdf$/);
 const pdf=await PDFDocument.load(pdfFile.content),instructions=pdfPageInstructions(pdf,pdf.getPage(0));
 assert.ok(pdfHasText(instructions,'LE ROY FACTORY / RANDAL / STUDIO ONE'));
 assert.ok(pdfHasText(instructions,'Prévoir une livraison le matin.'));
 assert.equal((await h.call({...request,orderComment:'Texte modifié'})).alreadyDelivered,'order');
 assert.equal((await h.call({...request,action:'local-administrator'})).alreadyDelivered,'order');
 assert.equal(h.messages.length,1);
});

test('Legacy order paths include the greeting and a comment only when provided',async()=>{
 const h=harness(),stored=await h.call({action:'save',record:record()});
 const synced=await h.call({action:'order',id:stored.record.id,revision:stored.record.revision,orderComment:'Confirmer le délai.'});
 assert.equal(synced.delivered,true);
 assert.match(h.messages[0].text,/^Bonjour,\n\nMerci de prendre en compte cette commande\./);
 assert.match(h.messages[0].text,/Commentaire client\nConfirmer le délai\./);
 const house={...record(),id:'project-house-notes-12345',kind:'house',data:{schema:2,layout:{},rooms:[],exterior:{}}};
 const result=await h.call({action:'local-order',record:house,orderComment:'Accès chantier à préciser.'});
 assert.equal(result.delivered,true);
 assert.equal(result.documentAttached,false);
 assert.match(h.messages[1].text,/Commentaire client\nAccès chantier à préciser\./);
 assert.equal(h.messages[1].attachments.length,1);
});

test('General local orders are idempotent and suppress copies to the same administrator',async()=>{
 const h=harness(),request=generalRequest('local-order-with-document');
 const results=await Promise.all([h.call(request),h.call(request)]);
 assert.ok(results.some(result=>result.delivered));
 assert.equal(h.messages.length,1);
 const retry=await h.call(request);
 assert.equal(retry.alreadyDelivered,'order');
 assert.equal(retry.documentAttached,true);
 for(const copy of [
  {...request,action:'local-administrator'},
  {...request,action:'local-email',recipient:'JEROME@leroyfactory.fr'},
 ]) {
  assert.equal((await h.call(copy)).alreadyDelivered,'order');
 }
 assert.equal(h.messages.length,1);
 assert.equal((await h.call({...request,action:'local-email',recipient:'other@example.com'})).delivered,true);
 assert.equal(h.messages[1].to,'other@example.com');
 const another=generalRequest('local-order-with-document',{...record(),id:'project-new-project-123456',number:'LOCAL-20261126-TEST2345'});
 assert.equal((await h.call(another)).delivered,true);
 assert.equal((await h.call(request,'valid-b')).delivered,true);
 assert.equal(h.messages.length,4);
 assert.equal((await h.call({variant:'randal-general',action:'list'})).projects.length,0);
 assert.ok([...h.documents].every(([key,value])=>!key.startsWith('configurator_projects/')&&!value.data&&!value.customer));
});

test('General administrator copies get the descriptive PDF and deduplicate the same draft',async()=>{
 const h=harness(),request=generalRequest('local-administrator');
 assert.equal((await h.call(request)).documentAttached,true);
 assert.match(h.messages[0].subject,/PROJET/);
 assert.doesNotMatch(h.messages[0].text,/^Bonjour,/);
 assert.equal((await h.call(request)).alreadyDelivered,'project');
 assert.equal(h.messages.length,1);
 const edited={...request,record:{...request.record,title:'Nouvelle version'}};
 assert.equal((await h.call(edited)).documentAttached,true);
 assert.equal(h.messages.length,2);
 assert.equal((await h.call({...edited,action:'local-order-with-document'})).delivered,true);
 assert.equal(h.messages.length,3);
});

test('General order allows repairing an invalid visual or rejected delivery but locks an ambiguous SMTP attempt',async()=>{
 const h=harness(),request=generalRequest('local-order-with-document');
 assert.equal((await h.call({...request,orderSummary:undefined})).status,422);
 assert.equal((await h.call({...request,variant:'inconnu'})).status,400);
 assert.equal((await h.call({...request,orderComment:{malformed:'invalid'}})).status,422);
 assert.equal((await h.call({...request,orderSummary:{...summary(),snapshot:'data:image/jpeg;base64,ZmFrZQ=='}})).status,422);
 assert.equal(h.documents.size,0);
 h.setFail(true);
 assert.equal((await h.call(request)).status,503);
 h.setFail(false);
 assert.equal((await h.call(request)).delivered,true);
 assert.equal(h.messages.length,1);
 const next=generalRequest('local-order-with-document',{...record(),id:'project-uncertain-123456'});
 h.setFail('ETIMEDOUT');
 assert.equal((await h.call(next)).status,503);
 h.setFail(false);
 assert.equal((await h.call(next)).status,409);
 assert.equal((await h.call({...next,action:'local-administrator'})).status,409);
 assert.equal(h.messages.length,1);
});

test('adviser lookup handles accents, case and partial names without exposing the CRM or archive',async()=>{
 const h=harness();
 const docs=[
  ['valid-a',{societe:'MONDIAL CARRÉLAGE',ville:'Nîmes',codeClient:'LRF-00003',partenaires:['Randal'],email:'PRIVATE@example.test',telephone:'PRIVATE'}],
  ['valid-b',{societe:'Mondial Carrelage Béziers',ville:'Béziers',codeClient:'LRF-00004',partenaires:['Other']}],
  ['archived',{societe:'MONDIAL CARRÉLAGE Archive',codeClient:'LRF-00005',partenaires:['Randal'],statut:'Archivé'}],
  ['disabled',{societe:'MONDIAL CARRÉLAGE Désactivé',codeClient:'LRF-00006',partenaires:['Randal'],proAccessDisabled:true}],
 ];
 for(const [id,value] of docs)h.documents.set('clients/'+id,{departement:'34',...value});
 for(const token of ['jerome.good','coryne.good'])assert.deepEqual(await h.call({action:'adviser-access'},token),{status:200,success:true,adviser:true});
 for(const token of ['jerome.expired','jerome.mismatch','coryne.unverified','external.good']) assert.equal((await h.call({action:'adviser-access'},token)).status,401);
 assert.equal((await h.call({action:'adviser-lookup',query:'Mondial Carrelage'})).status,403);
 assert.equal(h.queries.length,0);
 const lookup=(query,token='jerome.good')=>h.call({action:'adviser-lookup',query},token);
 const active={code:'LRF-00003',store:'MONDIAL CARRÉLAGE',city:'Nîmes',randalAllowed:true};
 const notEntitled={code:'LRF-00004',store:'Mondial Carrelage Béziers',city:'Béziers',randalAllowed:false};
 assert.deepEqual(await lookup('   mondial   carrelage  '),{status:200,success:true,clients:[active,notEntitled]});
 assert.deepEqual(await lookup('carrel   bez'),{status:200,success:true,client:notEntitled});
 assert.deepEqual(await lookup('lrf-00003'),{status:200,success:true,client:active});
 assert.deepEqual(await lookup('lrf-00004'),{status:200,success:true,client:notEntitled});
 assert.equal((await lookup('lrf-00005')).status,404);
 assert.equal((await lookup('lrf-00006')).status,404);
 assert.equal((await lookup('autre magasin')).status,404);
 assert.equal((await lookup('AB')).status,400);
 assert.equal(h.queries.filter(q=>q.name==='clients'&&!q.conditions.length).length,1);
 assert.ok(h.queries.every(q=>q.fields&&!q.fields.includes('email')&&!q.fields.includes('telephone')));
 h.documents.set('clients/duplicate',{societe:'Autre magasin',codeClient:'LRF-00003',departement:'34',partenaires:['RANDAL PRO']});
 assert.equal((await lookup('LRF-00003','coryne.good')).status,409);
});
test('adviser directory scans and result lists are bounded and exact code still works when oversized',async()=>{
 const h=harness();
 for(let i=10;i<20;i++)h.documents.set('clients/x'+i,{societe:'Magasin '+i,ville:'Nîmes',codeClient:'LRF-'+String(i).padStart(5,'0'),departement:'30',partenaires:['Randal']});
 const res=await h.call({action:'adviser-lookup',query:'magasin'},'jerome.good');
 assert.equal(res.clients.length,8);assert.equal(res.more,true);
 const big=harness();
 for(let i=10;i<=1010;i++)big.documents.set('clients/x'+i,{societe:'Magasin '+i,codeClient:'LRF-'+String(i).padStart(5,'0'),departement:'30',partenaires:['Randal']});
 const blocked=await big.call({action:'adviser-lookup',query:'Aucun résultat'},'jerome.good');
 assert.equal(blocked.status,409);assert.match(blocked.error,/code client LRF/);
 assert.equal(big.queries[0].max,1001);
 assert.equal((await big.call({action:'adviser-lookup',query:'LRF-00010'},'coryne.good')).client.code,'LRF-00010');
});
test('adviser save audits each revision atomically; target and variants are isolated and mail, delete and orders cannot execute',async()=>{
 const h=harness();
 h.documents.set('clients/valid-a',{societe:'Magasin A',codeClient:'LRF-00003',departement:'34',partenaires:['Randal']});
 h.documents.set('clients/valid-b',{societe:'Magasin B',codeClient:'LRF-00004',departement:'83',partenaires:['RANDAL PRO']});
 const op=(action,body={},token='jerome.good')=>h.call({action,adviserClientCode:'LRF-00003',...body},token);
 const saved=await op('save',{record:{...record(),owner:'client:valid-b',revision:0}});
 assert.equal(saved.status,200);assert.equal(saved.record.account.code,'LRF-00003');assert.equal(saved.record.owner,undefined);
 assert.equal((await h.call({action:'list'})).projects.length,1);
 assert.equal((await h.call({action:'list'},'valid-b')).projects.length,0);
 assert.equal((await op('list',{adviserClientCode:'LRF-00004'})).projects.length,0);
 assert.equal((await op('list',{variant:'randal-general'})).projects.length,0);
 assert.equal((await op('list',{},'valid-a')).status,403);
 assert.equal((await op('save',{record:record()})).status,409);
 assert.equal((await op('save',{record:{...saved.record,title:'Révision conseillère'}},'coryne.good')).record.revision,2);
 const audit=[...h.documents].filter(([k])=>k.startsWith('configurator_project_adviser_audit/')).map(([,v])=>v);
 assert.deepEqual(audit.map(x=>[x.actorEmail,x.clientCode,x.previousRevision,x.revision]),[['jerome@leroyfactory.fr','LRF-00003',0,1],['coryne@leroyfactory.fr','LRF-00003',1,2]]);
 assert.ok(audit.every(x=>!Object.hasOwn(x,'data')&&!Object.hasOwn(x,'customer')));
 for(const action of ['delete','order','email','administrator','local-administrator','local-email','local-order','local-order-with-document'])assert.equal((await op(action,{id:saved.record.id,record:saved.record})).status,403);
 assert.equal(h.messages.length,0);
 h.documents.get('clients/valid-a').partenaires=[];
 assert.equal((await op('list')).status,403);
 assert.equal((await op('save',{record:saved.record})).status,403);
 assert.equal((await op('list',{adviserClientCode:null})).status,400);
});

const detailsFixture={followedBy:'Élodie',referenceAsTitle:true,finalCustomer:{firstName:'Test',lastName:'Maquette',company:'Entreprise fictive',address:'12 rue Exemple',postcode:'00000',city:'Ville Démo',telephone:'0102030405',email:'fiction@example.net'}};
test('private project details are validated, preserved for legacy saves and cleared explicitly',async()=>{
 const h=harness(),input={...record(),customer:{site:'CHANTIER-A'},projectDetails:detailsFixture};
 const first=await h.call({action:'save',detailsVersion:1,record:{...input,projectDetails:{...detailsFixture,ignored:'never save'}}});
 assert.equal(first.status,200);assert.deepEqual(first.record.projectDetails,detailsFixture);
 assert.equal((await h.call({action:'list'})).projects[0].projectDetails,undefined);
 assert.deepEqual((await h.call({action:'list',detailsVersion:1})).projects[0].projectDetails,detailsFixture);
 const {projectDetails,...oldPayload}=input;
 const legacy=await h.call({action:'save',record:{...oldPayload,revision:1,title:'Titre historique modifié',projectDetails:{followedBy:'cannot overwrite from legacy'}}});
 assert.equal(legacy.record.title,'Titre historique modifié');
 assert.equal(legacy.record.projectDetails,undefined);
 assert.deepEqual((await h.call({action:'get',id:input.id})).record.projectDetails,detailsFixture);
 const sparse=await h.call({action:'save',detailsVersion:1,record:{...oldPayload,revision:2,projectDetails:{followedBy:'',finalCustomer:{city:'Autre Ville'}}}});
 assert.equal(sparse.record.projectDetails.followedBy,undefined);
 assert.equal(sparse.record.projectDetails.finalCustomer.email,detailsFixture.finalCustomer.email);
 assert.equal(sparse.record.projectDetails.finalCustomer.city,'Autre Ville');
 assert.equal(sparse.record.projectDetails.referenceAsTitle,true);
 const get=await h.call({action:'get',id:input.id});assert.deepEqual(get.record.projectDetails,sparse.record.projectDetails);
 assert.equal((await h.call({action:'get',id:input.id},'valid-b')).status,404);
 assert.equal((await h.call({action:'get',variant:'randal-general',id:input.id})).status,404);
 assert.equal((await h.call({action:'get',id:input.id},'fake')).status,401);
 const bad=await h.call({action:'save',detailsVersion:1,record:{...oldPayload,revision:3,projectDetails:{finalCustomer:{email:'bad@example.net\\r\\nBcc:spam@example.net'}}}});
 assert.equal(bad.status,422);
 assert.equal((await h.call({action:'save',detailsVersion:1,record:{...oldPayload,revision:3,projectDetails:{referenceAsTitle:'true'}}})).status,422);
 assert.equal((await h.call({action:'save',detailsVersion:1,record:{...oldPayload,revision:3,projectDetails:{followedBy:'x'.repeat(121)}}})).status,422);
 assert.equal((await h.call({action:'save',detailsVersion:1,record:{...oldPayload,revision:3,projectDetails:{}}})).record.projectDetails,undefined);
 const house={...record(),id:'project-example-house',kind:'house',data:{schema:2,layout:{},rooms:[],exterior:{}},projectDetails:detailsFixture};
 assert.equal((await h.call({action:'save',detailsVersion:1,record:house})).record.projectDetails,undefined);
});
test('both workshop lists share owner-only summaries with stable pagination and safe searching',async()=>{
 const h=harness();
 const data=[['studio-one','project-example-shared','Alpha','CHANTIER-A'],['randal-general','project-example-shared','Bêta','CHANTIER-B'],['studio-one','project-example-third','Gamma','CHANTIER-C']];
 await Promise.all(data.map(([variant,id,title,site])=>h.call({action:'save',variant,detailsVersion:1,record:{...record(),id,title,customer:{site},projectDetails:detailsFixture}})));
 await h.call({action:'save',variant:'randal-general',record:{...record(),id:'project-other-owner',title:'Autre compte',projectDetails:detailsFixture}},'valid-b');
 assert.equal((await h.call({action:'list'})).projects.length,2);
 assert.equal((await h.call({action:'list',variant:'randal-general'})).projects.length,1);
 async function collect(query='',filters){
  let cursor=null;const rows=[];
  for(let i=0;i<8;i++){
   const p=await h.call({action:'list-shared',variant:'randal-general',cursor,limit:1,query,filters,owner:'client:valid-b'});
   assert.equal(p.status,200);assert.ok(p.projects.length<=1);rows.push(...p.projects);
   if(p.nextCursor===null)return rows;
   assert.notEqual(p.nextCursor,cursor);cursor=p.nextCursor;
  }
  assert.fail('pagination did not terminate');
 }
 const rows=await collect();
 assert.equal(rows.length,3);assert.equal(new Set(rows.map(r=>r.variant+'/'+r.id)).size,3);
 assert.deepEqual(rows.map(r=>r.title).sort(),['Alpha','Bêta','Gamma']);
 assert.deepEqual(Object.keys(rows[0]).sort(),['id','variant','kind','number','title','status','revision','updatedAt','siteReference','followedBy','finalCustomerName'].sort());
 assert.equal(rows[0].followedBy,'Élodie');assert.equal(rows[0].finalCustomerName,'Test Maquette');
 assert.deepEqual((await collect('  beta  éLODIE ')).map(r=>r.siteReference),['CHANTIER-B']);
 assert.deepEqual(await collect('fiction@example.net'),[]);
 assert.deepEqual((await collect('',{variant:'randal-general',followedBy:'ELODIE',finalCustomer:'maquette'})).map(r=>r.siteReference),['CHANTIER-B']);
 assert.deepEqual(await collect('',{finalCustomer:'Autre personne'}),[]);
 assert.equal((await h.call({action:'list-shared',filters:{variant:'other'}})).status,422);
 assert.equal((await h.call({action:'list-shared',filters:{followedBy:'x'.repeat(121)}})).status,422);
 assert.equal((await h.call({action:'list-shared',filters:[]})).status,422);
 assert.ok(h.queries.filter(q=>q.sortById).every(q=>q.max===2&&q.conditions.some(([key,val])=>key==='owner'&&val==='client:valid-a')));
 assert.equal((await h.call({action:'list-shared',limit:51})).status,422);
 assert.equal((await h.call({action:'list-shared',cursor:'invalid'})).status,422);
 assert.equal((await h.call({action:'list-shared',query:{} } )).status,422);
 assert.equal((await h.call({action:'list-shared',adviserClientCode:'LRF-00004'})).status,403);
 assert.equal((await h.call({action:'list-shared'},'fake')).status,401);
});
test('adviser shared list and get stay in the verified eligible customer scope',async()=>{
 const h=harness();
 h.documents.set('clients/valid-a',{societe:'Magasin test',codeClient:'LRF-00003',departement:'34',partenaires:['Randal'],actif:true});
 h.documents.set('clients/valid-b',{societe:'Sans droit Randal',codeClient:'LRF-00004',departement:'83',partenaires:[],actif:true});
 const saved=await h.call({action:'save',variant:'randal-general',detailsVersion:1,record:{...record(),projectDetails:detailsFixture}});
 const summary=await h.call({action:'list-shared',adviserClientCode:'LRF-00003'},'jerome.adviser');assert.equal(summary.status,200);
 assert.deepEqual(summary.projects.map(r=>r.number),[saved.record.number]);
 const scoped=await h.call({action:'get',variant:'randal-general',id:saved.record.id,adviserClientCode:'LRF-00003'},'jerome.adviser');assert.equal(scoped.status,200);assert.deepEqual(scoped.record.projectDetails,detailsFixture);
 assert.equal((await h.call({action:'get',id:saved.record.id,adviserClientCode:'LRF-00003'},'jerome.adviser')).status,404);
 assert.equal((await h.call({action:'list-shared',adviserClientCode:'LRF-00004'},'jerome.adviser')).status,403);
 assert.equal((await h.call({action:'list-shared',adviserClientCode:'LRF-00003'},'external.adviser')).status,401);
 assert.equal((await h.call({action:'delete',variant:'randal-general',id:saved.record.id,adviserClientCode:'LRF-00003'},'jerome.adviser')).status,403);
 assert.equal((await h.call({action:'administrator',variant:'randal-general',id:saved.record.id,adviserClientCode:'LRF-00003'},'jerome.adviser')).status,403);
});
test('delete never reuses a number; metadata is absent from mail and project attachments',async()=>{
 const h=harness(),inputs=[['studio-one','project-paired-first'],['randal-general','project-paired-second']];
 const saved=await Promise.all(inputs.map(([variant,id])=>h.call({action:'save',variant,detailsVersion:1,record:{...record(),id,customer:{site:'CHANTIER EXEMPLE'},projectDetails:detailsFixture}})));
 const number=r=>Number(r.record.number.split('-').at(-1));
 assert.equal(number(saved[1]),number(saved[0])+1);
 const del=await h.call({action:'delete',id:saved[0].record.id,revision:saved[0].record.revision});assert.equal(del.status,200);
 assert.equal((await h.call({action:'save',record:{...record(),id:saved[0].record.id}})).status,410);
 const next=await h.call({action:'save',record:{...record(),id:'project-paired-third'}});assert.ok(number(next)>number(saved[1]));
 assert.equal((await h.call({action:'get',id:saved[0].record.id})).status,404);
 const order=await h.call({action:'order',variant:'randal-general',id:saved[1].record.id,revision:saved[1].record.revision});
 assert.equal(order.status,200);assert.equal(order.record.projectDetails,undefined);assert.match(h.messages[0].text,/CHANTIER EXEMPLE/);assert.doesNotMatch(h.messages[0].text,/fiction@example.net|Élodie|rue Exemple/);
 assert.equal(JSON.parse(h.messages[0].attachments[0].content).record.projectDetails,undefined);
 const local=await h.call({action:'local-order',record:{...record(),id:'project-local-site-only',customer:{site:'LOCAL CHANTIER'},projectDetails:detailsFixture}});
 assert.equal(local.status,200);assert.equal(JSON.parse(h.messages[1].attachments[0].content).record.projectDetails,undefined);
});
test('shared pagination reaches beyond 100 existing projects and deletion removes it from the directory',async()=>{
 const h=harness();
 for(let i=0;i<111;i++){
   const variant=i%2?'studio-one':'randal-general', id='project-bulk-'+String(i).padStart(6,'0');
   const r=await h.call({action:'save',variant,record:{...record(),id,title:'Projet fictif '+i}});
   assert.equal(r.status,200);
 }
 const removed='project-bulk-000012';
 assert.equal((await h.call({action:'delete',variant:'randal-general',id:removed,revision:1})).status,200);
 let cursor,all=[];
 for(let i=0;i<3;i++){
   const page=await h.call({action:'list-shared',limit:50,cursor});assert.equal(page.status,200);
   all=all.concat(page.projects);cursor=page.nextCursor;
   assert.equal(!!cursor,i!==2);
 }
 assert.equal(all.length,110);assert.equal(new Set(all.map(r=>r.id)).size,110);
 assert.ok(!all.some(r=>r.id===removed));
});
test('shared previews are opt-in, bounded, and owner-scoped in both workshop directions',async()=>{
 const h=harness(), thumb='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAIAAAUAAen63NgAAAAASUVORK5CYII=';
 const primary=record();
 assert.equal((await h.call({action:'save',record:{...primary,thumbnail:thumb}})).status,200);
 const legacy={...primary,id:'project-legacy-preview-01'};
 assert.equal((await h.call({action:'save',variant:'randal-general',record:legacy})).status,200);
 assert.equal((await h.call({action:'save',variant:'randal-general',record:{...legacy,id:'project-other-preview-01',thumbnail:thumb}},'valid-b')).status,200);
 for(const variant of ['studio-one','randal-general']){
   const base=await h.call({action:'list-shared',variant});
   assert.equal(base.status,200);assert.equal(base.projects.length,2);
   assert.ok(base.projects.every(p=>!p.thumbnail&&!p.previewRoomOutline));
   const page=await h.call({action:'list-shared',variant,limit:40,includePreviews:true});
   const byId=new Map(page.projects.map(p=>[p.id,p]));
   assert.equal(byId.size,2);assert.equal(byId.get(primary.id).thumbnail,thumb);
   assert.deepEqual(byId.get(legacy.id).previewRoomOutline,legacy.data.room.points);
   assert.ok(page.projects.every(p=>!p.data&&!p.customer&&!p.projectDetails));
 }
 assert.equal(core.checkedSharedList({limit:40,includePreviews:true}).limit,8);
 assert.equal(core.checkedSharedList({limit:40}).limit,40);
 assert.ok(!core.sharedProjectSummary({...primary,thumbnail:'https://example.com/image.jpg',data:{}},{previews:true}).thumbnail);
});

test('adviser filters by store, city, code and exact department and paginates entitled results only', async()=>{
 const h=harness();
 const add=(code,fields)=>h.documents.set('clients/search-'+code,{codeClient:'LRF-'+String(code).padStart(5,'0'),societe:'Négoce '+code,partenaires:['Randal'],...fields});
 for(let i=10;i<20;i++)add(i,{ville:'Béziers',codePostal:'34500'});
 add(21,{ville:'Vendargues',departement:'34'});
 add(22,{ville:'Bastia',departement:'2B',codePostal:'20200'});
 add(23,{ville:'Ajaccio',codePostal:'20000'});
 add(24,{ville:'Saint-Denis',codePostal:'97400'});
 add(25,{ville:'Béziers',codePostal:'34500',partenaires:['Other']});
 add(26,{ville:'Béziers',codePostal:'34500',archived:true});
 add(27,{ville:'Béziers',codePostal:'34500',email:'private@example.test',telephone:'PRIVATE'});
 h.documents.set('clients/duplicate',{codeClient:'LRF-00027',societe:'Autre',departement:'34',partenaires:['Randal']});
 const lookup=(payload,token='jerome.good')=>h.call({action:'adviser-lookup',filterVersion:1,query:'',...payload},token);
 assert.equal((await lookup({department:'34'},'invalid')).status,401);
 assert.equal((await lookup({department:'34'},'valid-a')).status,403);
 assert.equal(h.queries.length,0);
 for(const variant of ['studio-one','randal-general']){
   const page=await lookup({variant,department:'34'});
   assert.equal(page.filterVersion,1);assert.equal(page.total,11);
   assert.equal(page.clients.length,8);assert.equal(page.nextOffset,8);
   const more=await lookup({variant,department:'34',offset:8});
   assert.equal(more.clients.length,3);assert.equal(more.nextOffset,null);
   assert.equal(new Set([...page.clients,...more.clients].map(row=>row.code)).size,11);
   assert.ok([...page.clients,...more.clients].every(row=>row.department==='34'&&row.randalAllowed&&!row.email&&!row.telephone));
   assert.equal((await lookup({variant,query:'négo Béz',department:'34'})).total,10);
   assert.equal((await lookup({variant,query:'vendargues'})).clients[0].code,'LRF-00021');
   assert.equal((await lookup({variant,query:'lrf-00021',department:'2b'})).total,0);
   assert.equal((await lookup({variant,department:'2b'})).clients[0].code,'LRF-00022');
   assert.equal((await lookup({variant,department:'2a'})).total,0);
   assert.equal((await lookup({variant,department:'974'})).clients[0].code,'LRF-00024');
   assert.equal((await lookup({variant,query:'LRF-00023'})).clients[0].department,'');
   assert.equal((await lookup({variant,query:'LRF-00027'})).status,409);
 }
 assert.equal((await lookup({department:'20'})).status,400);
 assert.equal((await lookup({department:'99'})).status,400);
 assert.equal((await lookup({department:'34',offset:7})).status,400);
});
