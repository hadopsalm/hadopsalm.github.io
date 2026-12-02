// Haptics. Android/Chromium: navigator.vibrate. iPhone Safari has NO Vibration API, so we use the iOS 17.4+ trick:
// a native <input type="checkbox" switch> makes the Taptic Engine tick when it is toggled.
// Since iOS 26.5 a programmatic label.click() no longer ticks: the finger must land directly on a real switch.
//
// THE SCROLL BUG THIS FILE USED TO CAUSE: every button and link got an invisible switch laid over it. A finger that lands on a
// native switch is *owned by the switch*, so it can never start a scroll. Pressing a card on Home or a chapter on Strata and
// dragging froze the page, and letting go fired a click, so you "jumped" into a level. Now overlays go only on controls that
// never scroll (top bars, tab bar, dock, sheet header). Everything inside a scrolling area gets a script tick instead, and the
// overlay itself only forwards a tap when the finger barely moved.
let on = true;
const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
export const isIOS = /iP(hone|od|ad)/.test(ua) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const hasVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export const setHaptics = (v) => { on = !!v; if (typeof document !== 'undefined') document.documentElement.classList.toggle('haptics-off', !on); };

let label = null;
/** Built once and kept on screen at full size: Safari skips switches that are off-screen, 1px or display:none. */
function ensureSwitch() {
  if (typeof document === 'undefined' || !document.body) return null;
  if (label && label.isConnected) return label;
  const input = document.createElement('input');
  input.type = 'checkbox'; input.id = 'hx-switch'; input.tabIndex = -1; input.style.cssText = 'margin:0;';
  input.setAttribute('switch', ''); input.setAttribute('aria-hidden', 'true');
  const l = document.createElement('label');
  l.htmlFor = 'hx-switch'; l.setAttribute('aria-hidden', 'true');
  l.style.cssText = 'position:fixed;left:0;bottom:0;opacity:.01;pointer-events:none;z-index:-1;margin:0;padding:0;';
  l.append(input); document.body.append(l); label = l;
  return l;
}
if (typeof document !== 'undefined') {
  const arm = () => { if (isIOS && !hasVibrate) ensureSwitch(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm, { once: true }); else arm();
}

let lastHx = 0, lastTap = 0;   // lastHx: an overlay already ticked, so the script tick stays quiet
function iosTick() {
  if (Date.now() - lastHx < 300) return;
  // The tick is a click on a real <label>+<input switch>. Never let that steal focus from a text field the person is typing in
  // (it used to drop the keyboard for a moment): put focus back at once if anything moved it.
  const a = document.activeElement, sel = a && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null;
  try { ensureSwitch()?.click(); } catch { /* unsupported */ }
  if (a && a !== document.body && a.tagName !== 'IFRAME' && a.isConnected && document.activeElement !== a) {
    try { a.focus({ preventScroll: true }); if (sel) a.setSelectionRange(sel[0], sel[1]); } catch { /* none */ }
  }
}
/** A short tick. ms doubles as strength: <=10 light, <=20 success (two ticks), above that error (three). */
export const tap = (ms = 6) => {
  if (!on) return;
  lastTap = Date.now();
  if (hasVibrate) { try { navigator.vibrate(ms); } catch { /* unsupported */ } return; }
  if (isIOS) { iosTick(); if (ms > 10) setTimeout(iosTick, 70); if (ms > 20) setTimeout(iosTick, 140); }
};
export const buzz = (p = [12, 40, 18]) => {
  if (!on) return;
  if (hasVibrate) { try { navigator.vibrate(p); } catch { /* unsupported */ } return; }
  if (isIOS) { iosTick(); setTimeout(iosTick, 90); setTimeout(iosTick, 180); }
};

/** Every tab, link and button gets a light tick without each screen having to remember tap(). Quiet if the handler already ticked. */
if (typeof document !== 'undefined' && (hasVibrate || isIOS)) {
  document.addEventListener('click', (e) => {
    const el = e.target?.closest?.('a[href], button, [role="button"], [role="switch"], summary');
    if (!on || !el || el.disabled || el.closest('.rail, .fk, [data-nohx]') || Date.now() - lastTap < 80) return;
    if (el.querySelector(':scope > .hx')) return;        // the overlay switch already ticked on the real touch
    tap();
  });
}

const HOSTS = 'button, a[href]';
const SKIP = '.rail, .fe, .sheet-grip, [data-nohx], .lens input';
const PINNED = '.tabbar, .topbar, .lvl-bar, .vbar, .dock, .sheet > header';
const scrolls = (v) => v === 'auto' || v === 'scroll';
/** True when any ancestor can scroll (even if it does not overflow right now: content grows later). The sheet shell itself is not a scroller. */
function inScroller(el) {
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    if (p.matches('.sheet, .sheet-wrap, .lvl, .vbrowser, .dock, .tools')) continue;
    const cs = getComputedStyle(p);
    if (scrolls(cs.overflowY) || scrolls(cs.overflowX)) return true;
  }
  return false;
}

/** iPhone only: overlay an invisible switch on fixed controls so a real tap produces a Taptic tick. */
export function mountIosHaptics() {
  if (!isIOS || hasVibrate) return;
  let queued = false;
  const decorate = () => {
    queued = false;
    for (const host of document.querySelectorAll(HOSTS)) {
      if (host.dataset.hx) continue;
      if (host.disabled || host.matches('.locked, [aria-disabled=true]')) continue;   // may become enabled later: look again
      if (host.closest(SKIP) || !host.closest(PINNED) || inScroller(host)) { host.dataset.hx = '0'; continue; }
      host.dataset.hx = '1'; host.classList.add('hx-host');
      const sw = document.createElement('input'); sw.type = 'checkbox'; sw.className = 'hx'; sw.tabIndex = -1;
      sw.setAttribute('switch', ''); sw.setAttribute('aria-hidden', 'true');
      let from = null, lastForward = 0;
      const forward = () => {
        const now = Date.now(); if (now - lastForward < 400) return;
        lastForward = now; lastHx = now;
        if (!host.disabled) host.click();
      };
      sw.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; });
      sw.addEventListener('pointercancel', () => { from = null; });
      sw.addEventListener('pointerup', (e) => { const s = from; from = null; if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 10) forward(); });
      sw.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); forward(); });
      host.append(sw);
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(decorate); } };
  new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled'] });
  decorate();
}
