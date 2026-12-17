// Orthographic-style composition illustration; this is not a manufacturer photo or fabrication drawing.
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const bound = (x, min, max, fallback) => Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : fallback;
const timber = image => /^\/assets\/img\/neobath-anima-2026\/[a-z\d/-]+\.webp$/i.test(image?.src||'') ? image.src : '';
const shade = (hex, tint) => '#'+hex.slice(1).match(/../g).map(channel => Math.round(Math.max(0,Math.min(255,parseInt(channel,16)+tint))).toString(16).padStart(2,'0')).join('');

export function animaCompositionPreview({cabinet,finish,basin,mirror}={}) {
  if(!cabinet||!finish) return '';
  const cWidth=bound(cabinet.width,50,145,80), cHeight=bound(cabinet.height,22,70,26), cDepth=bound(cabinet.depth,35,60,46);
  const c= /^#[a-f\d]{6}$/i.test(finish.color||'')? finish.color:'#b5a695';
  const ticks=4, middle=359, base=362, w=cWidth*ticks, h=cHeight*ticks;
  const x=middle-w/2, z=28+(cDepth-36)*1.3, vz=z*.53;
  const topW=(basin?bound(basin.width,50,147,cWidth):cWidth)*ticks, tx=middle-topW/2;
  const th=basin?.label?.startsWith('H12')?24:basin?9:5;
  const texture=finish.type==='wood'||finish.id==='rovere-alba'?timber(finish.materialImage):'';
  const bodyFill=texture?'url(#neoPrevWood)':'url(#neoPrevFacade)';
  const ribs=String(cabinet.facade).toUpperCase()==='RIBELLE';
  const nd=cabinet.drawers===2?2:1;
  const fronts = cabinet.doors===2
    ? [[x+2,base+2,w/2-3,h-4],[middle+1,base+2,w/2-3,h-4]]
    : Array.from({length:nd},(_,i)=>[x+2,base+2+i*(h/nd),(w-4),h/nd-4]);
  const facade=fronts.map(([fx,fy,fw,fh])=>`
    <rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" rx="2.5" fill="${bodyFill}" stroke="${shade(c,-24)}" stroke-width="1"/>
    ${ribs?`<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" rx="2.5" fill="url(#neoPrevRibs)"/>`:''}
    <path d="M${fx+fw*.31} ${fy+6} h${fw*.38}" stroke="${shade(c,-38)}" stroke-width="2.5" stroke-opacity=".48" stroke-linecap="round"/>`).join('');
  const centers = basin?.position==='double' ? [-.245,.245] : [basin?.position==='left'?-.195:basin?.position==='right'?.195:0];
  const bowls=basin?centers.map(p=>{
    const bx=middle+z/2+p*topW;
    const bw=bound(basin.position==='double'?topW*.31:topW*.49,58,214,95);
    const round=String(basin.label).toLowerCase().includes('picasso')?9:4;
    return `<rect width="${bw}" height="${vz*.69}" x="${bx-bw/2}" y="${base-th-vz*.85}" rx="${round}" transform="translate(${(base-th-vz*.85)*.344},0) skewX(-19)" fill="url(#neoPrevCup)" stroke="#d4cfc5" stroke-width=".7"/><ellipse cx="${bx}" cy="${base-th-vz*.49}" rx="3.5" ry="1.25" fill="#9c9993"/>`;
  }).join(''):'';
  const prefix='neoPrev'+[cabinet.ref,finish.id,basin?.ref,mirror?.ref].join('-').replace(/[^a-z0-9-]/gi,'');
  const mirrorLabel=String(mirror?.label||'').toLowerCase();
  const mw=bound(mirror?.width,30,150,60)*2.7,mh=bound(mirror?.height,40,130,70)*2.4;
  const mx=middle+21,my=141;
  const mr=/rond|offset/.test(mirrorLabel)?Math.min(mw,mh)/2:/arona|ovale|^up$/.test(mirrorLabel)?Math.min(mw,mh)/2:4;
  const glass=mirror?`<rect x="${mx-mw/2}" y="${my-mh/2+39}" width="${mw}" height="${mh}" rx="${mr}" fill="url(#neoPrevGlass)" stroke="#b8aa96" stroke-width="2.5" filter="url(#neoPrevRaised)"/>`:''; 
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 670" role="img" aria-label="Illustration de la composition ANIMA, caisson ${esc(cWidth)} par ${esc(cDepth)} par ${esc(cHeight)} cm, finition ${esc(finish.label||finish.name)}">
    <defs>
      <linearGradient id="neoPrevWall" x2="1" y2=".75" gradientUnits="objectBoundingBox"><stop stop-color="#f8f2e8"/><stop offset="1" stop-color="#cfbfac"/></linearGradient>
      <linearGradient id="neoPrevFloor" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#d5c6b3"/><stop offset="1" stop-color="#f2eade"/></linearGradient>
      <linearGradient id="neoPrevFacade" x2=".95" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="${shade(c,13)}"/><stop offset=".46" stop-color="${c}"/><stop offset="1" stop-color="${shade(c,-17)}"/></linearGradient>
      <linearGradient id="neoPrevCeramic" x2=".3" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#fff"/><stop offset=".45" stop-color="#fffdf8"/><stop offset=".7" stop-color="#ebe7df"/><stop offset="1" stop-color="#fcfaf5"/></linearGradient>
      <linearGradient id="neoPrevGlass" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#c5c6c1"/><stop offset=".25" stop-color="#fffff8"/><stop offset=".5" stop-color="#d3d5d0"/><stop offset=".75" stop-color="#ece7df"/><stop offset="1" stop-color="#b2b4af"/></linearGradient>
      <linearGradient id="neoPrevCup" x2=".05" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#b9b6ae"/><stop offset=".3" stop-color="#e7e4dc"/><stop offset="1" stop-color="#fffefb"/></linearGradient>
      <pattern id="neoPrevRibs" width="7" height="9" patternUnits="userSpaceOnUse"><rect width="7" height="9" fill="#20170e" opacity=".12"/><rect x="1.2" width="3.7" height="9" rx="1.2" fill="#fffdf9" opacity=".17"/><path d="M6.3 0v9" stroke="#1b140c" opacity=".24" stroke-width="1.1"/></pattern>
      ${texture?`<pattern id="neoPrevWood" width="${w}" height="${h}" patternUnits="userSpaceOnUse" x="${x}" y="${base}"><image href="${texture}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/></pattern>`:''}
      <filter id="neoPrevSoft"><feGaussianBlur stdDeviation="17"/></filter>
      <filter id="neoPrevRaised" x="-.25" y="-.25" width="1.55" height="1.55"><feDropShadow dx="3" dy="7" stdDeviation="10" flood-color="#3b2b1f" flood-opacity=".22"/></filter>
    </defs>
    <rect width="760" height="670" fill="url(#neoPrevWall)"/>
    <path d="M760 51L409 0H190L0 139v255L760 125Z" fill="#fffaf0" opacity=".26"/>
    <path d="M0 578h760v92H0z" fill="url(#neoPrevFloor)"/><path d="M0 578h760" stroke="#b9aa97" stroke-opacity=".55"/>
    <ellipse cx="${middle+16}" cy="590" rx="${w*.62}" ry="18" filter="url(#neoPrevSoft)" fill="#6a5341" opacity=".32"/>
    ${glass}
    <g filter="url(#neoPrevRaised)">
      <path d="M${x+w} ${base}l${z} -${vz}v${h}l-${z} ${vz}z" fill="${shade(c,-33)}"/>
      <rect x="${x}" y="${base}" width="${w}" height="${h}" rx="3" fill="${shade(c,-40)}"/>
      ${facade}
      <path d="M${tx} ${base-th}l${z} -${vz}h${topW}l-${z} ${vz}z" fill="${basin?'url(#neoPrevCeramic)':shade(c,7)}" stroke="${basin?'#e1dbd0':shade(c,-19)}" stroke-width="1"/>
      <path d="M${tx+topW} ${base-th}l${z} -${vz}v${th}l-${z} ${vz}z" fill="${basin?'#e1dcd3':shade(c,-22)}"/>
      <rect x="${tx}" y="${base-th}" width="${topW}" height="${th}" rx="1.5" fill="${basin?'url(#neoPrevCeramic)':c}"/>
      ${bowls}
    </g>
    <path d="M${x} 615v12m0 -6h${w}m0 -6v12" fill="none" stroke="#887869" stroke-width=".9"/>
    <text x="${middle}" y="649" text-anchor="middle" fill="#544639" font-family="system-ui,sans-serif" font-size="17">${cWidth} cm</text>
  </svg>`.replace(/neoPrev(?=[A-Z])/g,prefix);
}
