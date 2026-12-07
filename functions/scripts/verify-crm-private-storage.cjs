'use strict';

const { randomUUID } = require('node:crypto');
const PROJECT = 'le-roy-factory';
const BUCKET = 'le-roy-factory.firebasestorage.app';
const SCOPES = ['client-documents','usine-documents'];
const BODY = Buffer.from('Canary: neutral CRM document, no customer data.');

async function anonymousChecks() {
  const anonymous = (operation, payload) => fetch(
    'https://us-central1-le-roy-factory.cloudfunctions.net/crmFilesPrivate',
    { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ protocol:2,scope:'usine-documents',parentId:'agence-vehicules',action:operation,...payload }) }
  );
  for (const [action,payload] of [
    ['upload',{fileName:'canary.txt',contentType:'text/plain',base64:BODY.toString('base64')}],
    ['download',{path:'crm-private-v2/usine-documents/agence-vehicules/'+randomUUID()}]
  ]) {
    const response=await anonymous(action,payload);
    if(response.status!==401)throw Error('CRM private anonymous '+action+' expected 401; received '+response.status+'.');
  }
  console.log('Anonymous upload and download both denied.');
}

async function anonymousStorageChecks() {
  const admin=require('firebase-admin');
  admin.initializeApp({projectId:PROJECT,storageBucket:BUCKET});
  const bucket=admin.storage().bucket();
  for(const scope of SCOPES){
    const parent=scope==='usine-documents'?'agence-vehicules':'test-prive-crm';
    const name='crm-private-v2/'+scope+'/'+parent+'/'+randomUUID();
    const item=bucket.file(name);
    let generation, created=false;
    try{
      await item.save(BODY,{resumable:false,validation:'md5',preconditionOpts:{ifGenerationMatch:0},metadata:{
        contentType:'text/plain',cacheControl:'private, no-store, max-age=0, no-transform',
        metadata:{crmPrivateProtocol:'2',crmScope:scope,crmParentId:parent,crmName:'canary.txt'}
      }});
      created=true;
      const [meta]=await item.getMetadata();
      generation=String(meta.generation);
      if(meta.metadata?.firebaseStorageDownloadTokens || meta.metadata?.firebaseStorageDownloadToken)throw Error('Unexpected public download token.');
      for(const [surface,url] of [
        ['GCS','https://storage.googleapis.com/'+BUCKET+'/'+name.split('/').map(encodeURIComponent).join('/')],
        ['Firebase','https://firebasestorage.googleapis.com/v0/b/'+BUCKET+'/o/'+encodeURIComponent(name)+'?alt=media']
      ]){
        const res=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000)});
        if(![401,403,404].includes(res.status))throw Error(scope+' '+surface+' anonymous read not clearly denied: HTTP '+res.status+'.');
      }
    }finally{
      if(created){
        if(!/^\d+$/.test(generation||'')){
          const [current]=await item.getMetadata();
          generation=String(current.generation);
        }
        if(!/^\d+$/.test(generation||''))throw Error('Canary generation unavailable; safe cleanup not possible.');
        await item.delete({ifGenerationMatch:generation});
      }
    }
  }
  console.log('Both private CRM namespaces deny anonymous Firebase and GCS object reads; neutral canaries cleaned.');
}

(async()=>{
  if(process.argv[2]==='storage')await anonymousStorageChecks();
  else if(process.argv[2]==='endpoint')await anonymousChecks();
  else throw Error('Specify storage or endpoint.');
})().catch(err=>{console.error(err.message);process.exit(1)});
