const { onRequest } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const zlib = require('zlib');
const { createHash } = require('node:crypto');
const { GoogleAuth } = require('google-auth-library');
const { getAgentFromRequest } = require('./auth');
const { writeClientActivity } = require('./lrf-analytics-core');
const {findEligibleProClient} = require('./pro-client-access.cjs');
const {clientFromSessionToken} = require('./pro-session');
const {purchasePriceMultiplier,adjustedEliosRates,adjustedAmount} = require('./pro-client-pricing.cjs');
const {REVISION, PDF_NAME, readEliosRelease, readEliosPdf} = require('./elios-tariff-release.cjs');
const {GLUE_EFFECTIVE_DATE,GLUE_ACTIVATION_UTC,GLUE_SOURCE,indexGlue2027,updateGlueRows}=require('./propamsa-glue-release.cjs');

const db = admin.firestore();
const bucket = admin.storage().bucket();
const SITE = 'https://leroyfactory.fr/';
const STONE_ICON_NET_HT = 'ELIOS_STONE_ICON_NET_HT';
const PROMO_SOURCE=Object.freeze({
  storagePath:'private-tariffs/promos/view-elios-net-20261217-4a2cf920afaf.json',
  contentType:'application/json',
  driveId:'19a4mHE6sljiF4Y2HTFtC8ZYogUmRkCgN',
  pdfSha256:'4a2cf920afaf2d5836905aa59b6f30c7dec809e7cc6647ab971f4bccf6ae9867'
});
async function readPromoPrices(){
  await ensureDrivePdf(PROMO_SOURCE);
  const [bytes]=await bucket.file(PROMO_SOURCE.storagePath).download({validation:'crc32c'});
  if(createHash('sha256').update(bytes).digest('hex')!==PROMO_SOURCE.pdfSha256)throw Error('Tarif promotionnel privé non conforme.');
  return require('./view-lot-prices.cjs').validatePromoPrices(JSON.parse(bytes.toString('utf8')));
}


const FENICE_PDF = {
  partner:'la-fenice',
  storagePath:'private-tariffs/lafenice/prix-nets-france-2027-20261201.pdf',
  filename:'La-Fenice-Prix-nets-France-2027.pdf',
  driveId:'1rbfpcyHDmEKl3bhh_FaQjkoEmTx1Ii0j',
  pdfSha256:'175728e72a3fadcbf00fc6d939756698fbe3a48f8d5db79793d840bdf464c9f6'
};

