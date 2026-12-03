// Two tool sheets added for the deeper chapters: Store (what page scripts keep in the browser) and Hash (compute and look up hashes).
import { h, copy } from '../core/h.js';
import { icon } from '../core/icons.js';
import { openSheet, toast } from './sheet.js';
import { tap } from '../core/haptics.js';
import { expandable } from './editor.js';
import { ALGOS, algoOf, crack, COMMON } from '../core/hashes.js';

/** Store: localStorage and sessionStorage of the page, editable like the Jar. Page scripts write here with no request at all. */
export function openStore(browser) {
  let area = 'local';
  const body = h('div');
  const draw = () => {
    const data = browser.store[area], names = Object.keys(data);
    const seg = h('div.seg', [['local', 'localStorage'], ['session', 'sessionStorage']].map(([id, label]) => h('button', { 'aria-pressed': String(area === id), onClick: () => { area = id; draw(); } }, label)));
    const rows = names.map((k) => h('div.kv', h('input.fld.k', { value: k, readonly: true, 'aria-label': 'key' }),
      expandable(h('input.fld.v', { value: data[k], autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', 'aria-label': `value of ${k}`, onChange: (e) => { data[k] = e.target.value; toast('Value updated'); } }), { title: `Stored value of ${k}`, eyebrow: 'Store' }),
      h('button.icon-btn', { 'aria-label': 'Delete item', onClick: () => { delete data[k]; draw(); } }, icon('trash', 16))));
    const nk = h('input.fld.k', { placeholder: 'key', autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'new key' }), nv = expandable(h('input.fld.v', { placeholder: 'value', autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'new value' }), { title: 'New value', eyebrow: 'Store' });
    body.replaceChildren(
      h('p.muted.small', area === 'local' ? 'Kept until someone clears it. Every script on this site can read it. It is never sent anywhere unless a script sends it.' : 'Kept for this tab only. Closing the tab clears it. Same rules otherwise: any script on the page can read it.'),
      seg, h('div.sp'),
      ...(rows.length ? rows : [h('p.muted.small', 'Nothing stored yet. Use the page, then look again.')]),
      h('div.eyebrow.sp', 'Add an item'), h('div.kv', nk, nv, h('button.icon-btn', { 'aria-label': 'Add', onClick: () => { if (nk.value.trim()) { data[nk.value.trim()] = nv.value; draw(); } } }, icon('plus', 16))),
      h('div.sticky-actions', h('button.btn.primary', { onClick: () => { tap(10); sheet.close(); browser.reload(); } }, icon('reload', 16), 'Save and reload')));
  };
  draw();
  const sheet = openSheet({ eyebrow: 'Store', title: 'What the page remembers', body, size: 'full' });
  return sheet;
}

/** Hash: compute MD5, SHA-1 and SHA-256, or look a hash up in a short common-password list (what a cracker tries first). */
export function openHash() {
  let mode = 'crack';
  const input = expandable(h('textarea.bench-in', { rows: '3', placeholder: 'Paste a hash, or text to hash…', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Hash or text' }), { title: 'Hash or text', eyebrow: 'Hash', multiline: true });
  const salt = expandable(h('input.fld', { placeholder: 'Salt (optional)', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Salt' }), { title: 'Salt', eyebrow: 'Hash' });
  const out = h('div.hash-out'), seg = h('div.seg');
  const line = (label, text, tone) => h('div.res', h('div.eyebrow', label), h('code.res-text' + (tone ? '.' + tone : ''), text), h('div.row', h('button.btn.small.ghost', { onClick: async () => toast((await copy(text)) ? 'Copied' : 'Copy failed') }, icon('copy', 14), 'Copy')));
  function draw() {
    seg.replaceChildren(...[['crack', 'Look up'], ['hash', 'Compute']].map(([id, l]) => h('button', { 'aria-pressed': String(mode === id), onClick: () => { mode = id; draw(); } }, l)));
    const t = input.value.trim(), s = salt.value;
    if (!t) { out.replaceChildren(h('p.muted.small', mode === 'crack' ? `Paste an MD5, SHA-1 or SHA-256 hash. It is checked against ${COMMON.length} very common passwords, bare and with your salt before or after. That is a tiny list; a real attacker tries billions per second.` : 'Type text to see its MD5, SHA-1 and SHA-256. Add a salt to hash salt+text and text+salt.')); return; }
    if (mode === 'hash') {
      const rows = []; for (const [n, f] of Object.entries(ALGOS)) { rows.push(line(n.toUpperCase(), f(t))); if (s) { rows.push(line(`${n.toUpperCase()} · salt first`, f(s + t))); rows.push(line(`${n.toUpperCase()} · salt last`, f(t + s))); } }
      out.replaceChildren(...rows); return;
    }
    if (/^\$(argon2|2[aby]|scrypt|pbkdf2)/i.test(t)) { out.replaceChildren(h('div.res', h('div.eyebrow', 'Not a lookup target'), h('p.lead', 'This is a slow, salted password hash. A lookup table cannot reverse it, and each guess costs the attacker real time and memory. That is exactly what it is for. Look for another way in.'))); return; }
    const algo = algoOf(t.toLowerCase());
    if (!algo || /[^0-9a-f]/i.test(t)) { out.replaceChildren(h('p.muted.small', 'That is not 32, 40 or 64 hex characters, so it is not a plain MD5, SHA-1 or SHA-256.')); return; }
    const r = crack(t, s);
    out.replaceChildren(r ? line(`Found · ${r.algo.toUpperCase()} · ${r.how}`, r.pw, 'ok') : h('div.res', h('div.eyebrow', `${algo.toUpperCase()} · no match`), h('p.lead', 'Not in the short list. If the site salts its hashes, add the salt above and try again.')));
  }
  input.addEventListener('input', draw); salt.addEventListener('input', draw);
  draw();
  return openSheet({ eyebrow: 'Hash', title: 'Look up and compute', body: h('div.bench', seg, input, salt, out), size: 'full' });
}
