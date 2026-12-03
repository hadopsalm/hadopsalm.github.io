// Glasshouse rules engine. Pure (no DOM), so scripts/verify-glass.mjs can play every round in Node.
// A round is a state machine: the player acts, the observer reacts, and a leak ends the round at once.
import { generate, estimateTyped, BITS_PER_CHAR } from '../core/pwgen.js';
import { CHANNELS } from './rounds.js';

export const STRONG_2FA = new Set(['app', 'key']);
const mask = (s) => '•'.repeat(Math.min(24, String(s).length));
const stem = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '');

export function start(def) {
  return {
    def, pw: null, src: null, bits: 0, showPw: false, genOut: null, genBits: 0, previewVisible: false, clip: null, clipBits: 0,
    unlocked: false, saved: new Set(), stay: def.controls.includes('stay'), twofa: null, dropped: new Set(), gen: { ...def.gen },
    log: [{ tone: 'info', text: 'Waiting for your first move.' }], leak: null, result: null, hinted: false,
  };
}
const watching = (s, ch) => s.def.sees?.includes(ch) && !s.dropped.has(ch);
const say = (s, tone, text) => s.log.push({ tone, text });
function leak(s, ch, what) {
  if (!watching(s, ch)) return false;
  s.leak = { ch, what }; say(s, 'leak', `${CHANNELS[ch].label} captured: ${what}`);
  s.result = { outcome: 'breached', ch, reason: CHANNELS[ch].why, what };
  return true;
}
export const canUse = (s, id) => s.def.controls.includes(id);

/** One player action. Returns the same state object; check state.result to see whether the round just ended. */
export function act(s, action, arg) {
  if (s.result) return s;
  const d = s.def;
  if (!canUse(s, action) && !['submit', 'setgen', 'pick'].includes(action)) return s;
  switch (action) {
    case 'setgen': Object.assign(s.gen, arg); break;
    case 'gen': {
      const g = generate(s.gen); s.genOut = g.pw; s.genBits = g.bits; s.previewVisible = !!s.gen.preview;
      if (!s.gen.external) { s.pw = g.pw; s.src = 'gen'; s.bits = g.bits; s.showPw = false; }
      say(s, 'info', s.gen.preview ? 'Screen shows the generated password in plain text.' : `Screen shows ${mask(g.pw)}.`);
      if (s.gen.preview) leak(s, 'screen', g.pw);
      break;
    }
    case 'show': {
      s.showPw = !s.showPw;
      if (s.showPw && s.pw) { say(s, 'info', 'Screen shows the password in plain text.'); leak(s, 'screen', s.pw); } else say(s, 'info', `Screen shows ${mask(s.pw || '')}.`);
      break;
    }
    case 'type': {
      const t = String(arg || ''); if (!t) break;
      s.pw = t; s.showPw = false;
      if (t === s.genOut) { s.src = 'gen'; s.bits = s.genBits; } else if (d.old && stem(t).includes(stem(d.old).slice(0, 5))) { s.src = 'mutate'; s.bits = 6; } else { s.src = 'typed'; s.bits = estimateTyped(t); }
      say(s, 'info', `Screen shows ${mask(t)}.`); leak(s, 'keys', t);
      break;
    }
    case 'copy': {
      const t = s.pw ?? s.genOut; if (!t) break;
      s.clip = t; s.clipBits = s.pw && s.pw === t ? s.bits : s.genBits; say(s, 'info', 'Copied to the clipboard.'); leak(s, 'clip', t);
      break;
    }
    case 'clear': s.clip = null; say(s, 'info', 'Clipboard cleared.'); break;
    case 'paste': {
      if (!s.clip) { say(s, 'info', 'Nothing to paste.'); break; }
      s.pw = s.clip; s.src = s.src === 'vault' ? 'vault' : 'gen'; s.bits = s.clipBits; say(s, 'info', `Screen shows ${mask(s.pw)}.`);
      break;
    }
    case 'unlockBio': s.unlocked = true; say(s, 'ok', 'Vault unlocked with fingerprint. No keys pressed.'); break;
    case 'unlockMaster': s.unlocked = true; say(s, 'info', 'Vault unlocked with the master password.'); leak(s, 'keys', 'your vault master password'); break;
    case 'autofill': {
      if (!s.unlocked) { say(s, 'info', 'The vault is locked.'); break; }
      const g = generate({ mode: 'random', len: 20 }); s.pw = g.pw; s.src = 'vault'; s.bits = g.bits; s.showPw = false; say(s, 'ok', `Vault filled the field. Screen shows ${mask(g.pw)}. No keys, no clipboard.`);
      break;
    }
    case 'saveVault': if (!s.unlocked) { say(s, 'info', 'The vault is locked.'); break; } if (!s.pw) { say(s, 'info', 'Nothing to save yet.'); break; } s.saved.add('vault'); say(s, 'ok', 'Saved in the encrypted vault.'); break;
    case 'savePaper': if (!s.pw && !s.genOut) { say(s, 'info', 'Nothing to save yet.'); break; } s.saved.add('paper'); say(s, 'ok', 'Written on paper, locked in a drawer. Nothing digital to steal.'); break;
    case 'saveBrowser': case 'saveNotes': case 'saveEmail': case 'saveShot': {
      const t = s.pw ?? s.genOut; if (!t) { say(s, 'info', 'Nothing to save yet.'); break; }
      const where = { saveBrowser: 'the browser’s saved passwords', saveNotes: 'a notes app', saveEmail: 'an email to yourself', saveShot: 'a screenshot (synced to cloud photos)' }[action];
      s.saved.add(action); say(s, 'info', `Saved in ${where}.`); leak(s, 'store', t);
      break;
    }
    case 'stay': s.stay = !s.stay; say(s, 'info', s.stay ? 'Stay signed in: a 30 day session cookie will be issued.' : 'Stay signed in is off: the session ends with the tab.'); break;
    case 'twofa': s.twofa = arg; say(s, 'info', `Second factor: ${{ sms: 'text message', app: 'authenticator app', key: 'security key' }[arg]}.`); break;
    case 'passkey': { if (!s.unlocked && canUse(s, 'unlockBio')) { say(s, 'info', 'Unlock first: a passkey needs your fingerprint.'); break; } s.pw = null; s.src = 'passkey'; s.bits = Infinity; s.twofa = 'key'; say(s, 'ok', 'Passkey created. There is no password to see, type, copy or crack.'); break; }
    case 'stopShare': s.dropped.add('screen'); say(s, 'ok', 'Screen sharing stopped. The viewer lost the feed.'); break;
    case 'removeExt': s.dropped.add('dom'); say(s, 'ok', 'Extension removed. Nothing is reading the page now.'); break;
    case 'reuse': s.pw = d.old; s.src = 'reuse'; s.bits = 0; say(s, 'info', `Screen shows ${mask(d.old)}.`); break;
    case 'mutate': s.pw = d.old.replace(/\d{4}/, '2025'); s.src = 'mutate'; s.bits = 6; say(s, 'info', `Screen shows ${mask(s.pw)}.`); break;
    case 'submit': return submit(s);
  }
  return s;
}

