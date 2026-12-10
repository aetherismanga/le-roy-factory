import test from 'node:test';
import assert from 'node:assert/strict';
import { readReviglassReport, reviglassDates } from '../assets/js/reviglass-releve.mjs';
import { clientTurnoverSources } from '../assets/js/crm-client-turnover-data.mjs';
const a={id:'fixture',type:'client',societe:'Société démo',codeClient:'LRF-99990'};
const body={schema:1,month:'2026-11',totalCurrent:25.04,totalPrevious:-1.03,rows:[
  {name:'Compte démo',codeLRF:a.codeClient,ca2026:25.04,ca2025:0},
  {name:'Autre compte démo',ca2026:null,ca2025:-1.03}
]};
test('preserves empty cells, zero, credit notes and the reported period',()=>{
  const parsed=readReviglassReport(body);
  assert.equal(parsed.rows[0].ca2025,0);
  assert.equal(parsed.rows[1].ca2026,null);
  assert.equal(parsed.rows[1].ca2025,-1.03);
  assert.deepEqual(reviglassDates(parsed.month),{dateFrom:'2026-11-01',dateTo:'2026-11-30',previousDateTo:'2025-11-30'});
  assert.equal(readReviglassReport({...body,totalCurrent:25.05}),null);
});
test('shows only an explicit and unique CMR match',()=>{
  const report=readReviglassReport(body);
  const scopes=clientTurnoverSources(a,{clients:[a],reviglassReport:report});
  const rev=scopes.find(s=>s.id==='reviglass');
  assert.equal(rev.monthly,true); assert.equal(rev.amount,25.04); assert.equal(rev.previous,0);
  assert.equal(rev.dateFrom,'2026-11-01');
  assert(!clientTurnoverSources(a,{clients:[a,{...a,id:'conflict'}],reviglassReport:report}).some(s=>s.monthly));
  assert(!clientTurnoverSources({...a,codeClient:'LRF-99991'},{reviglassReport:report}).some(s=>s.monthly));
});