const TARIFFS = {
  'life-2026': { partner:'life-ceramica', storagePath:'private-tariffs/life/life2026.pdf', filename:'LIFE-CERAMICA-Tarifs-2026.pdf' },
  'elios-2026': { partner:'elios-ceramica', source:'assets/pdf/elios2026.pdf', storagePath:'private-tariffs/elios/elios2026.pdf', filename:'ELIOS-Tarifs-2026.pdf' },
  'view-2026': { partner:'view-ceramica', source:'assets/pdf/view2026.pdf', storagePath:'private-tariffs/view/view2026.pdf', filename:'VIEW-Tarifs-2026.pdf' },
  'lafenice-2027': FENICE_PDF,
  'lafenice-2026': FENICE_PDF, // Older site versions also open the current tariff.
  'lafenice-world-2026': {
    partner:'la-fenice', storagePath:'private-tariffs/lafenice/world-2026-20260720.pdf',
    filename:'La-Fenice-WORLD-Tarif-2026.pdf', driveId:'13PWlsusT-Er5C1wUA7I7hgvD1bfpl2rH',
    pdfSha256:'0ba61b4cc630222d91904339f695ac5934d7b817548d6abeaa295d1827337aa1',
    clientPricingAssets:[
      {storagePath:'private-tariffs/client-pricing-v1/0ba61b4cc630222d91904339f695ac5934d7b817548d6abeaa295d1827337aa1/layout.json',driveId:'1dV975dPZyepZO9hkdTKYRFULKF_knf8n',pdfSha256:'d9bc24074419b8cd0f17f453f1a96cf6aad72ce8c9108f1f370193e370b00c32',contentType:'application/json'},
      {storagePath:'private-tariffs/client-pricing-v1/0ba61b4cc630222d91904339f695ac5934d7b817548d6abeaa295d1827337aa1/template.pdf',driveId:'1195QwatLv06h1KBY0cUUyyNBvLqSQu3R',pdfSha256:'2e62eb6b0ffd7535387bcf4c975d5a75c44e6430e28bdaf1709f8ea4542eaaa9'}
    ]
  },
  'reviglass-2026': { partner:'reviglass', source:'assets/pdf/reviglass2026.pdf', storagePath:'private-tariffs/reviglass/reviglass2026.pdf', filename:'REVIGLASS-Tarifs-2026.pdf' },
  'biopietra-2026': { partner:'biopietra', source:'assets/pdf/biopietra2026.pdf', storagePath:'private-tariffs/biopietra/biopietra2026.pdf', filename:'BIOPIETRA-Tarifs-2026.pdf' },
  'biopietra-code-prix': { partner:'biopietra', source:'assets/pdf/biopietracodeprix.pdf', storagePath:'private-tariffs/biopietra/biopietracodeprix.pdf', filename:'BIOPIETRA-Code-Prix.pdf' },
  'petracers': { partner:'petracers', source:'assets/pdf/petracer2023.pdf', storagePath:'private-tariffs/petracers/petracer2023.pdf', filename:'PETRACERS-Tarifs.pdf' },
  'pecchioli': { partner:'pecchioli-firenze', source:'assets/pdf/pecchioli2022.pdf', storagePath:'private-tariffs/pecchioli/pecchioli2022.pdf', filename:'PECCHIOLI-Tarifs.pdf' },
  'bulbo-2026': { partner:'bulbo', storagePath:'private-tariffs/bulbo/bulbo-surfaces-aquerelle-2026-10-01.pdf', filename:'BULBO-Surfaces-AQUERELLE-Tarifs-2026-10-01.pdf' },
  'saxso-distributeurs-2026': { partner:'saxso', storagePath:'private-tariffs/saxso/distributeurs-nets-ht-2026-20261112.pdf', filename:'SAXSO-Distributeurs-Prix-nets-HT-2026.pdf', driveId:'1JlzPHfHGYD2INpzNwqx0q03E6jW0n6zI', pdfSha256:'112b095394e3e09352cb40afb6b41373abef1c8819375d044a5da8a8176adaaa' },
  'saxso-public-ht-2026': { partner:'saxso', storagePath:'private-tariffs/saxso/public-ht-depart-2026-20261110.pdf', filename:'SAXSO-Tarif-public-HT-depart-2026.pdf', driveId:'1nD1uBjE9oeQmw8yNLSmHFi7qk1FwTyyn', pdfSha256:'275f8ade9f9084a3165aed39c538f15ac7d2b96bf27229d0b08999d5488b03bb' },
  'saxso-conditions-2026': { partner:'saxso', storagePath:'private-tariffs/saxso/conditions-depart-2026-20261110.pdf', filename:'SAXSO-Conditions-depart-2026.pdf', driveId:'1io-jb_ez1CP2hDWHel6OuXD10HvcCwec', pdfSha256:'6d68035ad82d186e3225f107ec13e6ea403717d7a0e745a087a36996a79b698c' },
  'saxso-emballage-2026': { partner:'saxso', storagePath:'private-tariffs/saxso/frais-emballage-2026-20261110.pdf', filename:'SAXSO-Frais-emballage-2026.pdf', driveId:'1vC7dDT6K-RpZREJgEqlgXk0DJnyl8sJU', pdfSha256:'9f4e1b91591479f2690fb014b0c5bba0eac5285e40b917caf89a212c43712a56' },
  'randal': { partner:'randal-pro', source:'assets/pdf/RANDAL03.pdf', storagePath:'private-tariffs/randal/RANDAL03.pdf', filename:'RANDAL-PRO-Tarifs.pdf' },
  'neobath-anima': { partner:'neobath', source:'assets/pdf/neobathANIMA.pdf', storagePath:'private-tariffs/neobath/neobathANIMA.pdf', filename:'NEOBATH-ANIMA-Tarifs.pdf' },
  'neobath-dna-pdf': { partner:'neobath', source:'assets/pdf/neobathDNA.pdf', storagePath:'private-tariffs/neobath/neobathDNA.pdf', filename:'NEOBATH-DNA-Tarifs.pdf' },
  'aquahome': { partner:'aquahome', source:'assets/pdf/AQUAHOME.pdf', storagePath:'private-tariffs/aquahome/AQUAHOME.pdf', filename:'AQUAHOME-Tarifs.pdf' },
  "propamsa-public-2026": {"partner": "propamsa", "storagePath": "private-tariffs/propamsa/tarif-juillet-2026.pdf", "filename": "Molins-Propamsa-tarif-juillet-2026.pdf", "pdfSha256": "89746ffad03e110347415ec2a5be76e1eed6628463f1393d7d1f2a719f37b68a", "agentOnly": false, "driveExactName": "Molins Propamsa - Tarif juillet 2026 FR.pdf"},
  "propamsa-public-2027": {"partner": "propamsa", "storagePath": "private-tariffs/propamsa/tarif-fevrier-2027.pdf", "filename": "Molins-Propamsa-tarif-fevrier-2027.pdf", "pdfSha256": "b7ec3cec3f8a3a81eb8620d0be994f0ba00f570b25f871083ef05d8046409d9c", "agentOnly": false, "driveId":"1TDNzY7XZVV9Kw_awa8nXuBheQq_4WdZL"},
  "propamsa-franco-camion-2026": {"partner": "propamsa", "storagePath": "private-tariffs/propamsa/remises-franco-camion-complet.pdf", "filename": "Molins-Propamsa-remises-franco-camion-complet.pdf", "pdfSha256": "f953cbdd30ce87bae4a8aff551457ee1c8f3f9b90c5b4852c97a4d2dc3237497", "agentOnly": true, "driveExactName": "Molins Propamsa - Remises franco camion complet.pdf"},
  "propamsa-depart-usine-2026": {"partner": "propamsa", "storagePath": "private-tariffs/propamsa/remises-depart-usine.pdf", "filename": "Molins-Propamsa-remises-depart-usine.pdf", "pdfSha256": "6425693343142327734810ee5f6af5f118e4a72941b6c84e509d030b220c1cb0", "agentOnly": true, "driveExactName": "Molins Propamsa - Remises départ usine.pdf"},
  "propamsa-net-2026": {"partner": "propamsa", "storagePath": "private-tariffs/propamsa/net-depart-2026-07-7c9cfba88a99.json", "filename": "Molins-Propamsa-Prix-nets.json", "pdfSha256": "7c9cfba88a996c6d909efc32b1892136171a46620f4d83a8bcfc96a4f3415c50", "contentType": "application/json", "driveExactName": "Leroy Factory - Barème net Propamsa - 7c9cfba88a99.json"},
  'bilt': { partner:'bilt', source:'assets/pdf/bilt.pdf', storagePath:'private-tariffs/bilt/bilt.pdf', filename:'BILT-Tarifs.pdf' },
  'uptrend-2026': { partner:'uptrend', storagePath:'private-tariffs/uptrend/uptrend2026.pdf', filename:'UPTREND-Tarifs-2026.pdf' }
};

