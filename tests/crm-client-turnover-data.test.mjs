import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientTurnoverSources, clientTurnoverTotal } from '../assets/js/crm-client-turnover-data.mjs';

const ELIOS = 'elios-ceramica';
const VIEW = 'view-ceramica';
const RANDAL = 'randal-pro';

function eliosReport(client, dateTo, amount, code = '12345') {
  const accounts = [{ code, name: 'Fiche de test', method: 'code', ca2026: amount, ca2025: 0 }];
  return { dateFrom: '2026-01-01', dateTo, byClientId: new Map([[client.id, { accounts, complete: amount !== null, previousComplete: true }]]) };
}

test('shows Elios first and combines only aligned periods, preserving zero and negative amounts', () => {
  const client = { id: 'zero', societe: 'Fiche de test', codesPartenaires: { [RANDAL]: 'PRO00836' } };
  const sources = clientTurnoverSources(client, { eliosReport: eliosReport(client, '2026-10-25', -125.25) });
  assert.deepEqual(sources.map(source => source.id), [ELIOS, RANDAL]);
  assert.equal(sources[1].amount, 0);
  assert.deepEqual(clientTurnoverTotal(sources), {
    amount: -125.25, dateFrom: '2026-01-01', dateTo: '2026-10-25',
    factoryCount: 2, availableFactoryCount: 2, complete: true, status: 'available'
  });
});

test('uses the latest verified shared date when current factory reports have different cutoffs', () => {
  const client = { id: 'calendrier', societe: 'Fiche de test', codeView: '72623' };
  const sources = clientTurnoverSources(client, { eliosReport: eliosReport(client, '2026-10-25', 125, '36358') });
  assert.deepEqual(sources.map(source => source.id), [ELIOS, VIEW]);
  assert.equal(sources[0].dateTo, '2026-10-25');
  assert.equal(sources[1].dateTo, '2026-08-31');
  const total = clientTurnoverTotal(sources);
  assert.equal(total.dateTo, '2026-08-31');
  assert.equal(total.factoryCount, 2);
  assert.equal(total.complete, true);
  assert.equal(total.amount, sources[0].periods[1].amount + sources[1].amount);
});

test('marks the total partial when adding another factory would mix dates', () => {
  const client = { id: 'calendrier', societe: 'Fiche de test', codeView: '72623', codesPartenaires: { [RANDAL]: 'PRO00836' } };
  const sources = clientTurnoverSources(client, { eliosReport: eliosReport(client, '2026-10-25', 125) });
  assert.deepEqual(sources.map(source => source.id), [ELIOS, VIEW, RANDAL]);
  assert.deepEqual(clientTurnoverTotal(sources), {
    amount: 125, dateFrom: '2026-01-01', dateTo: '2026-10-25',
    factoryCount: 2, availableFactoryCount: 3, complete: false, status: 'partial'
  });
});

test('requires a verified code or exact unique identity, including where shop labels resemble each other', () => {
  const outlet = { id: 'aix', societe: 'OUTLET LES CARREAUX DE JEAN', codePostal: '13090' };
  const miramas = { id: 'miramas', societe: 'LES CARREAUX DE JEAN', codePostal: '13140' };
  const clients = [outlet, miramas];
  assert.deepEqual(clientTurnoverSources(outlet, { clients }).map(source => source.id), [ELIOS]);
  const sources = clientTurnoverSources(miramas, { clients });
  assert.equal(sources.find(source => source.id === RANDAL)?.accounts[0]?.code, 'PRO00466');

  const mappings = [{ partner: RANDAL, clientId: outlet.id, factory: 'PRO00836' }];
  const verified = clientTurnoverSources(outlet, { clients, mappings });
  assert.equal(verified.find(source => source.id === RANDAL)?.accounts[0]?.method, 'mapping');
  const conflicting = [...mappings, { partner: RANDAL, clientId: miramas.id, factory: 'PRO00836' }];
  assert.deepEqual(clientTurnoverSources(outlet, { clients, mappings: conflicting }).map(source => source.id), [ELIOS]);

  const withSameCode = [outlet, miramas].map(client => ({ ...client, codesPartenaires: { [RANDAL]: 'PRO00836' } }));
  assert.deepEqual(clientTurnoverSources(withSameCode[0], { clients: withSameCode, mappings }).map(source => source.id), [ELIOS]);
});

test('preserves a reported previous zero when the current amount is unavailable', () => {
  const client = { id: 'missing', societe: 'Fiche de test', codeView: '72623' };
  const sources = clientTurnoverSources(client, { eliosReport: eliosReport(client, '2026-10-25', null) });
  assert.equal(sources[0].status, 'no-amount');
  assert.equal(sources[0].amount, null);
  assert.equal(sources[0].previous, 0);
  assert.equal(sources[0].previousComplete, true);
  const total = clientTurnoverTotal(sources);
  assert.equal(total.dateTo, '2026-08-31');
  assert.equal(total.amount, sources[1].amount);
  assert.equal(total.complete, false);
});
