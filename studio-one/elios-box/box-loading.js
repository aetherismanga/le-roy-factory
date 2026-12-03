export const boxLoadingMarkup=`
<section id="elios-box-auth" data-state="loading" aria-labelledby="eb-box-loading-title">
 <h2 id="eb-box-loading-title">Box Expo Elios</h2>
 <p id="eb-box-loading-status" role="status">Préparation de votre box…</p>
 <div id="eb-box-progress" role="progressbar" aria-label="Chargement du box">
  <div class="eb-box-progress-fill"><img id="eb-box-chameleon" src="assets/elios-box/cameleon-box.webp" alt="" decoding="async" fetchpriority="high"></div>
 </div>
 <a id="eb-box-login" hidden href="https://leroyfactory.fr/echantillons-elios.html?mode=box" target="_top">Me connecter avec mon code LRF</a>
 <button id="eb-box-retry" hidden type="button">Réessayer</button>
</section>`;

export function setBoxLoading(state,message,retry){
 const gate=document.querySelector('#elios-box-auth');
 const active=state!=='ready';
 gate.dataset.state=state;gate.hidden=!active;
 document.body.classList.toggle('elios-auth-locked',active);
 gate.querySelector('#eb-box-progress').hidden=state!=='loading';
 gate.querySelector('#eb-box-login').hidden=state!=='login';
 const button=gate.querySelector('#eb-box-retry');
 button.hidden=state!=='error';button.onclick=retry??null;
 if(message&&gate.querySelector('#eb-box-loading-status').textContent!==message)gate.querySelector('#eb-box-loading-status').textContent=message;
}
