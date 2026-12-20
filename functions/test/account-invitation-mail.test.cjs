'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sendAccountInvitation, sendClientMail, archiveSent } = require('../account-invitation-mail.cjs');
const config = { smtpUser: 'jerome@example.test', smtpPass: 'synthetic-only', fromHeader: 'Jérôme <jerome@example.test>', replyToHeader: 'jerome@example.test' };
const payload = { bccRecipients: ['client@example.test'], subject: 'Ouverture de compte', textContent: 'Bonjour, voici votre formulaire.', htmlContent: '<p>Bonjour, voici votre formulaire.</p>' };

test('one visible recipient and identical MIME in SMTP and Sent', async () => {
  let sent, archived;
  const result = await sendAccountInvitation(payload, config, { sendMail: async message => {
    sent = message; return { messageId: 'test-message', accepted: ['client@example.test'], rejected: [] };
  } }, async raw => { archived = raw; return { status: 'saved', mailbox: config.smtpUser, folder: 'Sent' }; });
  assert.deepEqual(sent.envelope.to, ['client@example.test']);
  assert.match(sent.raw.toString(), /^To: client@example.test$/m);
  assert.doesNotMatch(sent.raw.toString(), /^Bcc:/m);
  assert.match(sent.raw.toString(), /multipart\/alternative/);
  assert.equal(archived, sent.raw);
  assert.equal(result.deliveryStatus, 'smtp_accepted');
  assert.equal(result.sentCopy.status, 'saved');
});

test('archive failure leaves the accepted send successful without retrying SMTP', async () => {
  let calls = 0;
  const result = await sendAccountInvitation(payload, config, { sendMail: async () => {
    calls++; return { accepted: ['client@example.test'], messageId: 'kept' };
  } }, async () => { throw new Error('Mailbox unavailable'); });
  assert.equal(calls, 1);
  assert.equal(result.messageId, 'kept');
  assert.equal(result.sentCopy.status, 'failed');
});

test('SMTP rejection or missing recipient acceptance never archives a sent message', async () => {
  for (const sendMail of [async () => { throw new Error('SMTP refused'); }, async () => ({ accepted: [], rejected: ['client@example.test'] })]) {
    let archived = false;
    await assert.rejects(sendAccountInvitation(payload, config, { sendMail }, async () => { archived = true; }));
    assert.equal(archived, false);
  }
});

test('invalid or multiple recipients fail before contacting SMTP', async () => {
  for (const bccRecipients of [[], ['a@example.test', 'b@example.test'], ['bad'], ['a@example.test\r\nBcc: other@example.test']]) {
    let called = false;
    await assert.rejects(sendAccountInvitation({ ...payload, bccRecipients }, config, { sendMail: async () => { called = true; } }));
    assert.equal(called, false);
  }
});

test('Sent folder is discovered, APPEND is confirmed, TLS and private logging preserved', async () => {
  let options, append, closed = false;
  class FakeImap {
    constructor(value) { options = value; }
    on() {}
    async connect() {}
    async list() { return [{ path: 'INBOX' }, { path: 'INBOX.Envoyés', specialUse: '\\Sent' }]; }
    async append(...args) { append = args; return { uid: 17 }; }
    async logout() { closed = true; }
    close() {}
  }
  const raw = Buffer.from('synthetic MIME');
  const result = await archiveSent(raw, config, FakeImap);
  assert.equal(options.host, 'ssl0.ovh.net'); assert.equal(options.port, 993);
  assert.equal(options.secure, true); assert.equal(options.logger, false);
  assert.deepEqual(append.slice(0, 3), ['INBOX.Envoyés', raw, ['\\Seen']]);
  assert.equal(result.folder, 'INBOX.Envoyés'); assert.equal(closed, true);
  FakeImap.prototype.append = async () => false;
  await assert.rejects(archiveSent(raw, config, FakeImap), /non confirmée/);
});

test('direct client mail preserves its PDF and records partial recipient acceptance without resending',async()=>{
  let calls=0,raw;
  const result=await sendClientMail({...payload,bccRecipients:['client@example.test','refused@example.test'],attachments:[{filename:'devis.pdf',content:Buffer.from('PDF-test').toString('base64'),contentType:'application/pdf'}]},config,{sendMail:async message=>{
    calls++;raw=message.raw.toString();return{messageId:'partial-message',accepted:['client@example.test'],rejected:['refused@example.test']};
  }},async()=>({status:'saved',mailbox:config.smtpUser}));
  assert.equal(calls,1);assert.match(raw,/filename=devis.pdf/);assert.match(raw,/application\/pdf/);
  assert.equal(result.deliveryStatus,'partial');assert.deepEqual(result.rejected,['refused@example.test']);
  assert.equal(result.sentCopy.status,'saved');
});

const {copyToAgency,mirrorInvitation}=require('../account-invitation-mail.cjs');
const {findOriginal}=require('../scripts/recover-account-update.cjs');
test('archive once in Gmail Sent with the original date and bytes',async()=>{
  const date=new Date(), raw=Buffer.from('Message-ID: <test@example.test>\r\n\r\nBonjour');
  let count=0;
  class Fake {
    constructor(opts){assert.equal(opts.host,'imap.gmail.com');assert.equal(opts.secure,true);}
    on(){} async connect(){} async logout(){}
    async list(){return [{path:'[Gmail]/Messages envoyés',specialUse:'\\Sent'}];}
    async mailboxOpen(path,opts){assert.equal(opts.readOnly,true);}
    async search(q){assert.equal(q.header['Message-ID'],'<test@example.test>');return count?[10]:[];}
    async append(path,msg,flags,when){assert.equal(when,date);assert.equal(msg,raw);count++;return true;}
  }
  for(let n=0;n<2;n++)assert.equal((await copyToAgency(raw,date,'test',Fake)).status,'saved');
  assert.equal(count,1);
  Fake.prototype.search=async()=>false;
  await assert.rejects(copyToAgency(raw,date,'test',Fake));
  assert.equal(count,1);
});
test('Gmail failure cannot repeat SMTP or erase OVH success',async()=>{
  let sends=0;
  const r=await sendAccountInvitation(payload,config,{sendMail:async()=>{sends++;return {accepted:payload.bccRecipients};}},
    (raw,c)=>mirrorInvitation(raw,c,async()=>({status:'saved'}),async()=>{throw Error();}));
  assert.equal(sends,1);assert.equal(r.sentCopy.status,'saved');assert.equal(r.sentCopy.gmail.status,'unconfirmed');
});
test('recovery requires exactly one original with matching subject, sender, recipient and timestamp',async()=>{
  const original={internalDate:new Date('2026-12-15T12:26:00Z'),envelope:{from:[{address:'jerome@leroyfactory.fr'}],to:[{address:'client@example.test'}],subject:'Mise à jour de votre compte LE ROY FACTORY'},source:Buffer.from('mime')};
  const imap={search:async()=>[1],fetchOne:async()=>original};
  const lookup=client=>findOriginal(client,'client@example.test','2026-12-15T12:26:00Z');
  assert.equal(await lookup(imap),original);
  await assert.rejects(lookup({...imap,search:async()=>[1,2]}));
  original.internalDate=new Date('2026-12-14T12:26:00Z');
  await assert.rejects(lookup(imap));
});
