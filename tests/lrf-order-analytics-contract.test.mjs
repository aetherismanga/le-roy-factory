import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import historyCore from '../functions/client-order-history-core.cjs';

const apiSource=readFileSync(new URL('../functions/lrf-analytics.js',import.meta.url),'utf8');
const uiSource=readFileSync(new URL('../assets/js/analyse-clients-lrf.js',import.meta.url),'utf8');
const browserSource=readFileSync(new URL('../assets/js/lrf-order-analytics-accuracy.js',import.meta.url),'utf8');
const snapshot=rows=>({size:rows.length,forEach:visit=>rows.forEach((row,index)=>visit({id:row.id||`event-${index}`,data:()=>row}))});

const client={id:'client-1',codeClient:'LRF-12345',societe:'Société de test',ville:'Test',departement:'34'};
const client2={id:'client-2',codeClient:'LRF-12346',societe:'Deuxième test',ville:'Test',departement:'30'};
async function analytics(events, {bilt=[],body={},unavailable=false,role='jerome@leroyfactory.fr',includeProbe=false}={}) {
  const calls=[];
  const db={collection(name){
    calls.push(name);
    let rows=name==='clients'?[client,client2]:name==='lrf_client_events'?events:name==='bilt_orders'?bilt:[];
    const query={
      where(field,op,value){
        if(name==='bilt_orders') rows=rows.filter(row=>{const target=new Date(row[field]).getTime();return op==='>='?target>=value:target<=value;});
        return query;
      },
      orderBy(){return query;},select(){return query;},limit(n){if(name==='bilt_orders')rows=rows.slice(0,n);return query;},
      async get(){if(name==='bilt_orders'&&unavailable)throw Error('fixture-read-unavailable');return snapshot(rows);}
    };
    return query;
  }};
  const firestore=()=>db;
  firestore.Timestamp={fromMillis:ms=>ms};
  const module={exports:{}};
  vm.runInNewContext(apiSource,{module,console,require(name){
    if(name==='firebase-admin')return {firestore};
    if(name==='firebase-functions/v2/https')return {onRequest:(options,handler)=>handler};
    if(name==='./auth')return {requireAgent:async(_,res)=>role?{email:role}:(res.status(401).json({success:false}),null)};
    if(name==='./pro-session')return {clientFromSessionToken:async()=>null};
    if(name==='./lrf-analytics-core')return {EVENTS:'lrf_client_events',SUMMARIES:'lrf_client_analytics'};
    if(name==='./client-order-history-core.cjs')return historyCore;
    throw Error(name);
  }});
  let result,status=200;
  const res={set(){return res;},status(n){status=n;return res;},send(){return res;},json(value){result=JSON.parse(JSON.stringify(value));return res;}};
  await module.exports.getLrfAnalytics({method:'POST',headers:{origin:'https://leroyfactory.fr'},body:{period:'30d',...body}},res);
  if(includeProbe)return {result,status,calls};
  assert.equal(result?.success,true);
  return result;
}
const event=(id,source,extras={})=>({id,clientId:'client-1',action:'order_view',source,partner:'elios',createdAt:new Date(Date.now()-1000).toISOString(),...extras});

async function sanitized(payload) {
  const window={fetch:async()=>new Response(JSON.stringify(payload),{headers:{'Content-Type':'application/json'}})};
  vm.runInNewContext(browserSource,{window,Response});
  return (await window.fetch('https://example.test/getLrfAnalytics')).json();
}

test('only explicit completed-order markers enter totals and scores; views/ambiguous words do not',async()=>{
  const result=await analytics([
    event('unknown','site-public'),event('missing',undefined),event('negative','not-sent'),event('substring','unsuccessful'),
    event('sent','order-sent'),event('confirmed','order-confirmed')
  ]);
  assert.equal(result.general.orders,2);
  assert.equal(result.clients[0].orderViews,2);
  assert.equal(result.orders.length,2);
  assert.equal(result.orderAnalytics.unconfirmedOrderEvents,4);
  assert.ok(result.orders.every(e=>['order-sent','order-confirmed'].includes(e.source)));
  const unconfirmedOnly=await analytics([event('view','site-public')]);
  assert.equal(unconfirmedOnly.general.orders,0);
  assert.equal(unconfirmedOnly.clients[0].heatScore,0);
});

