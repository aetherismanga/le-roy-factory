const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const req = createRequire(require('node:path').resolve('functions/package.json'));
const { GoogleAuth } = req('google-auth-library');
const admin = req('firebase-admin');
const {fileId, sha256} = require('./source.json');
async function main() {
  const {checkRandalReport} = await import('../../assets/js/randal-releve.mjs');
  if (!/^[\w-]{20,100}$/.test(fileId) || !/^[a-f0-9]{64}$/.test(sha256)) throw Error('Source incorrecte.');
  const auth = new GoogleAuth({scopes:['https://www.googleapis.com/auth/drive.readonly']});
  const client = await auth.getClient();
  const response = await client.request({url:'https://www.googleapis.com/drive/v3/files/'+fileId,
    params:{alt:'media'}, responseType:'arraybuffer',timeout:30000});
  const bytes = Buffer.from(response.data);
  if (bytes.length > 500000 || createHash('sha256').update(bytes).digest('hex') !== sha256) throw Error('Empreinte incorrecte.');
  const data = JSON.parse(bytes.toString('utf8'));
  const report = checkRandalReport(data);
  if (!report) throw Error('Relevé invalide.');
  const app = admin.initializeApp({projectId:'le-roy-factory'});
  try {
    const db = app.firestore(), ref = db.doc('parametres/statistiques-randal');
    await db.runTransaction(async tx => {
      const current = await tx.get(ref);
      if (current.exists && current.get('dateTo') > report.dateTo) throw Error('Un relevé plus récent existe.');
      if (current.get('snapshotSha256') !== sha256) tx.set(ref,{...data,snapshotSha256:sha256});
    });
    const saved = (await ref.get()).data();
    const readback = checkRandalReport(saved);
    if (!readback || saved.snapshotSha256 !== sha256 || readback.ca !== report.ca || readback.prev !== report.prev ||
        readback.clients.length !== report.clients.length ||
        !require('node:util').isDeepStrictEqual(readback,report)) throw Error('Relecture différente.');
    console.log('Relevé privé vérifié : '+report.clients.length+' comptes au '+report.dateTo+'.');
  } finally { await app.delete(); }
}
main().catch(e=>{console.error('Import Randal interrompu.', e.response?.status || e.code || (e.constructor===Error ? e.message : 'Erreur fournisseur'));process.exitCode=1;});
