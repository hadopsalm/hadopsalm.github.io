/**
 * Touch hygiene for a game that lives in a phone browser.
 *
 * Why the whole UI used to zoom:
 *  - iOS Safari ignores `user-scalable=no`, so pinch and double-tap zoom stayed on.
 *  - iOS also auto-zooms any focused field whose font is under 16px (the address bar was 13px).
 * Fixes: CSS `touch-action: pan-x pan-y` (no pinch, no double-tap zoom), Safari gesture events cancelled,
 * two-finger moves cancelled, 16px fields (css/touch.css), and a zoom reset if the page ever ends up scaled.
 * Zooming a *page inside a level* is what the Lens is for, so nothing is lost.
 */
const META_LOCK = 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

export function lockZoom() {
  const stop = (e) => e.preventDefault();
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, stop, { passive: false });

  // A non-passive touchmove listener forces scroll to wait for the main thread, so it only exists while two fingers are down.
  let guarded = false;
  const block = (e) => { if (e.touches.length > 1) e.preventDefault(); };
  document.addEventListener('touchstart', (e) => { if (e.touches.length > 1 && !guarded) { guarded = true; document.addEventListener('touchmove', block, { passive: false }); } }, { passive: true });
  const release = (e) => { if (e.touches.length < 2 && guarded) { guarded = false; document.removeEventListener('touchmove', block); } };
  document.addEventListener('touchend', release, { passive: true });
  document.addEventListener('touchcancel', release, { passive: true });

  // Safety net: if anything left the page scaled (older iOS, a stray focus zoom), snap back to 1.
  const vv = window.visualViewport, meta = document.querySelector('meta[name=viewport]');
  let fixing = false;
  const reset = () => {
    if (!vv || !meta || fixing || vv.scale <= 1.01) return;
    fixing = true;
    meta.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1.0001');
    requestAnimationFrame(() => { meta.setAttribute('content', META_LOCK); fixing = false; });
  };
  vv?.addEventListener('resize', reset);
  window.addEventListener('orientationchange', () => setTimeout(reset, 250));
}

/**
 * Make a button usable while a text field is focused, WITHOUT dropping the keyboard.
 *
 * Why the keyboard used to vanish when a toolbar key was tapped (iPhone Safari):
 *  - Cancelling `pointerdown` does not stop iOS moving focus: it blurs the field from the touch's synthesized mouse events.
 *    Worse, a cancelled pointerdown suppresses `mousedown`, so the old `mousedown` guard never ran.
 *  - Blurring the field is what lowers the keyboard.
 * Fix: cancel the touch's `touchend` (this suppresses the synthesized mouse events and so the focus change) and fire the
 * click ourselves, only if the finger barely moved, so swiping a scrollable key strip still scrolls. Mouse keeps the
 * classic `mousedown` guard. `click: false` is for keys that handle pointer events themselves (the slide pad).
 */
export function keepFocus(btn, { click = true } = {}) {
  let from = null;
  btn.addEventListener('mousedown', (e) => e.preventDefault());
  btn.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') e.preventDefault(); });
  btn.addEventListener('touchstart', (e) => { const t = e.touches[0]; from = t ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
  btn.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0], s = from; from = null;
    if (e.cancelable) e.preventDefault();                       // no synthesized mousedown/click, so focus stays in the field
    if (click && s && t && Math.hypot(t.clientX - s.x, t.clientY - s.y) < 10 && !btn.disabled) btn.click();
  }, { passive: false });
  btn.addEventListener('touchcancel', () => { from = null; }, { passive: true });
  return btn;
}
