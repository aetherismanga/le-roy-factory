// Product-only art recovered from the approved Expo design, excluding the sheet's copy and prices.
export const EXPO_HERO=Object.freeze({
  src:'/assets/img/neobath-anima-2026/expo-visuals/pura-80-rovere-alba-tk80.webp',
  width:1254,height:1254,
  alt:'Visuel du Pack Expo ANIMA · Pura 80 cm · Rovere Alba · vasque TK80 en céramique blanche brillante'
});
export function getExpoPreview(state) {
  if(state?.cabinetId!=='pura-vanity-2-drawers-80-52'||state?.finishId!=='rovere-alba'||(state.basinId&&state.basinId!=='tk80-integrated-top'))return null;
  return {image:EXPO_HERO,match:'expo',caption:'Pura 80 cm · Rovere Alba · vasque TK80 blanche brillante. Visuel du Pack Expo, sans miroir.'};
}
