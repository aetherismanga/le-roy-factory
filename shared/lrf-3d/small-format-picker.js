import {smallFormatLayouts,smallFormatOptions,smallFormatPresets,smallFormatPreview,smallFormatSelection,smallFormatVariants} from './small-format.js';

const element=(tag,className,text)=>{
 const node=document.createElement(tag);
 if(className)node.className=className;
 if(text)node.textContent=text;
 return node;
};
const option=(item)=>new Option(item.label,item.id);
const signature=value=>JSON.stringify([value?.layoutId,value?.variantId,value?.palette]);

function installStyle(){
 if(document.getElementById('lrf-small-format-chooser-style'))return;
 const css=element('style');css.id='lrf-small-format-chooser-style';
 css.textContent=`
 .lrf-small-format-chooser{display:grid;gap:8px;min-width:0;width:100%;margin:8px 0;font:inherit;color:#29483e}
 .lrf-small-format-chooser[hidden],.lrf-small-format-chooser [hidden]{display:none!important}
 .lrf-small-format-chooser h3{margin:0;font:600 13px/1.4 Arial,sans-serif}
 .lrf-small-format-modes{display:flex;flex-wrap:wrap;gap:6px}
 .lrf-small-format-chooser button,.lrf-small-format-chooser select{font:inherit;min-height:44px;min-width:0;max-width:100%;border:1px solid #cbd2c2;border-radius:8px;background:#fffdf7;color:inherit;padding:7px;touch-action:manipulation}
 .lrf-small-format-chooser button{cursor:pointer}
 .lrf-small-format-chooser button[aria-pressed=true]{border-color:#486a54;background:#e9eddf}
 .lrf-small-format-presets{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(85px,100%),1fr));gap:7px;align-items:stretch}
 .lrf-small-format-presets button{display:grid;gap:5px;text-align:left;align-content:start;overflow-wrap:anywhere}
 .lrf-small-format-preview{display:block;width:100%;min-width:0;aspect-ratio:1;border-radius:5px;overflow:hidden;background:#eeeae0}
 .lrf-small-format-preview svg,.lrf-small-format-preview img{display:block;width:100%;height:100%;object-fit:contain}
 .lrf-small-format-custom{display:grid;gap:7px;min-width:0}
 .lrf-small-format-custom label{display:grid;gap:4px;min-width:0;font:inherit}
 .lrf-small-format-custom>.lrf-small-format-preview{max-width:180px}
 .lrf-small-format-chooser [role=status]{margin:0;color:#7a4d32;font-size:12px}
 `;
 document.head.append(css);
}

export function renderSmallFormatPicker(host,{kind,collection,format,color,layout,urlFor=path=>path,onApply}){
 const layouts=smallFormatLayouts(format);
 const products=onApply&&layouts.length?smallFormatOptions(collection,format,kind):[];
 host.hidden=!products.length;
 host.replaceChildren();
 if(host.hidden)return;
 installStyle();
 host.classList.add('lrf-small-format-chooser');
 host.dataset.smallFormatPicker=kind;
 const presets=smallFormatPresets(collection,format);
 const saved=smallFormatSelection(layout);
 let active=saved?.collection===collection&&saved.format===format?saved:null;
 const defaultKey=products.find(product=>product.colorId===color)?.key||products[0].key;
 let draft=active?{...active,palette:[...active.palette]}:{collection,format,layoutId:layouts[0].id,variantId:smallFormatVariants(1)[0].id,palette:[defaultKey]};
 const heading=element('h3',null,'Compositions petits formats');
 const modes=element('div','lrf-small-format-modes');modes.setAttribute('role','group');modes.setAttribute('aria-label','Choix de la composition');
 const readyButton=element('button',null,'Prêt à poser'),customButton=element('button',null,'Personnaliser');
 readyButton.type=customButton.type='button';modes.append(readyButton,customButton);
 const ready=element('div','lrf-small-format-presets'),custom=element('div','lrf-small-format-custom'),status=element('p');
 status.setAttribute('role','status');status.hidden=true;
 const apply=(value)=>{
  try{
   if(onApply(value)===false)return;
   active=value;status.hidden=true;
   for(const [index,button] of Array.from(ready.children).entries())button.setAttribute('aria-pressed',String(signature(presets[index])===signature(active)));
  }catch(error){status.textContent=error.message;status.hidden=false;}
 };
 for(const preset of presets){
  const button=element('button');button.type='button';button.dataset.smallFormatPreset=preset.id;
  button.setAttribute('aria-pressed',String(signature(active)===signature(preset)));
  const preview=element('span','lrf-small-format-preview');preview.innerHTML=smallFormatPreview({collection,format,...preset},urlFor);
  button.append(preview,element('span',null,preset.label));
  button.onclick=()=>apply({collection,format,layoutId:preset.layoutId,variantId:preset.variantId,palette:[...preset.palette]});ready.append(button);
 }
 function select(parent,label,options,value,field,onChange){
  const wrapper=element('label',null,label),control=element('select');
  control.dataset.smallFormatField=field;
  control.append(...options.map(option));control.value=String(value);
  control.onchange=()=>onChange(control.value);wrapper.append(control);parent.append(wrapper);return control;
 }
 function renderCustom(){
  custom.replaceChildren();
  const preview=element('div','lrf-small-format-preview');
  const refreshPreview=()=>{preview.innerHTML=smallFormatPreview(draft,urlFor);};
  select(custom,'Motif',layouts.map(item=>({id:item.id,label:item.label})),draft.layoutId,'layout',id=>{draft.layoutId=id;refreshPreview();});
  select(custom,'Nombre de couleurs',Array.from({length:Math.min(4,products.length)},(_,index)=>({id:index+1,label:['Une couleur','Deux couleurs','Trois couleurs','Quatre couleurs'][index]})),draft.palette.length,'count',count=>{
   const palette=draft.palette.slice(0,Number(count));
   while(palette.length<Number(count))palette.push(products.find(product=>!palette.includes(product.key)).key);
   draft={...draft,palette,variantId:smallFormatVariants(palette.length)[0].id};renderCustom();custom.querySelector('[data-small-format-field="count"]')?.focus();
  });
  const variants=smallFormatVariants(draft.palette.length);
  if(variants.length>1)select(custom,'Répartition',variants,draft.variantId,'variant',id=>{draft.variantId=id;refreshPreview();});
  const colorOptions=products.map(product=>({id:product.key,label:product.color+' · '+product.reference}));
  const controls=draft.palette.map((key,index)=>select(custom,'Couleur '+'ABCD'[index],colorOptions,key,'color-'+index,value=>{
   const other=draft.palette.indexOf(value);
   if(other>=0&&other!==index){draft.palette[other]=draft.palette[index];controls[other].value=draft.palette[other];}
   draft.palette[index]=value;refreshPreview();
  }));
  const button=element('button',null,'Appliquer la pose');button.type='button';button.dataset.smallFormatApply='true';
  button.onclick=()=>apply({...draft,palette:[...draft.palette]});
  custom.append(preview,button);refreshPreview();
 }
 const chooseMode=(editing)=>{
  custom.hidden=!editing;ready.hidden=editing;
  readyButton.setAttribute('aria-pressed',String(!editing));customButton.setAttribute('aria-pressed',String(editing));
  if(editing)renderCustom();
 };
 readyButton.onclick=()=>chooseMode(false);customButton.onclick=()=>{if(active)draft={...active,palette:[...active.palette]};chooseMode(true);};
 host.append(heading,modes,ready,custom,status);
 chooseMode(!!active&&!presets.some(preset=>signature(preset)===signature(active)));
}