const DNA_PARTS = [0,1,2,3,4].map(n => `assets/data/neobath-dna-tarif/part-${String(n).padStart(2,'0')}.txt`);
const DNA_STORAGE = 'private-tariffs/neobath/neobath-dna-tarif.txt';
const ALIASES = {
  'elios-ceramica':['elios-ceramica','elios'], 'view-ceramica':['view-ceramica','view'], 'la-fenice':['la-fenice','lafenice','la fenice'],
  'reviglass':['reviglass'], 'life-ceramica':['life-ceramica','life ceramica','life cerámica','life'], 'biopietra':['biopietra'], 'petracers':['petracers','petracer','petracerss'],
  'pecchioli-firenze':['pecchioli-firenze','pecchioli'], 'bulbo':['bulbo'], 'saxso':['saxso','saxo','saxco'], 'randal-pro':['randal-pro','randal'],
  'propamsa':['propamsa','molins','molins-propamsa'], 'neobath':['neobath'], 'aquahome':['aquahome'], 'bilt':['bilt'], 'uptrend':['uptrend']
};

function clean(v,max=120){ return String(v||'').trim().slice(0,max); }
function norm(v){ return clean(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,''); }
function cors(req,res){ const origin=String(req.headers.origin||''); const allowed=['https://leroyfactory.fr','https://www.leroyfactory.fr']; res.set('Access-Control-Allow-Origin',allowed.includes(origin)?origin:'https://leroyfactory.fr');res.set('Vary','Origin');res.set('Access-Control-Allow-Headers','Content-Type, Authorization');res.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');if(req.method==='OPTIONS'){res.status(204).send('');return true;}return false; }
const verifiedClient = (code, department) => findEligibleProClient(db, code, department);
function clientCanAccess(client,partner){ const values=(Array.isArray(client.partenaires)?client.partenaires:[]).map(norm);const aliases=(ALIASES[partner]||[partner]).map(norm);return aliases.some(a=>values.includes(a)); }
async function streamPrivateFile(res,file,filename,contentType='application/pdf'){ const[exists]=await file.exists();if(!exists)return res.status(503).json({success:false,error:'Tarif sécurisé en cours de migration.'});res.set('Content-Type',contentType);res.set('Content-Disposition',`inline; filename="${String(filename).replace(/[^a-zA-Z0-9._-]/g,'_')}"`);res.set('Cache-Control','private, no-store, max-age=0');res.set('Pragma','no-cache');res.set('X-Content-Type-Options','nosniff');const stream=file.createReadStream();stream.on('error',err=>{console.error('streamPrivateFile',err);if(!res.headersSent)res.status(500).end();else res.end();});stream.pipe(res); }

// Le document tarifaire LIFE 2026 est conservé sur un Drive privé, partagé
// uniquement avec le compte de service d'exécution Firebase. Il est mis en cache
// dans le bucket privé après la première consultation autorisée.
const LIFE_DRIVE_ID = '17cZBncSL5UFKP0Yi39Fzj4RXKngCKTt3';
let lifeTariffImportPromise = null;
async function ensureLifeTariffPdf() {
  const target = bucket.file(TARIFFS['life-2026'].storagePath);
  const [exists] = await target.exists();
  if (exists) return;
  if (!lifeTariffImportPromise) {
    lifeTariffImportPromise = (async () => {
      const auth = new GoogleAuth({scopes:['https://www.googleapis.com/auth/drive.readonly']});
      const authorizedClient = await auth.getClient();
      const response = await authorizedClient.request({
        url: `https://www.googleapis.com/drive/v3/files/${LIFE_DRIVE_ID}?alt=media`,
        responseType: 'arraybuffer'
      });
      const bytes = Buffer.from(response.data);
      if (bytes.length < 10000 || bytes.subarray(0,5).toString('ascii') !== '%PDF-') {
        throw new Error('Le catalogue tarifaire LIFE reçu ne semble pas être un PDF valide.');
      }
      await target.save(bytes, {resumable:false,contentType:'application/pdf',metadata:{cacheControl:'private,no-store,max-age=0'}});
    })().finally(() => { lifeTariffImportPromise = null; });
  }
  await lifeTariffImportPromise;
}

// Official October 2026 supplier documents: surfaces page 1, AQUERELLE page 2.
// The source is private, shared only with the existing runtime service account.
const BULBO_DRIVE_ID = '1O97PcQ5eCCOi8-PW-NwuERzzeIHUPTVh';
const BULBO_PDF_SHA256 = '5eccb927ab351c960e47c07e3995d509b2fd499cf7b5a403c46b1c1f0d674a43';
let bulboTariffImportPromise = null;
async function ensureBulboTariffPdf() {
  const target = bucket.file(TARIFFS['bulbo-2026'].storagePath);
  const [exists] = await target.exists();
  if (exists) return;
  if (!bulboTariffImportPromise) {
    bulboTariffImportPromise = (async () => {
      const auth = new GoogleAuth({scopes:['https://www.googleapis.com/auth/drive.readonly']});
      const authorizedClient = await auth.getClient();
      const response = await authorizedClient.request({url:`https://www.googleapis.com/drive/v3/files/${BULBO_DRIVE_ID}?alt=media`,responseType:'arraybuffer'});
      const bytes = Buffer.from(response.data);
      if (bytes.length < 10000 || bytes.subarray(0,5).toString('ascii') !== '%PDF-' || createHash('sha256').update(bytes).digest('hex') !== BULBO_PDF_SHA256) throw new Error('Document tarifaire BULBO invalide ou modifié.');
      await target.save(bytes,{resumable:false,contentType:'application/pdf',metadata:{cacheControl:'private,no-store,max-age=0'}});
    })().finally(() => { bulboTariffImportPromise = null; });
  }
  await bulboTariffImportPromise;
}

// Private supplier originals stay in Drive until an authorized first read.
// Each version is pinned by SHA-256 before it can enter the private PDF cache.
const drivePdfImportPromises = new Map();
async function ensureDrivePdf(def) {
  const target = bucket.file(def.storagePath);
  const [exists] = await target.exists();
  if (exists) return;
  if (!drivePdfImportPromises.has(def.storagePath)) {
    const promise = (async () => {
      const auth = new GoogleAuth({scopes:['https://www.googleapis.com/auth/drive.readonly']});
      const authorizedClient = await auth.getClient();
      let sourceId=def.driveId;
      if(def.driveExactName){
        const {data}=await authorizedClient.request({
          url:'https://www.googleapis.com/drive/v3/files',
          params:{q:"trashed = false and mimeType = '"+(def.contentType||'application/pdf')+"' and name = '"+def.driveExactName+"'",fields:'nextPageToken,files(id)',pageSize:2}
        });
        if(data.nextPageToken || data.files?.length!==1 || !/^[a-zA-Z0-9_-]+$/.test(data.files[0]?.id||''))throw new Error('Source privée Molins indisponible ou ambiguë.');
        sourceId=data.files[0].id;
      }
      const response = await authorizedClient.request({url:`https://www.googleapis.com/drive/v3/files/${sourceId}?alt=media`,responseType:'arraybuffer'});
      const bytes = Buffer.from(response.data);
      const contentType=def.contentType||'application/pdf';
      const valid=contentType==='application/json'
        ? bytes.length>10 && bytes.length<=4*1024*1024 && bytes.subarray(0,1).toString()==='{'
        : bytes.length>=10000 && bytes.subarray(0,5).toString('ascii')==='%PDF-';
      if (!valid || createHash('sha256').update(bytes).digest('hex') !== def.pdfSha256) throw new Error('Document tarifaire privé invalide ou modifié.');
      await target.save(bytes,{resumable:false,contentType,metadata:{cacheControl:'private,no-store,max-age=0'}});
    })().finally(() => { drivePdfImportPromises.delete(def.storagePath); });
    drivePdfImportPromises.set(def.storagePath,promise);
  }
  await drivePdfImportPromises.get(def.storagePath);
}

function selectionEliosRates(elios) {
  const amount = Number(process.env[STONE_ICON_NET_HT]);
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 10000) return elios;
  const label = amount.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' € net HT/m²';
  return {
    ...elios,
    'stoneicon|30x60|standard': {amount,label},
    'stoneicon|60x60|standard': {amount,label}
  };
}

