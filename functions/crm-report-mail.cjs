'use strict';

const { sendClientMail } = require('./account-invitation-mail.cjs');

const TEAM = Object.freeze(['jerome@leroyfactory.fr', 'coryneleroyfactory@gmail.com']);
const cleanAddress = value => String(value ?? '').trim().toLowerCase();
const countFor = value => Number.isSafeInteger(value) && value > 0 && value <= 10000 ? value : null;

async function sendCrmReportMail(payload, config, transporter, archive) {
  const count = countFor(payload.crmReportCount);
  // A direct PDF export intentionally has one visible recipient. Keep a visit
  // report's selected factory contacts private from each other as before.
  const info = await sendClientMail(payload, config, transporter, archive, {
    privateRecipients: payload.mailKind !== 'client-direct'
  });
  const expected = new Set(payload.bccRecipients.map(cleanAddress));
  const accepted = [...new Set((info.accepted || []).map(cleanAddress))].filter(email => expected.has(email));
  const rejected = [...expected].filter(email => !accepted.includes(email));
  let reportReceipt;
  try {
    // Separate message to the two authorised CRM addresses. No PDF, customer
    // notes, or recipients are added to the supplier's original envelope.
    const receipt = await transporter.sendMail({
      from: config.fromHeader,
      to: [...TEAM],
      subject: 'CRM Le Roy Factory : accusé de prise en charge',
      text: [
        'Le serveur de messagerie a pris en charge un envoi depuis le CRM Le Roy Factory.',
        'Objet : ' + String(payload.subject).replace(/[\r\n]+/g, ' '),
        ...(count === null ? [] : ['Nombre de comptes rendus : ' + count]),
        'Destinataires acceptés : ' + accepted.join(', '),
        ...(rejected.length ? ['Destinataires non acceptés : ' + rejected.join(', ')] : []),
        ...(info.messageId ? ['Identifiant du message : ' + info.messageId] : []),
        'Cet accusé ne confirme ni la réception dans la boîte du destinataire ni la lecture.'
      ].join('\n')
    });
    const got = new Set((receipt.accepted || []).map(cleanAddress));
    const received = TEAM.filter(email => got.has(email));
    reportReceipt = {
      status: received.length === TEAM.length ? 'smtp_accepted' : received.length ? 'partial' : 'failed',
      accepted: received, messageId: receipt.messageId || null
    };
  } catch {
    // An internal receipt failure must never invite another supplier send.
    reportReceipt = { status: 'failed', accepted: [], messageId: null };
  }
  return { ...info, accepted, rejected, reportCount: count, reportReceipt };
}

module.exports = { sendCrmReportMail };
