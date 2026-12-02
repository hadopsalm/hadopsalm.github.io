// Expanded typing. Tap a text box on a phone and it opens a full-bleed editor sized to the *visible* viewport (above the keyboard):
// a roomy text area, a slim toolbar glued to the keyboard (cursor pad, word jumps, undo, symbols, tokens) and the primary action pinned
// on the right. Ported from Noctiluca's focus mode. The original field stays the source of truth: every keystroke is mirrored to it.
import { h, copy, append } from '../core/h.js';
import { icon } from '../core/icons.js';
import { tap } from '../core/haptics.js';
import { get as save, subscribe } from '../core/store.js';
import { resetRail } from './rail.js';
import { toast } from './sheet.js';
import { touchDeck, key } from '../core/touch.js';

const SYMBOLS = ['=', '(', ')', ':', '"', "'", '<', '>', '/', '{', '}', '[', ']', ';', ',', '.', '?', '&', '%', '#', '-', '_', '+', '*', '!', '$', '|', '\\', '@', '~', '^', '`'];
/** Fragments, not answers: they save typing without solving anything for you. */
export const TOKENS = {
  payload: ['<script>', '</script>', 'alert(1)', '<img src=x onerror=', '<svg onload=', 'onerror=', 'onload=', 'javascript:', '">', "'>", '-->', '</'],
  path: ['../', '?', '&', '=', '/', '%2e%2e/', '%20', '%00'],
};

let current = null, closedAt = 0;
export const closeEditor = () => current?.close();
export const editorOpen = () => !!current;

const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const expandEnabled = () => coarse() && save().settings.expand !== false;

/* Fields that expand get inputmode="none" so the page underneath never raises a second keyboard; the editor's own text area does. */
const registry = new Set();
function paint(el) {
  const want = expandEnabled();
  if (want && el.getAttribute('inputmode') !== 'none') { el.dataset.fim = el.getAttribute('inputmode') || ''; el.setAttribute('inputmode', 'none'); }
  else if (!want && el.dataset.fim !== undefined) { if (el.dataset.fim) el.setAttribute('inputmode', el.dataset.fim); else el.removeAttribute('inputmode'); delete el.dataset.fim; }
}
subscribe(() => { for (const el of registry) { if (el.isConnected) paint(el); else registry.delete(el); } });

const val = (v) => (typeof v === 'function' ? v() : v);

/** Make a text field open the expanded editor when tapped. opts may hold functions for anything that changes (titles, hints). */
export function expandable(el, opts = {}) {
  el.classList.add('expandable'); registry.add(el); paint(el);
  el.addEventListener('click', (e) => {
    if (!expandEnabled() || el.readOnly || el.disabled || current || Date.now() - closedAt < 450) return;
    e.preventDefault();
    openEditor({ ...Object.fromEntries(Object.entries(opts).map(([k, v]) => [k, k === 'onCommit' || k === 'onChange' || k === 'peek' || k === 'onClose' ? v : val(v)])), el });
  });
  return el;
}

const wordChar = (c) => /[A-Za-z0-9_]/.test(c);

