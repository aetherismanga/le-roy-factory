import {privateClientDataset} from './crm-client-periods-private.mjs?v=1';
import { reviglassDates } from './reviglass-releve.mjs';
import { active, clean, postal } from './crm-client-integrity-core.mjs';
import { eliosCode } from './elios-crm-reconciliation.mjs';
import { ELIOS_STATS_CLIENTS_2026_08 } from './statistiques-elios-data.js';
import { ELIOS_STATS_CLIENTS as ELIOS_JULY } from './statistiques-elios-juillet-2026-archive.js';
import { VIEW_STATS_CLIENTS_2026_08 } from './statistiques-view-data.js';
import { VIEW_STATS_CLIENTS_2026_07 } from './statistiques-view-juillet-2026-archive.js';
import { RANDAL_STATS_2026_10_25 } from './statistiques-randal-octobre-2026-data.js';
import { RANDAL_FIN_2025_STATS } from './statistiques-randal-fin-2025-data.js';
import { FIN_2025_STATS } from './statistiques-fin-2025-data.js';
import { MI_JUIN_2025_STATS } from './statistiques-mi-juin-2025-data.js';

const ELIOS = 'elios-ceramica';
const VIEW = 'view-ceramica';
const RANDAL = 'randal-pro';
const FACTORIES = [[VIEW, 'View'], [RANDAL, 'Randal'], ['reviglass', 'Reviglass'],
  ['floor-italia', 'Floor Italia'], ['petracers', 'Petracer’s'], ['pecchioli-firenze', 'Pecchioli Firenze'],
  ['koibath','Koi Bath'], ['neobath','Neobath'], ['bilt','BILT'], ['cermed', 'Cermed'], ['propamsa', 'Propamsa'], ['biopietra', 'Biopietra']];
const LEGAL = new Set(['sa', 'sas', 'sasu', 'sarl', 'eurl', 'sci', 'snc']);
const GENERIC = new Set(['carrelage', 'carrelages', 'carreau', 'carreaux', 'materiaux', 'ceramique', 'design', 'concept', 'outlet']);
const amountOrNull = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
const sum = values => values.length ? values.reduce((total, value) => total + Math.round(value * 100), 0) / 100 : null;
const list = value => Array.isArray(value) ? value.flatMap(list) : [value];
const iso = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? '')) ? value : '';
const codeLRF = value => /^LRF-\d{5}$/i.test(clean(value)) ? clean(value).toUpperCase() : '';

function companyKey(value) {
  const words = clean(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' et ').split(/[^a-z0-9]+/).filter(word => word && !LEGAL.has(word));
  return words.some(word => word.length >= 4 && !GENERIC.has(word)) || (words.length===2 && /^[a-z]{3}$/.test(words[0]) && /^\d{2,3}$/.test(words[1])) ? words.join(' ') : '';
}

function factoryCodes(client, partner) {
  const legacy = partner === VIEW ? [client.codeView, client.numeroClientView, client.viewCode]
    : partner === RANDAL ? [client.codeRandal, client.numeroClientRandal, client.randalCode] : [];
  return [...legacy, client.codesPartenaires?.[partner], client.numerosPartenaires?.[partner],
    client.codesPartenairesMulti?.[partner]].flatMap(list).map(eliosCode).filter(Boolean);
}

function postcode(row) {
  return postal(row.codePostal || row.code_postal || row.cp || row.postalCode);
}

function locationMatches(row, client) {
  const sourcePostal = postcode(row);
  const clientPostal = postcode(client);
  if (sourcePostal && clientPostal) return sourcePostal === clientPostal;
  const configuredDepartment = clean(client.departement || client.department || client.dept).toUpperCase();
  const derivedDepartment = clientPostal.startsWith('200') ? '2A'
    : /^20[12]/.test(clientPostal) ? '2B' : clientPostal.slice(0, 2);
  const department = configuredDepartment || derivedDepartment;
  const allowedDepartments = clean(row.dept).toUpperCase().split('/');
  return !allowedDepartments[0] || !department || allowedDepartments.includes(department.padStart(2, '0'));
}

function clientIdentity(clients, client) {
  const byId = new Map([...clients, client].filter(row => row?.id).map(row => [row.id, row]));
  const eligible = [...byId.values()].filter(active);
  function resolve(id) {
    const visited = new Set();
    let row = byId.get(id);
    while (row?.duplicateOf && !visited.has(row.id)) {
      visited.add(row.id);
      row = byId.get(clean(row.duplicateOf));
    }
    return active(row) ? row : null;
  }
  return { byId, eligible, resolve, hasPopulation: clients.length > 0 };
}

