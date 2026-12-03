'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { sendCrmReportMail } = require('../crm-report-mail.cjs');
const config = {smtpUser:'coryne@example.test',smtpPass:'stub',fromHeader:'Coryne <coryne@example.test>'};
const team = ['jerome@leroyfactory.fr','coryneleroyfactory@gmail.com'];
const report = {mailKind:'crm-report',crmReportCount:2,bccRecipients:['one@example.test','two@example.test'],
  subject:'Comptes rendus La Fenice',htmlContent:'<p>Notes confidentielles</p>',
  attachments:[{filename:'report.pdf',content:'c3R1Yg==',contentType:'application/pdf'}]};

test('private factory recipients, separate metadata receipt to both agents, exactly one archived report', async () => {
  const calls = [];
  let archived;
  const got = await sendCrmReportMail(report, config, {sendMail: async mail => {
    calls.push(mail);
    return calls.length === 1 ? {accepted:['one@example.test','TWO@EXAMPLE.TEST'],messageId:'report'} : {accepted:team,messageId:'receipt'};
  }}, async raw => {archived=raw; return {status:'saved'};});
  assert.equal(calls.length,2);
  assert.deepEqual(calls[0].envelope.to,report.bccRecipients);
  assert.doesNotMatch(calls[0].raw.toString(),/^(?:To|Cc|Bcc):/im);
  assert.equal(archived,calls[0].raw);
  assert.match(archived.toString(),/filename=report.pdf/);
  assert.deepEqual(calls[1].to,team);
  assert.doesNotMatch(calls[1].text,/Notes confidentielles/);
  assert.equal(calls[1].attachments,undefined);
  assert.match(calls[1].text,/Nombre de comptes rendus : 2/);
  assert.deepEqual(got.reportReceipt,{status:'smtp_accepted',accepted:team,messageId:'receipt'});
});

test('direct PDF export keeps its visible address; receipt and archive failure never re-send it', async () => {
  let n = 0;
  const got = await sendCrmReportMail({...report,mailKind:'client-direct',bccRecipients:['one@example.test']},config,{sendMail:async mail=>{
    if (++n===2) throw new Error('receipt refused');
    assert.match(mail.raw.toString(),/^To: one@example.test/m);
    return {accepted:['one@example.test'],messageId:'only-once'};
  }},async()=>{throw new Error('archive refused');});
  assert.equal(n,2);
  assert.equal(got.messageId,'only-once');
  assert.equal(got.sentCopy.status,'failed');
  assert.equal(got.reportReceipt.status,'failed');
});

test('partial external acceptance and partial internal receipts are reported separately',async()=>{
  let n=0;
  const got=await sendCrmReportMail(report,config,{sendMail:async ()=> (++n===1 ? {accepted:['one@example.test']} : {accepted:[team[1]]})},async()=>({status:'saved'}));
  assert.deepEqual(got.accepted,['one@example.test']);
  assert.deepEqual(got.rejected,['two@example.test']);
  assert.equal(got.reportReceipt.status,'partial');
  assert.deepEqual(got.reportReceipt.accepted,[team[1]]);
});

test('no internal receipt or archive when the main message was not accepted',async()=>{
  let n=0;
  await assert.rejects(sendCrmReportMail(report,config,{sendMail:async()=>{n++;return {accepted:[]};}},async()=>assert.fail('never archive')));
  assert.equal(n,1);
});

test('the CRM does not describe an internal receipt failure as supplier send failure',async()=>{
  const {reportMailFeedback}=await import('../../assets/js/crm-report-mail-status.mjs');
  const feedback=reportMailFeedback({accepted:['case@example.test'],reportReceipt:{status:'failed'}},['Case@Example.test','other@example.test']);
  assert.match(feedback.text,/Prise en charge par la messagerie : Case@Example.test/);
  assert.match(feedback.text,/Non acceptés ou non confirmés : other@example.test/);
  assert.match(feedback.text,/Accusé interne non confirmé/);
  assert.equal(feedback.warning,true);
  assert.equal(reportMailFeedback({success:true},['Case@Example.test']).warning,true);
});