const getTariffPdf=onRequest({timeoutSeconds:120,memory:'512MiB',secrets:[STONE_ICON_NET_HT]},async(req,res)=>{
  res.set('X-LRF-Client-Pricing','20261217-client-pricing2');
  if(cors(req,res))return;
  if(req.method!=='POST')return res.status(405).json({success:false,error:'Méthode non autorisée'});
  try {
    const {codeClient,departement,tariffId,sessionToken}=req.body||{};
    if(tariffId==='elios-r11-promo-prices'){
      res.set('Cache-Control','private, no-store, max-age=0');
      res.set('X-Content-Type-Options','nosniff');
      const agent=await getAgentFromRequest(req);
      const session=agent?null:await clientFromSessionToken(sessionToken,{renew:false});
      if(!agent&&!session?.client)return res.status(401).json({success:false,error:'Connexion professionnelle requise.'});
      if(!agent&&!clientCanAccess(session.client,'elios-ceramica'))return res.status(403).json({success:false,error:'Ce tarif n’est pas autorisé pour ce compte.'});
      return res.json({success:true,unitHT:adjustedAmount((await readPromoPrices()).eliosR11,session?.client)});
    }
    if(tariffId==='elios-2026-rates'){
      const agent=await getAgentFromRequest(req);
      const session=agent?null:await clientFromSessionToken(sessionToken,{renew:false});
      if(!agent&&!session?.client)return res.status(401).json({success:false,error:'Connexion professionnelle requise.'});
      if(!agent&&!clientCanAccess(session.client,'elios-ceramica'))return res.status(403).json({success:false,error:'Ce tarif n’est pas autorisé pour ce compte.'});
      const {elios,eliosExact}=await readEliosRelease(bucket);
      res.set('Cache-Control','private, no-store, max-age=0');
      res.set('X-Content-Type-Options','nosniff');
      return res.json({success:true,eliosRevision:REVISION,...adjustedEliosRates({elios:selectionEliosRates(elios),eliosExact},session?.client)});
    }
    if(tariffId==='view-lots-prices'){
      res.set('Cache-Control','private, no-store, max-age=0');
      res.set('X-Content-Type-Options','nosniff');
      const session=sessionToken?await clientFromSessionToken(sessionToken,{renew:false}):null;
      const agent=sessionToken?null:await getAgentFromRequest(req);
      if(!agent&&!session?.client)return res.status(401).json({success:false,error:'Connexion professionnelle requise.'});
      if(!agent&&!clientCanAccess(session.client,'view-ceramica'))return res.status(403).json({success:false,error:'Ce tarif n’est pas autorisé pour ce compte.'});
      const {viewLotPrices}=require('./view-lot-prices.cjs');
      return res.json({success:true,prices:viewLotPrices(await readPromoPrices(),session?.client)});
    }
    const def=Object.hasOwn(TARIFFS,tariffId)?TARIFFS[tariffId]:null;
    if(!def)return res.status(404).json({success:false,error:'Tarif inconnu'});
    const agent=await getAgentFromRequest(req);
    let client=null;
    if(def.partner==='propamsa'){
      res.set('Cache-Control','private, no-store, max-age=0');
      res.set('X-Content-Type-Options','nosniff');
      const pdfOnly=['propamsa-public-2026','propamsa-public-2027','propamsa-depart-usine-2026'].includes(tariffId);
      if(tariffId!=='propamsa-net-2026'&&!pdfOnly)return res.status(404).json({success:false,error:'Ouvrez les prix nets dans Tarifs Pro.'});
      if(!agent){
        const session=await clientFromSessionToken(sessionToken,{renew:false});
        client=session?.client||null;
        if(!client)return res.status(401).json({success:false,error:'Connexion professionnelle vérifiée requise.'});
        if(def.agentOnly)return res.status(403).json({success:false,error:'Document réservé aux agents.'});
        if(!clientCanAccess(client,def.partner))return res.status(403).json({success:false,error:'Ce tarif n’est pas autorisé pour ce compte.'});
        await writeClientActivity(client,{action:'tariff_view',page:`tarif:${tariffId}`,title:def.filename,partner:def.partner,tariffId:String(tariffId)}).catch(()=>{});
      }
      await ensureDrivePdf(def);
      const [bytes]=await bucket.file(def.storagePath).download({validation:'crc32c'});
      if(createHash('sha256').update(bytes).digest('hex')!==def.pdfSha256)throw new Error('Document Molins privé non conforme.');
      if(pdfOnly){
        if(bytes.subarray(0,5).toString('ascii')!=='%PDF-')throw Error('Document PDF invalide.');
        res.set('Content-Type','application/pdf');
        res.set('Content-Disposition',`inline; filename="${def.filename}"`);
        return res.send(bytes);
      }
      const list=JSON.parse(bytes.toString('utf8'));
      const groups=new Set(['colle','joint','epoxy','facade','ciment','primaires']);
      if(list.version!==1||list.effectiveDate!=='2026-07-01'||list.currency!=='EUR'||!Array.isArray(list.rows)||!list.rows.length||list.rows.length>600)throw new Error('Tarif net privé invalide.');
      const active=Date.now()>=GLUE_ACTIVATION_UTC;
      const preview=!!agent&&req.body.previewGlue2027===true;
      let selected=list.rows,unpriced=[],glueCount=null;
      if(active||preview){
        try{
          await ensureDrivePdf(GLUE_SOURCE);
          const [overlay]=await bucket.file(GLUE_SOURCE.storagePath).download({validation:'crc32c'});
          if(createHash('sha256').update(overlay).digest('hex')!==GLUE_SOURCE.pdfSha256)throw Error('Index colles privé non conforme.');
          const staged=updateGlueRows(list.rows,indexGlue2027(JSON.parse(overlay.toString('utf8'))));
          selected=staged.rows;unpriced=staged.unpriced;glueCount=staged.glueCount;
        }catch(error){
          if(preview)throw error;
          console.error('Molins glue 2027 index unavailable',error.code||error.name);
          unpriced=list.rows.filter(x=>x[2]==='colle').map(x=>x[0]);
          selected=list.rows.filter(x=>x[2]!=='colle');
        }
      }
      if(preview)return res.json({success:true,ready:glueCount===24&&unpriced.length===1&&unpriced[0]==='P1171',effectiveDate:GLUE_EFFECTIVE_DATE,glueCount,unpriced});
      const seen=new Set(),rows=selected.map(row=>{
        if(!Array.isArray(row)||row.length!==5)throw new Error('Ligne tarifaire privée invalide.');
        const [ref,title,group,cents,pack]=row;
        if(!/^[A-Z][0-9]{4,8}$/.test(ref)||seen.has(ref)||!groups.has(group)||!Number.isSafeInteger(cents)||cents<1||cents>1e8||typeof title!=='string'||!title||title.length>220||typeof pack!=='string'||!pack||pack.length>90)throw new Error('Montant ou conditionnement non valide.');
        seen.add(ref);return [ref,title,group,adjustedAmount(cents,client,0),pack];
      });
      return res.json({success:true,version:1,effectiveDate:list.effectiveDate,currency:'EUR',rows,...(active?{glueEffectiveDate:GLUE_EFFECTIVE_DATE,unpricedGlue:unpriced}:{} )});
    }
    if(!agent){
      client=await verifiedClient(codeClient,departement);
      if(!client)return res.status(403).json({success:false,error:'Identifiant client ou département incorrect.'});
      if(!clientCanAccess(client,def.partner))return res.status(403).json({success:false,error:'Ce tarif n’est pas autorisé pour ce compte.'});
      await writeClientActivity(client,{action:'tariff_view',page:`tarif:${tariffId}`,title:def.filename,partner:def.partner,tariffId:String(tariffId)}).catch(()=>{});
    }
    if(tariffId==='elios-2026'){
      let bytes=await readEliosPdf(bucket);
      if(purchasePriceMultiplier(client)!==1){
        const personalized=await require('./client-tariff-pdf.cjs').clientTariffPdf(bucket,bytes,tariffId,client);
        bytes=personalized.bytes;
        res.set('X-LRF-Source-SHA256',personalized.sourceSha256);
        res.set('X-LRF-Price-Multiplier',String(personalized.factor));
      }
      res.set('Content-Type','application/pdf');
      res.set('Content-Disposition',`inline; filename="${PDF_NAME}"`);
      res.set('Cache-Control','private, no-store, max-age=0');
      res.set('X-Content-Type-Options','nosniff');
      res.set('X-LRF-Tariff-Revision',REVISION);
      res.set('Access-Control-Expose-Headers','X-LRF-Source-SHA256, X-LRF-Price-Multiplier');
      return res.send(bytes);
    }
    if(tariffId==='life-2026')await ensureLifeTariffPdf();
    if(tariffId==='bulbo-2026')await ensureBulboTariffPdf();
    if(def.driveId)await ensureDrivePdf(def);
    if(purchasePriceMultiplier(client)!==1){
      if(def.clientPricingAssets)await Promise.all(def.clientPricingAssets.map(ensureDrivePdf));
      const [original]=await bucket.file(def.storagePath).download({validation:'crc32c'});
      const personalized=await require('./client-tariff-pdf.cjs').clientTariffPdf(bucket,original,tariffId,client);
      res.set('Content-Type','application/pdf');
      res.set('Content-Disposition',`inline; filename="${def.filename}"`);
      res.set('Cache-Control','private, no-store, max-age=0');
      res.set('X-Content-Type-Options','nosniff');
      res.set('Access-Control-Expose-Headers','X-LRF-Source-SHA256, X-LRF-Price-Multiplier');
      res.set('X-LRF-Source-SHA256',personalized.sourceSha256);
      res.set('X-LRF-Price-Multiplier',String(personalized.factor));
      return res.send(personalized.bytes);
    }
    return streamPrivateFile(res,bucket.file(def.storagePath),def.filename,'application/pdf');
  } catch(e){
    console.error('getTariffPdf',e.code||e.name);
    return res.status((['propamsa-net-2026','elios-r11-promo-prices','view-lots-prices'].includes(req.body?.tariffId)||req.body?.tariffId?.startsWith?.('elios-2026'))?503:500).json({success:false,error:'Impossible d’ouvrir ce tarif.'});
  }
});