export function openEditor({ el = null, title = 'Edit', eyebrow = '', value, multiline = false, actionLabel, actionIcon = 'send', hint = '', tokens = [], peek, peekLabel = 'Likely', placeholder, onCommit, onChange, onClose } = {}) {
  closeEditor();
  const root = h('div.fe.no-rail', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, 'data-multi': String(!!multiline) });
  const ta = h('textarea.fe-input', {
    value: value ?? el?.value ?? '', placeholder: placeholder ?? el?.placeholder ?? '', rows: multiline ? '8' : '2',
    autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', 'aria-label': title,
    enterkeyhint: multiline ? 'enter' : onCommit ? 'send' : 'done',
  });
  const count = h('span.fe-count');
  const msg = h('p.fe-msg', { role: 'status' });
  const peekBox = h('div.fe-peek', { hidden: true });
  let closed = false, page = 'tools';

  /* ---- editing primitives ---- */
  const fire = () => ta.dispatchEvent(new Event('input', { bubbles: true }));
  const caret = (a, b = a) => { try { ta.setSelectionRange(a, b); } catch { /* unsupported type */ } };
  const insert = (t) => {
    ta.focus({ preventScroll: true });
    let ok = false; try { ok = document.execCommand('insertText', false, t); } catch { /* none */ }
    if (!ok) { ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, 'end'); fire(); }
  };
  const lineStart = (p) => ta.value.lastIndexOf('\n', p - 1) + 1;
  const lineEnd = (p) => { const i = ta.value.indexOf('\n', p); return i < 0 ? ta.value.length : i; };
  const C = {
    left: () => caret(ta.selectionStart === ta.selectionEnd ? Math.max(0, ta.selectionStart - 1) : ta.selectionStart),
    right: () => caret(ta.selectionStart === ta.selectionEnd ? Math.min(ta.value.length, ta.selectionEnd + 1) : ta.selectionEnd),
    wordLeft: () => { const v = ta.value; let p = ta.selectionStart; while (p > 0 && !wordChar(v[p - 1])) p--; while (p > 0 && wordChar(v[p - 1])) p--; caret(p); },
    wordRight: () => { const v = ta.value; let p = ta.selectionEnd; while (p < v.length && !wordChar(v[p])) p++; while (p < v.length && wordChar(v[p])) p++; caret(p); },
    home: () => caret(lineStart(ta.selectionStart)),
    end: () => caret(lineEnd(ta.selectionEnd)),
    up: () => { const p = ta.selectionStart, ls = lineStart(p), col = p - ls; if (ls === 0) return caret(0); const pls = lineStart(ls - 1); caret(Math.min(pls + col, ls - 1)); },
    down: () => { const p = ta.selectionEnd, le = lineEnd(p); if (le >= ta.value.length) return caret(ta.value.length); const col = p - lineStart(p); caret(Math.min(le + 1 + col, lineEnd(le + 1))); },
    undo: () => { try { document.execCommand('undo'); } catch { /* none */ } },
    redo: () => { try { document.execCommand('redo'); } catch { /* none */ } },
    all: () => { ta.focus({ preventScroll: true }); caret(0, ta.value.length); },
    copy: async () => { const t = ta.selectionStart !== ta.selectionEnd ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : ta.value; if (!t) return; toast((await copy(t)) ? 'Copied' : 'Copy failed'); },
    paste: async () => { try { const t = await navigator.clipboard.readText(); if (t) insert(t); } catch { toast('Paste with the keyboard’s own Paste'); } },
    clear: () => { if (!ta.value) return; ta.focus({ preventScroll: true }); ta.select(); try { if (!document.execCommand('delete')) throw 0; } catch { ta.value = ''; fire(); } },
  };

  /* ---- toolbar ----
     Every key is driven by touchDeck (js/core/touch.js): it cancels touchstart so iOS never moves focus out of the text area,
     and does tap / swipe-to-scroll / hold-to-repeat itself. The text area therefore keeps focus and the keyboard stays up. */
  let deck = null;                                   // set below, once .fe-acc exists
  function Key({ aria, run, repeat = false, wide = false, accent = false, children }) {
    const go = () => { run(); tap(3); };           // act first, tick after: a haptic must never delay or disturb the edit
    return key(h('button.fk' + (wide ? '.fk-w' : '') + (accent ? '.accent' : ''), {
      type: 'button', 'aria-label': aria, title: aria, 'data-nohx': '', tabindex: '-1',
    }, children), { run: go, repeat });
  }
  const glyph = (t) => h('span.glyph', t);
  /** Slide a finger across to move the caret, like the iOS space bar. Pure offset maths, one selection change per touch event. */
  function PadKey() {
    const SX = 9, SY = 22;
    let s = null;
    const L = (p) => Math.max(0, p - 1), R = (p) => Math.min(ta.value.length, p + 1);
    const U = (p) => { const ls = lineStart(p), col = p - ls; if (ls === 0) return 0; const pls = lineStart(ls - 1); return Math.min(pls + col, ls - 1); };
    const D = (p) => { const le = lineEnd(p); if (le >= ta.value.length) return ta.value.length; const col = p - lineStart(p); return Math.min(le + 1 + col, lineEnd(le + 1)); };
    return key(h('button.fk.fk-w.fk-pad', {
      type: 'button', 'aria-label': 'Cursor pad: slide to move the caret', title: 'Slide to move the caret', 'data-nohx': '', tabindex: '-1',
    }, icon('pad', 20), glyph('slide')), {
      drag: {
        start: (x, y) => { s = { x, y, sx: 0, sy: 0, p: ta.selectionStart === ta.selectionEnd ? ta.selectionStart : ta.selectionEnd, t: 0 }; },
        move: (x, y) => {
          if (!s) return;
          const dx = Math.trunc((x - s.x) / SX) - s.sx, dy = Math.trunc((y - s.y) / SY) - s.sy;
          if (!dx && !dy) return;
          let p = s.p;
          for (let i = 0; i < Math.abs(dx); i++) p = dx > 0 ? R(p) : L(p);
          for (let i = 0; i < Math.abs(dy); i++) p = dy > 0 ? D(p) : U(p);
          s.sx += dx; s.sy += dy;
          if (p === s.p) return;
          s.p = p; caret(p);
          const now = Date.now(); if (now - s.t > 45) { s.t = now; tap(3); }
        },
        end: () => { s = null; },
      },
    });
  }
  const keys = h('div.fe-keys', { role: 'toolbar', 'data-scroll': '' });
  function paintKeys() {
    keys.setAttribute('aria-label', page === 'tools' ? 'Editor tools' : page === 'symbols' ? 'Symbols' : 'Tokens');
    const back = Key({ aria: 'Back to editor tools', run: () => { page = 'tools'; paintKeys(); }, wide: true, accent: true, children: [icon('left', 16), glyph('tools')] });
    const toSym = Key({ aria: 'Show symbols', run: () => { page = 'symbols'; paintKeys(); }, wide: true, children: icon('brackets', 18) });
    const toTok = tokens.length ? Key({ aria: 'Show tokens', run: () => { page = 'tokens'; paintKeys(); }, wide: true, children: icon('source', 18) }) : null;
    if (page === 'tools') keys.replaceChildren(
      PadKey(),
      Key({ aria: 'Undo', run: C.undo, children: icon('undo', 18) }), Key({ aria: 'Redo', run: C.redo, children: icon('redo', 18) }),
      Key({ aria: 'Move left', run: C.left, repeat: true, children: icon('left', 18) }), Key({ aria: 'Move right', run: C.right, repeat: true, children: icon('arrow', 18) }),
      Key({ aria: 'Jump one word left', run: C.wordLeft, repeat: true, wide: true, children: [icon('back', 14), glyph('word')] }),
      Key({ aria: 'Jump one word right', run: C.wordRight, repeat: true, wide: true, children: [glyph('word'), icon('chevron', 14)] }),
      Key({ aria: 'Start of line', run: C.home, children: icon('lineStart', 18) }), Key({ aria: 'End of line', run: C.end, children: icon('lineEnd', 18) }),
      Key({ aria: 'Select all', run: C.all, children: icon('selectAll', 18) }), Key({ aria: 'Copy', run: C.copy, children: icon('copy', 18) }), Key({ aria: 'Paste', run: C.paste, children: icon('paste', 18) }),
      Key({ aria: 'Clear everything', run: C.clear, children: icon('trash', 18) }),
      toSym, toTok);
    else if (page === 'symbols') keys.replaceChildren(back, ...SYMBOLS.map((k) => Key({ aria: `Insert ${k}`, run: () => insert(k), children: k })), toTok);
    else keys.replaceChildren(back, ...tokens.map((k) => Key({ aria: `Insert ${k}`, run: () => insert(k), wide: true, children: h('span.glyph.tok', k) })), toSym);
    keys.scrollLeft = 0;
  }

  /* ---- chrome ---- */
  const run = onCommit ? key(h('button.fe-run', { type: 'button', 'data-nohx': '', tabindex: '-1' }, actionLabel || 'Send', icon(actionIcon, 18, 2)), { run: () => commit() }) : null;
  const bar = h('header.fe-bar',
    h('button.fe-done', { type: 'button', onClick: () => api.close() }, icon('down', 18), 'Done'),
    h('div.fe-title', eyebrow && h('div.eyebrow', eyebrow), h('h2', title)),
    count);
  const acc = h('div.fe-acc', keys, run);
  deck = touchDeck(acc);
  append(root, [bar, hint && h('p.fe-hint', hint), h('div.fe-body', ta, msg, peekBox), acc]);

  function showMsg(t) { msg.textContent = t || ''; root.classList.remove('shake'); if (t) { void root.offsetWidth; root.classList.add('shake'); } }
  function fit() {
    if (multiline) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight + 2, Math.max(120, root.clientHeight * 0.42))}px`;
  }
  function refresh() {
    count.textContent = ta.value ? `${ta.value.length} ch` : '';
    fit();
    const p = peek ? peek(ta.value) : null;
    peekBox.hidden = !p; if (p) peekBox.replaceChildren(h('span.eyebrow', peekLabel), h('code', p));
  }
  ta.addEventListener('input', () => {
    if (el) { el.value = ta.value; el.dispatchEvent(new Event('input', { bubbles: true })); }
    onChange?.(ta.value); if (msg.textContent) showMsg(''); refresh();
  });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !multiline && !e.isComposing) { e.preventDefault(); commit(); }
  });
  /* Safety net: if a toolbar press ever still blurs the field, put the caret straight back so the keyboard stays up. */
  let pressedAt = 0;
  const pressing = (e) => { if (e.target.closest?.('.fe-acc')) pressedAt = Date.now(); };
  root.addEventListener('touchstart', pressing, { passive: true, capture: true }); root.addEventListener('mousedown', pressing, true);
  ta.addEventListener('blur', () => { if (!closed && Date.now() - pressedAt < 700) { const p = ta.selectionStart; ta.focus({ preventScroll: true }); caret(p, ta.selectionEnd); } });
  const onKey = (e) => { if (e.key === 'Escape') api.close(); };
  const onKb = () => requestAnimationFrame(fit);

  async function commit() {
    if (closed) return;
    let r = true;
    if (onCommit) { if (el) { el.value = ta.value; } r = await onCommit(ta.value); }
    if (typeof r === 'string') { showMsg(r); ta.focus({ preventScroll: true }); return; }
    api.close();
  }

  const api = {
    el: root, ta,
    close() {
      if (closed) return; closed = true; closedAt = Date.now();
      if (el) { el.value = ta.value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
      ta.blur(); root.remove(); document.documentElement.classList.remove('fe-open');
      document.removeEventListener('keydown', onKey); window.removeEventListener('hx-kb', onKb);
      current = null; resetRail(); onClose?.();
    },
  };

  paintKeys();
  document.body.append(root);
  document.documentElement.classList.add('fe-open');
  document.addEventListener('keydown', onKey); window.addEventListener('hx-kb', onKb);
  current = api;
  ta.focus({ preventScroll: true }); caret(ta.value.length);   // inside the tap, so iOS raises the keyboard
  refresh();
  return api;
}
