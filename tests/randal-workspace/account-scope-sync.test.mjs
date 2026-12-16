import test from 'node:test';
import assert from 'node:assert/strict';
import {scopedProjectStorage,normalizeProjectOwner} from '../../shared/lrf-3d/commerce/project-storage.js';
import {createProjectAccountSync} from '../../shared/lrf-3d/commerce/project-account-sync.js';
const mem=()=>{const m=new Map();return {get length(){return m.size;},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
test('legacy drafts are only recoverable by their verified owner; all editor keys are scoped',()=>{
 const raw=mem();const storage=scopedProjectStorage(raw);
 const key='studio-one-projects',draft='studio-one-current-project';
 raw.setItem(key,JSON.stringify([{id:'one',ownerKey:'LRF-00001',status:'draft'},{id:'unknown',status:'draft'}]));
 assert.equal(storage.getItem(key),null);
 assert.deepEqual(storage.ownedLegacy(key,'LRF-00001').map(r=>r.id),['one']);
 assert.deepEqual(storage.ownedLegacy(key,'LRF-00002'),[]);
 assert.equal(normalizeProjectOwner('not a code'),'');
 storage.setProjectScope('client:LRF-00001');storage.setItem(draft,'A');
 storage.setItem('lrfProRememberToken','persisted');
 storage.setProjectScope('client:LRF-00002');assert.equal(storage.getItem(draft),null);
 assert.equal(storage.getItem('lrfProRememberToken'),'persisted');
 storage.setProjectScope('adviser:LRF-00001');assert.equal(storage.getItem(draft),null);
 storage.setProjectScope('client:LRF-00001');assert.equal(storage.getItem(draft),'A');
 assert.equal(storage.getItem('randal-general-current-project'),null);
});
const pause=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const signature=async r=>JSON.stringify([r.title,r.data,r.customer]);
function env(request){
 let epoch={id:1,owner:'LRF-00001'},active=true;const m=new Map();
 const f=createProjectAccountSync({request,scope:()=>epoch,ready:()=>active,read:id=>m.get(id),write:r=>m.set(r.id,r),erase:id=>m.delete(id),list:()=>[...m.values()],signature,reconcile:async(local,r,ownerKey)=>local?.dirty?{...local,conflict:true,serverCopy:r}:{...r,ownerKey,remote:true}});
 return {m,f,switchTo:owner=>{epoch={id:epoch.id+1,owner};m.clear();},offline:()=>active=false};
}
const record={id:'project-r11111',kind:'bathroom',customer:{name:'Recette'},status:'draft',ownerKey:'LRF-00001',revision:0,data:{value:1},title:'Meuble',dirty:true};
test('one synced revision is available on a second device under the same account',async()=>{
 let server;const request=async(action,{record:r}={})=>action==='save'?{record:(server={...r,number:'LRF-1',revision:1,status:'draft'})}:{projects:[server]};
 const pc=env(request);pc.m.set(record.id,record);
 const out=await pc.f.push(record);assert.equal(out.dirty,false);
 const phone=env(request);await phone.f.refresh();
 assert.equal(phone.m.get(record.id).number,'LRF-1');assert.equal(phone.m.get(record.id).remote,true);
});
test('a late response does not cross an account change',async()=>{
 const wait=pause();const {m,f,switchTo}=env(()=>wait.promise);
 const refreshing=f.refresh();switchTo('LRF-00002');wait.resolve({projects:[record]});
 assert.equal(await refreshing,false);assert.equal(m.size,0);
});
test('a new local edit during upload survives and keeps the new revision',async()=>{
 const wait=pause();const entered=pause();const {m,f}=env(async()=>{entered.resolve();return wait.promise;});
 m.set(record.id,record);const saving=f.push(record);await entered.promise;
 m.set(record.id,{...record,data:{value:2}});
 wait.resolve({record:{...record,revision:1}});await saving;
 assert.equal(m.get(record.id).data.value,2);assert.equal(m.get(record.id).revision,1);assert.equal(m.get(record.id).dirty,true);
});
test('removed cloud copy protects pending local edits',async()=>{
 const {m,f}=env(async()=>({projects:[],deletedIds:[record.id]}));
 m.set(record.id,record);await f.refresh();assert.equal(m.get(record.id).conflict,true);
 m.set(record.id,{...record,dirty:false});await f.refresh();assert.equal(m.has(record.id),false);
});
