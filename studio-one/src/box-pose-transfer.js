import {smallFormatLayout,smallFormatOptions,smallFormatSelection} from '../../shared/lrf-3d/small-format.js';
import {segmentoComposition,segmentoSelection} from '../../shared/lrf-3d/segmento.js';

const type='lrf-surface-pose';
const suffix='.lrfpose.json';
const offset=value=>typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<=2000?value:0;
const placement=layout=>({direction:layout?.direction==='vertical'?'vertical':'horizontal',x:offset(layout?.x),y:offset(layout?.y)});

export function encodeBoxPose(layout){
 const selection=smallFormatSelection(layout),segmento=segmentoSelection(layout);
 if(!selection&&!segmento)return null;
 return {format:type,version:1,kind:selection?'small-format':'segmento',selection:selection||{composition:segmento.id},position:placement(layout)};
}

export function decodeBoxPose(raw){
 if(raw?.format!==type||raw.version!==1)throw Error('Choisissez un fichier de pose exporté depuis Box Expo.');
 if(raw.kind==='small-format'){
  const {smallFormat:selection}=smallFormatLayout({},raw.selection);
  return {kind:raw.kind,selection,position:placement(raw.position)};
 }
 const composition=raw.kind==='segmento'&&segmentoComposition(raw.selection?.composition);
 if(!composition)throw Error('Le motif enregistré dans ce fichier est indisponible.');
 return {kind:'segmento',selection:{composition:composition.id},position:placement(raw.position)};
}

export function boxPoseAllows(pose,kind){
 if(!['floor','wall'].includes(kind))return false;
 if(pose.kind==='segmento')return true;
 const options=smallFormatOptions(pose.selection.collection,pose.selection.format,kind);
 return pose.selection.palette.every(key=>options.some(item=>item.key===key));
}

export function getBoxPoses(project){
 const results=[];
 if(project.floor?.expoEnabled!==false){
  const pose=encodeBoxPose(project.layouts?.floor);
  if(pose)results.push({label:'Sol',pose});
 }
 for(const [index,layout] of (project.layouts?.walls||[]).entries()){
  const wall=project.room?.expoWalls?.[index];
  if(wall?.enabled===false)continue;
  const pose=encodeBoxPose(layout);
  if(pose)results.push({label:wall?.label||'Mur '+(index+1),pose});
 }
 return results;
}

const safeName=title=>String(title||'box-elios').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,65)||'box-elios';
function download(value,name){
 const link=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
 link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function action(label,id){const button=document.createElement('button');button.type='button';button.textContent=label;if(id)button.id=id;return button;}
function choose(title,options,apply){
 const dialog=document.createElement('dialog'),heading=document.createElement('h2'),list=document.createElement('div'),status=document.createElement('p');
 dialog.className='lrf-box-pose-transfer';
 dialog.setAttribute('aria-label',title);
 heading.textContent=title;list.style.cssText='display:grid;gap:8px;min-width:min(220px,70vw)';status.setAttribute('role','status');
 for(const option of options){
  const button=action(option.label);
  button.dataset.poseDestination=option.kind||'export';
  if(Number.isInteger(option.index))button.dataset.poseWall=String(option.index);
  button.onclick=()=>{try{if(apply(option)!==false)dialog.close();else status.textContent='Ce choix est actuellement verrouillé.';}catch(error){status.textContent=error.message;}};list.append(button);
 }
 const close=action('Fermer');close.onclick=()=>dialog.close();
 dialog.append(heading,list,status,close);document.body.append(dialog);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}

export function mountBoxExports(host,{getProject,status}){
 if(!host)return;
 const box=host.querySelector('#export-project')||action('Exporter le box','elios-box-export-project');
 const pose=action('Exporter une pose','elios-box-export-pose');
 box.textContent='Exporter le box';
 box.onclick=()=>{try{const project=getProject();download(project,safeName(project.title)+'.lrf3d.json');status('Fichier du box prêt pour Studio One.');}catch(error){status(error.message);}};
 pose.onclick=()=>{try{
  const options=getBoxPoses(getProject());
  if(!options.length)throw Error('Appliquez une composition de petits formats ou Segmento sur un mur ou le sol pour l’exporter.');
  choose('Exporter la pose de la surface',options,option=>{download(option.pose,'pose-elios-'+safeName(option.label)+suffix);status('Fichier de pose prêt pour Studio One.');});
 }catch(error){status(error.message);}};
 if(!box.parentElement)host.append(box);
 host.append(pose);
}

export function mountStudioPoseImport(host,{getTargets,apply,status}){
 if(!host)return;
 const label=document.createElement('label'),input=document.createElement('input');
 label.className='import-button';label.textContent='Importer une pose';input.type='file';input.hidden=true;input.id='import-box-pose';input.accept='.json,application/json';label.append(input);host.append(label);
 input.onchange=async()=>{
  const file=input.files?.[0];input.value='';if(!file)return;
  try{
   if(file.size>16384)throw Error('Ce fichier dépasse la taille d’une pose Elios.');
   const pose=decodeBoxPose(JSON.parse(await file.text()));
   const targets=getTargets().filter(target=>boxPoseAllows(pose,target.kind));
   if(!targets.length)throw Error('Aucun mur ou sol compatible dans ce projet.');
   choose('Appliquer la pose à une surface',targets,target=>apply(target,pose));
  }catch(error){status(error instanceof SyntaxError?'Impossible de lire le fichier de pose.':error.message);}
 };
}
