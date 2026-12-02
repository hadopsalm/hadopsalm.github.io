/**
 * Tracks the visual viewport so fixed bars follow the on-screen keyboard instead of hiding under it.
 * `kb` is true only while a soft keyboard is really up. The height of the *unobstructed* screen is remembered
 * (per orientation) because Android Chrome may shrink the layout viewport too, which hides the gap on its own.
 */
let base = 0, baseW = 0, open = false;
export const kbOpen = () => open;

export function trackViewport() {
  const root = document.documentElement, vv = window.visualViewport;
  const apply = () => {
    const w = vv ? vv.width : window.innerWidth, h = vv ? vv.height : window.innerHeight;
    if (Math.abs(w - baseW) > 40) { base = 0; baseW = w; }           // rotated or resized: forget the old baseline
    base = Math.max(base, window.innerHeight);                       // layout height only: vv.height can be transiently odd
    const now = !!vv && base - h > 120;
    root.style.setProperty('--vv-h', `${Math.round(h)}px`);
    root.style.setProperty('--vv-top', `${Math.round(vv ? vv.offsetTop : 0)}px`);
    if (now !== open) { open = now; root.classList.toggle('kb', now); window.dispatchEvent(new Event('hx-kb')); }
  };
  apply();
  vv?.addEventListener('resize', apply); vv?.addEventListener('scroll', apply); window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', () => setTimeout(apply, 300));
}
