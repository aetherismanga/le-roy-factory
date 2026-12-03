'use strict';
const M=new Map();
const add=(refs,boxM2,pcs,price=null)=>refs.forEach(ref=>M.set(ref,{boxM2,pcs,price}));
// ROMA R10 + Outdoor R11 used by the modular pose configurator.
add(['0852040','0852005','0852042','0852007'],1.15,28,14);
add(['0852640','0852605','0852642','0852607'],1.07,13,14);
add(['0854240','0854205','0854242','0854207'],.99,6,12);
add(['0854640','0854605','0854642','0854607'],1.46,6,12);
add(['0856140','0856105'],1.12,3,12);
add(['085M140','085M105','085M100','085M170','085M141','085M106'],.75,6,null);
// SEDIMENTI TUMBLED R10: White / Beige / Sand / Grey.
add(['03Z2001','03Z2002','03Z2003','03Z2004'],1.24,30,14);
add(['03Z2401','03Z2402','03Z2403','03Z2404'],1.07,13,14);
add(['03Z4001','03Z4002','03Z4003','03Z4004'],.99,6,12);
add(['03Z4601','03Z4602','03Z4603','03Z4604'],1.48,6,12);
add(['03ZM101','03ZM102','03ZM103','03ZM104'],.75,6,null);
// SEDIMENTI TUMBLED Outdoor R11: Beige / Sand for the modular formats.
add(['03Z2005','03Z2006'],1.24,30,14);add(['03Z2405','03Z2406'],1.07,13,14);add(['03Z4005','03Z4006'],.99,6,12);add(['03Z4605','03Z4606'],1.48,6,12);add(['03ZM105','03ZM106'],.75,6,null);
// SEDIMENTI SELECTED dedicated schemes: R10 formats.
for(const d of ['1','2','3','4']){add([`03Z330${d}`],.99,11,null);add([`03Z730${d}`],.99,44,null);add([`03Z770${d}`],.99,176,null)}
add(['0996B00','0996B70','0996B75','0996B80','0996B40','0996B10','0996B50'],.48,32,22);
add(['04E4500','04E4520','04E4570','04E4550','04E4580','04E4540','04E4560'],.69,32,22);
add(['04D4570','04D4560','04D4540','04D4550','04D4530','04D4520','04D4510','04D4580','04D4500','04D4590'],.69,32,22);
add(['04G4312','04G4305','04G4313','04G4308','04G4310','04G4303','04G4306','04G4302'],.48,50,null);
add(['04I1500','04I1560','04I1510','04I1580','04I1530','04I1520','04I1540','04I1590','04I1550','04I1570','04I15A0','04I15B0','04I15C0','04I15D0','04I15E0','04I15F0'],1.04,46,25);
// Stone Icon Tumbled, p. 74 of the Elios Cersaie catalogue: order the four separate cartons.
for(const finish of ['0','1'])for(const color of ['1','2','3']){
 const suffix=finish+color;
 add(['04S69'+suffix],1.08,2);add(['04S60'+suffix],1.44,4);
 add(['04S36'+suffix],1.26,7);add(['04S33'+suffix],.99,11);
}
// Azuli Mood catalogue, 5 × 15 and 10 × 10 ceramic boxes.
for(let index=0;index<11;index++){
 const suffix=String(index).padStart(2,'0');
 add(['04Q55'+suffix],.50,66);add(['04Q10'+suffix],.60,60);
}
// Dust: only the 5 × 20 wall tiles are used in monochrome layouts.
// Take the SKU and its own carton from the stock catalogue; exclude Exa and trims.
const {publicCollection}=require('./elios-catalog');
for(const tile of publicCollection('dust').rows){
 if(tile.kind==='Carreau' && /(?:^| )5 × 20 cm$/.test(tile.format))
  add([tile.ref],tile.sqmBox,tile.pcsBox);
}
function get(ref){return M.get(String(ref||'').trim().toUpperCase())||null}
module.exports={get,version:'20261203-elios-pose-dust-1'};
