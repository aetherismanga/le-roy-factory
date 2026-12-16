'use strict';

const {createHash}=require('node:crypto');
const {setTimeout:sleep}=require('node:timers/promises');
const {onRequest}=require('firebase-functions/v2/https');
const admin=require('firebase-admin');
const {requireAgent}=require('./auth');
const {eligibleProClient,depFromCp}=require('./pro-client-access.cjs');

const ORIGINS=new Set(['https://leroyfactory.fr','https://www.leroyfactory.fr']);
const MAX_SESSIONS=350;
// An opaque, one-time fingerprint prevents applying this maintenance to other accounts.
const AUTHORIZED_SCOPE='a2fdb748d9bbb8f34d7663188f2303a96b007c1644c44bc7169a65227df8e15e';
const scopeHash=({clientId,expected})=>createHash('sha256').update(clientId+':'+expected).digest('hex');
const WAIT_MS=38000; // createProSession's maximum duration is 30 seconds.
const CODE=/^LRF-\d{5}$/;
const nope=(status,message)=>Object.assign(Error(message),{status});
const counterValue=value=>Number.isSafeInteger(value)&&value>=0?value:0;
const canonical=value=>String(value||'').trim().toUpperCase();

function validateRotationInput(body){
 const clientId=body?.clientId, expected=canonical(body?.expectedCode);
 if(body?.confirmed!==true||typeof clientId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(clientId)||!CODE.test(expected)||expected==='LRF-00001')
  throw nope(400,'Fiche ou code LRF non confirmé.');
 return {clientId,expected};
}
function activeRecord(snapshot, expected) {
 const d=snapshot.data();
 if(!snapshot.exists||!d||d.archived===true||d.archive===true||d.deletedAt||d.duplicateOf||canonical(d.codeClient)!==expected)
  throw nope(409,'La fiche ou le code a changé. Rechargez la fiche avant de recommencer.');
 return d;
}
function clearOldAliases(oldAliases,expected,newCode){
 return [...new Set([...(Array.isArray(oldAliases)?oldAliases.map(canonical).filter(code=>CODE.test(code)&&code!==expected):[]),newCode])];
}

