'use strict';

const {createHash}=require('node:crypto');
const PARTNERS=Object.freeze(['bilt','elios','randal','aquahome','reitano','saxso']);
const HISTORY='lrf_client_order_history';
const historyDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
const parisDay=date=>historyDay.format(new Date(date));
const clean=(value,max=120)=>typeof value==='string'?value.trim().replace(/[\u0000-\u001f\u007f]+/g,' ').slice(0,max):'';
const money=value=>Number.isFinite(value)&&value>=0&&value<=1e9?Math.round(value*100)/100:null;
function iso(value){
  const date=value?.toDate?.()??(value instanceof Date?value:new Date(value||NaN));
  return Number.isFinite(date.getTime())?date.toISOString():null;
}
function item(reference,name,quantity,unit){
  const ref=clean(reference,70),label=clean(name,140);
  return ref||label?{reference:ref,name:label,quantity:Number.isFinite(quantity)&&quantity>0?quantity:null,unit:clean(unit,20)}:null;
}
const itemsFrom=(value,map)=>(Array.isArray(value)?value:[]).slice(0,100).map(row=>row&&map(row)).filter(Boolean);
function orderRow(id,partner,r){
  const date=iso(r.date),reference=clean(r.reference,95)||clean(id,95);
  if(!date||!reference||!PARTNERS.includes(partner)||!['pending','sent_supplier','sent_agency','processing','failed'].includes(r.status))return null;
  return {id:partner+':'+clean(id,120),partner,reference,date,status:r.status,totalHT:money(r.totalHT),items:itemsFrom(r.items,x=>item(x.reference,x.name,x.quantity,x.unit))};
}
function fromBilt(id,record,clientId){
  if(record.clientId!==clientId)return null;
  const status={pending_approval:'pending',processing:'processing',sent:'sent_supplier',send_error:'failed'}[record.status];
  return orderRow(id,'bilt',{date:record.createdAtIso||record.createdAt,reference:id,status,totalHT:record.totalFinal,
    items:itemsFrom(record.items?.length?record.items:record.rawItems,x=>item(x.ref,x.name,x.quantity,/^kit$/i.test(x.minUnit)||x.ref==='BSA203'?'kit':'carton'))});
}
function fromElios(id,record,clientId){
  if(record.clientId!==clientId||record.status!=='envoyee'||!['commande_elios','commande_elios_schema'].includes(record.requestType)||!record.mailMessageId)return null;
  return orderRow(id,'elios',{date:record.submittedAt,reference:id,status:'sent_supplier',totalHT:record.commande?.totalHT,
    items:itemsFrom(record.commande?.items,x=>item(x.ref,x.kind||x.format,x.boxes,'carton'))});
}
function fromRandal(id,record,clientId){
  if(record.owner!=='client:'+clientId||record.status!=='validated'||!record.orderMessageId||!record.validatedAt)return null;
  return orderRow(id,'randal',{date:record.validatedAt,reference:record.number,status:'sent_agency',items:[item('',record.title||'Composition RANDAL',1,'projet')]});
}
async function recordOrder(db,clientId,partner,sourceKey,data){
  if(typeof clientId!=='string'||!clientId||clientId==='admin'||!clean(sourceKey,180))return false;
  const id=createHash('sha256').update(JSON.stringify([clientId,partner,sourceKey])).digest('hex');
  const row=orderRow(id,partner,{...data,date:data.date||new Date()});
  if(!row)return false;
  try{
    await db.collection(HISTORY).doc(id).create({...row,clientId,sourceKey:clean(sourceKey,180)});
    return true;
  }catch(e){if([6,'already-exists'].includes(e?.code))return true;console.error('LRF client order history persistence',partner,e?.code||'write-failed');return false;}
}
function period(input,now=new Date()){
  const today=parisDay(now);
  const lastYear=new Date(Date.UTC(now.getUTCFullYear()-1,now.getUTCMonth(),now.getUTCDate())).toISOString().slice(0,10);
  const from=input.from||lastYear,to=input.to||today;
  const validate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&iso(value)?.slice(0,10)===value;
  if(!validate(from)||!validate(to)||from>to)throw Error('Choisissez une période valide.');
  if(input.partner&&!PARTNERS.includes(input.partner))throw Error('Fabricant inconnu.');
  return {from,to,partner:input.partner||''};
}
function totalsByPartner(rows){
  const summary=new Map();
  for(const row of rows){
    if(row.status!=='sent_supplier')continue;
    const value=summary.get(row.partner)||{partner:row.partner,sent:0,priced:0,cents:0};
    value.sent++;
    if(typeof row.totalHT==='number'&&Number.isFinite(row.totalHT)){
      value.priced++;
      value.cents+=Math.round(row.totalHT*100);
    }
    summary.set(row.partner,value);
  }
  return [...summary.values()].map(({cents,...row})=>({...row,totalHT:row.priced?cents/100:null}));
}
function monthlyByPartner(rows){
  const months=new Map();
  for(const row of rows){
    if(row.status!=='sent_supplier')continue;
    const month=parisDay(row.date).slice(0,7);
    if(!months.has(month))months.set(month,[]);
    months.get(month).push(row);
  }
  return [...months.entries()].sort(([a],[b])=>b.localeCompare(a))
    .flatMap(([month,orders])=>totalsByPartner(orders).map(row=>({month,...row})));
}
module.exports={monthlyByPartner,totalsByPartner,HISTORY,PARTNERS,orderRow,fromBilt,fromElios,fromRandal,recordOrder,period,parisDay};
