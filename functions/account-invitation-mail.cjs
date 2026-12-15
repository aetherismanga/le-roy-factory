'use strict';

const MailComposer = require('nodemailer/lib/mail-composer');
const { ImapFlow } = require('imapflow');

// SMTP does not create a copy in Sent. Append the exact MIME message only
// after acceptance, using the same existing mailbox credentials over TLS.
async function archiveSent(raw, config, Client = ImapFlow) {
  const imap = new Client({
    host: 'ssl0.ovh.net', port: 993, secure: true,
    auth: { user: config.smtpUser, pass: config.smtpPass },
    logger: false, connectionTimeout: 10000, greetingTimeout: 10000,
    socketTimeout: 15000, disableAutoIdle: true
  });
  imap.on('error', () => {}); // Connection errors are handled by awaited calls.
  try {
    await imap.connect();
    const folders = await imap.list();
    const sent = folders.find(folder => folder.specialUse === '\\Sent');
    if (!sent) throw new Error('Dossier des messages envoyés introuvable.');
    const result = await imap.append(sent.path, raw, ['\\Seen'], new Date());
    if (!result) throw new Error('Copie du message non confirmée par la messagerie.');
    return { status: 'saved', mailbox: config.smtpUser, folder: sent.path };
  } finally {
    await imap.logout().catch(() => imap.close());
  }
}

async function sendClientMail(payload, config, transporter, archive = archiveSent, { privateRecipients = false } = {}) {
  const recipients = payload.bccRecipients;
  if (!Array.isArray(recipients) || !recipients.length ||
      recipients.some(email => typeof email !== 'string' || !/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(email)) ||
      !payload.subject || !payload.htmlContent) throw new Error('Un e-mail client valide, un objet et un message sont obligatoires.');
  if (!config.smtpPass) throw new Error('Mot de passe SMTP indisponible pour cet expéditeur.');
  const compiled = new MailComposer({
    from: config.fromHeader, replyTo: config.replyToHeader,
    ...(privateRecipients ? { bcc: recipients } : { to: recipients }), subject: payload.subject,
    text: payload.textContent || undefined, html: payload.htmlContent,
    attachments: (Array.isArray(payload.attachments) ? payload.attachments : []).filter(item=>item?.filename&&item?.content).map(item=>({
      filename:item.filename,content:Buffer.from(item.content,'base64'),contentType:item.contentType||undefined,
      cid:item.cid||undefined,contentDisposition:item.inline?'inline':'attachment'
    }))
  }).compile();
  const raw = await new Promise((resolve, reject) => compiled.build((error, message) => error ? reject(error) : resolve(message)));
  const info = await transporter.sendMail({ envelope: compiled.getEnvelope(), raw });
  const accepted = (info.accepted || []).map(email => String(email).trim().toLowerCase());
  if (!recipients.some(email => accepted.includes(email.trim().toLowerCase()))) {
    throw new Error('Le serveur mail n’a pas confirmé la prise en charge du destinataire.');
  }
  // A failed archive must never turn a successful send into a retryable failure.
  let sentCopy;
  const accountUpdate = payload.mailKind === 'client-direct' && !privateRecipients &&
    recipients.length === 1 && payload.subject.trim() === 'Mise à jour de votre compte LE ROY FACTORY';
  const save = archive === archiveSent && config.smtpUser === 'jerome@leroyfactory.fr' &&
    (accountUpdate || payload.mailKind === 'account-invitation') ? mirrorInvitation : archive;
  try { sentCopy = await save(raw, config); }
  catch (_) { sentCopy = { status: 'failed', mailbox: config.smtpUser }; }
  const rejected=recipients.filter(email=>!accepted.includes(email.trim().toLowerCase()));
  return { ...info, sentCopy, rejected, deliveryStatus: rejected.length?'partial':'smtp_accepted' };
}


const AGENCY = 'agenceleroyfactory@gmail.com';
async function withSent(host, user, pass, run, Client = ImapFlow) {
  if (!pass) throw new Error('Accès IMAP non configuré');
  const imap = new Client({
    host, port:993, secure:true, auth:{user,pass}, logger:false,
    connectionTimeout:10000, greetingTimeout:10000, socketTimeout:15000, disableAutoIdle:true
  });
  imap.on('error', () => {});
  try {
    await imap.connect();
    const sent = (await imap.list()).find(f=>f.specialUse==='\\Sent');
    if (!sent) throw new Error('Dossier Envoyés introuvable');
    await imap.mailboxOpen(sent.path,{readOnly:true});
    return await run(imap,sent.path);
  } finally { await imap.logout().catch(()=>imap.close()); }
}

// IMAP APPEND only. Never submit to SMTP here, including when recovering a copy.
async function copyToAgency(raw, date, password, Client = ImapFlow) {
  const headers = raw.toString('latin1',0,65536).split(/\r?\n\r?\n/)[0];
  const id = /^Message-ID:\s*(<[^<>\s]+>)/im.exec(headers)?.[1];
  if (!id) throw new Error('Message-ID absent');
  return withSent('imap.gmail.com',AGENCY,password,async (imap,path)=>{
    async function exists() {
      const hits = await imap.search({header:{'Message-ID':id}},{uid:true});
      if (!Array.isArray(hits)) throw new Error('Recherche non confirmée');
      return hits.length>0;
    }
    if (!await exists()) {
      if (!await imap.append(path,raw,['\\Seen'],date) || !await exists())
        throw new Error('Copie Gmail non confirmée');
    }
    return {status:'saved',mailbox:AGENCY};
  },Client);
}

async function mirrorInvitation(raw,config,archive=archiveSent,copy=copyToAgency) {
  let ovh;
  try { ovh=await archive(raw,config); }
  catch { ovh={status:'failed',mailbox:config.smtpUser}; }
  try {
    const gmail=await copy(raw,new Date(),process.env.GMAIL_AGENCY_APP_PASSWORD);
    return {...ovh,gmail};
  } catch {
    console.warn('Copie Gmail non confirmée après acceptation SMTP');
    return {...ovh,gmail:{status:'unconfirmed',mailbox:AGENCY}};
  }
}

async function sendAccountInvitation(payload, config, transporter, archive) {
  if (!Array.isArray(payload.bccRecipients) || payload.bccRecipients.length!==1) throw new Error('Un seul e-mail client est obligatoire.');
  return sendClientMail({...payload,mailKind:'account-invitation'}, config, transporter, archive);
}
module.exports = { sendAccountInvitation, sendClientMail, archiveSent, mirrorInvitation, copyToAgency, withSent };
