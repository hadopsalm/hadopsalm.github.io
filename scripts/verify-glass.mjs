// Plays every Glasshouse round in Node: the intended solution must be safe, every obvious trap must lose, and no round is trivially winnable.
import { ROUNDS, BY_ID } from '../js/glass/rounds.js';
import { start, act, pick } from '../js/glass/engine.js';

let fail = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { console.error('  ✗', m); fail++; } };
const run = (id, steps) => { const s = start(BY_ID[id]); for (const [a, arg] of steps) act(s, a, arg); return s; };
const solved = (s) => (act(s, 'submit'), s.result);
const g = (o) => ['setgen', o];

// Round 1: preview on leaks at once; preview off then submit is safe; Show leaks.
ok(run('open-window', [['gen']]).result?.ch === 'screen', 'open-window: preview leaks');
ok(solved(run('open-window', [g({ preview: false }), ['gen']])).outcome === 'safe', 'open-window: hidden generate is safe');
ok(run('open-window', [g({ preview: false }), ['gen'], ['show']]).result?.ch === 'screen', 'open-window: Show leaks');
ok(solved(run('weak-link', [['gen']])).outcome === 'cracked', 'weak-link: default 8 chars is cracked');
ok(solved(run('weak-link', [g({ len: 12 }), ['gen']])).outcome === 'safe', 'weak-link: 12 chars passes');
ok(solved(run('weak-link', [['type', 'Summer2026!']])).outcome === 'cracked', 'weak-link: typed pattern is cracked');
// Clipboard: copying always leaks; vault autofill is safe; external generator needs paste.
ok(run('clipboard-gull', [['gen'], ['copy']]).result?.ch === 'clip', 'clipboard: copy leaks');
ok(solved(run('clipboard-gull', [['unlockBio'], ['autofill']])).outcome === 'safe', 'clipboard: autofill safe');
ok(!run('clipboard-gull', [['gen']]).pw, 'clipboard: external generator does not fill the field');
// Keylogger.
ok(run('keystroke-eel', [['unlockMaster']]).result?.ch === 'keys', 'keys: master password leaks');
ok(run('keystroke-eel', [['type', 'whatever-long-text']]).result?.ch === 'keys', 'keys: typing leaks');
ok(solved(run('keystroke-eel', [g({ preview: false }), ['gen']])).outcome === 'safe', 'keys: generate hidden safe');
ok(solved(run('keystroke-eel', [['unlockBio'], ['autofill']])).outcome === 'safe', 'keys: bio autofill safe');
ok(run('both-eyes', [['gen']]).result?.ch === 'screen', 'both-eyes: preview leaks');
ok(solved(run('both-eyes', [['unlockBio'], ['autofill']])).outcome === 'safe', 'both-eyes: bio autofill safe');
// Browser + cookies.
ok(run('sticky-browser', [['gen'], ['saveBrowser']]).result?.ch === 'store', 'sticky: browser save leaks');
ok(solved(run('sticky-browser', [['gen'], ['unlockBio'], ['saveVault'], ['twofa', 'app']])).ch === 'cookie', 'sticky: stay signed in is stolen');
ok(solved(run('sticky-browser', [['gen'], ['unlockBio'], ['saveVault'], ['stay'], ['twofa', 'app']])).outcome === 'safe', 'sticky: full answer safe');
ok(solved(run('sticky-browser', [['gen'], ['unlockBio'], ['saveVault'], ['stay'], ['twofa', 'sms']])).outcome === 'incomplete', 'sticky: sms is not enough');
ok(solved(run('sticky-browser', [['gen'], ['stay'], ['twofa', 'app']])).outcome === 'incomplete', 'sticky: unsaved is incomplete');
for (const t of ['saveNotes', 'saveEmail', 'saveShot']) ok(run('where-to-keep', [['gen'], [t]]).result?.ch === 'store', `where: ${t} leaks`);
ok(solved(run('where-to-keep', [g({ preview: false }), ['gen'], ['unlockBio'], ['saveVault']])).outcome === 'safe', 'where: vault safe');
ok(solved(run('where-to-keep', [g({ preview: false }), ['gen'], ['savePaper']])).outcome === 'safe', 'where: paper safe');
// Breach replay.
ok(solved(run('reused-key', [['reuse']])).ch === 'breach', 'reuse: leaks');
ok(solved(run('reused-key', [['mutate']])).ch === 'breach', 'reuse: variation leaks');
ok(solved(run('reused-key', [['type', 'Harbor!2026x']])).ch === 'breach', 'reuse: typed relative leaks');
ok(solved(run('reused-key', [g({ len: 16 }), ['gen']])).outcome === 'safe', 'reuse: unique generated safe');
// Offline.
ok(solved(run('stolen-vault', [['gen']])).outcome === 'cracked', 'offline: default 12 chars is not enough');
ok(solved(run('stolen-vault', [g({ len: 14 }), ['gen']])).outcome === 'safe', 'offline: 14 chars passes');
ok(solved(run('stolen-vault', [g({ mode: 'words', words: 10 }), ['gen']])).outcome === 'safe', 'offline: 10 words passes');
ok(solved(run('stolen-vault', [['type', 'Tr0ub4dor&3-horse-battery']])).outcome === 'cracked', 'offline: clever typed text is cracked');
// 2FA, extension.
ok(solved(run('sms-fallback', [['gen'], ['twofa', 'sms']])).ch === 'sim', 'sms: sim swap wins');
ok(solved(run('sms-fallback', [['gen'], ['twofa', 'key']])).outcome === 'safe', 'sms: key safe');
ok(solved(run('rogue-extension', [['gen']])).ch === 'dom', 'ext: leaks');
ok(solved(run('rogue-extension', [['gen'], ['twofa', 'app']])).outcome === 'contained', 'ext: 2fa contains');
ok(solved(run('rogue-extension', [['gen'], ['removeExt']])).outcome === 'safe', 'ext: removal safe');
ok(solved(run('rogue-extension', [['unlockBio'], ['passkey']])).outcome === 'safe', 'ext: passkey safe');
// Decide rounds: exactly one right answer, in every round.
for (const r of ROUNDS.filter((x) => x.kind === 'decide')) ok(r.options.filter((o) => o.ok).length === 1 && r.options.every((_, i) => pick(r, i).reason), `${r.id}: one right answer, every option explained`);
// Boss: two winning paths, many losing ones.
const A = [['unlockBio'], ['removeExt'], ['autofill'], ['stay'], ['twofa', 'app'], ['saveVault']];
ok(solved(run('final-watch', A)).outcome === 'safe', 'final: vault path safe');
ok(solved(run('final-watch', [['unlockBio'], ['passkey'], ['stay']])).outcome === 'safe', 'final: passkey path safe');
ok(solved(run('final-watch', [['unlockBio'], ['autofill'], ['stay'], ['twofa', 'app'], ['saveVault']])).outcome === 'contained', 'final: forgetting the extension is only contained');
ok(solved(run('final-watch', [['unlockBio'], ['passkey']])).ch === 'cookie', 'final: passkey with stay on loses to the session thief');
ok(run('final-watch', [['gen']]).result?.ch === 'screen', 'final: preview leaks');
ok(run('final-watch', [['unlockMaster']]).result?.ch === 'keys', 'final: master leaks');
// Every round: ids unique, 3 or more tiers, a lesson and a tip.
ok(new Set(ROUNDS.map((r) => r.id)).size === ROUNDS.length, 'round ids unique');
ok(ROUNDS.every((r) => r.lesson && r.tip && r.brief && r.title), 'every round has title, brief, tip and lesson');
ok(ROUNDS.every((r, i) => i === 0 || r.tier >= ROUNDS[i - 1].tier), 'rounds get harder (tiers never go down)');
console.log(fail ? `${fail} problem(s)` : `ok: ${n} Glasshouse checks across ${ROUNDS.length} rounds`);
process.exit(fail ? 1 : 0);
