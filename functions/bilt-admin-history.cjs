'use strict';

const {AGENT_EMAILS}=require('./agent-policy.cjs');
const PAGE_SIZE=25;
const SCAN_SIZE=100;
const lookupError=()=>Object.assign(new Error('Filtre ou page invalide.'),{status:400});
const string=(v,max)=>typeof v==='string'?v.slice(0,max):'';
const when=v=>{
  const d=typeof v?.toDate==='function'?v.toDate():new Date(v||'');
  return Number.isFinite(d.getTime())?d.toISOString():null;
};
function sourceOf(id,order){
  const actor=String(order.submittedBy?.email||'').trim().toLowerCase();
  if(order.submittedBy?.uid&&AGENT_EMAILS.has(actor))
    return actor.startsWith('coryne@')?'corinne':'jerome';
  if(!order.submittedBy&&id.startsWith('client-')&&order.source==='commande-bilt')return 'client';
  return 'unknown';
}
function matches(source,filter){
  return filter==='all'||(filter==='agency'?(source==='jerome'||source==='corinne'):source===filter);
}
function rowFor(id,order){
  return {id,createdAt:when(order.createdAt)||when(order.createdAtIso),sentAt:when(order.sentAt)||when(order.sentAtIso),
    company:string(order.customer?.societe,150),codeClient:string(order.customer?.codeClient,30),
    status:string(order.status,50),statusLabel:string(order.statusLabel,100),
    discountPercent:Number(order.discountPercent||0),totalNet:Number(order.totalNet||0),totalFinal:Number(order.totalFinal??order.totalNet??0),
    itemCount:Number(order.itemCount||0),autoReleased:order.autoReleased===true,origin:sourceOf(id,order)};
}
async function listAdminHistory(db,payload){
  const filter=payload.origin??'all', cursor=payload.cursor??null;
  if(!['all','agency','jerome','corinne','client'].includes(filter)||(cursor!==null&&(typeof cursor!=='string'||!/^[a-zA-Z0-9_-]{1,140}$/.test(cursor))))throw lookupError();
  const orders=db.collection('bilt_orders');
  let query=orders.orderBy('createdAt','desc');
  if(cursor){
    const previous=await orders.doc(cursor).get();
    if(!previous.exists||!previous.data()?.createdAt)throw lookupError();
    query=query.startAfter(previous);
  }
  const {docs}=await query.limit(SCAN_SIZE+1).get();
  const rows=[];let i=0;
  while(i<Math.min(SCAN_SIZE,docs.length)&&rows.length<PAGE_SIZE){
    const doc=docs[i++],row=rowFor(doc.id,doc.data());
    if(matches(row.origin,filter))rows.push(row);
  }
  return {rows,nextCursor:i<docs.length?docs[i-1].id:null};
}
module.exports={sourceOf,listAdminHistory};
