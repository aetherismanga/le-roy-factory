'use strict';
const RECIPIENTS=Object.freeze(['alessio@viewceramiche.com','maura@viewceramiche.com']);
const ORIGINS=new Set(['https://leroyfactory.fr','https://www.leroyfactory.fr']);
const text=(value,length)=>String(value??'').trim().slice(0,length);
const oneLine=(value,length)=>text(value,length).replace(/[\r\n]/g,' ');
const failure=(message,status=400)=>Object.assign(Error(message),{status});
const norm=value=>text(value,120).toLowerCase().replace(/[^a-z0-9]/g,'');
const asArea=value=>(text(value,100).match(/\d+(?:[,.]\d+)?/g)||[]).reduce((sum,part)=>sum+Number(part.replace(',','.')),0);
const formatArea=value=>value.toLocaleString('fr-FR',{maximumFractionDigits:2});
function checkedRequest(body,registry){
 const requestId=text(body?.requestId,60),items=body?.items;
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestId)||!Array.isArray(items)||!items.length||items.length>30)throw failure('Demande VIEW incomplète.');
 if(typeof(body.comment??'')!=='string'||(body.comment||'').length>1800)throw failure('Le commentaire dépasse 1 800 caractères.');
 const seen=new Set(),rows=[];
 for(const raw of items){
  const id=text(raw?.id,70);
  if(!Object.hasOwn(registry,id)||seen.has(id))throw failure('Référence VIEW inconnue ou en double.');
  const item=registry[id];seen.add(id);
  if(item.unavailable)throw failure('Un lot sélectionné est réservé ou vendu. Retournez à la liste pour actualiser la sélection.',409);
  const area=asArea(item.qty),perPallet=item.m2Pal;
  const mode=item.promo?'palette':raw.mode;
  if(mode!=='lot'&&mode!=='palette')throw failure('Choisissez un mode de demande valide.');
  const pallets=mode==='palette'?raw.palettes:0;
  if(mode==='palette'&&(!Number.isInteger(pallets)||pallets<1||pallets>250||(!item.promo&&(!(perPallet>0)||area<=2*perPallet||pallets>Math.floor(area/perPallet)))))throw failure('Nombre de palettes invalide pour cette référence.');
  rows.push({id,mode,pallets,...item});
 }
 const promo=rows.filter(row=>row.promo);
 if(promo.length&&promo.reduce((sum,row)=>sum+row.pallets,0)<2)throw failure('La promotion Tibur s’applique à partir de deux palettes.');
 return {requestId,rows,comment:text(body.comment,1800)};
}
function customer(identity){
 if(identity?.agent?.uid)return {key:'agent:'+identity.agent.uid,name:'LE ROY FACTORY',email:oneLine(identity.agent.email,120)};
 const c=identity?.client;
 if(!c?.id||!/^LRF-\d{5}$/.test(text(c.codeClient,30)))throw failure('Connectez-vous avec un compte LRF pour envoyer la demande.',401);
 if(!Array.isArray(c.partenaires)||!c.partenaires.some(p=>['view','viewceramica','viewceramiche'].includes(norm(p))))throw failure('Ce compte n’a pas accès aux demandes VIEW.',403);
 const email=oneLine(c.email||c.mail||c.eMail,120);
 return {key:'client:'+c.id,name:oneLine(c.societe||'Client professionnel',120),email:/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)?email:'',code:oneLine(c.codeClient,30),dep:oneLine(c.departement,10)};
}
function requestMail(request,from){
 const lines=request.rows.map((r,i)=>{
  const headline=(i+1)+'. '+(r.promo?'Promo Tibur 1er choix':r.series+' '+r.name)+' · '+r.format+' ('+(r.ref||r.id.toUpperCase())+')';
  const quantity=r.mode==='palette'?r.pallets+' palette(s) · env. '+formatArea(r.pallets*r.m2Pal)+' m²':'lot complet · stock annoncé '+r.qty;
  return headline+'\n   Quantité souhaitée : '+quantity;
 });
 return {from:'LE ROY FACTORY <jerome@leroyfactory.fr>',to:[...RECIPIENTS],...(from.email?{replyTo:from.email}:{}),subject:'Demande de blocage VIEW — '+from.name+' — '+request.requestId,
 text:['Bonjour Alessio, bonjour Maura,','','Pouvez-vous confirmer la disponibilité, les conditions d’enlèvement ou d’expédition et la possibilité de bloquer les lots suivants ?','',...lines,'','Client : '+from.name,...(from.code?['Code LRF : '+from.code]:[]),...(from.dep?['Département : '+from.dep]:[]),...(from.email?['Contact : '+from.email]:[]),...(request.comment?['','Commentaire : '+request.comment]:[]),'','Référence de demande : '+request.requestId,'','Cette demande ne vaut pas réservation.','LE ROY FACTORY'].join('\n')};
}
function createHandler({registry,authenticate,reserve,complete,send}){
 return async(req,res)=>{
  const origin=String(req.headers?.origin||'');
  if(origin&&!ORIGINS.has(origin))return res.status(403).json({success:false,error:'Origine non autorisée.'});
  if(origin)res.set('Access-Control-Allow-Origin',origin);
  res.set('Vary','Origin');res.set('Access-Control-Allow-Headers','Content-Type, Authorization');
  res.set('Access-Control-Allow-Methods','POST, OPTIONS');res.set('Cache-Control','no-store');
  if(req.method==='OPTIONS')return res.status(204).send('');
  if(req.method!=='POST')return res.status(405).json({success:false,error:'Méthode non autorisée.'});
  try{
   const from=customer(await authenticate(req,req.body||{})),request=checkedRequest(req.body,registry);
   const id=from.key+':'+request.requestId;
   const state=await reserve(id,from.key,JSON.stringify({rows:request.rows,comment:request.comment}));
   if(state==='accepted')return res.json({success:true,requestId:request.requestId,status:'smtp_accepted',repeated:true});
   const info=await send(requestMail(request,from));
   const accepted=(Array.isArray(info?.accepted)?info.accepted:[]).map(v=>String(v).toLowerCase());
   if(!RECIPIENTS.every(address=>accepted.includes(address)))throw failure('L’envoi complet n’a pas été confirmé. Conservez la référence avant de contacter l’agence.',502);
   await complete(id,info?.messageId);
   return res.json({success:true,requestId:request.requestId,status:'smtp_accepted'});
  }catch(error){
   if(!error.status)console.error('viewLotsRequest:',error?.code||error?.message);
   return res.status(error.status||502).json({success:false,error:error.status?error.message:'Transmission non confirmée. Conservez la référence et contactez l’agence avant de renvoyer.'});
  }
 };
}
module.exports={RECIPIENTS,checkedRequest,customer,requestMail,createHandler,failure};
