import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {parse} from 'acorn';
import {transformHomeSource} from '../functions/neobath-anima/studio-adapter/home-transform.mjs';
import {transformCommonStudioSource} from '../functions/neobath-anima/studio-adapter/studio-source-transform.mjs';
import {restoreAnimaProjectEntry} from '../assets/js/neobath-anima-project-entry.mjs';

function handler(id){
 const raw=readFileSync(new URL('../studio-one/src/commerce/home.js',import.meta.url),'utf8');
 const source=transformCommonStudioSource(transformHomeSource(raw),'commerce/home.js');
 const body=parse(source,{ecmaVersion:'latest',sourceType:'module'}).body;
 const expression=body.find(node=>node.type==='ExpressionStatement'&&node.expression.type==='AssignmentExpression'&&node.expression.left.object?.callee?.name==='$'&&node.expression.left.object.arguments[0]?.value===id)?.expression;
 assert.ok(expression,'Original Studio One control '+id+' is present');
 const action=source.slice(expression.right.start,expression.right.end);
 if(id!=='#new-project')return action;
 const reset=body.find(node=>node.type==='FunctionDeclaration'&&node.id?.name==='resetNewProject');
 assert.ok(reset,'The original new-project reset helper is present');
 return '()=>{'+source.slice(reset.start,reset.end)+';('+action+')();}';
}
function fixture(){
 const values=new Map([['draft','old draft'],['current','old current'],['saved','saved projects'],['active','previous identity']]);
 const views=[],opened=[],storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
 const ctx={initialDraft:()=>({format:'pura-two'}),localStorage:storage,projectNavigation:{request:callback=>callback()},t:x=>x,demoRoute:x=>x,__animaGo(){throw Error('No room navigation');},switchView:(...v)=>views.push(v),resumeStudioEntry:()=>null,openSaved:(...p)=>opened.push(p),read:(k,def)=>values.get(k)??def,DRAFT_KEY:'draft',TRANSFER_KEY:'transfer',CURRENT_KEY:'current',QUOTE_KEY:'quote',QUOTE_CONTEXT:'quote-context',FLOW_KEY:'flow',ACTIVE_ID:'active'};
 return {values,views,opened,ctx};
}
test('Nouveau projet starts the actual Studio One model step without touching saved projects',()=>{
 const {ctx,values,views}=fixture();
 runInNewContext('('+handler('#new-project')+')()',ctx);
 assert.deepEqual(views,[['wizard',0]]);
 assert.equal(values.get('saved'),'saved projects');assert.equal(values.has('active'),false);
 assert.equal(values.has('transfer'),false);
});
test('Resume and edit use the native wizard, while prior room projects open on their recap',()=>{
 const {ctx,views,opened,values}=fixture();
 values.set('flow',{view:'wizard',step:2});
 runInNewContext('('+handler('#resume-project')+')()',ctx);
 runInNewContext('('+handler('#edit-choices')+')()',ctx);
 assert.deepEqual(views,[['wizard',2],['wizard',0]]);
 values.set('flow',{view:'atelier'});
 runInNewContext('('+handler('#resume-project')+')()',ctx);
 assert.deepEqual(opened,[['old current','previous identity']]);
});
test('Compatibility refuses an unrecognized old bundle, but accepts the updated native source',()=>{
 assert.throws(()=>restoreAnimaProjectEntry('arbitrary source'),/Parcours de création ANIMA non reconnu/);
 const source='window.ANIMA_PROJECT_COMPOSITION_ONLY=true;';
 assert.equal(restoreAnimaProjectEntry(source),source);
});
