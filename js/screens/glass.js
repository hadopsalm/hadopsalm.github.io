// Glasshouse: a standalone password mini-game, playable any time. Someone is watching in a different way every round.
// Rules live in js/glass/engine.js, content in js/glass/rounds.js. This file is only the touch interface.
import { h } from '../core/h.js';
import { icon } from '../core/icons.js';
import { tap, buzz } from '../core/haptics.js';
import { get as save, update } from '../core/store.js';
import { openSheet, closeSheet } from '../ui/sheet.js';
import { ROUNDS, BY_ID, TIERS, CHANNELS } from '../glass/rounds.js';
import { start, act, pick, score, SUCCESS, STRONG_2FA } from '../glass/engine.js';
import { labelOf, crackTime } from '../core/pwgen.js';

const MAX_STRIKES = 3;
const RANK_OF = { safe: 3, contained: 2 };
const OUT = { safe: ['Safe.', 'ok'], contained: ['Contained.', 'warn'], breached: ['Breached.', 'bad'], cracked: ['Cracked.', 'bad'], incomplete: ['Not ready.', 'warn'] };
const TWOFA = { sms: ['phone', 'Text message'], app: ['shield', 'Authenticator app'], key: ['key', 'Security key'] };
const stats = () => save().glass || { best: 0, runs: 0, rounds: {} };
let run = null;   // the run in progress survives leaving the tab and coming back

function record(id, outcome, runScore) {
  update((s) => {
    const g = (s.glass ||= { best: 0, runs: 0, rounds: {} }), cur = g.rounds[id];
    if (!cur || (RANK_OF[outcome] || 1) > (RANK_OF[cur] || 1)) g.rounds[id] = outcome;
    if (runScore != null) { g.runs += 1; g.best = Math.max(g.best, runScore); }
  });
}
const maxScore = () => ROUNDS.reduce((a, r) => a + 100 * r.tier, 0);
const verdict = (sc) => { const f = sc / maxScore(); return f >= 0.9 ? 'Untouchable' : f >= 0.65 ? 'Hardened' : f >= 0.4 ? 'Wary' : 'Exposed'; };
const pips = (n) => h('span.gl-pips', { 'aria-label': `${MAX_STRIKES - n} of ${MAX_STRIKES} lives left` }, Array.from({ length: MAX_STRIKES }, (_, i) => h('i', { class: i < n ? 'x' : '' })));

