/** A small account-bound queue. Never sends a mutation for a different scope. */
export function createProjectAccountSync({request,scope,ready,read,write,list,erase,reconcile,signature,show=()=>{}}) {
 const saves=new Map();let loading;
 const own=(epoch)=> epoch===scope()&&ready();
 const preserve=(r)=>({...r,remote:true,dirty:false,ownerKey:scope().owner});
 async function refresh() {
  const epoch=scope();if(!own(epoch))return false;
  if(loading?.epoch===epoch)return loading.promise;
  const entry={epoch,promise:null};loading=entry;
  entry.promise=(async()=>{
   try {
    const result=await request('list',{},epoch);
    if(!own(epoch)||!Array.isArray(result?.projects))return false;
    for(const remote of result.projects) {
     if(!remote?.id)continue;
     // Compare against a fresh local value in case the editor was used while awaiting crypto/network.
     const previous=read(remote.id), next=previous?.dirty&&['validated','sending'].includes(remote.status)?{...previous,conflict:true,serverCopy:remote}:await reconcile(previous,remote,epoch.owner);
     if(!own(epoch))return false;
     if(read(remote.id)!==previous && JSON.stringify(read(remote.id))!==JSON.stringify(previous))continue;
     write(next);
    }
    if(Array.isArray(result.deletedIds))for(const id of result.deletedIds){const local=read(id);if(local?.dirty)write({...local,conflict:true,deletedOnAccount:true});else if(local)erase(id);}
    show();return true;
   } catch {return false;}
   finally{if(loading===entry)loading=null;}
  })();
  return entry.promise;
 }
 async function push(record) {
  const epoch=scope();
  if(!own(epoch)||!record||record.status!=='draft'||record.conflict||record.ownerKey!==epoch.owner)return null;
  const key=epoch.id+':'+record.id;
  const prior=saves.get(key);
  if(prior){
   await prior;
   if(!own(epoch))return null;
   const pending=read(record.id);
   return pending?.dirty&&!pending.conflict ? push(pending) : pending;
  }
  let flight;
  flight=(async()=>{
   try{
    const before=await signature(record);
    if(!own(epoch))return null;
    const {id,kind,title,customer,projectDetails,data,thumbnail,revision}=record;
    const response=await request('save',{record:{id,kind,title,customer,projectDetails,data,thumbnail,revision}},epoch);
    const remote=response?.record;
    if(!own(epoch)||!remote||remote.id!==id)return null;
    const current=read(id);
    if(!current)return null;
    const stillSame=before===await signature(current);
    if(!own(epoch)||!read(id))return null;
    const latest=read(id);
    const match=stillSame&&JSON.stringify(current)===JSON.stringify(latest);
    const saved=match?preserve(remote):{...latest,revision:remote.revision,number:remote.number,remote:true,dirty:true};
    write(saved);show();return saved;
   }catch(error){
    if(own(epoch)&&[409,410,423].includes(error.status)) {
     await refresh();
     if(own(epoch)) {
      const current=read(record.id);
      if(current?.dirty&&!current.conflict&&error.status===410)write({...current,deletedOnAccount:true,conflict:true});
      show();
     }
    }
    return null;
   }finally{if(saves.get(key)===flight)saves.delete(key);}
  })();
  saves.set(key,flight);return flight;
 }
 async function remove(record) {
  const epoch=scope();
  if(!record?.remote)return true;
  if(!own(epoch))throw Error('Reconnectez le compte avant de supprimer ce projet.');
  await request('delete',{id:record.id,revision:record.revision},epoch);
  return own(epoch);
 }
 return {refresh,push,remove,syncPending:async()=>{const epoch=scope();if(!own(epoch))return;for(const r of list().filter(p=>p.dirty&&!p.conflict&&p.status==='draft').slice(0,20)){if(!own(epoch))return;await push(r);}}};
}