function factoryIdentity(partner, identity, mappings) {
  const codesByClient = new Map();
  const directOwners = new Map();
  const manualOwners = new Map();
  function register(row, code) {
    if (!codesByClient.has(row.id)) codesByClient.set(row.id, new Set());
    codesByClient.get(row.id).add(code);
  }
  for (const original of identity.byId.values()) {
    const row = identity.resolve(original.id);
    if (!row) continue;
    for (const code of factoryCodes(original, partner)) {
      if (!directOwners.has(code)) directOwners.set(code, new Set());
      directOwners.get(code).add(row);
      register(row, code);
    }
  }
  for (const mapping of mappings) {
    if (mapping?.partner !== partner) continue;
    const code = eliosCode(mapping.factory);
    if (!code) continue;
    const id = clean(mapping.clientId);
    const lrf = codeLRF(mapping.codeLRF);
    const matchingLRF = lrf ? identity.eligible.filter(row => [row.codeClient, ...list(row.codesLRF)].map(codeLRF).includes(lrf)) : [];
    const byId = identity.resolve(id);
    const row = id ? (byId && (!lrf || matchingLRF.includes(byId)) ? byId : null)
      : (matchingLRF.length === 1 ? matchingLRF[0] : null);
    if (!manualOwners.has(code)) manualOwners.set(code, new Set());
    manualOwners.get(code).add(row);
    if (row) register(row, code);
  }
  return { codesByClient, directOwners, manualOwners };
}

function boundAccounts(rows, client, identity, factory, value, pastValue) {
  const codes = rows.map(row => eliosCode(row.factory));
  const codeCounts = new Map();
  for (const code of codes) codeCounts.set(code, (codeCounts.get(code) || 0) + 1);
  const names = rows.map(row => companyKey(row.name));
  const company = companyKey(client.societe || client.nomSociete || client.nom);
  const expected = factory.codesByClient.get(client.id) || new Set();
  return rows.flatMap((row, index) => {
    const code = codes[index];
    const manual = factory.manualOwners.get(code);
    const direct = factory.directOwners.get(code);
    let method;
    if (code && codeCounts.get(code) > 1) return [];
    if (manual) {
      if (manual.size !== 1 || !manual.has(client) || direct?.size > 1 || (direct?.size && !direct.has(client))) return [];
      method = 'mapping';
    } else if (direct?.size) {
      if (direct.size !== 1 || !direct.has(client)) return [];
      method = 'code';
    } else {
      const name = names[index];
      if (!identity.hasPopulation || !name || name !== company || (code && expected.size) || !locationMatches(row, client)) return [];
      // A chain name without a branch/location in the supplier report is not a unique account.
      if(row.privateSource && !clean(row.dept) && /\b(richardson|ciffreo|chausson|point p|union materiaux|batiman|gedimat|balitrand|comtat)\b/.test(name)) return [];
      const candidates = identity.eligible.filter(candidate => companyKey(candidate.societe || candidate.nomSociete || candidate.nom) === name && locationMatches(row, candidate));
      const matchingRows = rows.filter((other, otherIndex) => names[otherIndex] === name && locationMatches(other, client));
      if (candidates.length !== 1 || candidates[0] !== client || matchingRows.length !== 1) return [];
      method = 'name';
    }
    return [{ name: row.name, code: clean(row.factory), method, amount: amountOrNull(row[value]), previous: amountOrNull(row[pastValue]) }];
  });
}

function period(accounts, dateFrom, dateTo, previousDateTo, hasAllAccounts = true, hadAllAccounts = hasAllAccounts) {
  const amounts = accounts.map(account => account.amount).filter(value => value !== null);
  const previous = accounts.map(account => account.previous).filter(value => value !== null);
  return { amount: sum(amounts), previous: sum(previous), dateFrom, dateTo, previousDateTo, accounts,
    complete: hasAllAccounts && amounts.length > 0 && amounts.length === accounts.length,
    previousComplete: hadAllAccounts && previous.length > 0 && previous.length === accounts.length };
}

