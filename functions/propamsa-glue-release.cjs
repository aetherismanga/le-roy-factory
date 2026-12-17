'use strict';

const GLUE_EFFECTIVE_DATE='2027-02-01';
const GLUE_ACTIVATION_UTC=Date.parse('2027-01-31T23:00:00.000Z'); // Minuit à Paris, en hiver.
const GLUE_SOURCE=Object.freeze({
  storagePath:'private-tariffs/propamsa/colles-2027-e4849b1f0375.json',
  contentType:'application/json',
  driveId:'13BIvgCneurhJdLt8qkMgeQJ9HUfC0IG_',
  pdfSha256:'e4849b1f03758b6cda51be186514832393eff8659fbdf86304d20218b5c3c348'
});
const validCents=x=>Number.isSafeInteger(x)&&x>0&&x<=10000000;
function indexGlue2027(data){
  if(data?.version!==1||data.effectiveDate!==GLUE_EFFECTIVE_DATE||data.currency!=='EUR'||!Array.isArray(data.rows)||data.rows.length!==25)throw Error('Index colles Molins 2027 non conforme.');
  const index=new Map();
  for(const entry of data.rows){
    if(!Array.isArray(entry)||entry.length!==3)throw Error('Ligne colles Molins non conforme.');
    const [ref,previous,next]=entry;
    if(!/^P\d{4}$/.test(ref)||index.has(ref)||!validCents(previous)||(next===null?ref!=='P1171':!validCents(next)))throw Error('Référence colles Molins non conforme.');
    index.set(ref,{previous,next});
  }
  if(index.get('P1171')?.next!==null)throw Error('Référence sans nouveau tarif non signalée.');
  return index;
}
const net=(listCents,rate)=>Math.floor((listCents*rate+50)/100);
function updateGlueRows(baseRows,index){
  const dated=new Set(), unpriced=[];
  const rows=baseRows.flatMap(row=>{
    const [ref,,group,cents]=row;
    if(group!=='colle')return [row];
    if(dated.has(ref))throw Error('Deux lignes de colle pour la même référence.');
    dated.add(ref);
    const price=index.get(ref);
    if(!price||price.next===null){unpriced.push(ref);return [];}
    const factors=[];
    // Derive the existing whole-percentage multiplier only if it reproduces the
    // validated private 2026 net exactly. Never store or return supplier rebates.
    for(let factor=1;factor<=100;factor++)if(net(price.previous,factor)===cents)factors.push(factor);
    if(factors.length!==1){unpriced.push(ref);return [];}
    return [[row[0],row[1],row[2],net(price.next,factors[0]),row[4]]];
  });
  return {rows,unpriced,glueCount:dated.size-unpriced.length};
}
module.exports={GLUE_EFFECTIVE_DATE,GLUE_ACTIVATION_UTC,GLUE_SOURCE,indexGlue2027,updateGlueRows};
