/*
 * Compatibility for the deployed protected Studio One ANIMA bundle.
 * Only pre-existing project navigation and preview scenery are adjusted.
 * The current source adapter has matching changes. Drop after the protected
 * backend serves that updated source.
 */
export function restoreAnimaProjectEntry(module) {
  function replaceOnce(pattern, update, optional = false) {
    const matches = [...module.matchAll(pattern)];
    if (!matches.length && optional) return;
    if (matches.length !== 1) throw Error('Version ANIMA incompatible avec le parcours de création.');
    module = module.replace(pattern, update);
  }
  if (module.includes('ANIMA_PROJECT_COMPOSITION_ONLY')) return module;
  const next = module.match(/#next"\)\.onclick=\(\)=>\{[\w$]+\(\)&&\([\w$]+===4\?[\w$]+\(\):([\w$]+)\("wizard",[\w$]+\+1\)\)\}/);
  const scope = module.match(/#new-project"\)\.onclick=\(\)=>[\w$]+\.request\(\(\)=>\{for\(let [\w$]+ of\[([\w$]+(?:,[\w$]+){6})\]\)([\w$]+)\.removeItem\([\w$]+\);[\w$]+=\w+\(\),([\w$]+)=null,/);
  const saved = module.match(/function ([\w$]+)\([\w$]+,[\w$]+=null\)\{try\{[\w$]+=[\w$]+\([\w$]+\),[\w$]+="scene"[^\n]{0,500}?"#projects-dialog"/);
  const resume = module.match(/#resume-project"\)\.onclick=\(\)=>\{let [\w$]+=([\w$]+)\([\w$]+\),[\w$]+=[\w$]+\|\|([\w$]+)\([\w$]+\)\|\|[\w$]+\([\w$]+\);/);
  if (!next || !scope || !saved || !resume) throw Error('Parcours de création ANIMA non reconnu.');
  const [, show] = next;
  const [, keys, storage, liveProject] = scope;
  const [, , current, quote, , flow, active] = keys.split(',');
  const [, resumePrior, read] = resume;
  replaceOnce(/(#new-project"\)\.onclick=\(\)=>[^\n]{1,400}?="guided";)let [\w$]+=\{\.\.\.[^\n]{1,400}?"atelier\.html\?guided=1"\)\}(,"new"\);)/g,
    (_, start, end) => `${start}${show}("wizard",0)}${end}`);
  replaceOnce(/(#resume-project"\)\.onclick=\(\)=>)\{[^\n]{1,400}?\};(?=[\w$]+\("#saved-projects"\))/g,
    (_, start) => `${start}{const flow=${read}(${flow},{view:"wizard",step:0});if(flow.view==="wizard"){${liveProject}=null;${show}("wizard",flow.step);return}const project=${resumePrior}(${storage})||${read}(${current})||${read}(${quote});if(project)${saved[1]}(project,${storage}.getItem(${active}));else ${show}("wizard",0)};`);
  replaceOnce(/(#edit-choices"\)\.onclick=\(\)=>)\{try\{[\w$]+\(\),[\w$]+\([\w$]+\)\}catch\([\w$]+\)\{[\w$]+\([\w$]+\.message,"#quote-status"\)\}\}/g,
    (_, start) => `${start}${show}("wizard",4)`);
  // The actual width field already has native min, max and step validation.
  replaceOnce(/([\w$]+)&&\1\.setCustomValidity\([\w$]+\(Number\(\1\.value\)\)\?"":"Choisissez de 40 \\xE0 120 cm ou 140 cm\."\),/g, '', true);
  replaceOnce(/(\.background=new [\w$]+\()"#eae6dc"(\);)/g, '$1"#ffffff"$2');
  replaceOnce(/(([\w$]+)\.rotation\.x=-Math\.PI\/2,\2\.position\.y=-\.005,\2\.receiveShadow=!0,[\w$]+\.add\(\2\);)/g,
    (_, anchor, floor) => `${anchor}${floor}.visible=!1;`);
  replaceOnce(/(([\w$]+)\.position\.set\(0,2\.7,-\.26\),\2\.receiveShadow=!0,[\w$]+\.add\(\2\);)/g,
    (_, anchor, wall) => `${anchor}${wall}.visible=!1;`);
  return module;
}
