import {test} from 'node:test';
import assert from 'node:assert/strict';
import {animaPilotProject,animaPilotReplace} from '../assets/js/neobath-anima-studio-pilot.mjs';
import {validateProject} from '../functions/neobath-anima/studio-adapter/projects.js';
import {cabinetProduct} from '../functions/neobath-anima/studio-adapter/configuration.js';
import {normalizeStandaloneSettings} from '../functions/neobath-anima/studio-adapter/standalone-worktop-data.js';

const base={version:2,room:{height:260,points:[[0,0],[450,0],[450,450],[0,450]]},client:{name:'Legacy client must stay out'}};
test('pilot native project sets up separate cabinet, TK ceramic and mirror',()=>{
 const pilot=validateProject(animaPilotProject(base));
 assert.deepEqual(pilot.items.map(item=>item.type),['cabinet','worktop','mirror']);
 assert.deepEqual(pilot.client,{});
 const [cabinet,basin,mirror]=pilot.items;
 assert.equal(cabinetProduct(cabinet.settings.format,cabinet.settings.width).ref,'APUR-PL6026');
 assert.equal(cabinet.settings.finish,'rovere-alba');assert.equal(cabinet.settings.top,'bare');
 assert.equal(cabinet.placement.height+26,basin.placement.height);
 assert.equal(normalizeStandaloneSettings(basin.settings).topPlanId,'tk60-integrated-top');
 assert.equal(basin.settings.topPriceKey,'white-gloss');
 assert.equal(mirror.settings.mirrorModel,'spt60-mirror');
});
test('all three tested widths are real references and changing them retains independent placements',()=>{
 const original=animaPilotProject(base);
 original.items[1].placement={wall:1,u:140,height:93,offset:8,rotation:0};
 for(const width of [60,80,100]){
  const data=animaPilotReplace(original,{width,mirrorId:'sf8070-mirror'});
  const [cabinet,basin,mirror]=validateProject(data).items;
  assert.equal(cabinetProduct(cabinet.settings.format,width).ref,'APUR-PL'+width+'26');
  assert.equal(normalizeStandaloneSettings(basin.settings).topPlanId,'tk'+width+'-integrated-top');
  assert.deepEqual(basin.placement,original.items[1].placement);
  assert.notDeepEqual(cabinet.placement,basin.placement);
  assert.equal(mirror.settings.mirrorModel,'sf8070-mirror');
 }
 assert.throws(()=>animaPilotReplace(original,{width:120}),/hors pilote/);
 assert.throws(()=>animaPilotReplace(original,{mirrorId:'ar100-mirror'}),/hors pilote/);
});
