'use strict';
const {withSent,copyToAgency}=require('../account-invitation-mail.cjs');
async function findOriginal(imap,recipient,time) {
  const when=Date.parse(time);
  if (!Number.isFinite(when)||!recipient||!/^[^\s@]+@[^\s@]+$/.test(recipient)) throw new Error('Destinataire et date ISO requis');
  const ids=await imap.search({since:new Date(when-86400000),before:new Date(when+86400000),to:recipient.toLowerCase()},{uid:true});
  if (!Array.isArray(ids)||!ids.length) throw new Error('Aucun candidat');
  const matches=[];
  for(const uid of ids){
    const mail=await imap.fetchOne(uid,{envelope:true,internalDate:true},{uid:true});
    const e=mail?.envelope;
    if(e?.subject==='Mise à jour de votre compte LE ROY FACTORY' &&
      e.from?.[0]?.address?.toLowerCase()==='jerome@leroyfactory.fr' &&
      e.to?.length===1 && e.to[0].address.toLowerCase()===recipient.toLowerCase() &&
      Math.abs(+mail.internalDate-when)<=120000) matches.push(uid);
  }
  if(matches.length!==1) throw new Error('Original absent ou ambigu');
  const mail=await imap.fetchOne(matches[0],{source:true,internalDate:true},{uid:true});
  if(!mail?.source)throw new Error('Original illisible');
  return mail;
}
async function recover(){
  const mail=await withSent('ssl0.ovh.net','jerome@leroyfactory.fr',process.env.SMTP_PASSWORD_JEROME,imap=>findOriginal(imap,process.env.RECOVERY_TO,process.env.RECOVERY_AT));
  await copyToAgency(mail.source,mail.internalDate,process.env.GMAIL_AGENCY_APP_PASSWORD);
  console.log('Original vérifié dans Envoyés Gmail');
}
if(require.main===module)recover().catch(()=>{console.error('Récupération non confirmée. Aucun envoi SMTP.');process.exitCode=1;});
module.exports={findOriginal};
