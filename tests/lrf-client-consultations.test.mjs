import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import historyCore from '../functions/client-order-history-core.cjs';
const api=readFileSync(new URL('../functions/lrf-analytics.js',import.meta.url),'utf8');
const ui=readFileSync(new URL('../assets/js/analyse-clients-lrf.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../analyse-clients-lrf.html',import.meta.url),'utf8');
const model=readFileSync(new URL('../assets/js/analyse-client-report-model.mjs',import.meta.url),'utf8');
const now=Date.now()-1000000;
const client1={id:'a',codeClient:'LRF-12345',societe:'Client de test'};
const client2={id:'b',codeClient:'LRF-12346',societe:'Autre client'};
const fake=(offset,action,extra={})=>({clientId:'a',createdAt:new Date(now+offset).toISOString(),action,sessionId:'A',...extra});
const rows=[
 fake(0,'session_start'),fake(5000,'page_view'),
 fake(10000,'stock_view',{productRef:'IT-0060',productName:'Icon 60×90',partner:'elios'}),
 fake(40000,'product_view',{productRef:'IT-0060',productName:'Icon 60×90',partner:'ELIOS'}),
 fake(60000,'stock_view',{productRef:'IT-0060',partner:'elios'}),
 fake(20000,'session_start',{sessionId:'A2'}),
 fake(70000,'page_view',{sessionId:'A2'}),
 fake(250000,'stock_view',{productName:'Disponibilités & commande ELIOS',partner:'elios'}),
 fake(260000,'page_view',{sessionId:''}),
 fake(265000,'stock_view',{clientId:'b',productRef:'OTHER',partner:'elios'})
];
async function http(events, {body={},email='jerome@leroyfactory.fr',anonymous=false}={}) {
 let queries=0;
 const db={collection(name){
  queries++;
  const rs=name==='clients'?[client1,client2]:name==='lrf_client_events'?events:[];
  const query={where(){return query},orderBy(){return query},select(){return query},limit(){return query},async get(){return {size:rs.length,forEach(fn){rs.forEach((value,i)=>fn({id:value.id||String(i),data:()=>value}))}}}};
  return query;
 }};
 const firestore=()=>db;firestore.Timestamp={fromMillis:x=>x};
 const module={exports:{}};
 vm.runInNewContext(api,{module,console,require(name){
  if(name==='firebase-admin')return {firestore};
  if(name==='firebase-functions/v2/https')return {onRequest:(_,handler)=>handler};
  if(name==='./auth')return {requireAgent:async(_,res)=>anonymous?(res.status(401).json({success:false}),null):({email})};
  if(name==='./pro-session')return {};
  if(name==='./lrf-analytics-core')return {EVENTS:'lrf_client_events',SUMMARIES:'analytics'};
  if(name==='./client-order-history-core.cjs')return historyCore;
  throw Error(name);
 }});
 let status=200,value;
 const res={set(){return res},status(v){status=v;return res},json(v){value=JSON.parse(JSON.stringify(v));return res}};
 await module.exports.getLrfAnalytics({method:'POST',headers:{origin:'https://leroyfactory.fr'},body:{period:'30d',...body}},res);
 return {status,value,queries};
}
test('client data comes from full selected event set, not the global timeline',async()=>{
 const noise=Array.from({length:1201},(_,i)=>fake(500000+i,'page_view',{clientId:'b',sessionId:''}));
 const {status,value}=await http([...noise,...rows]);
 assert.equal(status,200);
 assert.equal(value.timeline.some(e=>e.clientId==='a'),false);
 const a=value.clients.find(c=>c.id==='a').consultationDetails;
 assert.equal(a.items.length,1);
 assert.equal(a.items[0].ref,'IT-0060');
 assert.equal(a.items[0].name,'Icon 60×90');
 assert.equal(a.items[0].stockViews,2);
 assert.equal(a.items[0].productViews,1);
 assert.equal(a.unidentifiedStocks,1);
 assert.equal(a.estimatedSeconds,70);
 assert.equal(JSON.stringify(a).includes('sessionId'),false);
 assert.equal(value.clients.find(c=>c.id==='b').consultationDetails.items.some(i=>i.ref==='IT-0060'),false);
});
test('single isolated visit, historical events without a session and filtered queries do not invent duration',async()=>{
 const x=await http([rows[2],rows[7],rows[8]]);
 assert.equal(x.value.clients.find(c=>c.id==='a').consultationDetails.estimatedSeconds,null);
 const y=await http(rows,{body:{action:'stock_view'}});
 const d=y.value.clients.find(c=>c.id==='a').consultationDetails;
 assert.equal(d.estimatedSeconds,null);
 assert.equal(d.estimateStatus,'filtered');
 assert.equal(d.items[0].stockViews,2);
});
test('unauthenticated requests and other agents cannot read existing events',async()=>{
 for(const [args,code] of [[{anonymous:true},401],[{email:'autre@example.test'},403]]){
  const r=await http(rows,args);
  assert.equal(r.status,code);
  assert.equal(r.queries,0);
 }
});
test('card and drawer show estimates and references safely, with an old-server fallback',()=>{
 const code=ui.slice(ui.indexOf('function formatEstimate('),ui.indexOf('function renderClients('));
 const esc=String.raw`v=>String(v??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[c])`;
 const box=vm.runInNewContext(code+'\n({clientCard,consultationMarkup})',{
  esc:vm.runInNewContext(esc), interestFor:()=>'-', summaryFor:()=>'', fmtDate:()=>'',partnerLabel:x=>x,clientTurnoverMarkup:()=>'',eliosReport:null,randalFigures:null
 });
 const d={estimatedSeconds:65,identifiedCount:1,items:[{ref:'EL-1',name:'<script>test</script>',stockViews:1,lastAt:1}]};
 const c={id:'a',societe:'Compte test',consultationDetails:d};
 assert.match(box.clientCard(c),/Dernier produit consulté.*EL-1/);
 assert.match(box.clientCard(c),/1 min 5 s/);
 assert.match(box.consultationMarkup(d),/Réf\. EL-1/);
 assert.match(box.consultationMarkup(d),/1 consultation de stock/);
 assert.match(box.consultationMarkup(d),/&lt;script&gt;/);
 assert.doesNotMatch(box.consultationMarkup(d),/<script>/);
 assert.match(box.consultationMarkup(null),/indisponible/);
 assert.match(html,/id="lrf-detail-consultations"/);
});
