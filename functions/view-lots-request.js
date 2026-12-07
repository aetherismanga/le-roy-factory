'use strict';
const {onRequest}=require('firebase-functions/v2/https');
const admin=require('firebase-admin');
const nodemailer=require('nodemailer');
const {createHash}=require('node:crypto');
const {clientFromSessionToken}=require('./pro-session');
const {getAgentFromRequest}=require('./auth');
const {createHandler,failure}=require('./view-lots-request-core.cjs');
const registry=require('./view-lots-request-registry.json');
const db=admin.firestore();
const hash=value=>createHash('sha256').update(value).digest('hex');
const delivery=id=>db.collection('view_lots_request_deliveries').doc(hash(id));
async function authenticate(req,body){
 if(req.headers?.authorization)return {agent:await getAgentFromRequest(req)};
 if(typeof body.sessionToken!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(body.sessionToken))return null;
 return await clientFromSessionToken(body.sessionToken,{renew:false});
}
async function reserve(id,principal,canonical){
 const now=Date.now(),ref=delivery(id),signature=hash(canonical);
 const limit=db.collection('view_lots_request_limits').doc(hash(principal+':'+Math.floor(now/3600000)));
 return db.runTransaction(async tx=>{
  const prior=(await tx.get(ref)).data();
  if(prior){
   if(prior.signature!==signature)throw failure('Cette référence correspond à une autre demande.',409);
   if(prior.status==='accepted')return 'accepted';
   throw failure('Demande déjà en cours ou résultat indéterminé. Contactez l’agence avec cette référence.',409);
  }
  const count=Number((await tx.get(limit)).data()?.count||0);
  if(count>=8)throw failure('Limite d’envoi atteinte. Réessayez dans une heure.',429);
  tx.set(limit,{count:count+1,expiresAt:admin.firestore.Timestamp.fromMillis(now+86400000)});
  tx.set(ref,{signature,status:'sending',createdAt:admin.firestore.FieldValue.serverTimestamp()});
  return 'reserved';
 });
}
async function complete(id,messageId){await delivery(id).update({status:'accepted',messageId:String(messageId||'').slice(0,200),updatedAt:admin.firestore.FieldValue.serverTimestamp()});}
async function send(mail){
 const pass=process.env.SMTP_PASSWORD_JEROME;
 if(!pass)throw failure('Service de messagerie momentanément indisponible.',503);
 return nodemailer.createTransport({host:'ssl0.ovh.net',port:465,secure:true,auth:{user:'jerome@leroyfactory.fr',pass},connectionTimeout:15000,greetingTimeout:12000,socketTimeout:25000}).sendMail(mail);
}
exports.viewLotsRequest=onRequest({region:'us-central1',timeoutSeconds:60,memory:'256MiB',secrets:['SMTP_PASSWORD_JEROME']},createHandler({registry,authenticate,reserve,complete,send}));
