(()=>{
'use strict';
const root=document.getElementById('elios-pose-app');if(!root||!window.ELIOS_POSE_V1)return;
const hero=document.querySelector('.ep-hero p'),intro=document.querySelector('.ep-intro p');
if(hero)hero.textContent='Choisissez votre collection, un schéma de pose et votre surface : le configurateur calcule les quantités par référence et les boîtes complètes. Explorez les schémas Elios et créez vos propres associations de couleurs.';
if(intro)intro.textContent='Les schémas sont filtrés selon les formats et conditionnements disponibles. Pour Segmento : 48 compositions Elios, des créations LRF et 16 vrais carreaux à associer librement. Les quantités suivent chaque référence choisie.';
const st=document.createElement('style');st.textContent='.ep-result-actions #ep-order{background:#161511;color:#f3d16b}.ep-result-actions #ep-print{background:#fff;color:#54420f}';document.head.appendChild(st);
const files=[
'assets/js/inspirations-elios-pricing.js?v=20260911-pose3&media=20261018',
'assets/js/pro-session-bridge.js?v=20260911-pose3',
'assets/js/elios-pose-v2-base.js?v=20261202-atelier4',
'assets/js/elios-pose-v2-finishes.js?v=20261202-stone-icon1',
'assets/js/elios-pose-v2-selection.js?v=20261202-atelier4',
'assets/js/elios-pose-v2-calc.js?v=20261202-stone-icon1',
'assets/js/elios-pose-v2-order-style.js?v=20260911-pose3',
'assets/js/elios-pose-v2-order-summary.js?v=20260911-pose3',
'assets/js/elios-pose-v2-order-context.js?v=20260911-pose3',
'assets/js/elios-pose-v2-order-send.js?v=20261202-stone-icon1',
'assets/js/inspirations-elios-color-media-20261101.js?v=20261202-stone-icon1',
'assets/js/elios-pose-small-media.js?v=20261202-atelier4',
'assets/js/elios-pose-samples.js?v=20261202-atelier4',
'shared/lrf-3d/small-format-geometry.js?v=20261203-3d1',
'assets/js/elios-pose-small-designs.js?v=20261203-3d1',
'assets/js/elios-pose-sedimenti-preview.js?v=20261202-atelier4',
'assets/js/elios-pose-stone-preview.js?v=20261202-atelier4',
'assets/js/elios-pose-modular-geometry.js?v=20261202-atelier4',
'assets/js/elios-pose-modular-preview.js?v=20261202-atelier4',
'assets/js/elios-pose-v2-init.js?v=20261202-atelier4',
'assets/js/elios-pose-designs.js?v=20261202-stone-icon1',
'assets/js/elios-pose-segmento.js?v=20261202-atelier4',
'assets/js/elios-pose-viewer.js?v=20261202-atelier4'];
const load=src=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(Error(`Chargement impossible : ${src}`));document.head.appendChild(s)});
files.reduce((p,src)=>p.then(()=>load(src)),Promise.resolve()).then(()=>window.dispatchEvent(new Event('lrf-elios-pose-ready'))).catch(e=>{console.error(e);root.innerHTML='<div style="padding:18px;background:#fff3cd;border:1px solid #e1c56e;border-radius:12px">Le configurateur n’a pas pu se charger. Actualisez la page.</div>'});
})();