function archive(rows, dateTo, compareTo, historical = false) {
  return { rows, dateFrom: `${dateTo.slice(0, 4)}-01-01`, dateTo, previousDateTo: compareTo,
    value: historical ? 'ca2025' : 'ca2026', pastValue: historical ? 'ca2024' : 'ca2025' };
}

function datasetsFor(partner, randalReport, viewReport) {
  const datasets = [];
  if (partner === VIEW) {
    if (viewReport) datasets.push(archive(viewReport.rows, viewReport.dateTo, viewReport.previousDateTo));
    datasets.push(archive(VIEW_STATS_CLIENTS_2026_08, '2026-08-31', '2025-08-31'));
    datasets.push(archive(VIEW_STATS_CLIENTS_2026_07, '2026-07-31', '2025-07-31'));
    datasets.push(archive(FIN_2025_STATS[VIEW], '2025-12-31', '2024-12-31', true));
  }
  if (partner === RANDAL) {
    if (randalReport) datasets.push(archive(randalReport.clients, randalReport.dateTo, randalReport.previousDateTo));
    const randal = RANDAL_STATS_2026_10_25;
    datasets.push(archive(randal.clients, randal.dateTo, randal.previousDateTo));
    datasets.push(archive(RANDAL_FIN_2025_STATS, '2025-12-31', '2024-12-31', true));
  }
  const june = MI_JUIN_2025_STATS[partner];
  if (june?.length) datasets.push(archive(june, '2025-06-15', '2024-06-15', true));
  return datasets;
}

function makeSource(id, label, snapshots, emptyStatus) {
  const latest = snapshots[0] || period([], '', '', '');
  const status = latest.amount === null ? emptyStatus : (latest.complete ? 'available' : 'partial');
  return { id, label, ...latest, status, periods: snapshots };
}

function eliosSource(client, report) {
  const match = report?.byClientId?.get(client.id);
  const accounts = (match?.accounts || []).map(({ code, name, method, ca2026, ca2025 }) => ({
    code, name, method, amount: amountOrNull(ca2026), previous: amountOrNull(ca2025)
  }));
  const dateFrom = iso(report?.dateFrom);
  const dateTo = iso(report?.dateTo);
  const snapshots = [];
  if (dateFrom && dateTo) {
    snapshots.push(period(accounts, dateFrom, dateTo, iso(report.previousDateTo), match?.complete === true, match?.previousComplete === true));
  }
  if (accounts.length) {
    for (const cutoff of [archive(ELIOS_STATS_CLIENTS_2026_08, '2026-08-31', '2025-08-31'), archive(ELIOS_JULY, '2026-07-31', '2025-07-31')]) {
      if (dateTo <= cutoff.dateTo) continue;
      const archived = accounts.flatMap(account => {
        const rows = cutoff.rows.filter(row => eliosCode(row.elios) === eliosCode(account.code));
        return rows.length === 1 ? [{ ...account, amount: amountOrNull(rows[0].ca2026), previous: amountOrNull(rows[0].ca2025) }] : [];
      });
      if (archived.length) snapshots.push(period(archived, cutoff.dateFrom, cutoff.dateTo, cutoff.previousDateTo, archived.length === accounts.length));
    }
  }
  return makeSource(ELIOS, 'Elios', snapshots, !report ? 'unavailable' : (accounts.length ? 'no-amount' : 'unmatched'));
}

