import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import vm from 'node:vm';
const read = p => readFileSync(new URL('../'+p,import.meta.url), 'utf8');
test('the mobile video feature is wide and the two existing offers remain intact', () => {
  const html=read('index.html'), css=read('assets/css/bulbo-videos-home.css');
  assert.match(html,/lrf-mobile-video-feature[^>]*>\s*<button[^>]*lrf-video-banner--mobile/);
  assert.match(css,/lrf-mobile-video-feature\{[\s\S]*?width:min\(calc\(100% - 18px\),420px\)/);
  assert.match(css,/lrf-video-banner--mobile\{[\s\S]*?aspect-ratio:5 \/ 2/);
  assert.match(html,/class="viewlots26-header"/);
  assert.match(html,/class="elios-rentree-mobile"/);
  assert.match(html,/lrf-desktop-promo-stack[^>]*>\s*<button[^>]*lrf-video-banner--desktop/);
  assert.doesNotMatch(html,/data-bilt-black-friday|actualite-cersaie\.html/);
});
test('manufacturer tiles, individual reels and playback on demand', () => {
  const js=read('assets/js/bulbo-videos-home.js');
  const handlers={};
  const key=(tag,event)=>tag+' '+event;
  let createdVideos=0, failed=false, play=0, activeVideo;
  function element(tag){
    return {tag,open:false,hidden:false,textContent:'',children:[],getClientRects:()=>[1],
      setAttribute(n,v){this[n]=v},removeAttribute(n){delete this[n]},focus(){},
      querySelector(s){
        if(tag==='content'&&s==='video')return activeVideo;
        if(tag==='content'&&s.startsWith('[data-'))return {focus(){}};
        return fields[s];
      }, append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){
        this.children=nodes; if(tag==='content'){activeVideo=nodes[0]?.children[0]??null;}
      }, addEventListener(event, callback){handlers[key(tag,event)]=callback},
      showModal(){this.open=true},close(){this.open=false;handlers[key(tag,'close')]?.()},
      load(){},pause(){},play(){play++;return Promise.resolve()}
    };
  }
  const fields={
    '#lrf-videos-title':element('title'),'.lrf-videos-description':element('desc'),
    '.lrf-video-back':element('back'),'.lrf-video-close':element('close'),'.lrf-video-content':element('content')
  };
  Object.defineProperty(fields['.lrf-video-content'],'innerHTML',{get(){return this.buf;},set(v){activeVideo=null;this.buf=v;}});
  const launcher=element('launcher');
  const document={querySelectorAll:()=>[launcher],getElementById:()=>null,body:{classList:{add(){},remove(){}},append(){}},
    createElement(tag){if(tag==='video')createdVideos++;return element(tag);}};
  vm.runInNewContext(js,{document});
  assert.equal(createdVideos,0);
  handlers['launcher click']();
  const content=fields['.lrf-video-content'];
  assert.match(content.innerHTML,/data-section="bulbo"[\s\S]*data-section="bilt"[\s\S]*data-section="elios"[\s\S]*data-section="instagram"/);
  assert.equal(createdVideos,0);
  const click=dataset=>handlers['content click']({target:{closest:()=>({dataset})}});
  click({section:'bulbo'});
  assert.match(content.innerHTML,/Le caméléon[\s\S]*Le serpent/);
  assert.doesNotMatch(content.innerHTML,/Noël|Slate/);
  assert.equal(createdVideos,0);
  click({film:'0'});
  assert.equal(createdVideos,1);
  assert.equal(play,1);
  assert.match(activeVideo.src,/bulbo-cameleon\.mp4$/);
  handlers['back click']();
  assert.equal(activeVideo,null);
  handlers['back click']();
  click({section:'instagram'});
  assert.equal((content.innerHTML.match(/instagram\.com\/leroyfactory\/reel\//g)||[]).length,8);
  assert.doesNotMatch(content.innerHTML,/<iframe|<script/);
  assert.equal(createdVideos,1);
  handlers['back click']();
  click({section:'bilt'});
  assert.match(content.innerHTML,/Le Noël de BILT/);
  assert.doesNotMatch(content.innerHTML,/Slate|caméléon/);
  handlers['back click']();
  click({section:'elios'});
  assert.match(content.innerHTML,/Slate, du carrelage à la piscine/);
});
test('the directly playable local media and thumbnails are present and web sized', () => {
  for (const name of ['lrf-video-bilt-noel.mp4','lrf-video-elios-slate.mp4','lrf-video-bilt-noel.webp','lrf-video-elios-slate.webp','lrf-video-cameleon-badge.webp']) {
    const size = statSync(new URL('../assets/'+name,import.meta.url)).size;
    assert.ok(size>0 && size<25000000,name);
  }
});
