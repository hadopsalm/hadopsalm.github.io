// Password generator, strength estimate and crack-time maths for the Glasshouse mini-game. Pure, so Node can test it.
export const WORDS = 'acorn adobe agate album alder alley amber anchor angle ankle apple apron arbor arch arrow ashen aspen atlas attic aurora awning bacon badge bagel baker balsa banjo barge barn basil basin basket bayou beach beacon beetle bench berry birch bison blanket blazer blossom boat bobcat bolt bonnet boot bottle bough bowl branch brass bread breeze brick bridge bronze brook broom bucket buckle button cabin cable cactus camel candle canoe canvas canyon carbon cargo carpet carrot castle cedar cellar chair chalk charm cherry chest chimney cider cinder circle citrus clam clay cliff clock cloud clover cobalt cobweb cocoa comet compass copper coral cotton cove crab cradle crane crater creek crest crow crown crystal cuckoo curtain daisy dancer dawn delta desert dew diamond dingo dock dolphin donkey dove dragon drift drum dune eagle earth ebony echo eclipse elbow elm ember emerald engine fable falcon fawn feather fennel fern ferry fiddle field finch fjord flame flint flute foam fog forest fossil fox frost garden garlic garnet gate geyser ginger glacier glade glider glove goat gold goose gorge granite grape gravel grove gull gutter hammer harbor harp harvest hawk hazel heron hickory hill hollow honey hoof horizon hornet hose hound icicle igloo inlet iris iron island ivory jacket jade jaguar jasper jelly jet jewel juniper kayak kelp kernel kettle kite kiwi knoll koala ladder lagoon lamp lantern larch lark laurel lava lemon lens lichen lilac linen lizard lobster locket lotus lunar lynx magnet mango maple marble marsh meadow melon mesa meteor mill mint mirror mist mitten moat molasses monsoon moose moss moth mountain mulberry mural mushroom mussel myrtle nectar nettle nickel noodle nutmeg oak oasis ocean olive onyx opal orbit orchid osprey otter oven owl oyster paddle palm panda pantry paper parrot pasture pearl pebble pelican pepper petal piano pigeon pillow pine planet plaza plum pocket pollen pond poplar poppy porch prairie prism pumpkin puzzle quail quartz quill rabbit raft rain raven reed reef ribbon ridge river robin rocket root rose rover saddle saffron sage sail salmon salt sand sapphire satin scarf sea shadow shale shell shingle shore silk silver skiff slate sleet slope smoke snail snow sorrel spark sparrow spice spider spiral spoon spruce squid stable star stone storm straw stream summit sun swan tablet talon tangle tapestry teapot thistle thorn thunder tiger timber tin tomato torch tower trail trout tulip tundra tunnel turnip turtle twig umber valley vapor velvet vessel vine violet voyage walnut wander warbler wasp wave weasel wharf wheat whisper willow wind window winter wolf wombat wool wren yarrow yacht yew zebra zephyr zinc pencil sketch nutshell'.split(' ');
const rnd = (n) => { const a = new Uint32Array(1), lim = 4294967296 - (4294967296 % n); do { crypto.getRandomValues(a); } while (a[0] >= lim); return a[0] % n; };
export const POOL = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()-_=+[]{};:,.?';
export const BITS_PER_WORD = Math.log2(WORDS.length);
export const BITS_PER_CHAR = Math.log2(POOL.length);

/** Cryptographically random password. Entropy is exact because every choice is uniform: no composition rules, as NIST SP 800-63B-4 advises. */
export function generate({ mode = 'random', len = 16, words = 6 } = {}) {
  if (mode === 'words') { const w = Array.from({ length: words }, () => WORDS[rnd(WORDS.length)]); return { pw: w.join('-'), bits: words * BITS_PER_WORD }; }
  return { pw: Array.from({ length: len }, () => POOL[rnd(POOL.length)]).join(''), bits: len * BITS_PER_CHAR };
}

const LEET = { '@': 'a', 4: 'a', 3: 'e', 1: 'i', '!': 'i', 0: 'o', 5: 's', $: 's', 7: 't' };
const COMMONISH = new Set(('password passw0rd qwerty letmein welcome admin login dragon monkey sunshine princess football baseball master shadow summer winter spring autumn harbor lantern anchor tide ocean secret hunter iloveyou freedom batman superman trustno1 changeme').split(' '));
const WALKS = ['qwerty', 'asdf', 'zxcv', '1234', 'abcd', '0000', '1111', 'qazwsx', '1qaz'];
/** Honest guess at a human-chosen password's strength in bits. Humans are bad at randomness, so this is deliberately harsh. */
export function estimateTyped(pw) {
  if (!pw) return 0;
  const lc = pw.toLowerCase(), plain = [...lc].map((c) => LEET[c] ?? c).join('').replace(/[^a-z]/g, '');
  const stem = plain.replace(/\d+$/, '');
  if ([...COMMONISH].some((c) => plain === c || plain.startsWith(c) || stem === c)) return 8 + Math.min(6, (pw.length - Math.min(pw.length, 8)) * 1.2);
  if (/^(.)\1+$/.test(pw) || WALKS.some((w) => lc.includes(w))) return 12;
  if (/(19|20)\d\d/.test(pw) && pw.length < 14) return 18;
  const found = []; let rest = lc.replace(/[^a-z]/g, '|');
  for (const w of WORDS) if (w.length >= 3 && rest.includes(w)) { found.push(w); rest = rest.replace(w, '|'); }
  const pool = (/[a-z]/.test(pw) ? 26 : 0) + (/[A-Z]/.test(pw) ? 26 : 0) + (/\d/.test(pw) ? 10 : 0) + (/[^A-Za-z0-9]/.test(pw) ? 24 : 0);
  const raw = pw.length * Math.log2(Math.max(pool, 2));
  if (found.length >= 2) return Math.min(found.length * 8.5 + Math.max(0, rest.replace(/\|/g, '').length) * 2, raw);
  return Math.min(raw * 0.5, pw.length >= 20 ? 64 : 38);
}
export const labelOf = (bits) => (bits < 36 ? 'Weak' : bits < 60 ? 'Fair' : bits < 80 ? 'Good' : 'Strong');
/** How long an attacker with a fast-hash cracking rig (about 10 billion guesses a second, one GPU rig) needs on average. */
export function crackTime(bits, rate = 1e10) {
  if (!isFinite(bits)) return 'never';
  const s = Math.pow(2, Math.max(0, bits - 1)) / rate;
  if (s < 1) return 'instantly'; if (s < 60) return `${Math.round(s)} seconds`; if (s < 3600) return `${Math.round(s / 60)} minutes`; if (s < 86400) return `${Math.round(s / 3600)} hours`;
  if (s < 86400 * 365) return `${Math.round(s / 86400)} days`; const y = s / (86400 * 365);
  if (y < 1e3) return `${Math.round(y)} years`; if (y < 1e6) return `${Math.round(y / 1e3)} thousand years`; if (y < 1e9) return `${Math.round(y / 1e6)} million years`; return 'longer than the age of the universe';
}
