'use strict';
const admin=require('firebase-admin');
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const sources=require('../client-tariff-sources.json');
const {PREFIX}=require('../client-tariff-pdf.cjs');
admin.initializeApp({projectId:'le-roy-factory',storageBucket:'le-roy-factory.firebasestorage.app'});
const bucket=admin.storage().bucket();
async function main(){
  const [mode,directory]=process.argv.slice(2);
  if(!['download','upload'].includes(mode)||!directory||!path.isAbsolute(directory))throw Error('Use download|upload and an absolute temporary directory');
  await fs.mkdir(directory,{recursive:true});
  for(const [id,spec] of Object.entries(sources)){
    if(spec.lazyDrive)continue; // Pre-verified private Drive source and layers are imported on demand.
    if(mode==='download'){
      const file=bucket.file(spec.storagePath),[metadata]=await file.getMetadata();
      if(!(Number(metadata.size)>0&&Number(metadata.size)<40*1024*1024)||metadata.metadata?.firebaseStorageDownloadTokens)throw Error('Invalid supplier metadata: '+id);
      const [bytes]=await bucket.file(spec.storagePath,{generation:metadata.generation}).download({validation:'crc32c'});
      if(createHash('sha256').update(bytes).digest('hex')!==spec.sha256)throw Error('Supplier revision changed: '+id);
      await fs.writeFile(path.join(directory,id+'.pdf'),bytes);
    }else{
      for(const name of ['template.pdf','layout.json']){
        const bytes=await fs.readFile(path.join(directory,spec.sha256,name));
        await bucket.file(PREFIX+spec.sha256+'/'+name).save(bytes,{resumable:false,contentType:name.endsWith('pdf')?'application/pdf':'application/json',metadata:{cacheControl:'private,no-store,max-age=0'}});
      }
    }
    console.log(mode+' private tariff template: '+id);
  }
}
main().catch(error=>{console.error(error.message);process.exit(1);});