test('an order identity deduplicates repeats without merging distinct orders for one product',async()=>{
  const result=await analytics([
    event('first','order-confirmed',{orderId:'order-1',productRef:'REF-1'}),
    event('repeat','order-confirmed',{orderId:'order-1',productRef:'REF-1'}),
    event('second','order-confirmed',{orderId:'order-2',productRef:'REF-1'}),
    event('legacy-1','order-confirmed',{productRef:'REF-1'}),
    event('legacy-2','order-confirmed',{productRef:'REF-1'})
  ]);
  assert.equal(result.general.orders,4);
  assert.equal(result.orders.filter(e=>e.orderId==='order-1').length,1);
});

test('confirmed orders and authoritative totals survive the chronology limit and browser sanitization',async()=>{
  const pages=Array.from({length:1250},(_,i)=>event(`page-${i}`,'site-public',{action:'page_view'}));
  const result=await analytics([...pages,event('last-order','order-confirmed',{orderId:'order-8'})]);
  assert.equal(result.timeline.length,1200);
  assert.equal(result.timeline.filter(e=>e.action==='order_view').length,0);
  assert.equal(result.orderAnalytics.timelineTruncated,true);
  assert.equal(result.general.orders,1);
  assert.equal(result.orders[0].orderId,'order-8');
  const clean=await sanitized(result);
  assert.equal(clean.general.orders,1);
  assert.equal(clean.clients[0].orderViews,1);
  assert.equal(clean.orders.length,1);
});

test('legacy responses are conservative and disclose missing confirmation sources',async()=>{
  const clean=await sanitized({success:true,general:{orders:3},clients:[{id:'client-1',orderViews:3,heatScore:100,heatLabel:'Très chaud',heatReasons:['3 commandes']}],timeline:[event('one','order-confirmed'),event('missing',undefined),event('no','not-sent')]});
  assert.equal(clean.general.orders,1);
  assert.equal(clean.clients[0].orderViews,1);
  assert.equal(clean.orders.length,1);
  assert.equal(clean.orderAnalytics.incomplete,true);
  assert.equal(clean.orderAnalytics.version,1);
});

const testBilt=(id,extras={})=>({id,clientId:client.id,status:'sent',sentAt:new Date(Date.now()-1000).toISOString(),
  createdAtIso:new Date(Date.now()-42*864e5).toISOString(),items:[{ref:'BSA023',name:'NOX CLIP 2 mm',quantity:4,minUnit:'carton'}],
  totalFinal:334.36,approvalTokenHash:'NOT-EXPOSED',selectedEmail:'private@example.invalid',mailMessageId:'not-exposed',...extras});