const getNeobathDnaTariff=onRequest({timeoutSeconds:60,memory:'256MiB'},async(req,res)=>{
  if(cors(req,res))return;if(req.method!=='POST')return res.status(405).json({success:false,error:'Méthode non autorisée'});
  try{const{codeClient,departement}=req.body||{};const agent=await getAgentFromRequest(req);if(agent)return streamPrivateFile(res,bucket.file(DNA_STORAGE),'NEOBATH-DNA-Tarif.txt','text/plain; charset=utf-8');const client=await verifiedClient(codeClient,departement);if(!client)return res.status(403).json({success:false,error:'Identifiant client ou département incorrect.'});if(!clientCanAccess(client,'neobath'))return res.status(403).json({success:false,error:'Le tarif NEOBATH n’est pas autorisé pour ce compte.'});await writeClientActivity(client,{action:'tariff_view',page:'tarif:neobath-dna',title:'NEOBATH DNA Tarif',partner:'neobath',tariffId:'neobath-dna'}).catch(()=>{});if(purchasePriceMultiplier(client)!==1){const[bytes]=await bucket.file(DNA_STORAGE).download({validation:'crc32c'});res.set('Content-Type','text/plain; charset=utf-8');res.set('Cache-Control','private, no-store, max-age=0');return res.send(require('./client-tariff-text.cjs').clientDnaText(bytes,client));}return streamPrivateFile(res,bucket.file(DNA_STORAGE),'NEOBATH-DNA-Tarif.txt','text/plain; charset=utf-8');}
  catch(e){console.error('getNeobathDnaTariff',e);return res.status(500).json({success:false,error:'Impossible d’ouvrir ce tarif.'});}
});

