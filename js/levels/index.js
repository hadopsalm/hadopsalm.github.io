import drift from './drift.js';
import keepers from './keepers.js';
import brine from './brine.js';
import relay from './relay.js';
import vault from './vault.js';
import signal from './signal.js';
import cipherlock from './cipherlock.js';
import { makeCtx, norm } from '../core/keys.js';

export const CHAPTERS = [
  { id: 'drift', n: 'I', name: 'Drift', zone: 'Sunlit to twilight', range: '0 – 200 m', blurb: 'Lateral riddles that hide in the address, the tab, your pocket and the wire. A hunt with no map.', tools: 'Lens · Source · Wire · Jar', levels: drift },
  { id: 'keepers', n: 'II', name: 'Keepers', zone: 'Twilight', range: '200 – 1000 m', blurb: 'A ladder of web vaults. Each keeper guards the key to the next. Read, request, forge.', tools: 'Source · Wire · Jar · Bench', levels: keepers },
  { id: 'brine', n: 'III', name: 'Brine', zone: 'Midnight', range: '1000 – 4000 m', blurb: 'Cross-site scripting in a sealed sandbox. Break out of quotes, make the page call alert().', tools: 'Source · Payload · Glyph rail', levels: brine },
  { id: 'relay', n: 'IV', name: 'Relay', zone: 'Abyss to hadal', range: '4000 – 11000 m', blurb: 'Missions from a fictional relay station: forms, scripts, ciphers, faint ink, injection and forged cookies.', tools: 'Everything', levels: relay },
  { id: 'vault', n: 'V', name: 'Vault', zone: 'Sediment', range: '11000 – 11600 m', blurb: 'What the browser remembers. Scripts keep text without sending it, tokens get forged or stolen, and a page trusts a value you can edit.', tools: 'Store · Jar · Bench · Payload', levels: vault },
  { id: 'signal', n: 'VI', name: 'Signal', zone: 'Basalt', range: '11600 – 12400 m', blurb: 'How modern apps fail (OWASP Top 10:2025): other people\u2019s records, extra fields, forged server requests, talkative assistants, poisoned dependencies, leaky errors.', tools: 'Everything', levels: signal },
  { id: 'cipherlock', n: 'VII', name: 'Cipherlock', zone: 'Mantle', range: '12400 – 13000 m', blurb: 'Where passwords live and how they die: plaintext, fast hashes, salts, reuse, slow hashes, weak recovery, predictable resets, polite error messages.', tools: 'Hash · Wire · Bench', levels: cipherlock },
];
export const LEVELS = CHAPTERS.flatMap((c) => c.levels.map((l, i) => ({ ...l, n: i + 1, chapterName: c.name })));
CHAPTERS.forEach((c) => { c.levels = LEVELS.filter((l) => l.chapter === c.id); });
export const BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));
export const chapterOf = (id) => CHAPTERS.find((c) => c.id === BY_ID[id]?.chapter);

export function nextOf(id) {
  const l = BY_ID[id]; if (!l) return null;
  const ch = chapterOf(id); return ch.levels[l.n] || null;
}
export const isUnlocked = (id, solved) => { const l = BY_ID[id]; return !!l && (l.n === 1 || !!solved[chapterOf(id).levels[l.n - 2].id]); };
export const firstOpen = (solved) => LEVELS.find((l) => !solved[l.id] && isUnlocked(l.id, solved)) || null;

// The first four chapters (30 levels) still end at Trench, as before. The deeper chapters add Sediment, Basalt and Mantle above it.
const LEGACY = 30, T = LEGACY / LEVELS.length;
export const RANKS = [{ name: 'Shallows', f: 0 }, { name: 'Twilight', f: 0.1 * T }, { name: 'Midnight', f: 0.3 * T }, { name: 'Abyss', f: 0.53 * T }, { name: 'Hadal', f: 0.8 * T }, { name: 'Trench', f: T }, { name: 'Sediment', f: T + (1 - T) * 0.34 }, { name: 'Basalt', f: T + (1 - T) * 0.68 }, { name: 'Mantle', f: 1 }];
export function rankOf(solved) {
  const n = LEVELS.filter((l) => solved[l.id]).length, f = n / LEVELS.length;
  let i = 0; RANKS.forEach((r, k) => { if (f >= r.f) i = k; });
  const nxt = RANKS[i + 1], cur = RANKS[i];
  return { name: cur.name, index: i, next: nxt?.name || null, frac: nxt ? (f - cur.f) / (nxt.f - cur.f) : 1, solved: n, total: LEVELS.length,
    deepest: Math.max(0, ...LEVELS.filter((l) => solved[l.id]).map((l) => l.depth)) };
}

export const ctxFor = (seed, id) => makeCtx(seed, id);
export const answerOf = (level, ctx) => (level.answer ? level.answer(ctx) : ctx.key);
export const checkKey = (level, ctx, input) => norm(input) === norm(answerOf(level, ctx));