export function mountGlass(root, nav, sub, arg) {
  let view = 'hub', s = null, def = null, busy = false;
  const body = h('div.gl');
  root.replaceChildren(body);

  const go = (v) => { view = v; paint(); window.scrollTo(0, 0); };
  function paint() {
    const y = window.scrollY;
    body.replaceChildren(view === 'hub' ? hub() : view === 'end' ? endView() : round());
    if (view === 'round') window.scrollTo(0, y);
  }

  /* ---------------- hub ---------------- */
  function hub() {
    const g = stats(), won = ROUNDS.filter((r) => SUCCESS.has(g.rounds[r.id])).length;
    const row = (r, i) => { const st = g.rounds[r.id], ok = SUCCESS.has(st);
      return h('button.gl-row', { type: 'button', onClick: () => { tap(); beginPractice(r.id); } },
        h('span.lvl-n', String(i + 1).padStart(2, '0')), h('span.c-main', h('b', r.title), h('small', `${TIERS[r.tier - 1].name} · ${r.kind === 'decide' ? 'one decision' : r.sees.length > 3 ? 'every watcher' : `${r.sees.length} watcher${r.sees.length > 1 ? 's' : ''}`}`)),
        h('span.c-tag' + (ok ? '.ok' : ''), ok ? icon('check', 16, 2.2) : st ? icon('warn', 15) : 'new')); };
    return h('div',
      h('div.page-title', h('div.eyebrow', 'Glasshouse'), h('h1', 'Someone is watching.'), h('p', 'Choose and protect a password while an attacker looks over your shoulder, in a new way every round. One slip and they have it.')),
      run && !run.over ? h('button.btn.primary.wide', { onClick: () => { tap(); go('round'); } }, icon('arrow', 16), `Resume run · round ${run.i + 1} of ${ROUNDS.length}`) : h('button.btn.primary.wide', { onClick: () => { tap(); beginRun(); } }, icon('bolt', 16), 'Start a run'),
      h('div.gl-stats', [['Best run', g.best || '–'], ['Runs', g.runs], ['Beaten', `${won}/${ROUNDS.length}`]].map(([a, b]) => h('div.stat', h('small', a), h('b', String(b))))),
      h('section.section', h('div.eyebrow', h('span', 'How it works')),
        h('div.card.pad', [['lens', 'Watch the watcher', 'A live feed shows exactly what the attacker sees, hears and captures as you act.'], ['warn', 'One slip loses the round', 'Show the password, type it, copy it or save it in the wrong place and they have it. Three losses end a run.'], ['shield', 'Rounds get harder', 'Four tiers, from a shared screen to everything at once. Each round teaches the real defence.']].map(([i, t, d]) => h('div.tour-row', icon(i, 22), h('div', h('b', t), h('span', d)))))),
      TIERS.map((t) => h('section.section', h('div.eyebrow', h('span', `Tier ${t.n} · ${t.name}`), h('span.muted', t.blurb)), h('div.card', ROUNDS.map((r, i) => (r.tier === t.n ? row(r, i) : null))))),
      h('p.muted.small.foot', 'Based on NIST SP 800-63B-4, the OWASP Password Storage Cheat Sheet and current attack reports (infostealers, ClickFix, session theft, MFA fatigue). Practise rounds any time, no lives lost.'));
  }

  function beginRun() { run = { i: 0, score: 0, strikes: 0, results: [], over: false, practice: false }; load(ROUNDS[0]); go('round'); }
  function beginPractice(id) { run = { i: ROUNDS.findIndex((r) => r.id === id), score: 0, strikes: 0, results: [], over: false, practice: true }; load(BY_ID[id]); go('round'); }
  function load(d) { def = d; s = d.kind === 'create' ? start(d) : { def: d, result: null, hinted: false, log: [{ tone: 'info', text: 'Waiting for your decision.' }], picked: null }; busy = false; }
  if (sub === 'run') { run && !run.over ? (load(ROUNDS[run.i]), view = 'round') : beginRun(); } else if (sub === 'p' && BY_ID[arg]) beginPractice(arg); else if (run && !run.over && !def) { load(ROUNDS[run.i]); }

  /* ---------------- round ---------------- */
  function round() {
    if (!def) { load(ROUNDS[run?.i || 0]); }
    const tier = TIERS[def.tier - 1], ch = CHANNELS[def.sees?.[0]];
    return h('div.gl-round',
      h('header.gl-head', h('div', h('div.eyebrow', `${run.practice ? 'Practice' : 'Round'} ${ROUNDS.indexOf(def) + 1} of ${ROUNDS.length} · ${tier.name}`), h('h1', def.title)),
        h('div.gl-meta', run.practice ? h('span.chip', 'No lives lost') : pips(run.strikes), !run.practice && h('span.chip', icon('trophy', 14), String(run.score)))),
      eye(), h('p.gl-brief', def.brief),
      def.kind === 'create' ? form() : decide(),
      s.result && doneBar(),
      h('div.gl-foot', h('button.btn.small.ghost', { onClick: () => { tap(); hint(); } }, icon('hint', 14), s.hinted ? 'Hint shown' : 'Need a hint? Half points'), h('button.btn.small.ghost', { onClick: () => { tap(); if (run.practice) go('hub'); else { run.strikes += 1; run.results.push({ id: def.id, outcome: 'breached' }); record(def.id, 'breached'); run.i += 1; nextOrEnd(); } } }, run.practice ? 'Leave round' : 'Skip (counts as a loss)')));
  }
  function eye() {
    const last = s.log.slice(-3);
    return h('section.gl-eye', { 'aria-live': 'polite', class: s.result?.outcome === 'breached' ? 'hit' : '' },
      h('div.gl-eye-top', icon(ch0()?.icon || 'lens', 18), h('b', def.observer), h('span.gl-live', s.result ? 'DONE' : 'LIVE')),
      h('ul.gl-feed', last.map((l) => h('li', { class: l.tone }, l.text))));
  }
  const ch0 = () => CHANNELS[def.sees?.[0]];
  function hint() { s.hinted = true; closeSheet(); openSheet({ eyebrow: 'Hint', title: def.title, size: 'half', body: h('div', h('p.lead', def.tip), h('p.muted.small', 'Using a hint halves the points for this round.')) }); paint(); }

  function decide() {
    const order = def.options.map((o, i) => i).sort((a, b) => ((def.id.length * (a + 3) * 7919) % 5) - ((def.id.length * (b + 3) * 7919) % 5) || a - b);
    return h('div.card.gl-opts', order.map((i) => h('button.gl-opt', { type: 'button', disabled: !!s.result, 'aria-pressed': String(s.picked === i), onClick: () => { if (busy || s.result) return; tap(8); s.picked = i; finish(pick(def, i)); } }, h('span', def.options[i].t), icon('chevron', 16))));
  }

  function field() {
    const has = s.pw || s.src === 'passkey', bits = s.src === 'passkey' ? Infinity : s.bits, need = def.need?.bits || 0;
    const shown = s.src === 'passkey' ? 'Passkey' : s.pw ? (s.showPw ? s.pw : '•'.repeat(Math.min(24, s.pw.length))) : 'Not set';
    const pct = !isFinite(bits) ? 100 : Math.max(0, Math.min(100, (bits / Math.max(need * 1.25, 100)) * 100)), tick = need ? Math.min(100, (need / Math.max(need * 1.25, 100)) * 100) : null;
    return h('div.gl-field',
      h('div.eyebrow', 'Password'),
      h('div.gl-pw', h('code', { class: s.pw ? '' : 'dim', 'data-masked': String(!s.showPw) }, shown),
        canUse('show') && h('button.icon-btn', { type: 'button', 'aria-label': s.showPw ? 'Hide password' : 'Show password', 'aria-pressed': String(s.showPw), disabled: !!s.result || !s.pw, onClick: () => doAct('show') }, icon(s.showPw ? 'eyeOff' : 'lens', 20))),
      has && h('div.gl-meter', h('div.meter.thick', h('i', { style: { width: `${pct}%` } }), tick != null && h('u', { style: { left: `${tick}%` } })),
        h('div.gl-mrow', h('span', `${isFinite(bits) ? Math.round(bits) + ' bits' : 'no secret'} · ${isFinite(bits) ? labelOf(bits) : 'Phishing-resistant'}`), h('span.muted', `offline crack: ${crackTime(bits)}`)),
        need ? h('div.muted.small', `This account needs ${need} bits.`) : null));
  }
  const canUse = (id) => def.controls.includes(id);
  function doAct(a, v) {
    if (busy || s.result) return;
    tap(a === 'show' || a === 'gen' ? 8 : 5); const y = window.scrollY;
    act(s, a, v);
    if (s.result) { finish(s.result, true); return; }
    paint(); window.scrollTo(0, y);
  }
  const btn = (label, ic, onClick, { on = false, disabled = false, wide = false } = {}) => h('button.gl-btn' + (on ? '.on' : '') + (wide ? '.wide' : ''), { type: 'button', disabled: disabled || !!s.result, 'aria-pressed': on ? 'true' : null, onClick }, icon(ic, 18), h('span', label));
  const group = (title, ...kids) => h('div.gl-group', h('div.eyebrow', title), ...kids);

  function form() {
    const g = s.gen, words = g.mode === 'words';
    const out = [field()];
    if (canUse('gen')) {
      out.push(group('Generator',
        h('div.row.between', h('div.seg', [['random', 'Random'], ['words', 'Words']].map(([m, l]) => h('button', { type: 'button', 'aria-pressed': String(g.mode === m), onClick: () => doAct('setgen', { mode: m }) }, l))),
          h('div.gl-step', h('button.icon-btn', { type: 'button', 'aria-label': 'Shorter', onClick: () => doAct('setgen', words ? { words: Math.max(3, g.words - 1) } : { len: Math.max(6, g.len - 1) }) }, icon('minus', 16)), h('output', words ? `${g.words} words` : `${g.len} chars`), h('button.icon-btn', { type: 'button', 'aria-label': 'Longer', onClick: () => doAct('setgen', words ? { words: Math.min(12, g.words + 1) } : { len: Math.min(40, g.len + 1) }) }, icon('plus', 16)))),
        h('div.setting.gl-set', h('div', h('b', 'Show preview'), h('small', 'Display the result in plain text')), h('button.switch', { type: 'button', role: 'switch', 'aria-checked': String(!!g.preview), 'aria-label': 'Show preview', onClick: () => doAct('setgen', { preview: !g.preview }) })),
        h('div.gl-out', { class: s.genOut && s.previewVisible ? '' : 'dim' }, h('code', s.genOut ? (s.previewVisible ? s.genOut : '•'.repeat(Math.min(24, s.genOut.length))) : 'Nothing generated yet')),
        btn(g.external ? 'Generate (stays in the generator)' : 'Generate and fill the field', 'bolt', () => doAct('gen'), { wide: true })));
    }
    if (canUse('type')) {
      const inp = h('input.fld', { type: 'password', placeholder: 'Type your own password', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Type your own password', disabled: !!s.result, onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); doAct('type', inp.value); } } });
      out.push(group('Type it yourself', h('div.row.between', inp, btn('Use', 'pad', () => doAct('type', inp.value)))));
    }
    if (canUse('reuse') || canUse('mutate')) out.push(group('Use something you know', h('div.row', canUse('reuse') && btn('Reuse my old password', 'user', () => doAct('reuse')), canUse('mutate') && btn('Change the year', 'swap', () => doAct('mutate')))));
    if (['unlockBio', 'unlockMaster', 'autofill', 'saveVault'].some(canUse)) out.push(group(`Password manager · ${s.unlocked ? 'unlocked' : 'locked'}`, h('div.row',
      canUse('unlockBio') && btn('Unlock with fingerprint', 'finger', () => doAct('unlockBio'), { on: s.unlocked }), canUse('unlockMaster') && btn('Type master password', 'pad', () => doAct('unlockMaster'), { on: s.unlocked }),
      canUse('autofill') && btn('Autofill', 'key', () => doAct('autofill')), canUse('saveVault') && btn(s.saved.has('vault') ? 'Saved in vault' : 'Save in vault', 'lock', () => doAct('saveVault'), { on: s.saved.has('vault') }))));
    if (['copy', 'paste', 'clear'].some(canUse)) out.push(group(`Clipboard${s.clip ? ' · holding a copy' : ''}`, h('div.row', canUse('copy') && btn('Copy', 'copy', () => doAct('copy')), canUse('paste') && btn('Paste', 'paste', () => doAct('paste')), canUse('clear') && btn('Clear', 'trash', () => doAct('clear')))));
    const places = [['saveBrowser', 'Browser passwords', 'jar'], ['saveNotes', 'Notes app', 'notes'], ['saveEmail', 'Email to myself', 'send'], ['saveShot', 'Screenshot', 'expand'], ['savePaper', 'Paper in a safe', 'pin']].filter(([id]) => canUse(id));
    if (places.length) out.push(group('Where do you keep it?', h('div.row', places.map(([id, l, ic]) => btn(l, ic, () => doAct(id), { on: s.saved.has(id) })))));
    if (canUse('stay')) out.push(h('div.setting.gl-set', h('div', h('b', 'Stay signed in for 30 days'), h('small', 'Keeps a session cookie on this device')), h('button.switch', { type: 'button', role: 'switch', 'aria-checked': String(s.stay), 'aria-label': 'Stay signed in', disabled: !!s.result, onClick: () => doAct('stay') })));
    if (canUse('twofa')) out.push(group('Second factor', h('div.row', (def.twofaOptions || ['sms', 'app', 'key']).map((k) => btn(TWOFA[k][1], TWOFA[k][0], () => doAct('twofa', k), { on: s.twofa === k })))));
    const env = [['stopShare', 'Stop screen sharing', 'stop'], ['removeExt', 'Remove the extension', 'trash'], ['passkey', 'Create a passkey instead', 'finger']].filter(([id]) => canUse(id));
    if (env.length) out.push(group('Other moves', h('div.row', env.map(([id, l, ic]) => btn(l, ic, () => doAct(id), { on: (id === 'stopShare' && s.dropped.has('screen')) || (id === 'removeExt' && s.dropped.has('dom')) || (id === 'passkey' && s.src === 'passkey') })))));
    out.push(h('button.btn.primary.wide', { type: 'button', disabled: !!s.result || !(s.pw || s.src === 'passkey'), onClick: () => doAct('submit') }, icon('lock', 16), 'Create account'));
    return h('div.card.gl-form', out);
  }

  /* ---------------- results ---------------- */
  function finish(res, leaked = false) {
    busy = true; s.result = res; if (leaked) buzz([30, 40, 30, 40, 30]); else buzz(SUCCESS.has(res.outcome) ? [14, 50, 24] : [30, 40, 30]);
    const pts = score(def, res, s.hinted), win = SUCCESS.has(res.outcome);
    if (!run.practice) { run.score += pts; if (!win) run.strikes += 1; run.results.push({ id: def.id, outcome: res.outcome }); record(def.id, res.outcome); } else record(def.id, res.outcome);
    paint();
    setTimeout(() => resultSheet(res, pts, win), leaked ? 900 : 350);
  }
  function resultSheet(res, pts, win) {
    const [title, tone] = OUT[res.outcome] || OUT.breached, last = !run.practice && (run.strikes >= MAX_STRIKES || run.i >= ROUNDS.length - 1);
    const sh = openSheet({
      eyebrow: `${def.title} · ${TIERS[def.tier - 1].name}`, title, size: 'full',
      onClose: () => {},
      body: h('div.result',
        h('p.lead.' + tone, res.what ? `They captured: ${res.what.length > 40 ? res.what.slice(0, 40) + '…' : res.what}` : win ? `+${pts} points.` : 'Not this time.'),
        h('div.card.pad', h('div.eyebrow', 'What happened'), h('p.lead', res.reason)),
        h('div.card.pad', h('div.eyebrow', 'What this teaches'), h('p.lead', def.lesson), h('p.muted.small', `Source: ${def.source}`)),
        h('div.sticky-actions', resultActions(win, last))),
    });
    return sh;
  }
  function resultActions(win, last) {
    return run.practice ? practiceActions(win)
      : [h('button.btn.primary', { onClick: () => { closeSheet(); run.i += 1; nextOrEnd(); } }, last ? 'See your run' : 'Next round', icon('arrow', 16))];
  }
  /* Stays on the page after the result sheet is dismissed, so a finished round always has a way forward. */
  function doneBar() {
    const res = s.result, win = SUCCESS.has(res.outcome), [title, tone] = OUT[res.outcome] || OUT.breached;
    const last = !run.practice && (run.strikes >= MAX_STRIKES || run.i >= ROUNDS.length - 1);
    return h('div.card.pad.gl-done',
      h('div.eyebrow', 'Round finished'), h('p.lead.' + tone, title),
      h('div.sticky-actions', resultActions(win, last),
        h('button.btn.ghost', { onClick: () => resultSheet(res, score(def, res, s.hinted), win) }, 'Show what happened')));
  }
  function practiceActions(win) {
    const idx = ROUNDS.indexOf(def), nxt = ROUNDS[idx + 1];
    const next = nxt && h('button.btn.' + (win ? 'primary' : 'ghost'), { onClick: () => { closeSheet(); beginPractice(nxt.id); window.scrollTo(0, 0); } }, `Next: ${nxt.title}`, icon('arrow', 16));
    const again = h('button.btn.' + (win && nxt ? 'ghost' : 'primary'), { onClick: () => { closeSheet(); beginPractice(def.id); } }, icon('reload', 16), 'Try again');
    return [win ? next : again, win ? again : next, h('button.btn.ghost', { onClick: () => { closeSheet(); go('hub'); } }, 'All rounds')].filter(Boolean);
  }
  function nextOrEnd() {
    if (run.strikes >= MAX_STRIKES || run.i >= ROUNDS.length) { run.over = true; record('_run', 'safe', run.score); go('end'); return; }
    load(ROUNDS[run.i]); go('round');
  }
  function endView() {
    const cleared = run.results.filter((r) => SUCCESS.has(r.outcome)).length, dead = run.strikes >= MAX_STRIKES, v = verdict(run.score);
    return h('div',
      h('div.page-title', h('div.eyebrow', dead ? 'Run over' : 'Run complete'), h('h1', dead ? 'Compromised.' : v + '.'), h('p', dead ? `Three slips ended the run at round ${run.results.length}. Every loss above taught something. Try again.` : `You held ${cleared} of ${ROUNDS.length} rounds. Rating: ${v}.`)),
      h('div.gl-stats', [['Score', run.score], ['Best', stats().best], ['Held', `${cleared}/${run.results.length}`]].map(([a, b]) => h('div.stat', h('small', a), h('b', String(b))))),
      h('div.card', run.results.map((r, i) => h('div.concept', h('span.lvl-n', String(i + 1).padStart(2, '0')), h('span.c-main', h('b', BY_ID[r.id].title), h('small', OUT[r.outcome][0].replace('.', ''))), h('span.c-tag' + (SUCCESS.has(r.outcome) ? '.ok' : ''), SUCCESS.has(r.outcome) ? icon('check', 16, 2.2) : icon('warn', 15))))),
      h('div.gl-endrow', h('button.btn.primary', { onClick: () => { tap(); beginRun(); } }, icon('bolt', 16), 'New run'), h('button.btn.ghost', { onClick: () => { run = null; go('hub'); } }, 'Practice rounds')));
  }

  paint();
  return () => { closeSheet(); };
}
