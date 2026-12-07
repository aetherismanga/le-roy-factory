import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crmDocumentReference, crmLegacyDocumentUrl, crmResolvedDocument,
  uploadCrmDocument, getCrmDocumentBlob, getCrmDocumentPreview } from '../assets/js/crm-private-documents.mjs';

const scope='client-documents', parentId='fixture-client';
const ID='00000000-0000-4000-8000-000000000001';
const path=`crm-private-v2/${scope}/${parentId}/${ID}`;
const ref={documentProtocol:2,path,name:'Fixture.pdf',type:'application/pdf',size:5,uploadedAt:'2026-12-07T08:00:00Z'};
const file={size:5,name:'Fixture.pdf',type:'application/pdf'};
const auth={currentUser:{getIdToken:async()=> 'verified-fixture'}};
const legacyPath=`${scope}/${parentId}/1700000000000-aabbcc-Fixture.pdf`;
const legacyUrl='https://firebasestorage.googleapis.com/v0/b/le-roy-factory.firebasestorage.app/o/'+encodeURIComponent(legacyPath)+'?alt=media&token=fixture';

test('a same-client legacy reference uses only its scoped path, not its old bearer URL',()=>{
  assert.equal(crmLegacyDocumentUrl({url:legacyUrl}),'');
  assert.deepEqual(crmResolvedDocument({url:legacyUrl},scope,parentId),{scope,parentId,path:legacyPath,isPrivate:false});
  assert.equal(crmResolvedDocument({url:legacyUrl},scope,'other-client'),null);
  assert.equal(crmDocumentReference(ref,scope,parentId)?.isPrivate,true);
  assert.equal(crmDocumentReference(ref,scope,'other-client'),null);
  assert.equal(crmLegacyDocumentUrl({documentProtocol:2,url:'https://fixture.invalid/export'}),'');
  assert.equal(crmLegacyDocumentUrl({url:'https://drive.google.com/file/d/fixture/view'}),'https://drive.google.com/file/d/fixture/view');
  assert.equal(crmLegacyDocumentUrl({url:'javascript:void(0)'}),'');
});
test('upload never sends bytes to the old endpoint or stores a token URL; reject old response',async ()=>{
  let calls=0;
  const fetch=async(endpoint,options)=>{
    calls++;
    assert.match(endpoint,/\/crmFilesPrivate$/);
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'Bearer verified-fixture');
    assert.deepEqual(JSON.parse(options.body),{protocol:2,action:'upload',scope,parentId,fileName:'Fixture.pdf',contentType:'application/pdf',base64:'SGVsbG8='});
    return Response.json({success:true,file:calls===1?ref:{name:ref.name,url:legacyUrl}});
  };
  const options={encode:async()=> 'SGVsbG8=',fetch};
  assert.deepEqual(await uploadCrmDocument(auth,scope,parentId,file,options),ref);
  await assert.rejects(uploadCrmDocument(auth,scope,parentId,file,options),/sécurisé indisponible/);
  assert.equal(calls,2);
});
test('legacy and new reads go through the private session and never include a stored URL or token',async ()=>{
  for(const [doc,expected] of [[ref,path],[{url:legacyUrl},legacyPath]]) {
    const result=await getCrmDocumentBlob(auth,scope,parentId,doc,{fetch:async(url,options)=>{
      assert.match(url,/\/crmFilesPrivate$/);
      assert.equal(options.headers.Authorization,'Bearer verified-fixture');
      assert.deepEqual(JSON.parse(options.body),{protocol:2,action:'download',scope,parentId,path:expected});
      return new Response('Hello',{headers:{'Content-Type':'application/pdf'}});
    }});
    assert.equal(await result.text(),'Hello');
  }
  await assert.rejects(getCrmDocumentBlob({currentUser:null},scope,parentId,ref,{fetch:()=>assert.fail()}),/Reconnectez/);
  await assert.rejects(getCrmDocumentBlob(auth,scope,'other-client',ref,{fetch:()=>assert.fail()}),/Référence/);
});
test('unsafe image types are never previewed as object URLs',async()=>{
  await assert.rejects(getCrmDocumentPreview(auth,scope,parentId,ref,{fetch:async()=>new Response('<svg/>',{headers:{'Content-Type':'image/svg+xml'}})}),/Format d’image/);
});
test('all four CRM entry points use the private helper and deployment group only targets both CRM functions',()=>{
  for(const f of ['document-usines.html','documents-clients.html','clients.html','assets/js/client-facade.js']){
    const source=readFileSync(new URL('../'+f,import.meta.url),'utf8');
    assert.match(source,/uploadCrmDocument\(/);
    assert.doesNotMatch(source,/cloudfunctions\.net\/crmFilesUpload/);
  }
  const cover=readFileSync(new URL('../document-usines.html',import.meta.url),'utf8');
  assert.match(cover,/'agence-vehicules','Agence · Véhicules'/);
  const workflow=readFileSync(new URL('../.github/workflows/deploy-firebase-functions.yml',import.meta.url),'utf8');
  assert.match(workflow,/FUNCTION_GROUP'\]=='crm-private-documents':\s+target='functions:crmFilesPrivate,functions:crmFilesUpload'/);
  const backend=readFileSync(new URL('../functions/crm-files.js',import.meta.url),'utf8');
  assert.match(backend,/PRIVATE_SCOPES\.has\(scope\)\) \{\s+return res\.status\(409\)/);
});
