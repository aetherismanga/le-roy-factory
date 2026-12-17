'use strict';
const {onRequest}=require('firebase-functions/v2/https');
const admin=require('firebase-admin');
const {verifiedAgentClaims}=require('./agent-policy.cjs');
const {findHistoryTarget,lookupTargets}=require('./randal-adviser.cjs');
const {clientFromSessionToken}=require('./pro-session');
const {HISTORY,orderRow,fromBilt,fromElios,fromRandal,period,parisDay,totalsByPartner,monthlyByPartner}=require('./client-order-history-core.cjs');
const db=admin.firestore();
const ORIGINS=new Set(['https://leroyfactory.fr','https://www.leroyfactory.fr']);
const MAX_SCAN=1000;
const feeds=[
  {collection:'bilt_orders',scope:'clientId',group:'bilt',render:fromBilt},
  {collection:'account_requests',scope:'clientId',group:'elios',render:fromElios},
  {collection:'configurator_projects',scope:'owner',group:'randal',render:fromRandal},
  {collection:HISTORY,scope:'clientId',group:'journal',render:(id,r,clientId)=>r.clientId===clientId?orderRow(r.partner==='randal'&&r.sourceKey?r.sourceKey:id,r.partner,r):null}
];
exports.clientOrderHistory=onRequest({region:'us-central1',timeoutSeconds:40,memory:'256MiB'},async(req,res)=>{
  res.set('Cache-Control','private, no-store, max-age=0');res.set('X-Content-Type-Options','nosniff');res.set('Vary','Origin');
  const origin=String(req.headers.origin||'');
  if(origin&&!ORIGINS.has(origin))return res.status(403).json({success:false,error:'Origine non autorisée.'});
  if(origin)res.set('Access-Control-Allow-Origin',origin);
  res.set('Access-Control-Allow-Headers','Content-Type');res.set('Access-Control-Allow-Methods','POST, OPTIONS');
  if(req.method==='OPTIONS')return res.status(204).send('');
  if(req.method!=='POST')return res.status(405).json({success:false,error:'Méthode non autorisée.'});
  const body=req.body||{};
  if(typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>9000)return res.status(400).json({success:false,error:'Requête invalide.'});
  let filters;try{filters=period(body);}catch(e){return res.status(400).json({success:false,error:e.message});}
  try {
    let client;
    if(Object.hasOwn(body,'adminToken')){
      let decoded;
      try {
        if(typeof body.adminToken==='string' && body.adminToken.length<=8192) decoded=await admin.auth().verifyIdToken(body.adminToken,true);
      } catch {}
      if(!verifiedAgentClaims(decoded))return res.status(401).json({success:false,error:'Session administrateur non reconnue.'});
      if(body.action==='lookup'){
        const {client:found,clients}=await lookupTargets(db,body.query);
        return res.json({success:true,clients:(clients||(found?[found]:[])).map(({code,store,city})=>({code,store,city}))});
      }
      client=await findHistoryTarget(db,body.clientCode);
    }else{
      if(body.action==='lookup')return res.status(403).json({success:false,error:'Réservé aux administrateurs.'});
      if(typeof body.sessionToken==='string'&&/^[A-Za-z0-9_-]{43}$/.test(body.sessionToken)){
        client=(await clientFromSessionToken(body.sessionToken,{renew:false}))?.client;
      }
    }
    const clientId=client?.id;
    if(!clientId)return res.status(401).json({success:false,error:'Connectez votre compte professionnel LRF.'});
    const selected=feeds.filter(f=>!filters.partner||f.group==='journal'||f.group===filters.partner);
    const results=await Promise.allSettled(selected.map(async f=>{
      const value=f.scope==='owner'?'client:'+clientId:clientId;
      const records=await db.collection(f.collection).where(f.scope,'==',value).limit(MAX_SCAN+1).get();
      return {partial:records.size>MAX_SCAN,rows:records.docs.slice(0,MAX_SCAN).map(doc=>f.render(doc.id,doc.data(),clientId)).filter(Boolean)};
    }));
    const rows=[],unavailable=[];let partial=false;
    for(const [index,result] of results.entries()){
      if(result.status==='fulfilled'){partial ||= result.value.partial;rows.push(...result.value.rows);}
      else{unavailable.push(selected[index].group);console.error('LRF history source unavailable',selected[index].group);}
    }
    if(unavailable.length===selected.length)return res.status(503).json({success:false,error:'Historique momentanément indisponible.'});
    const unique=new Map();
    for(const row of rows)if(!unique.has(row.id))unique.set(row.id,row);
    const filtered=[...unique.values()].filter(r=>{
      const day=parisDay(r.date);
      return (!filters.partner||r.partner===filters.partner)&&day>=filters.from&&day<=filters.to;
    }).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
    const totalsPartial=partial||!!unavailable.length;
    return res.json({success:true,rows:filtered.slice(0,250),totals:totalsByPartner(filtered),monthly:monthlyByPartner(filtered),totalsPartial,partial:totalsPartial||filtered.length>250,unavailable});
  }catch(e){if([400,404,409].includes(e.status))return res.status(e.status).json({success:false,error:e.message});console.error('LRF private order history unavailable',e.code||e.name);return res.status(503).json({success:false,error:'Historique momentanément indisponible.'});}
});
