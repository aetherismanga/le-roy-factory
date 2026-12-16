export const glueUseLabels = {inside:'Intérieur',both:'Intérieur et extérieur'};
export function glueUse(row,entry) {
 if(row?.fam!=='colles'||!Array.isArray(entry))return '';
 const v=entry[0];
 if(v==='Intérieur : sols et murs.'||v==='Revêtements intérieurs.')return 'inside';
 if(v==='Intérieur : sols et murs. Extérieur : sols uniquement.'||v==='Intérieur et extérieur : sols et murs.')return 'both';
 return '';
}
