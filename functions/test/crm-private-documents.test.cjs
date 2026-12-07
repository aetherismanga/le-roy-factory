const test = require('node:test');
const assert = require('node:assert/strict');
const { documentRef, makePrivateDocumentHandler } = require('../crm-private-documents.cjs');

const SAMPLE = Buffer.from('document neutre');
const ID = '00000000-0000-4000-8000-000000000001';
const scope = 'usine-documents';
const parentId = 'agence-vehicules';
const BODY = { protocol: 2, scope, parentId, action: 'upload',
  fileName:'Épreuve.pdf', contentType:'application/pdf', base64:SAMPLE.toString('base64') };
const PATH = 'crm-private-v2/'+scope+'/'+parentId+'/'+ID;
const LEGACY = 'client-documents/clientA/1700000000000-aabbcc-Exemple.pdf';

function environment() {
  const calls = [], objects = new Map();
  const bucket = () => ({ file(path, options) {
    calls.push({path, options});
    return {
      async save(bytes,meta) {
        objects.set(path,{ bytes, options:meta, meta:{
          ...meta.metadata, size:String(bytes.length), generation:'1732290100000005'
        }});
      },
      async getMetadata() {
        if(!objects.has(path))throw Object.assign(Error('Not found'),{code:404});
        return [objects.get(path).meta];
      },
      async download(){
        assert.equal(options.generation, objects.get(path).meta.generation);
        return [objects.get(path).bytes];
      }
    };
  }});
  const handle=makePrivateDocumentHandler({
    applyCors:(_req,res)=>{res.set('Access-Control-Allow-Origin','https://leroyfactory.fr');return false},
    requireAgent:async (req,res)=>{
      if(req.headers.authorization==='Bearer verified-test-agent')return { email:'agent@fixture.invalid' };
      res.status(401).json({success:false});return null;
    },
    bucket, makeId:()=>ID
  });
  async function send(body,auth='Bearer verified-test-agent',method='POST') {
    const res={
      headers:{},set(key,value){this.headers[key]=value;return this},
      status(code){this.code=code;return this},
      json(value){this.body=value;return this},
      end(bytes){this.bytes=bytes;return this},
    };
    await handle({method,body,headers:{authorization:auth}},res);
    return res;
  }
  return {objects,calls,send};
}

test('no upload or download without a verified agent session',async ()=>{
  const e=environment();
  for(const auth of ['', 'Bearer public-client', 'Bearer unverified-agent']) {
    assert.equal((await e.send(BODY,auth)).code,401);
    assert.equal((await e.send({...BODY,action:'download',path:PATH},auth)).code,401);
  }
  assert.equal(e.calls.length,0);
});
test('new document uses bound private metadata, no token, no URL or public ACL',async ()=>{
  const e=environment(), res=await e.send(BODY);
  assert.equal(res.code,200);
  assert.equal(res.body.file.path,PATH);
  assert.equal(res.body.file.documentProtocol,2);
  assert.equal(Object.keys(res.body.file).includes('url'),false);
  const object=e.objects.get(PATH);
  assert.deepEqual(object.meta.metadata,{crmPrivateProtocol:'2',crmScope:scope,crmParentId:parentId,crmName:'Épreuve.pdf',uploadedBy:'agent@fixture.invalid'});
  assert.equal('predefinedAcl' in object.options,false);
  assert.equal(object.options.preconditionOpts.ifGenerationMatch,0);
  assert.equal(res.headers['Cache-Control'],'private, no-store, max-age=0, no-transform');
  const reading=await e.send({protocol:2,scope,parentId,path:PATH,action:'download'});
  assert.equal(reading.code,200);
  assert.deepEqual(reading.bytes,SAMPLE);
  assert.equal(reading.headers['Content-Type'],'application/pdf');
  assert.match(reading.headers['Content-Disposition'],/^attachment;.*%C3%89preuve\.pdf$/);
  assert.equal(reading.headers['X-Content-Type-Options'],'nosniff');
  assert.equal(reading.headers['Content-Security-Policy'],"default-src 'none'; sandbox");
});
test('outdated protocol and invalid values never reach storage',async ()=>{
  const e=environment();
  assert.equal((await e.send({...BODY,protocol:undefined})).code,409);
  assert.equal((await e.send({...BODY,base64:'not base64'})).code,400);
  assert.equal((await e.send({...BODY,scope:'expo-clients'})).code,400);
  assert.equal((await e.send({...BODY,parentId:'..'})).code,400);
  assert.equal((await e.send(BODY,'Bearer verified-test-agent','GET')).code,405);
  assert.equal(e.calls.length,0);
});
test('restrict scoped paths to the requested parent and exact bucket namespace',async ()=>{
  const e=environment();
  for(const path of [PATH+'/other',PATH.replace(parentId,'other'),PATH.replace(scope,'merchandising'),'public-site-assets/sample.pdf','https://fixture.invalid/sample.pdf',PATH.replace(parentId,'..')]) {
    assert.equal(documentRef(scope,parentId,path),null);
    assert.equal((await e.send({protocol:2,scope,parentId,path,action:'download'})).code,400);
  }
  assert.equal(e.calls.length,0);
});
test('legacy scope downloads still work for authorized agents and never change token metadata',async ()=>{
  const e=environment();
  const tokenMetadata={firebaseStorageDownloadTokens:'fixture-existing-token'};
  e.objects.set(LEGACY,{bytes:SAMPLE,meta:{size:String(SAMPLE.length),generation:'1',contentType:'application/pdf',metadata:tokenMetadata}});
  const read=await e.send({protocol:2,scope:'client-documents',parentId:'clientA',path:LEGACY,action:'download'});
  assert.equal(read.code,200);
  assert.deepEqual(read.bytes,SAMPLE);
  assert.equal(read.headers['Content-Disposition'].includes('Exemple.pdf'),true);
  assert.deepEqual(e.objects.get(LEGACY).meta.metadata, tokenMetadata);
});
test('new namespace cannot serve improperly labeled objects or objects carrying a Firebase token',async ()=>{
  const e=environment();
  await e.send(BODY);
  const meta=e.objects.get(PATH).meta;
  const download=()=>e.send({protocol:2,scope,parentId,path:PATH,action:'download'});
  meta.metadata.firebaseStorageDownloadTokens='fixture-token';
  assert.equal((await download()).code,404);
  delete meta.metadata.firebaseStorageDownloadTokens;
  meta.metadata.crmParentId='other';
  assert.equal((await download()).code,404);
  assert.equal(e.calls.some(call=>call.options),false);
});