function end(s, outcome, reason, ch) { s.result = { outcome, reason, ch }; return s; }
/** Evaluate a finished form. Live leaks already ended the round; this checks everything that happens on submit. */
export function submit(s) {
  if (s.result) return s;
  const d = s.def, n = d.need || {};
  if (!s.pw && s.src !== 'passkey') return s;
  const strong2 = s.src === 'passkey' || STRONG_2FA.has(s.twofa);
  say(s, 'info', 'Account created. Attackers act on what they hold.');
  if (watching(s, 'cookie') && s.stay) return end(s, 'breached', CHANNELS.cookie.why, 'cookie');
  if (watching(s, 'breach') && (s.src === 'reuse' || s.src === 'mutate')) return end(s, 'breached', CHANNELS.breach.why, 'breach');
  if (watching(s, 'sim') && s.twofa === 'sms') return end(s, 'breached', CHANNELS.sim.why, 'sim');
  if (watching(s, 'dom') && s.src !== 'passkey') {
    if (strong2) { say(s, 'leak', `${CHANNELS.dom.label} read the password, but cannot get past your second factor.`); return end(s, 'contained', 'They read the password, and your second factor stopped them. A close call: removing the extension would have been cleaner. ' + CHANNELS.dom.why, 'dom'); }
    return end(s, 'breached', CHANNELS.dom.why, 'dom');
  }
  if (n.bits && s.src !== 'passkey' && s.bits < n.bits) return end(s, 'cracked', `That is about ${Math.round(s.bits)} bits and this account needs ${n.bits}. A cracking rig finds it quickly. Strength comes from length and randomness, not from clever substitutions.`, 'offline');
  if (n.twofa && !strong2) return end(s, 'incomplete', s.twofa === 'sms' ? 'A text message is the weakest second factor. Use an authenticator app or a security key.' : 'This account needs a strong second factor. Add an authenticator app or a security key.', null);
  if (n.saved && s.src !== 'passkey' && !(s.saved.has('vault') || s.saved.has('paper') || s.src === 'vault')) return end(s, 'incomplete', 'You never stored it anywhere safe. Tomorrow you could not sign in, and you would reset the account.', null);
  return end(s, 'safe', 'Nothing the attacker could see, capture or crack was useful.', null);
}

/** Decide-style rounds: a single choice. */
export function pick(def, index) { const o = def.options[index]; return { outcome: o.ok ? 'safe' : 'breached', reason: o.why }; }

export const POINTS = { safe: 100, contained: 50 };
export const score = (def, res, hinted) => Math.round(((POINTS[res.outcome] || 0) * def.tier) / (hinted ? 2 : 1));
export const SUCCESS = new Set(['safe', 'contained']);
export const entropyFor = (bits) => ({ bits, perChar: BITS_PER_CHAR });
