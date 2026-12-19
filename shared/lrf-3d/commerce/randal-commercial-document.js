import {escapeDocument as esc} from '../composition-document.js';
const tidy=v=>String(v??'').trim();
const join=(list,sep=' ')=>list.map(tidy).filter(Boolean).join(sep);
const cash=v=>Number.isFinite(v)?new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(v):'À confirmer';
const fmt=new Intl.DateTimeFormat('fr-FR',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Paris'});
const textSafe=v=>tidy(v).replace(/[\u202f\u00a0]/g,' ').replace(/[‐‑−–—]/g,'-');
export function documentParties({negoce={},finalCustomer={},guest={}}={}){
 return [
  {label:'Négoce',lines:[negoce.societe||negoce.name,negoce.codeClient&&'Code client : '+negoce.codeClient,negoce.contact,negoce.adresse,join([negoce.codePostal,negoce.ville]),negoce.email,negoce.telephone].map(tidy).filter(Boolean)},
  {label:'Client final',lines:[join([finalCustomer.firstName,finalCustomer.lastName])||guest.name,finalCustomer.company,finalCustomer.address||guest.adresse,join([finalCustomer.postcode||guest.codePostal,finalCustomer.city||guest.ville]),finalCustomer.email||guest.email,finalCustomer.telephone||guest.telephone].map(tidy).filter(Boolean)}
 ];
}
export function normalizeRandalCommercial(input){
 const rows=(input.rows||[]).map(r=>({name:tidy(r.name)||'Article',reference:tidy(r.reference),detail:tidy(r.detail),note:tidy(r.note),
  quantity:Number.isFinite(r.quantity)&&r.quantity>0?r.quantity:1,total:Number.isFinite(r.total)?r.total:null}));
 return {...input,rows,date:fmt.format(input.date||new Date()),number:tidy(input.number),reference:tidy(input.siteReference),parties:documentParties(input),
  totalLabel:input.total==null?'Sous-total TTC renseigné':'Total mobilier TTC indicatif',amount:cash(input.total??input.subtotal),
  notes:[...(input.total==null?['Les articles sans prix ne sont pas inclus dans le sous-total.']:[]),'Mobilier RANDAL uniquement. Carrelage, équipements non chiffrés, pose et transport ne sont pas inclus.','Tarifs et disponibilités à confirmer avant commande. Vérifier les cotes sur chantier. Document non contractuel.']};
}
const lineHTML=lines=>lines.length?lines.map(x=>'<div>'+esc(x)+'</div>').join(''):'<div class="lrf-doc-muted">Non renseigné</div>';
const heading=(m,caption)=>'<header><p>LE ROY FACTORY <span> / '+esc(m.brand)+'</span></p><h1>'+esc(caption)+'</h1><div class="lrf-doc-meta"><b>Réf. chantier : '+esc(m.reference)+'</b><span>Édité le '+esc(m.date)+(m.number?' · Projet '+esc(m.number):'')+'</span></div></header>';
export function randalCommercialMarkup(input){
 const m=normalizeRandalCommercial(input),rows=m.rows.map(r=>'<tr><td><strong>'+esc(r.name)+'</strong>'+(r.detail?'<div>'+esc(r.detail)+'</div>':'')+(r.note?'<div class="lrf-doc-muted">'+esc(r.note)+'</div>':'')+'</td><td>'+esc(r.reference||'—')+'</td><td class="lrf-doc-right">'+esc(r.quantity)+'</td><td class="lrf-doc-right">'+esc(cash(r.total))+'</td></tr>').join('');
 const annexes=(m.plans||[]).map((p,i)=>'<section class="lrf-doc-annex">'+heading(m,'Annexe '+(i+1)+' · '+p.title)+'<div class="lrf-doc-drawing">'+p.svg+'</div>'+(p.note?'<p>'+esc(p.note)+'</p>':'')+'</section>').join('');
 return heading(m,'Devis mobilier')+'<div class="lrf-doc-parties">'+m.parties.map(p=>'<section><h2>'+esc(p.label)+'</h2>'+lineHTML(p.lines)+'</section>').join('')+'</div><table><thead><tr><th>Désignation</th><th>Référence</th><th class="lrf-doc-right">Qté</th><th class="lrf-doc-right">Montant TTC</th></tr></thead><tbody>'+(rows||'<tr><td colspan="4">Aucun mobilier RANDAL renseigné.</td></tr>')+'</tbody></table><aside class="lrf-doc-totals"><span>'+esc(m.totalLabel)+'</span><strong>'+esc(m.amount)+'</strong></aside><div class="lrf-doc-notes">'+m.notes.map(x=>'<p>'+esc(x)+'</p>').join('')+'</div>'+annexes;
}
const printCSS=`
#lrf-randal-print{display:none}
@media print{
 @page{size:A4 portrait;margin:14mm 15mm}
 html body.lrf-randal-commercial-print{display:block!important;overflow:visible!important;margin:0!important;padding:0!important;min-height:0!important;background:white!important}
 body.lrf-randal-commercial-print>:not(#lrf-randal-print){display:none!important}
 body.lrf-randal-commercial-print #lrf-randal-print{display:block!important;box-sizing:border-box;font:10pt/1.42 Arial,sans-serif;color:#293330;background:white;max-width:none;margin:0;padding:0}
 #lrf-randal-print *{box-sizing:border-box;box-shadow:none;text-shadow:none}
 #lrf-randal-print header{display:block;position:static;background:white;padding:0 0 4mm;margin:0 0 6mm;border:none;border-bottom:1pt solid #aa8c58}
 #lrf-randal-print header p{font-weight:bold;font-size:9pt;letter-spacing:1pt;margin:0;color:#423a2b}
 #lrf-randal-print h1{font-size:25pt;line-height:1.13;letter-spacing:0;text-transform:none;margin:3mm 0 4mm;color:#26372e}
 #lrf-randal-print .lrf-doc-meta{display:flex;justify-content:space-between;gap:7mm;font-size:9pt;align-items:flex-start}
 #lrf-randal-print .lrf-doc-meta span{text-align:right}
 #lrf-randal-print .lrf-doc-parties{display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin-bottom:6mm;break-inside:avoid}
 #lrf-randal-print .lrf-doc-parties section{min-width:0;padding:3mm 4mm;border:1pt solid #d6cec0;border-radius:1.5mm;overflow-wrap:anywhere}
 #lrf-randal-print h2{margin:0 0 2mm;font-size:10pt;letter-spacing:.35pt;text-transform:uppercase}
 #lrf-randal-print table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0;min-width:0;font:9pt/1.4 Arial,sans-serif}
 #lrf-randal-print thead{display:table-header-group}
 #lrf-randal-print :is(th,td){border:0;border-bottom:.55pt solid #d6cec0;text-align:left;background:white;color:#293330;vertical-align:top;padding:2.4mm 1.4mm;overflow-wrap:anywhere}
 #lrf-randal-print th{font-weight:bold;color:#26372e;border-top:1pt solid #aa8c58}
 #lrf-randal-print th:first-child{width:54%}#lrf-randal-print th:nth-child(2){width:21%}#lrf-randal-print th:nth-child(3){width:7%}
 #lrf-randal-print tr{break-inside:avoid}
 #lrf-randal-print .lrf-doc-right{text-align:right}
 #lrf-randal-print .lrf-doc-totals{display:flex;justify-content:space-between;align-items:center;margin-top:3mm;padding:4mm 2mm;border-bottom:1pt solid #aa8c58;break-inside:avoid}
 #lrf-randal-print .lrf-doc-totals strong{font-size:15pt}
 #lrf-randal-print .lrf-doc-notes{margin-top:4mm;font-size:8pt}
 #lrf-randal-print .lrf-doc-notes p{margin:1.5mm 0}
 #lrf-randal-print .lrf-doc-muted{color:#525550}
 #lrf-randal-print .lrf-doc-annex{break-before:page}
 #lrf-randal-print .lrf-doc-annex h1{font-size:19pt}
 #lrf-randal-print .lrf-doc-drawing svg{display:block;width:100%;height:auto;max-height:206mm}
 #lrf-randal-print .lrf-doc-annex>p{margin-top:4mm;font-size:8.5pt}
}`;
export function printRandalCommercialDocument(input,{doc=document,view=window}={}){
 const previous=doc.getElementById('lrf-randal-print');previous?.remove();
 const root=doc.createElement('article');root.id='lrf-randal-print';root.innerHTML='<style>'+printCSS+'</style>'+randalCommercialMarkup(input);
 doc.body.append(root);doc.body.classList.add('lrf-randal-commercial-print');
 const cleanup=()=>{root.remove();if(!doc.getElementById(root.id))doc.body.classList.remove('lrf-randal-commercial-print');};
 view.addEventListener('afterprint',cleanup,{once:true});
 try{view.print();}catch(e){view.removeEventListener('afterprint',cleanup);cleanup();throw e;}
}

const previewCSS=`
#lrf-randal-print-preview{box-sizing:border-box;position:fixed;inset:0;width:min(1080px,calc(100% - 24px));max-width:none;height:min(890px,calc(100% - 28px));height:min(890px,calc(100dvh - 28px));max-height:none;margin:auto;padding:0;overflow:hidden;border:1px solid #d6cec0;border-radius:16px;background:#eeeae2;color:#293330;color-scheme:light}
#lrf-randal-print-preview[open]{display:flex;flex-direction:column}
#lrf-randal-print-preview::backdrop{background:#1d2526a8}
#lrf-randal-print-preview .lrf-preview-top{position:static;display:flex;justify-content:space-between;align-items:center;gap:4px 16px;flex-shrink:0;box-sizing:border-box;padding:10px 12px 10px 16px;background:#fff;border-bottom:1px solid #d6cec0}
#lrf-randal-print-preview .lrf-preview-heading{margin:0;font:700 clamp(1rem,3.8vw,1.3rem)/1.2 Arial,sans-serif;color:#292d2a;text-transform:none;letter-spacing:0}
#lrf-randal-print-preview .lrf-preview-actions{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-shrink:0;padding:9px 14px;background:#fff;border-bottom:1px solid #d6cec0}
#lrf-randal-print-preview :is(.lrf-preview-back,.lrf-preview-close,.lrf-preview-print){display:inline-flex;align-items:center;justify-content:center;min-height:44px;border:1px solid #c9c1b2;border-radius:8px;background:#fff;color:#292d2a;cursor:pointer;font:700 .88rem/1.12 Arial,sans-serif;padding:5px 13px;text-transform:none;letter-spacing:0}
#lrf-randal-print-preview .lrf-preview-close{font:400 1.65rem/1 Arial,sans-serif;width:44px;padding:0}
#lrf-randal-print-preview .lrf-preview-print{background:#2a322e;color:#fff;border-color:#2a322e}
#lrf-randal-print-preview button:focus-visible{outline:2px solid #584618;outline-offset:2px}
#lrf-randal-print-preview .lrf-preview-scroll{padding:clamp(8px,2.4vw,25px);overflow:auto;overscroll-behavior:contain}
#lrf-randal-print-preview .lrf-randal-document-paper{box-sizing:border-box;max-width:820px;margin:auto;background:#fff;padding:clamp(10px,4vw,35px);color:#293330;font:10pt/1.42 Arial,sans-serif;box-shadow:0 6px 21px #312f2d23}
#lrf-randal-print-preview .lrf-doc-annex{border-top:1px solid #d6cec0;padding-top:20px;margin-top:24px}
@media(max-width:550px){
 #lrf-randal-print-preview{width:calc(100% - 12px);height:calc(100dvh - 12px);border-radius:11px}
 #lrf-randal-print-preview .lrf-preview-top{padding:6px 7px 6px 10px}#lrf-randal-print-preview .lrf-preview-actions{padding:5px 7px}
 #lrf-randal-print-preview .lrf-randal-document-paper h1{font-size:clamp(1.15rem,6vw,1.65rem)}
 #lrf-randal-print-preview .lrf-randal-document-paper .lrf-doc-meta{display:grid;gap:4px;font-size:8.5pt}
 #lrf-randal-print-preview .lrf-randal-document-paper .lrf-doc-meta span{text-align:left}
 #lrf-randal-print-preview .lrf-randal-document-paper .lrf-doc-parties{gap:4px;margin-bottom:10px}
 #lrf-randal-print-preview .lrf-randal-document-paper .lrf-doc-parties section{padding:6px;font-size:.73rem}
 #lrf-randal-print-preview .lrf-randal-document-paper table{font-size:7.8pt}
 #lrf-randal-print-preview .lrf-randal-document-paper :is(th,td){padding:4px 2px}
 #lrf-randal-print-preview .lrf-randal-document-paper th:first-child{width:43%}
 #lrf-randal-print-preview .lrf-randal-document-paper th:nth-child(2){width:25%}
 #lrf-randal-print-preview .lrf-randal-document-paper th:nth-child(3){width:8%}
 #lrf-randal-print-preview .lrf-randal-document-paper .lrf-doc-totals strong{font-size:11pt}
 #lrf-randal-print-preview .lrf-randal-document-paper .lrf-doc-drawing svg{max-width:none}
 #lrf-randal-print-preview .lrf-preview-draw-scroll{overflow:auto;overscroll-behavior-inline:contain}
 #lrf-randal-print-preview .lrf-preview-draw-scroll svg{min-width:500px;max-height:none}
}
@media print{body.lrf-randal-commercial-print>#lrf-randal-print-preview{display:none!important}}
`;
const previewPaper=printCSS.slice(printCSS.indexOf(' #lrf-randal-print *{'),printCSS.lastIndexOf('}'))
 .replaceAll('#lrf-randal-print','#lrf-randal-print-preview .lrf-randal-document-paper');
export function previewRandalCommercialDocument(input,{doc=document,view=window,returnFocus=doc.activeElement,canPrint=()=>true}={}){
 const previous=doc.getElementById('lrf-randal-print-preview');if(previous?.open){previous.querySelector('.lrf-preview-close')?.focus();return;}
 const scroller=doc.querySelector('#quote-panel'),originalTop=scroller?.scrollTop,originalX=view.scrollX,originalY=view.scrollY;
 const dialog=doc.createElement('dialog');dialog.id='lrf-randal-print-preview';dialog.setAttribute('aria-labelledby','lrf-randal-print-preview-heading');
 dialog.innerHTML='<style>'+previewPaper+previewCSS+'</style><header class="lrf-preview-top"><h2 class="lrf-preview-heading" id="lrf-randal-print-preview-heading">Aperçu avant impression</h2><button type="button" class="lrf-preview-close" aria-label="Fermer l’aperçu d’impression">×</button></header><nav class="lrf-preview-actions" aria-label="Actions de l’aperçu"><button type="button" class="lrf-preview-back">Retour au devis</button><button type="button" class="lrf-preview-print">Imprimer</button></nav><div class="lrf-preview-scroll"><article class="lrf-randal-document-paper">'+randalCommercialMarkup(input)+'</article></div>';
 doc.body.append(dialog);
 for(const drawing of dialog.querySelectorAll('.lrf-doc-drawing')){
  drawing.classList.add('lrf-preview-draw-scroll');drawing.tabIndex=0;
  drawing.setAttribute('aria-label','Plan technique, faire défiler horizontalement si nécessaire');
 }
 const close=()=>dialog.close(),checkContext=()=>{if(!canPrint()&&dialog.open)close();};
 dialog.querySelector('.lrf-preview-back').addEventListener('click',close);
 dialog.querySelector('.lrf-preview-close').addEventListener('click',close);
 dialog.querySelector('.lrf-preview-print').addEventListener('click',()=>{
  if(!canPrint()){close();return;}
  printRandalCommercialDocument(input,{doc,view});
 });
 dialog.addEventListener('close',()=>{
  view.removeEventListener('lrf-identity',checkContext);
  dialog.remove();
  if(scroller&&Number.isFinite(originalTop)&&scroller.scrollTop!==originalTop)scroller.scrollTop=originalTop;
  if(view.scrollX!==originalX||view.scrollY!==originalY)view.scrollTo(originalX,originalY);
  if(returnFocus?.isConnected&&!returnFocus.disabled)returnFocus.focus({preventScroll:true});
 },{once:true});
 view.addEventListener('lrf-identity',checkContext);
 try{dialog.showModal();dialog.querySelector('.lrf-preview-close').focus({preventScroll:true});}
 catch(e){view.removeEventListener('lrf-identity',checkContext);dialog.remove();throw e;}
}

async function raster(svg){
 const u=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'})), im=new Image();
 try{im.src=u;await im.decode();const w=im.naturalWidth,h=im.naturalHeight;if(!w||!h)throw Error('Plan technique non lisible.');const c=document.createElement('canvas'),s=1800/Math.max(w,h);c.width=Math.round(w*s);c.height=Math.round(h*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);return {data:c.toDataURL('image/png'),width:c.width,height:c.height};}finally{URL.revokeObjectURL(u);}
}
export async function createRandalCommercialPDF(input,{PDF=null,planImage=raster}={}){
 if(!PDF){const lib=await import('../../../assets/vendor/studio-one/jspdf.umd.min.js');PDF=lib.jsPDF||lib.default?.jsPDF||globalThis.jspdf?.jsPDF;}
 if(!PDF)throw Error('Le générateur PDF est indisponible. Utilisez le bouton Imprimer.');
 const m=normalizeRandalCommercial(input), pdf=new PDF({unit:'mm',format:'a4',compress:true});
 pdf.setProperties({title:'Devis mobilier RANDAL - '+textSafe(m.reference),author:'Le Roy Factory',subject:'Devis mobilier et dossier technique RANDAL'});
 const M=15,R=195,W=180,YMAX=272;let y=0,annex=false;
 const font=(size,bold=false)=>{pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);};
 const write=(value,x,at,size=9,bold=false,align='left')=>{font(size,bold);pdf.setTextColor(41,51,48);pdf.text(Array.isArray(value)?value.map(textSafe):textSafe(value),x,at,{align,lineHeightFactor:1.22});};
 const split=(value,w,size=9,bold=false)=>{font(size,bold);return pdf.splitTextToSize(textSafe(value),w);};
 const rule=(at,color=[211,206,195])=>{pdf.setDrawColor(...color);pdf.setLineWidth(.25);pdf.line(M,at,R,at);};
 const title=caption=>{
  write('LE ROY FACTORY / '+m.brand,M,16,9,true);
  const a=split(caption,W,annex?19:25,true);
  write(a,M,28,annex?19:25,true);let yy=31+a.length*7.9;
  const left=split('Réf. chantier : '+m.reference,98,9,true);
  const right=split('Édité le '+m.date+(m.number?' / Projet '+m.number:''),78,8.5);
  write(left,M,yy,9,true);write(right,R,yy,8.5,false,'right');
  yy+=Math.max(left.length,right.length)*4+2;rule(yy,[171,143,92]);y=yy+7;
 };
 const columns=[[M+2,91,'Désignation'],[108,38,'Référence'],[159,10,'Qté','right'],[R-2,33,'Montant TTC','right']];
 const tableHeader=()=>{for(const [x,,label,align] of columns)write(label,x,y,8,true,align);rule(y+3,[171,143,92]);y+=8;};
 const room=(height,table=false)=>{if(y+height<=YMAX)return;pdf.addPage();title('Devis mobilier · suite');if(table)tableHeader();};
 title('Devis mobilier');
 const half=87;
 const parties=m.parties.map(p=>({...p,wrapped:(p.lines.length?p.lines:['Non renseigné']).flatMap(line=>split(line,half-8,8.5))}));
 const cardHeight=Math.max(22,12+Math.max(...parties.map(p=>p.wrapped.length))*3.9);
 for(const [i,p] of parties.entries()){const x=M+i*(half+6);pdf.setDrawColor(211,206,195);pdf.roundedRect(x,y,half,cardHeight,1.8,1.8);write(p.label.toUpperCase(),x+4,y+6,8.5,true);write(p.wrapped,x+4,y+11,8.5);}
 y+=cardHeight+8;tableHeader();
 if(!m.rows.length){write('Aucun mobilier RANDAL renseigné.',M+2,y,9);y+=10;}
 for(const r of m.rows){
  const first=split(r.name,89,9.3,true),detail=[r.detail,r.note].filter(Boolean).flatMap(x=>split(x,89,8)),ref=split(r.reference||'—',38,8.4);
  const h=Math.max(13,Math.max(first.length*4.1+detail.length*3.6,ref.length*3.9)+6);
  room(h,true);write(first,M+2,y,9.3,true);if(detail.length)write(detail,M+2,y+first.length*4.1,8);
  write(ref,108,y,8.4);write(r.quantity,159,y,8.6,false,'right');write(cash(r.total),R-2,y,8.6,true,'right');y+=h-4;rule(y);y+=4;
 }
 room(20);y+=3;write(m.totalLabel,M+2,y,10.5,true);write(m.amount,R-2,y,14,true,'right');rule(y+4,[171,143,92]);y+=10;
 for(const note of m.notes){const l=split(note,W,8);room(l.length*3.8+3);write(l,M,y,8);y+=l.length*3.8+2;}
 for(const [index,p] of (m.plans||[]).entries()){
  annex=true;pdf.addPage();title('Annexe '+(index+1)+' · '+p.title);
  const img=await planImage(p.svg);const notes=p.note?split(p.note,W,8.5):[];
  if(img){const factor=Math.min(W/img.width,(YMAX-y-notes.length*4-7)/img.height),w=img.width*factor,h=img.height*factor;pdf.addImage(img.data,'PNG',M+(W-w)/2,y,w,h);y+=h+7;}
  if(notes.length)write(notes,M,y,8.5);
 }
 const n=pdf.getNumberOfPages(),foot=split('LE ROY FACTORY / '+m.brand+' / '+m.reference,W-17,7.3);
 for(let i=1;i<=n;i++){pdf.setPage(i);rule(281);write(foot[0]+(foot.length>1?'…':''),M,287,7.3);write(i+' / '+n,R,287,7.3,false,'right');}
 return pdf;
}
export async function downloadRandalCommercialDocument(input){
 const pdf=await createRandalCommercialPDF(input),safe=textSafe(input.siteReference).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,65)||'projet';
 pdf.save('LRF-Devis-'+safe+'.pdf');return pdf;
}
