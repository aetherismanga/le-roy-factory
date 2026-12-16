import test from 'node:test';
import assert from 'node:assert/strict';
import {receivedDocuments,fetchReceivedAttachment} from '../assets/js/crm-received-documents.mjs';

const attachment = (id,name,role) => ({filename:name, role, storagePath:`account-requests/${id}/${name}`});
const request = (id,clientId,status,submittedAt,attachments) => ({id,clientId,status,submittedAt,attachments});

test('lists all validated forms for the exact internal client, most recent first and without duplicates',()=>{
  const files = receivedDocuments('studio',[
    request('a','studio','validee','2026-01-01',[attachment('a','old-rib.pdf','rib')]),
    request('b','studio','validee','2026-12-01',[attachment('b','new-rib.pdf','rib'),attachment('b','kbis.pdf','kbis'),attachment('b','kbis.pdf','kbis'),attachment('other','private.pdf','rib')]),
    request('c','studio','a_valider','2026-12-02',[attachment('c','unvalidated.pdf','rib')]),
    request('d','another-studio','validee','2026-12-02',[attachment('d','other-client.pdf','rib')])
  ]);
  assert.deepEqual(files.map(f=>[f.name,f.role,f.index]),[['new-rib.pdf','RIB',0],['kbis.pdf','Kbis',1],['old-rib.pdf','RIB',0]]);
  assert.ok(files.every(f=>!Object.hasOwn(f,'storagePath')));
});

test('uses signed session and request/index rather than exposing storage URLs',async()=>{
  const res = await fetchReceivedAttachment({requestId:'approved',index:1},{getIdToken:async()=> 'fixture-token'},async (url,options)=>{
    assert.match(url,/\/getAccountRequestAttachment$/);
    assert.deepEqual(JSON.parse(options.body),{requestId:'approved',index:1});
    assert.equal(options.headers.Authorization,'Bearer fixture-token');
    assert.equal(options.cache,'no-store');
    return Response.json({success:true,content:btoa('%PDF-fake-fixture')});
  });
  assert.equal(res.pdf,true);
  await assert.rejects(()=>fetchReceivedAttachment({requestId:'r',index:1},null,()=>assert.fail('fetch without authentication')),/Reconnectez-vous/);
  await assert.rejects(()=>fetchReceivedAttachment({requestId:'r',index:1},{getIdToken:async()=> 'expired'},async()=>new Response('',{status:403})),/Reconnectez-vous/);
});

test('does not trust a PDF filename or MIME alone',async()=>{
  const res = await fetchReceivedAttachment({requestId:'r',index:1},{getIdToken:async()=> 'fixture-token'},
    async()=>Response.json({success:true,content:btoa('<script>'),filename:'false.pdf',contentType:'application/pdf'}));
  assert.equal(res.pdf,false);
});
