/**
 * Isolated native Studio One pilot media adapter. The live protected build
 * names a legacy RANDAL Serenade artwork for this ANIMA SKU. Swap only those
 * exact image requests for the genuine NEOBATH Rovere Alba source. Keep the
 * studio's native material, grain rotation, lighting and texture cache.
 * Nothing is changed on the host page or in any saved project's regular view.
 */
export function installPilotRovereMedia(origin) {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  const nativeFetch = window.fetch.bind(window);
  const root = new URL(origin);
  const texture = new URL('/assets/img/neobath-anima-2026/finishes-hd/material-rovere-alba-vertical-panel.webp?v=anima-pilot-alba1',root).href;
  const swatch = new URL('/assets/img/neobath-anima-2026/finishes-hd/facade-rovere-alba.webp?v=anima-pilot-alba1',root).href;
  function mapped(value) {
    if (typeof value !== 'string' && !(value instanceof URL)) return null;
    try {
      const u = new URL(value, document.baseURI);
      if (u.origin !== 'https://studio-one-beta-test-v2.vercel.app') return null;
      if (/^\/assets\/finishes\/20261022\/alba-(?:fluid|balanced|max)\.webp$/.test(u.pathname)) return texture;
      if (u.pathname === '/assets/finishes/20261022/alba-swatch.webp') return swatch;
    } catch { /* Let the native call handle unrelated or malformed URLs. */ }
    return null;
  }
  // The actual Studio loader fetches a texture into a blob before decoding.
  // Non-media requests and Request instances are passed untouched.
  window.fetch = (input, options) => {
    const target=(options?.method ?? 'GET').toUpperCase()==='GET' ? mapped(input) : null;
    return nativeFetch(target ?? input, options);
  };
  if (descriptor?.configurable && descriptor.set && descriptor.get) {
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true, enumerable: descriptor.enumerable, get: descriptor.get,
      set(value) { descriptor.set.call(this, mapped(value) ?? value); }
    });
  }
  return true;
}
