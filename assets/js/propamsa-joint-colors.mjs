// Teintes relevées sur le nuancier Molins, catalogue général FR p. 52.
// Elles restent indicatives à l’écran. Aucun code Molins supposé pour Chocolat.
export const isJoint = family => family==='joints-ciment'||family==='joints-epoxy';
const palette = {
 'Blanc':'#ffffff','Blanc polaire':'#ffffff','Albâtre':'#fafaf2','Miel':'#eddbb7','Saphir':'#b0bbc5','Toundra':'#b3bbac','Pierre':'#f1ebde','Sahara':'#ebe2ca','Beige':'#e5d9bf','Cannelle':'#dfbc98','Sable':'#dfd3b8','Ivoire':'#d5c196','Bois':'#c5a97f','Vison':'#c6b796','Sienne':'#c1ab8b','Acajou':'#a8937c','Marron':'#be9370','Terre':'#b38c6c','Noyer':'#7c5a49','Teck':'#906e53','Perle':'#e6e4e0','Zinc':'#d0d0d0','Acier':'#c1bdae','Argent':'#c8c2b7','Cendré':'#b1b0a5','Gris Marengo':'#959592','Ciment':'#909188','Gris':'#707175','Anthracite':'#3f3b38','Noir':'#232328'
};
const popular=['Blanc','Blanc polaire','Beige','Gris','Noir','Pierre','Perle','Sable'];
const rank=x=>popular.includes(x)?popular.indexOf(x):popular.length;
export function jointColor(row){return isJoint(row?.fam)?String(row.title||'').split(' · ')[1]?.trim()||'':'';}
export const colorSwatch = name => Object.hasOwn(palette,name)?palette[name]:'';
export function colorChoices(rows,family){
 if(!isJoint(family))return [];
 const counts=new Map();
 for(const x of rows) if(x.fam===family){const key=jointColor(x);if(key)counts.set(key,(counts.get(key)||0)+1);}
 return [...counts].sort(([a],[b])=>rank(a)-rank(b)||a.localeCompare(b,'fr')).map(([name,count])=>({name,count,hex:colorSwatch(name)}));
}
