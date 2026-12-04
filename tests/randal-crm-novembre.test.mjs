import test from 'node:test';
import assert from 'node:assert/strict';
import {checkRandalReport} from '../assets/js/randal-releve.mjs';
import {commissionSplit} from '../assets/js/randal-commission.mjs';
import {clientTurnoverSources, randalClientFigures} from '../assets/js/crm-client-turnover-data.mjs';
import {installRandalStatsPeriod, STATS_PERIODS} from '../assets/js/statistiques-periods.js';

test('le relevé privé ne totalise que les comptes et conserve les avoirs et octobre',()=>{
  const rows=[
    {factory:'PRO98001',name:'Client A',dept:'34',postalCode:'34000',ca2026:185.50,ca2025:150},
    {factory:'PRO98002',name:'Client B',dept:'34',postalCode:'34000',ca2026:-20,ca2025:0},
  ];
  const raw={schema:1,dateFrom:'2026-01-01',dateTo:'2026-11-30',previousDateTo:'2025-11-30',rows,ca:2191.5};
  assert.equal(checkRandalReport({...raw,rows:[...rows,rows[0]]}),null);
  const report=checkRandalReport(raw);
  assert.equal(report.ca,165.5);assert.equal(report.prev,150);
  const client={id:'a',societe:'Client démo',codesPartenairesMulti:{'randal-pro':rows.map(r=>r.factory)}};
  assert.equal(randalClientFigures(report,[client],[]).get('a').amount,165.5);
  const source=clientTurnoverSources(client,{clients:[client],randalReport:report}).find(s=>s.id==='randal-pro');
  assert.equal(source.previous,150);assert.equal(source.dateTo,'2026-11-30');
  const periods=STATS_PERIODS['randal-pro'].periods;
  assert.ok(installRandalStatsPeriod(report));
  assert.equal(periods['2026-12'].sourceKey,'2026-11');
  assert.equal(periods['2026-11'].ca,165.5);
  assert.equal(periods['2026-10'].dateTo,'2026-10-25');
});

test('la commission ne porte que sur la ventilation confirmée, y compris les avoirs',()=>{
  assert.deepEqual(commissionSplit(100000,60000,40000),{fee:8200,remainder:0});
  assert.deepEqual(commissionSplit(100000,20000,0),{fee:1400,remainder:80000});
  assert.deepEqual(commissionSplit(100000,0,0),{fee:0,remainder:100000});
  assert.deepEqual(commissionSplit(-10000,-5000,-5000),{fee:-850,remainder:0});
  assert.deepEqual(commissionSplit(0,10000,-10000),{fee:-300,remainder:0});
  assert.throws(()=>commissionSplit(100,101,0));
});
