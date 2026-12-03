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
 * Keyboard-accessory keys that NEVER take focus from the text field (iPhone Safari, iOS 17 to 26).
 *
 * What went wrong before: a normal tap on a <button> makes WebKit send synthesized mouse events, and the default action of
 * `mousedown` moves focus away from the field, so the keyboard drops. Cancelling pointerdown/mousedown/touchend only helped in
 * some cases (a cancelled pointerdown even suppresses mousedown; touchend can arrive too late; a scrolling strip needs touch-action
 * that fights pointer capture, which is why the slide pad lagged and often never started).
 *
 * The one reliable cut is to cancel `touchstart` itself: then iOS never creates the synthesized mouse events, never gives
 * the button focus, never starts a callout or selection. The price is that the browser no longer scrolls or taps for us, so
 * this module does both by hand:  tap = finger barely moved, short press;  swipe = scroll the strip (with momentum);
 * hold = optional key repeat;  drag = the slide pad (`drag: { start, move, end }`).
 * Mouse and keyboard users keep ordinary click + a mousedown guard.
 *
 * Usage: const deck = touchDeck(container);  deck.key(buttonEl, { run, repeat, drag, down });
 * Scrollable strips inside the container carry the attribute data-scroll.
 */
const acts = new WeakMap();
let lastTouch = 0;
export const recentTouch = () => Date.now() - lastTouch < 800;

/**
 * Makes one keyboard-accessory button that never takes focus from the text field (used by the symbol rail and the editor toolbar).
 * Touch: touchstart is cancelled (so iOS never moves focus or fakes mouse events) and the tap is replayed by hand as a click when
 * the finger barely moved. A swipe that starts on the button scrolls the nearest horizontal strip, with momentum.
 * Mouse: mousedown is cancelled, so focus stays in the field; the normal click still fires.
 * `{ click: false }` is for controls that read pointer events themselves (the cursor pad): focus is kept, no click is replayed.
 * Returns the same element, so it wraps `h(...)` directly.
 */