test('BILT sent journal is authoritative, no duplicate, no promotion of pending and no invented web visit',async()=>{
  const bad=[
    testBilt('pending-32',{status:'pending_approval'}),
    testBilt('failed-32',{status:'send_error'}),
    testBilt('processing-32',{status:'processing'}),
    testBilt('undated-32',{sentAt:null}),
    testBilt('different-day-32',{sentAt:new Date(Date.now()-31*864e5).toISOString()}),
    testBilt('unlinked-32',{clientId:'unlinked-id'})
  ];
  const web=[
    event('no-track','order-confirmed',{partner:'BILT',orderId:'pending-32'}),
    event('duplicate-track','order-confirmed',{partner:'BILT',orderId:'fixture-bilt-01'}),
    event('duplicate-unlabelled','order-confirmed',{partner:'',orderId:'fixture-bilt-01'}),
    event('different-order','order-sent',{partner:'elios',clientId:client2.id,orderId:'another-order'})
  ];
  const result=await analytics(web,{bilt:[testBilt('fixture-bilt-01'), ...bad]});
  assert.equal(result.general.orders,2);
  assert.equal(result.clients.find(c=>c.id===client.id).orderViews,1);
  const before=await analytics(web);
  const oldClient=before.clients.find(c=>c.id===client.id),currentClient=result.clients.find(c=>c.id===client.id);
  for(const metric of ['lastSeenAt','sessions','views'])assert.equal(currentClient[metric],oldClient[metric]);
  const serverOnly=await analytics([],{bilt:[testBilt('server-only')]});
  const noVisit=serverOnly.clients.find(c=>c.id===client.id);
  assert.equal(noVisit.orderViews,1);
  assert.deepEqual([noVisit.lastSeenAt,noVisit.sessions,noVisit.views,serverOnly.general.activeClients], [0,0,0,0]);
  assert.equal(result.timeline.some(e=>e.clientId===client.id),false);
  const sent=result.orders.find(o=>o.orderId==='fixture-bilt-01');
  assert.equal(sent.source,'bilt-order-journal');assert.equal(sent.actionLabel,'Confirmée dans l’application · transmise à BILT');
  assert.equal(sent.transmissionStatus,'sent_supplier');assert.deepEqual(sent.orderItems,[{reference:'BSA023',name:'NOX CLIP 2 mm',quantity:4,unit:'carton'}]);
  assert.doesNotMatch(JSON.stringify(sent),/private@example|NOT-EXPOSED|334\.36|approvalTokenHash|mailMessageId/);
  const clean=await sanitized(result);
  assert.equal(clean.general.orders,2);assert.equal(clean.orders.length,2);
  for(const entry of bad) assert.ok(!clean.orders.some(row=>row.orderId===entry.id));
  const html=vm.runInNewContext(uiSource.slice(uiSource.indexOf('function orderRow(e){'),uiSource.indexOf('function renderOrders(){'))+'\norderRow(sent)',{sent,esc:v=>String(v),fmtDate:()=>'17/12/2026'});
  assert.match(html,/Confirmée dans l’application.*transmise à BILT/);
  assert.match(html,/4 cartons.*BSA023/);
});
test('BILT read observes the selected partner, role, period and client scope',async()=>{
  const bilt=[testBilt('fixture-a'),testBilt('fixture-b',{clientId:client2.id})];
  const r=await analytics([],{bilt,body:{partner:'BILT',department:'34',clientId:client.id,action:'order_view'},includeProbe:true});
  assert.equal(r.result.general.orders,1);
  assert.deepEqual(r.result.orders.map(row=>row.orderId),['fixture-a']);
  assert.ok(r.result.filters.partners.includes('Bilt'));
  const noBilt=await analytics([],{bilt,body:{partner:'elios'},includeProbe:true});
  assert.equal(noBilt.result.general.orders,0);assert.ok(!noBilt.calls.includes('bilt_orders'));
  const action=await analytics([],{bilt,body:{action:'stock_view'},includeProbe:true});
  assert.equal(action.result.general.orders,0);assert.ok(!action.calls.includes('bilt_orders'));
  for(const [role,status] of [[null,401],['other@example.invalid',403]]){
    const denied=await analytics([],{bilt,role,includeProbe:true});assert.equal(denied.status,status);assert.deepEqual(denied.calls,[]);
  }
});
test('BILT journal failures and limits are disclosed rather than inferred from web markers',async()=>{
  const r=await analytics([event('false-positive','order-confirmed',{partner:'bilt',orderId:'unverified'})],{unavailable:true});
  assert.equal(r.general.orders,0);assert.equal(r.orderAnalytics.biltJournalUnavailable,true);
  const data=Array.from({length:1501},(_,i)=>testBilt('bounded-'+i));
  const limited=await analytics([],{bilt:data});
  assert.equal(limited.general.orders,1500);assert.equal(limited.orderAnalytics.biltJournalLimitReached,true);
  const old=await sanitized({success:true,orderAnalytics:{version:2},general:{orders:1},orders:[{...event('not-a-ledger','bilt-order-journal',{partner:'Bilt'}),transmissionStatus:'sent_supplier',orderId:'untrusted'}]});
  assert.equal(old.orders.length,0);
});
