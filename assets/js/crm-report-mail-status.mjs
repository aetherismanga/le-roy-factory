export function reportMailFeedback(result, expected) {
  const clean = address => String(address || '').trim().toLowerCase();
  const accepted = Array.isArray(result.accepted) ? new Set(result.accepted.map(clean)) : null;
  const rejected = accepted ? expected.filter(address => !accepted.has(clean(address))) : [];
  const receipt = result.reportReceipt?.status;
  const lines = [
    accepted
      ? 'Prise en charge par la messagerie : ' + (expected.filter(address => accepted.has(clean(address))).join(', ') || 'aucun des destinataires demandés') + '.'
      : 'Réponse du serveur reçue, mais le statut par destinataire n’est pas disponible. Vérifiez l’historique avant de réessayer.'
  ];
  if (rejected.length) lines.push('Non acceptés ou non confirmés : ' + rejected.join(', ') + '.');
  if (receipt === 'smtp_accepted') lines.push('Accusé pris en charge pour Jérôme et Coryne.');
  else if (receipt === 'partial') lines.push('Accusé pris en charge pour une seule adresse de l’équipe.');
  else if (receipt === 'failed') lines.push('Accusé interne non confirmé. Cela ne remet pas en cause l’envoi au destinataire.');
  else lines.push('Aucun accusé interne vérifiable.');
  if (result.sentCopy?.status === 'failed') lines.push('Copie OVH non enregistrée.');
  if (result.historyRecorded === false) lines.push('Historique CRM non enregistré. Ne renvoyez pas le mail sur ce seul motif.');
  return { text: lines.join(' '), warning: !accepted || rejected.length > 0 || receipt !== 'smtp_accepted' || result.sentCopy?.status === 'failed' || result.historyRecorded === false };
}