export function keepFocus(btn, { click = true } = {}) {
  const TAP = 9;
  let st = null, raf = 0;
  const strip = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth) return p; } return null; };
  const momentum = (sc, v) => {
    cancelAnimationFrame(raf);
    const step = () => { if (Math.abs(v) < 0.02) return; sc.scrollLeft -= v * 16; v *= 0.94; raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
  const done = () => { btn.classList.remove('is-down'); st = null; };
  btn.addEventListener('mousedown', (e) => e.preventDefault());
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('touchstart', (e) => {
    lastTouch = Date.now();
    if (e.cancelable) e.preventDefault();
    if (e.touches.length > 1) { done(); return; }
    cancelAnimationFrame(raf);
    const t = e.changedTouches[0], sc = click ? strip(btn) : null;
    st = { id: t.identifier, x: t.clientX, y: t.clientY, sc, sl: sc ? sc.scrollLeft : 0, moved: false, lx: t.clientX, lt: e.timeStamp, v: 0 };
    btn.classList.add('is-down');
  }, { passive: false });
  btn.addEventListener('touchmove', (e) => {
    lastTouch = Date.now();
    if (!st) return;
    const t = [...e.changedTouches].find((x) => x.identifier === st.id); if (!t) return;
    if (e.cancelable) e.preventDefault();
    const dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (!st.moved && Math.hypot(dx, dy) > TAP) { st.moved = true; btn.classList.remove('is-down'); }
    if (st.moved && st.sc) {
      st.sc.scrollLeft = st.sl - dx;
      const dt = e.timeStamp - st.lt; if (dt > 0) st.v = 0.8 * st.v + 0.2 * ((t.clientX - st.lx) / dt);
      st.lx = t.clientX; st.lt = e.timeStamp;
    }
  }, { passive: false });
  const end = (e) => {
    lastTouch = Date.now();
    if (!st) return;
    const t = [...e.changedTouches].find((x) => x.identifier === st.id); if (!t) return;
    if (e.cancelable) e.preventDefault();
    const s = st, cancelled = e.type === 'touchcancel';
    done();
    if (s.moved) { if (s.sc && !cancelled && Math.abs(s.v) > 0.1) momentum(s.sc, s.v); return; }
    if (!cancelled && click && !btn.disabled) btn.click();
  };
  btn.addEventListener('touchend', end, { passive: false });
  btn.addEventListener('touchcancel', end, { passive: false });
  return btn;
}

export function key(btn, act) {
  acts.set(btn, act);
  btn.setAttribute('data-act', '');
  btn.addEventListener('mousedown', (e) => e.preventDefault());                 // mouse: keep focus in the field
  btn.addEventListener('click', (e) => { e.preventDefault(); if (recentTouch() || act.drag) return; act.run?.(); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  return btn;
}

export function touchDeck(root) {
  let st = null, raf = 0;
  const TAP = 9, HOLD = 380, EVERY = 70;
  const clear = () => {
    if (!st) return;
    clearTimeout(st.hold); clearInterval(st.loop); st.el?.classList.remove('is-down');
    st = null;
  };
  const momentum = (sc, v) => {
    cancelAnimationFrame(raf);
    const step = () => { if (Math.abs(v) < 0.02) return; sc.scrollLeft -= v * 16; v *= 0.94; raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
  const find = (n) => { const el = n?.closest?.('[data-act]'); return el && root.contains(el) ? el : null; };

  root.addEventListener('touchstart', (e) => {
    lastTouch = Date.now();
    if (e.touches.length > 1) { clear(); return; }
    if (e.cancelable) e.preventDefault();                       // the whole point: no mouse emulation, so no focus change
    cancelAnimationFrame(raf); clear();
    const t = e.changedTouches[0], el = find(e.target), act = el && acts.get(el);
    const sc = e.target.closest?.('[data-scroll]');
    st = { id: t.identifier, el, act, x: t.clientX, y: t.clientY, sc: sc && root.contains(sc) ? sc : null, sl: sc ? sc.scrollLeft : 0, moved: false, fired: false, lx: t.clientX, lt: e.timeStamp, v: 0 };
    if (el) el.classList.add('is-down');
    act?.down?.();
    if (act?.drag) act.drag.start(t.clientX, t.clientY);
    else if (act?.repeat) st.hold = setTimeout(() => { if (!st) return; st.fired = true; act.run(); st.loop = setInterval(() => act.run(), EVERY); }, HOLD);
  }, { passive: false });

  root.addEventListener('touchmove', (e) => {
    lastTouch = Date.now();
    if (!st) return;
    const t = [...e.changedTouches].find((x) => x.identifier === st.id); if (!t) return;
    if (e.cancelable) e.preventDefault();
    if (st.act?.drag) { st.act.drag.move(t.clientX, t.clientY); return; }
    const dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (!st.moved && Math.hypot(dx, dy) > TAP) {
      st.moved = true; clearTimeout(st.hold); clearInterval(st.loop); st.el?.classList.remove('is-down');
    }
    if (st.moved && st.sc) {
      st.sc.scrollLeft = st.sl - dx;
      const dt = e.timeStamp - st.lt; if (dt > 0) st.v = 0.8 * st.v + 0.2 * ((t.clientX - st.lx) / dt);
      st.lx = t.clientX; st.lt = e.timeStamp;
    }
  }, { passive: false });

  const end = (e) => {
    lastTouch = Date.now();
    if (!st) return;
    const t = [...e.changedTouches].find((x) => x.identifier === st.id); if (!t) return;
    if (e.cancelable) e.preventDefault();
    const s = st, cancelled = e.type === 'touchcancel';
    clear();
    if (s.act?.drag) { s.act.drag.end(); return; }
    if (s.moved) { if (s.sc && !cancelled && Math.abs(s.v) > 0.1) momentum(s.sc, s.v); return; }
    if (!cancelled && !s.fired) s.act?.run?.();
  };
  root.addEventListener('touchend', end, { passive: false });
  root.addEventListener('touchcancel', end, { passive: false });
  return { key };
}
