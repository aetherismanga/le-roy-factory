'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {GLUE_ACTIVATION_UTC,GLUE_EFFECTIVE_DATE,indexGlue2027,updateGlueRows}=require('../propamsa-glue-release.cjs');
const data={version:1,effectiveDate:GLUE_EFFECTIVE_DATE,currency:'EUR',rows:[
 ['P0001',1000,1030],['P1171',2000,null],
 ...Array.from({length:23},(_,i)=>['P'+String(8510+i).padStart(4,'0'),1200,1230])
]};
test('the 2027 glue schedule starts at midnight in France on 1 February',()=>{
 assert.equal(new Date(GLUE_ACTIVATION_UTC).toISOString(),'2027-01-31T23:00:00.000Z');
 const fmt=new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',day:'2-digit',month:'2-digit',year:'numeric'});
 assert.equal(fmt.format(new Date(GLUE_ACTIVATION_UTC)),GLUE_EFFECTIVE_DATE);
});
test('only adhesive amounts are repriced and a previously applied exact rebate is kept',()=>{
 const old=[['P0001','Example','colle',430,'Sac de 25 kg'],['P1171','Sans nouveau prix','colle',900,'Sac de 25 kg'],['P9000','Other','joint',391,'Carton']];
 const result=updateGlueRows(old,indexGlue2027(data));
 assert.equal(result.rows[0][3],443);
 assert.equal(result.rows[0][4],old[0][4]);
 assert.equal(old[0][3],430);
 assert.equal(result.rows[1],old[2]);
 assert.deepEqual(result.unpriced,['P1171']);
});
test('missing and nonreproducible rates fail closed, malformed inputs are rejected',()=>{
 const result=updateGlueRows([['P0001','Example','colle',434,'Sac'],['P0999','No official PVP','colle',450,'Sac']],indexGlue2027(data));
 assert.deepEqual(result.rows,[]);
 assert.deepEqual(result.unpriced,['P0001','P0999']);
 assert.throws(()=>indexGlue2027({...data,rows:[...data.rows.slice(1),data.rows.at(-1)]}),/non conforme/);
 assert.throws(()=>indexGlue2027({...data,effectiveDate:'2027-01-01'}),/non conforme/);
});