async function fetchBuffer(url){const response=await fetch(url,{redirect:'follow'});if(!response.ok)throw new Error(`HTTP ${response.status} sur ${url}`);return Buffer.from(await response.arrayBuffer());}
async function migrateTariffs(){const migrated=[],errors=[];for(const[id,def]of Object.entries(TARIFFS)){try{const file=bucket.file(def.storagePath);const[exists]=await file.exists();if(!exists){if(def.driveId){await ensureDrivePdf(def);migrated.push(id);continue;}if(!def.source)throw new Error('Source de migration absente');const buf=await fetchBuffer(SITE+def.source);await file.save(buf,{resumable:false,contentType:'application/pdf',metadata:{cacheControl:'private,no-store,max-age=0'}});}migrated.push(id);}catch(e){errors.push({id,error:String(e.message||e)});}}try{const dnaFile=bucket.file(DNA_STORAGE);const[exists]=await dnaFile.exists();if(!exists){const chunks=[];for(const path of DNA_PARTS){chunks.push((await fetchBuffer(SITE+path)).toString('utf8'));}const packed=Buffer.from(chunks.join('').replace(/\s/g,''),'base64');const text=zlib.gunzipSync(packed).toString('utf8');await dnaFile.save(text,{resumable:false,contentType:'text/plain; charset=utf-8',metadata:{cacheControl:'private,no-store,max-age=0'}});}migrated.push('neobath-dna-text');}catch(e){errors.push({id:'neobath-dna-text',error:String(e.message||e)});}const complete=errors.length===0;await db.collection('system').doc('privateTariffsMigration').set({complete,migrated,errors,updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});return{complete,migrated,errors};}
const initializeTariffStorage=onRequest({timeoutSeconds:540,memory:'1GiB'},async(req,res)=>{if(cors(req,res))return;if(!['GET','POST'].includes(req.method))return res.status(405).json({success:false,error:'Méthode non autorisée'});try{const result=await migrateTariffs();return res.status(result.complete?200:500).json({success:result.complete,...result});}catch(e){console.error('initializeTariffStorage',e);return res.status(500).json({success:false,error:String(e.message||e)});}});
const getTariffMigrationStatus=onRequest({timeoutSeconds:30,memory:'256MiB'},async(req,res)=>{if(cors(req,res))return;try{const snap=await db.collection('system').doc('privateTariffsMigration').get();const d=snap.exists?snap.data():{};return res.json({success:true,complete:!!d.complete,migratedCount:Array.isArray(d.migrated)?d.migrated.length:0,errorCount:Array.isArray(d.errors)?d.errors.length:0});}catch(e){return res.status(500).json({success:false,error:'Statut indisponible'});}});
module.exports={getTariffPdf,getNeobathDnaTariff,initializeTariffStorage,getTariffMigrationStatus};
