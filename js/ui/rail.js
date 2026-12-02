import { h } from '../core/h.js';
import { tap } from '../core/haptics.js';
import { kbOpen } from '../core/viewport.js';
import { touchDeck, key } from '../core/touch.js';

const GLYPHS = ['<', '>', '/', '"', "'", '=', '(', ')', ';', ':', '{', '}', '[', ']', '#', '?', '&', '%', '-', '_', '.', ',', '\\', '|', '`', '*', '+', '@', '!', '$', '~', '^'];
const TEXTY = /^(text|search|url|email|tel|password|)$/;

let frameInsert = null;   // set while a text field *inside the level page* has focus: (glyph) => void
let sync = () => {};
let touchedAt = 0;
/** True just after a rail key was pressed: tapping it may blur the level page's field, which must not hide the rail mid-tap. */
export const railBusy = () => Date.now() - touchedAt < 600;
/** Level pages live in a sandboxed iframe, so the browser reports their focus here. Pass null on blur. */
export function setFrameTarget(fn) { frameInsert = fn; sync(); }
/** Drop the rail immediately (route changes, sheets closing). */
export function resetRail() { frameInsert = null; sync(true); }

/**
 * A strip of punctuation glued above the on-screen keyboard. Phone keyboards bury these characters.
 *
 * It was once left stranded at the bottom of other screens. Two causes, both fixed here:
 *  1. Safari does not fire `focusout` when a focused input is *removed* (every route change rebuilds the DOM),
 *     so the rail never learned the field was gone. Visibility is now derived from facts, re-checked on every
 *     focus change, viewport change, DOM change and route change: it shows only if a text field is connected,
 *     focused, AND the soft keyboard is actually open.
 *  2. With the keyboard closed the rail sat at the very bottom of the screen. It now needs `kb`.
 */
export function mountRail() {
  let target = null, raf = 0;
  const rail = h('div.rail.no-rail', { hidden: true, role: 'toolbar', 'aria-label': 'Symbols' },
    h('div.rail-scroll', { 'data-scroll': '' }, GLYPHS.map((g) => key(h('button', {
      type: 'button', 'aria-label': `insert ${g}`, 'data-nohx': '', tabindex: '-1',
    }, g), { run: () => insert(g), down: () => { touchedAt = Date.now(); }, repeat: true }))));
  touchDeck(rail);   // touchstart is cancelled so the focused field (also one inside the level iframe) keeps its keyboard

  function insert(g) {
    tap(4);
    if (frameInsert) { frameInsert(g); return; }
    if (!target) return;
    target.focus({ preventScroll: true });
    if (document.execCommand?.('insertText', false, g)) return;     // keeps the browser's undo stack intact
    const s = target.selectionStart ?? target.value.length, e = target.selectionEnd ?? s;
    target.setRangeText(g, s, e, 'end'); target.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const isText = (el) => !!el && ((el.tagName === 'INPUT' && TEXTY.test(el.type) && !el.readOnly) || (el.tagName === 'TEXTAREA' && !el.readOnly)) && !el.closest('.no-rail');
  const live = () => !!target && target.isConnected && document.activeElement === target && isText(target);

  sync = (force = false) => {
    if (force) target = null;
    if (target && !live()) target = null;
    rail.hidden = !((target || frameInsert) && kbOpen());
  };
  const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => sync()); };

  const onIn = (e) => { if (isText(e.target)) target = e.target; sync(); };
  const onOut = () => setTimeout(() => sync(), 60);
  const onHash = () => resetRail();
  const onVis = () => { if (document.hidden) resetRail(); };

  document.addEventListener('focusin', onIn); document.addEventListener('focusout', onOut);
  window.addEventListener('hx-kb', later); window.addEventListener('hashchange', onHash); window.addEventListener('pagehide', onHash);
  document.addEventListener('visibilitychange', onVis);
  const mo = new MutationObserver(later); mo.observe(document.body, { childList: true, subtree: true });
  document.body.append(rail);
  return () => {
    document.removeEventListener('focusin', onIn); document.removeEventListener('focusout', onOut);
    window.removeEventListener('hx-kb', later); window.removeEventListener('hashchange', onHash); window.removeEventListener('pagehide', onHash);
    document.removeEventListener('visibilitychange', onVis); mo.disconnect(); rail.remove();
  };
}
