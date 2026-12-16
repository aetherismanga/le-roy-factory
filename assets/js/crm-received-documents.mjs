const FILE_API = 'https://us-central1-le-roy-factory.cloudfunctions.net/getAccountRequestAttachment';
const labels = new Map([['rib','RIB'],['kbis','Kbis']]);
const statuses = new Map([['validee','Validée'],['a_valider','À valider'],['complement','Complément demandé'],['refusee','Refusée']]);
function belongs(r,id) {
  if (r.clientId) return r.clientId === id;
  return r.requestType === 'mise_a_jour' && r.existingClientId === id;
}
function dateMs(value) {
  const ms = value?.toMillis?.() ?? (value ? new Date(value).getTime() : 0);
  return Number.isFinite(ms) ? ms : 0;
}

export function receivedDocuments(clientId, requests) {
  if (!clientId) return [];
  const seen = new Set();
  return requests.filter(r => belongs(r,clientId) && statuses.has(r.status) && /^[a-zA-Z0-9_-]{1,120}$/.test(r.id))
    .sort((a,b) => dateMs(b.submittedAt) - dateMs(a.submittedAt))
    .flatMap(r => (Array.isArray(r.attachments) ? r.attachments : []).flatMap((a,index) => {
      if (!a || typeof a.filename !== 'string' || !a.filename.trim()) return [];
      const prefix = 'account-requests/' + r.id + '/';
      if (typeof a.storagePath !== 'string' || !a.storagePath.startsWith(prefix)) return [];
      const object = a.storagePath.slice(prefix.length);
      if (!object || object.includes('/') || object === '.' || object === '..' || seen.has(a.storagePath)) return [];
      seen.add(a.storagePath);
      return [{requestId:r.id,index,name:a.filename,role:labels.get(String(a.role).toLowerCase()) || 'Autre pièce',
        status:statuses.get(r.status),date:dateMs(r.submittedAt),pdf:/\.pdf$/i.test(a.filename)}];
    }));
}

export async function fetchReceivedAttachment(file, user, fetcher = fetch) {
  const token = await user?.getIdToken();
  if (!token) throw new Error('Reconnectez-vous au CRM pour accéder à ce document.');
  const response = await fetcher(FILE_API,{method:'POST',cache:'no-store',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
    body:JSON.stringify({requestId:file.requestId,index:file.index})});
  if (response.status === 401 || response.status === 403) throw new Error('Votre session ne permet plus d’accéder à ce document. Reconnectez-vous au CRM.');
  if (!response.ok) throw new Error('Impossible de récupérer ce document.');
  const payload = await response.json();
  if (!payload.success || typeof payload.content !== 'string' || !payload.content) throw new Error('Ce document est indisponible.');
  const decoded = atob(payload.content);
  const bytes = Uint8Array.from(decoded,c=>c.charCodeAt(0));
  return {bytes,pdf:decoded.startsWith('%PDF-')};
}

// Only PDF bytes are previewed. Other uploads are downloads, not active content.
export function mountReceivedDocuments(section,{load,currentUser}) {
  const list = section.querySelector('ul'), status = section.querySelector('[role=status]'), retry = section.querySelector('[data-retry]');
  let version = 0, selection = '';
  async function show(clientId) {
    const run = ++version;
    selection = clientId || '';
    list.replaceChildren();
    section.hidden = !selection;
    retry.hidden = true;
    if (!selection) { status.textContent = ''; return; }
    status.textContent = 'Chargement des pièces reçues…';
    const user = currentUser();
    const isCurrent = () => run === version && user && currentUser()?.uid === user.uid;
    try {
      const rows = await load(clientId);
      if (!isCurrent()) return;
      const files = receivedDocuments(clientId,rows);
      status.textContent = files.length ? '' : 'Aucune pièce reçue dans une demande liée à cette fiche.';
      const linkedRequests = new Set();
      for (const file of files) {
        const li = document.createElement('li'), info = document.createElement('div'), title = document.createElement('strong');
        title.textContent = file.name;
        const meta = document.createElement('small');
        meta.textContent = [file.role,file.status,file.date && new Date(file.date).toLocaleDateString('fr-FR')].filter(Boolean).join(' · ');
        info.append(title,meta);
        const buttons = document.createElement('div');
        buttons.className = 'received-document-actions';
        for (const view of file.pdf ? [true,false] : [false]) {
          const button = document.createElement('button');
          button.type = 'button'; button.className = 'filter-btn';
          button.textContent = view ? 'Ouvrir le PDF' : 'Télécharger';
          button.addEventListener('click',async () => {
            if (!isCurrent()) return;
            const preview = view ? window.open('', '_blank') : null;
            if (preview) { preview.opener = null; preview.document.title = 'Chargement du PDF…'; }
            button.disabled = true; status.textContent = '';
            try {
              const {bytes,pdf} = await fetchReceivedAttachment(file,user);
              if (!isCurrent()) { preview?.close(); return; }
              if (view && !pdf) { preview?.close(); throw new Error('L’aperçu n’est pas disponible. Utilisez Télécharger.'); }
              if (preview && pdf && !preview.closed) {
                const url = URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
                preview.location.replace(url);
                setTimeout(()=>URL.revokeObjectURL(url),600000);
              } else {
                const url = URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
                const link = document.createElement('a');
                link.href = url; link.download = file.name; document.body.append(link); link.click(); link.remove();
                setTimeout(()=>URL.revokeObjectURL(url),30000);
              }
            } catch(error) {
              preview?.close();
              if (isCurrent()) status.textContent = error.message || 'Impossible de récupérer ce document.';
            } finally { button.disabled = false; }
          });
          buttons.append(button);
        }
        if (!linkedRequests.has(file.requestId)) {
          linkedRequests.add(file.requestId);
          const link = document.createElement('a');
          link.className = 'filter-btn';
          link.textContent = 'Voir la demande';
          link.href = 'demandes-clients.html?request=' + encodeURIComponent(file.requestId);
          link.target = '_blank'; link.rel = 'noopener noreferrer';
          buttons.append(link);
        }
        li.append(info,buttons); list.append(li);
      }
    } catch {
      if (!isCurrent()) return;
      status.textContent = 'Impossible de charger les pièces reçues.';
      retry.hidden = false;
    }
  }
  retry.addEventListener('click',()=>show(selection));
  return {show,clear:()=>show('')};
}