export function clientTurnoverSources(client, { eliosReport = null, randalReport = null, viewReport = null, reviglassReport = null, privatePeriods = null, clients = [], mappings = eliosReport?.mappings || [] } = {}) {
  const elios = eliosSource(client, eliosReport);
  if (!client.id || !active(client)) return [elios];
  const identity = clientIdentity(clients, client);
  const otherFactories = FACTORIES.flatMap(([id, label]) => {
    const factory = factoryIdentity(id, identity, mappings);
    const supplemental=privatePeriods?.reports?.find(r=>r.f===id);
    const datasets = [...(supplemental?[privateClientDataset(supplemental)]:[]), ...datasetsFor(id, randalReport, viewReport).filter(d=>!supplemental||d.dateFrom!==supplemental.start||d.dateTo!==supplemental.end)];
    const expected = factory.codesByClient.get(client.id);
    const snapshots = datasets.flatMap(({ rows, dateFrom, dateTo, previousDateTo, value, pastValue, partial, note }) => {
      const accounts = boundAccounts(rows, client, identity, factory, value, pastValue);
      if (!accounts.length) return [];
      const found = new Set(accounts.map(account => eliosCode(account.code)));
      const complete = !expected || [...expected].every(code => found.has(code));
      return [{...period(accounts, dateFrom, dateTo, previousDateTo, complete&&!partial),note}];
    });
    if(id==='reviglass' && reviglassReport && reviglassReport.month){
      const ids=[client.codeClient,...list(client.codesLRF)].map(codeLRF).filter(Boolean);
      const matches=reviglassReport.rows.filter(row=>row.codeLRF&&ids.includes(row.codeLRF)&&
        identity.eligible.filter(c=>[c.codeClient,...list(c.codesLRF)].map(codeLRF).includes(row.codeLRF)).length===1);
      if(matches.length===1&&amountOrNull(matches[0].ca2026)!==null){
        const row=matches[0],dates=reviglassDates(reviglassReport.month);
        const account={name:row.name,method:'mapping',amount:amountOrNull(row.ca2026),previous:amountOrNull(row.ca2025)};
        const entry={...period([account],dates.dateFrom,dates.dateTo,dates.previousDateTo),monthly:true};
        if(snapshots[0]?.note) snapshots.splice(1,0,entry);else snapshots.unshift(entry);
      }
    }
    return snapshots.length ? [makeSource(id, label, snapshots, 'no-amount')] : [];
  });
  return [elios, ...otherFactories];
}

export function privatePeriodCoverage(report,clients,mappings) {
  const identity=clientIdentity(clients,clients[0]);
  const factory=factoryIdentity(report.f,identity,mappings);
  const dataset=privateClientDataset(report);
  const matched=new Set();
  for(const client of identity.eligible){
    for(const result of boundAccounts(dataset.rows,client,identity,factory,dataset.value,dataset.pastValue)){
      const rows=dataset.rows.filter(r=>r.name===result.name&&clean(r.factory)===result.code);
      if(rows.length===1)matched.add(rows[0]);
    }
  }
  return {matched:matched.size,total:dataset.rows.length,unmatched:dataset.rows.filter(r=>!matched.has(r)).map(r=>[r.name,r.factory].filter(Boolean).join(' · '))};
}

export function randalClientFigures(report, clients, mappings) {
  const byClientId = new Map();
  if (!clients.length) return byClientId;
  const identity = clientIdentity(clients, clients[0]);
  const factory = factoryIdentity(RANDAL, identity, mappings);
  for (const client of identity.eligible) {
    const accounts = boundAccounts(report.clients, client, identity, factory, 'ca2026', 'ca2025');
    if (!accounts.length) continue;
    const codes = new Set(accounts.map(a => eliosCode(a.code)));
    const expected = factory.codesByClient.get(client.id);
    byClientId.set(client.id,period(accounts,report.dateFrom,report.dateTo,report.previousDateTo,
      !expected || [...expected].every(code => codes.has(code))));
  }
  return byClientId;
}

export function clientTurnoverTotal(sources) {
  const reported = sources.filter(source => source.periods.some(snapshot => snapshot.amount !== null));
  const groups = new Map();
  for (const source of reported) {
    for (const snapshot of source.periods) {
      if (snapshot.amount === null) continue;
      const { dateFrom, dateTo } = snapshot;
      const key = `${dateFrom}/${dateTo}`;
      if (!groups.has(key)) groups.set(key, { dateFrom, dateTo, amounts: [], complete: true });
      const group = groups.get(key);
      group.amounts.push(snapshot.amount);
      group.complete &&= snapshot.complete;
    }
  }
  const candidates = [...groups.values()];
  const latestYear = candidates.reduce((year, group) => group.dateFrom.slice(0, 4) > year ? group.dateFrom.slice(0, 4) : year, '');
  const selected = candidates.filter(group => group.dateFrom.startsWith(latestYear))
    .sort((left, right) => right.amounts.length - left.amounts.length || Number(right.complete) - Number(left.complete)
      || right.dateTo.localeCompare(left.dateTo))[0];
  const factoryCount = selected?.amounts.length || 0;
  const availableFactoryCount = reported.length;
  const complete = !!selected && selected.complete && factoryCount === sources.length;
  const status = !selected ? 'unavailable' : (complete ? 'available' : 'partial');
  return { amount: sum(selected?.amounts || []), dateFrom: selected?.dateFrom || '', dateTo: selected?.dateTo || '',
    factoryCount, availableFactoryCount, complete, status };
}
