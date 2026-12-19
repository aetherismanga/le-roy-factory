import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('contact.html');
const decode=value=>value.replace(/&amp;/g,'&');

test('contact hydration preserves the parsed phone, introduction and agent order',()=>{
  const app=read('assets/js/app.js');
  const functions=app.slice(app.indexOf('function installCurrentContactNumbers()'),app.indexOf('\ninstallNeobathConfigDataNormalizer();'));
  const intro={textContent:decode(html.match(/<p class="contact-intro">([^<]*)<\/p>/)[1])};
  const cards=[...html.matchAll(/<div class="agent-info-card(?: gold)?">([\s\S]*?)<\/div>/g)].map(([,content])=>({textContent:content.match(/<h3>([^<]*)<\/h3>/)[1]}));
  const team={textContent:'team'},order=[team,...cards];
  for(const item of order)item.insertAdjacentElement=(position,node)=>{assert.equal(position,'afterend');order.splice(order.indexOf(node),1);order.splice(order.indexOf(item)+1,0,node);};
  const stack={querySelectorAll:()=>cards,querySelector:()=>team};
  const phones=[...html.matchAll(/<a\b([^>]*href="tel:[^"]*"[^>]*)>([^<]*)<\/a>/g)].map(([,attributes,textContent])=>({attrs:Object.fromEntries([...attributes.matchAll(/([\w-]+)="([^"]*)"/g)].map(([,key,value])=>[key,value])),textContent,getAttribute(key){return this.attrs[key];},setAttribute(key,value){this.attrs[key]=value;}}));
  const snapshot=()=>({intro:intro.textContent,order:order.map(card=>card.textContent),phones:phones.map(({attrs,textContent})=>({...attrs,textContent}))});
  const before=snapshot();
  vm.runInNewContext(functions+'\ninstallCurrentContactNumbers();installContactPriority();',{window:{location:{pathname:'/contact.html'}},document:{querySelector:selector=>selector==='.contact-intro'?intro:selector==='.agent-stack'?stack:null,getElementById:()=>null,querySelectorAll:selector=>selector==='a[href^="tel:"]'?phones:[]}});
  assert.deepEqual(snapshot(),before);
  assert.deepEqual(before.order,['team','Coryne Le Roy','Jérôme Hugol']);
  assert.equal(before.phones[1].href,'tel:+33766040361');
});

test('contact offers direct phone and email without a form',()=>{
  assert.doesNotMatch(html,/<form\b|contact-guidance|contact-submit|agent-select/);
  for(const href of ['mailto:coryne@leroyfactory.fr','tel:+33613093606','mailto:jerome@leroyfactory.fr','tel:+33766040361']) assert.ok(html.includes('href="'+href+'"'),href);
  assert.match(html,/id="contact-secteurs"/);
  assert.doesNotMatch(read('assets/js/premium-public-theme.js'),/installContactProfessionalCopy/);
});