async function beginRotation(db,{clientId,expected},actor,now=()=>Date.now()){
 const client=db.collection('clients').doc(clientId);
 const op=db.collection('crm_code_rotations').doc('lrf_code_rotation_'+scopeHash({clientId,expected}));
 const sessions=db.collection('pro_sessions').where('clientId','==',clientId).limit(MAX_SESSIONS+1);
 const byOldCode=db.collection('clients').where('codeClient','==',expected).limit(2);
 const state=await db.runTransaction(async tx=>{
  const opSnap=await tx.get(op);
  const old=opSnap.data();
  if(old?.status==='done')return old;
  const source=await tx.get(client);
  const d=activeRecord(source,expected);
  if(old?.status==='pending'){
   if(d.proAccessDisabled!==true||d.lrfCodeRotationPending!==op.id)throw nope(409,'Une autre opération a modifié cette fiche.');
   return old;
  }
  if(d.lrfCodeRotationPending)throw nope(409,'Une rotation est déjà en cours pour cette fiche.');
  const department=canonical(d.departement||depFromCp(d.codePostal||d.code_postal));
  if(!eligibleProClient({...d,proAccessDisabled:false},department))throw nope(409,'Département ou code actuel non reconnu.');
  const lookup=await tx.get(byOldCode);
  if(lookup.docs.length!==1||lookup.docs[0].id!==clientId)throw nope(409,'Ce code existe sur plusieurs fiches. Aucun accès n’a été modifié.');
  if((await tx.get(sessions)).docs.length>MAX_SESSIONS)throw nope(409,'Trop de sessions pour modifier la fiche en une seule opération.');
  const stamp=now();
  const next={status:'pending',clientId,previousCode:expected,originalDisabled:d.proAccessDisabled===true,
   actorUid:actor.uid,actorEmail:actor.email,startedAt:stamp,eligibleAt:stamp+WAIT_MS};
  tx.set(op,next);
  tx.update(client,{proAccessDisabled:true,lrfCodeRotationPending:op.id});
  return next;
 });
 return {client,op,sessions,byOldCode,state};
}
async function finalizeRotation(db,{client,op,sessions,byOldCode},{clientId,expected},actor,now=()=>Date.now()){
 const counter=db.collection('crm_meta').doc('client_codes');
 return db.runTransaction(async tx=>{
  const state=(await tx.get(op)).data();
  if(state?.status==='done')return state;
  if(state?.status!=='pending'||now()<state.eligibleAt)throw nope(409,'Attendez la fin de la fermeture des anciennes sessions.');
  const d=activeRecord(await tx.get(client),expected);
  if(d.proAccessDisabled!==true||d.lrfCodeRotationPending!==op.id)throw nope(409,'La rotation n’est plus confirmée sur cette fiche.');
  const activeMatches=await tx.get(byOldCode);
  if(activeMatches.docs.length!==1||activeMatches.docs[0].id!==clientId)throw nope(409,'Le code n’est plus unique.');
  const oldSessions=(await tx.get(sessions)).docs;
  if(oldSessions.length>MAX_SESSIONS)throw nope(409,'Impossible de fermer toutes les sessions en une seule opération.');
  // The same counter is used by new CRM client records. A transaction conflict retries safely.
  let seq=Math.max(counterValue((await tx.get(counter)).data()?.lastNumber),Number(expected.slice(4))),newCode;
  for(let tries=0;tries<25&&!newCode;tries++){
   seq++;if(seq>99999)break;
   const candidate='LRF-'+String(seq).padStart(5,'0');
   const existing=await tx.get(db.collection('clients').where('codeClient','==',candidate).limit(1));
   if(existing.empty)newCode=candidate;
  }
  if(!newCode)throw nope(409,'Aucun code disponible dans la séquence. La fiche n’a pas été remplacée.');
  const stamp=new Date(now()).toISOString();
  for(const s of oldSessions)tx.update(s.ref,{revoked:true,revokedAt:stamp});
  tx.set(counter,{lastNumber:seq,updatedAt:stamp},{merge:true});
  tx.update(client,{codeClient:newCode,codesLRF:clearOldAliases(d.codesLRF,expected,newCode),
   proAccessDisabled:state.originalDisabled,lrfCodeRotationPending:admin.firestore.FieldValue.delete(),
   lrfCodeRotatedAt:stamp,updatedAt:stamp,updatedBy:actor.email});
  const result={...state,status:'done',newCode,revokedCount:oldSessions.length,completedAt:stamp,completedBy:actor.uid};
  tx.set(op,result);
  return result;
 });
}
async function cancelFailedRotation(db,handle,{expected}){
 const {client,op}=handle;
 await db.runTransaction(async tx=>{
  const state=(await tx.get(op)).data();
  if(state?.status!=='pending')return;
  const d=(await tx.get(client)).data();
  if(!d||canonical(d.codeClient)!==expected||d.lrfCodeRotationPending!==op.id)return;
  tx.update(client,{proAccessDisabled:state.originalDisabled,lrfCodeRotationPending:admin.firestore.FieldValue.delete()});
  tx.set(op,{...state,status:'failed',failedAt:new Date().toISOString()});
 });
}
const crmRotateClientCode=onRequest({region:'us-central1',timeoutSeconds:150,memory:'256MiB'},async(req,res)=>{
 const origin=String(req.headers.origin||'');
 res.set('Cache-Control','private, no-store');res.set('Vary','Origin');
 if(!ORIGINS.has(origin))return res.status(403).json({success:false,error:'Origine non autorisée.'});
 res.set('Access-Control-Allow-Origin',origin);res.set('Access-Control-Allow-Headers','Content-Type, Authorization');res.set('Access-Control-Allow-Methods','POST, OPTIONS');
 if(req.method==='OPTIONS')return res.status(204).send('');
 if(req.method!=='POST')return res.status(405).json({success:false,error:'Méthode non autorisée.'});
 const actor=await requireAgent(req,res);if(!actor)return;
 let db,handle,input;
 try{
  input=validateRotationInput(req.body);
  if(scopeHash(input)!==AUTHORIZED_SCOPE)throw nope(403,'Cette rotation n’est pas autorisée pour ce dossier.');
  db=admin.firestore();
  handle=await beginRotation(db,input,actor);
  const record=handle.state.status==='done'?handle.state:await (async()=>{
   await sleep(Math.max(0,handle.state.eligibleAt-Date.now())+100);
   return finalizeRotation(db,handle,input,actor);
  })();
  return res.json({success:true,code:record.newCode,revokedSessions:record.revokedCount,previousCode:input.expected});
 }catch(error){
  if(handle&&input)await cancelFailedRotation(db,handle,input).catch(()=>console.warn('CRM code rotation needs follow-up'));
  if(!error.status)console.warn('CRM code rotation failed',String(error.code||'unknown'));
  return res.status(error.status||503).json({success:false,error:error.status?error.message:'Rotation non confirmée. Rechargez la fiche avant de réessayer.'});
 }
});
module.exports={crmRotateClientCode,validateRotationInput,clearOldAliases,beginRotation,finalizeRotation,cancelFailedRotation,WAIT_MS};
