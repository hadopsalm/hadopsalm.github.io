// Chapter VII · Cipherlock. How passwords are stored, how they are broken, and the doors around them:
// plaintext, fast hashes, salts, reuse, slow hashes, weak recovery, predictable reset tokens and talkative error messages.
import { doc, esc } from '../net/page.js';
import { md5, sha256 } from '../core/hashes.js';
import { hash32, mulberry32 } from '../core/rng.js';
import { keyFor } from '../core/keys.js';

const host = 'cipher.hadopsalm.invalid';
const page = (title, body) => doc({ title, theme: 'relay', body });
const L = (o) => ({ chapter: 'cipherlock', host, start: '/', goal: 'Find the three word key.', uses: ['hash'], ...o });
const txt = (body) => ({ type: 'text/plain; charset=utf-8', body });
/** A weak password this install's attacker would find on any common list. Differs per install and per level. */
const WEAK = ['harbor12', 'lantern1', 'tidepool', 'anchor99', 'seagull7', 'kelp2024', 'biscuit1', 'sunshine1'];
const weakFor = (ctx, salt = '') => WEAK[hash32(`${ctx.seed}|${ctx.id}|${salt}`) % WEAK.length];
const saltFor = (ctx) => hash32(`${ctx.seed}|${ctx.id}|salt`).toString(36).slice(0, 6).padEnd(6, 'x');
const login = (action = '/login') => `<form method="post" action="${action}"><input name="user" placeholder="user" autocapitalize="off"><input name="password" type="text" placeholder="password" autocapitalize="off"><button>Sign in</button></form>`;
const welcome = (ctx) => page('Welcome', `<h1>Welcome, admin</h1><p>The key is <b>${ctx.key}</b></p>`);
const denied = () => page('Denied', `<h1>Sign in</h1><p class="bad">Wrong user or password.</p>`);

export default [
  L({
    id: 'cipherlock-1', title: 'Plain Ledger', depth: 12460, uses: [], goal: 'Find the admin password. That is the key.',
    site: (req, ctx) => {
      if (req.path === '/') return page('Portal', `<p class="eyebrow">Mantle · 12 460 m</p><h1>Crew portal</h1><p>Sign-in is temporarily offline for maintenance.</p>\n<!-- TODO: delete /backup/users.csv before launch -->`);
      if (req.path === '/backup/users.csv') return txt(`user,password\ndeckhand,barnacle\nclerk,biscuit1\nadmin,${ctx.key}\n`);
      return null;
    },
    hints: ['Developers leave notes in the page source.', 'A comment mentions a file that should have been deleted.', 'Open /backup/users.csv. Whose password is the key?'],
    debrief: { title: 'Plaintext passwords', text: 'The worst way to store a password is to store the password. One leaked backup, one SQL injection or one curious employee, and every account is open, along with every other site where those people reused the same password. Backups and exports are leaked more often than databases.', fix: 'Never store or log passwords. Store only a slow, salted hash made with Argon2id, scrypt or bcrypt, and keep backups protected and out of the web root.' },
    proof: async (net) => (await net.get('/backup/users.csv')).final.res.body.match(/admin,([a-z-]+)/)[1],
  }),
  L({
    id: 'cipherlock-2', title: 'Fast Hash', depth: 12540, goal: 'Crack the admin hash, sign in, read the key.',
    site: (req, ctx) => {
      if (req.path === '/') return page('Portal', `<p class="eyebrow">Mantle · 12 540 m</p><h1>Crew portal</h1>${login()}\n<!-- backup: /backup/users.sql -->`);
      if (req.path === '/backup/users.sql') return txt(`INSERT INTO users (name, md5) VALUES\n ('deckhand', '${md5('barnacle')}'),\n ('admin',    '${md5(weakFor(ctx))}');\n`);
      if (req.path === '/login' && req.method === 'POST') return req.form.user === 'admin' && req.form.password === weakFor(ctx) ? welcome(ctx) : denied();
      return null;
    },
    hints: ['The backup is a list of hashes, not passwords. They are 32 hex characters.', 'Open the Hash tool, choose Look up, and paste the admin hash.', 'A plain MD5 of a common password falls instantly. Sign in as admin with what it finds.'],
    debrief: { title: 'Fast hashes fall', text: 'MD5, SHA-1 and plain SHA-256 are built to be fast, which is the opposite of what a password hash needs. A modern GPU tries billions per second, and tables of known hashes make common passwords instant. Hashing is not the same as password hashing.', fix: 'Use a deliberately slow, memory-hard algorithm: Argon2id (OWASP minimum: 19 MiB memory, 2 iterations, 1 lane), or scrypt or bcrypt with a high work factor.' },
    proof: async (net, ctx) => { const { crack } = await import('../core/hashes.js'); const h = (await net.get('/backup/users.sql')).final.res.body.match(/'admin',\s+'([0-9a-f]+)'/)[1]; await net.post('/login', { user: 'admin', password: crack(h).pw }); return (await net.post('/login', { user: 'admin', password: crack(h).pw })).final.res.body.match(/<b>([^<]+)</)[1]; },
  }),
  L({
    id: 'cipherlock-3', title: 'Salt in the Wound', depth: 12610, goal: 'Crack the salted hash, sign in, read the key.',
    site: (req, ctx) => {
      if (req.path === '/') return page('Portal', `<p class="eyebrow">Mantle · 12 610 m</p><h1>Crew portal</h1>${login()}\n<!-- backup: /backup/users.txt -->`);
      if (req.path === '/backup/users.txt') return txt(`admin\n  salt: ${saltFor(ctx)}\n  hash: ${sha256(saltFor(ctx) + weakFor(ctx))}\n  scheme: sha256(salt + password)\n`);
      if (req.path === '/login' && req.method === 'POST') return req.form.user === 'admin' && req.form.password === weakFor(ctx) ? welcome(ctx) : denied();
      return null;
    },
    hints: ['This time each hash comes with a random salt, stored beside it.', 'The Hash tool has a Salt box. Enter the salt, paste the hash, look it up.', 'The salt stops one lookup table cracking everyone. It does not stop a weak password being guessed.'],
    debrief: { title: 'Salting', text: 'A salt is a random value mixed into each password before hashing. It defeats precomputed tables and makes identical passwords hash differently. It does not make a weak password strong: the attacker still guesses candidates, now one account at a time, and a fast hash lets them guess very quickly.', fix: 'Salt (modern password hashes do it for you), use a slow hash, and block known-weak passwords at signup against a breached-password list, as NIST SP 800-63B-4 requires.' },
    proof: async (net, ctx) => { const { crack } = await import('../core/hashes.js'); const b = (await net.get('/backup/users.txt')).final.res.body; const r = crack(b.match(/hash: ([0-9a-f]+)/)[1], b.match(/salt: (\w+)/)[1]); return (await net.post('/login', { user: 'admin', password: r.pw })).final.res.body.match(/<b>([^<]+)</)[1]; },
  }),
  L({
    id: 'cipherlock-4', title: 'Same Key Twice', depth: 12690, goal: 'Break the forum, then get into the bank.',
    site: (req, ctx) => {
      if (req.path === '/') return page('Harbor', `<p class="eyebrow">Mantle · 12 690 m</p><h1>Harbor Group</h1><p>Two services: <a href="/forum">Harbor Forum</a> (breached last spring) and <a href="/bank">Harbor Bank</a> (argon2id, 2FA coming soon).</p>`);
      if (req.path === '/forum') return page('Forum', `<h1>Harbor Forum</h1><p class="warn">Security notice: user table leaked. See <a href="/forum/dump.txt">/forum/dump.txt</a>.</p>`);
      if (req.path === '/forum/dump.txt') return txt(`forum users (md5)\norsolya  ${md5(weakFor(ctx))}\nmarek    ${md5('barnacle')}\n`);
      if (req.path === '/bank') return page('Bank', `<h1>Harbor Bank</h1><p class="dim small">Passwords are stored with argon2id. Customer id is your forum name.</p>${login('/bank/login')}`);
      if (req.path === '/bank/login' && req.method === 'POST') return req.form.user === 'orsolya' && req.form.password === weakFor(ctx) ? page('Bank', `<h1>Welcome, orsolya</h1><p>Vault phrase: <b>${ctx.key}</b></p>`) : denied();
      return null;
    },
    hints: ['Two services, one person. The forum leaked its table.', 'Crack orsolya’s forum hash in the Hash tool.', 'Now ask whether she used the same password at the bank. She did.'],
    debrief: { title: 'Credential stuffing', text: 'People reuse passwords, so a breach at a small forum becomes a break-in at the bank. Attackers load billions of leaked pairs into automated tools and try them everywhere. The bank\'s strong hashing was irrelevant: the attacker simply knew the right password.', fix: 'Use a unique password for every site (a password manager makes that effortless), turn on a second factor or a passkey, and let sites check passwords against breach lists.' },
    proof: async (net, ctx) => { const { crack } = await import('../core/hashes.js'); const h = (await net.get('/forum/dump.txt')).final.res.body.match(/orsolya\s+([0-9a-f]+)/)[1]; return (await net.post('/bank/login', { user: 'orsolya', password: crack(h).pw })).final.res.body.match(/<b>([^<]+)</)[1]; },
  }),
  L({
    id: 'cipherlock-5', title: 'Slow Door', depth: 12770, goal: 'The hash cannot be cracked. Get in another way.',
    site: (req, ctx) => {
      const pet = ['Biscuit', 'Pepper', 'Barnacle', 'Mochi', 'Ziggy'][hash32(`${ctx.seed}|${ctx.id}|pet`) % 5];
      if (req.path === '/') return page('Keepers', `<p class="eyebrow">Mantle · 12 770 m</p><h1>Lighthouse keepers</h1><p>Meet the keepers: <a href="/u/admin">admin</a>. Locked out? <a href="/forgot">Reset your password</a>.</p>\n<!-- backup: /backup/users.txt -->`);
      if (req.path === '/backup/users.txt') return txt(`admin:$argon2id$v=19$m=19456,t=2,p=1$${Buffer_b64(hash32(ctx.seed) + 'salt')}$${Buffer_b64(sha256(ctx.seed + 'x'))}\n`);
      if (req.path === '/u/admin') return page('admin', `<h1>admin</h1><p>Head keeper since 1998. Fond of tea and long walks.</p><p>Wherever I go, my dog <b>${pet}</b> follows me.</p>`);
      if (req.path === '/forgot' && req.method === 'POST') return String(req.form.answer || '').trim().toLowerCase() === pet.toLowerCase() ? page('Reset', `<h1>Reset granted</h1><p>Your temporary phrase is <b>${ctx.key}</b></p>`) : page('Reset', `<h1>Reset</h1><p class="bad">That is not the answer on file.</p>`);
      if (req.path === '/forgot') return page('Reset', `<h1>Reset password</h1><p>Security question for <b>admin</b>: <i>What was the name of your first pet?</i></p><form method="post" action="/forgot"><input name="answer" placeholder="answer" autocapitalize="off"><button>Reset</button></form>`);
      return null;
    },
    hints: ['Paste the hash into the Hash tool. It will not be reversed, and that is the point.', 'Strong hashing protects the password, not the recovery flow. Read the reset page.', 'The security question has a public answer. Check the admin’s profile page.'],
    debrief: { title: 'Weak recovery beats strong hashing', text: 'Argon2id made the stored password uncrackable, so the attacker walked around it. Security questions are guessable from social media, public profiles and data leaks. NIST SP 800-63B no longer allows them as an authenticator, and recovery is now one of the most attacked parts of any account.', fix: 'Retire security questions. Recover accounts with a one-time link or code to a verified channel plus a second factor, and rate-limit and alert on every reset.' },
    proof: async (net, ctx) => { const pet = (await net.get('/u/admin')).final.res.body.match(/<b>([^<]+)</)[1]; return (await net.post('/forgot', { answer: pet })).final.res.body.match(/<b>([^<]+)</)[1]; },
  }),
  L({
    id: 'cipherlock-6', title: 'Predictable Token', depth: 12850, goal: 'Reset the admin’s password link and read the key.',
    init: () => ({ sent: null }),
    site: (req, ctx, st) => {
      if (req.path === '/') return page('Reset', `<p class="eyebrow">Mantle · 12 850 m</p><h1>Forgot password</h1><form method="post" action="/forgot"><input name="user" value="deckhand" autocapitalize="off"><button>Email me a link</button></form><p class="dim small">Your own mailbox is at <a href="/mailbox">/mailbox</a>.</p>`);
      if (req.path === '/forgot' && req.method === 'POST') { if (req.form.user === 'deckhand') st.sent = `/reset?t=${md5('deckhand')}`; return page('Reset', `<h1>Check your email</h1><p>If that account exists, a reset link is on its way.</p>`); }
      if (req.path === '/mailbox') return page('Mailbox', `<h1>Mailbox · deckhand</h1>${st.sent ? `<div class="card"><b>Reset your password</b><br><a href="${st.sent}">${st.sent}</a></div>` : '<p class="dim">No mail yet.</p>'}`);
      if (req.path === '/reset') { const t = req.query.t; if (t === md5('admin')) return page('Reset', `<h1>Reset: admin</h1><p>Link accepted. The key is <b>${ctx.key}</b></p>`); if (t === md5('deckhand')) return page('Reset', `<h1>Reset: deckhand</h1><p>Choose a new password. Nothing of value here.</p>`); return page('Reset', `<h1>Reset</h1><p class="bad">That link is not valid.</p>`); }
      return null;
    },
    hints: ['Request a reset for deckhand, then open the mailbox. Study the token in the link.', 'It is 32 hex characters. Look it up in the Hash tool: what is it a hash of?', 'The token is just the MD5 of the username. Compute the MD5 of admin and put it in /reset?t=.'],
    debrief: { title: 'Predictable reset tokens', text: 'A reset link is a password for one use. Here it was derived from the username, so anyone who can see one token can forge everyone\'s. Tokens built from timestamps, counters or user ids fail the same way.', fix: 'Generate at least 128 bits of cryptographic randomness, store only its hash server-side, expire it in minutes, make it single use, and invalidate sessions when a password changes.' },
    proof: async (net) => { await net.post('/forgot', { user: 'deckhand' }); return (await net.get('/reset?t=' + md5('admin'))).final.res.body.match(/<b>([^<]+)</)[1]; },
  }),
  L({
    id: 'cipherlock-7', title: 'Polite Errors', depth: 12940, uses: [], goal: 'Work out which staff name is a real account. Offer that name.',
    site: (req, ctx) => {
      const r = mulberry32(hash32(`${ctx.seed}|${ctx.id}|order`)), names = [ctx.key, ...[1, 2, 3, 4, 5].map((i) => keyFor(ctx.seed, ctx.id, `decoy${i}`))];
      for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
      if (req.path === '/') return page('Staff', `<p class="eyebrow">Mantle · 12 940 m</p><h1>Staff sign-in</h1><p class="dim small">Directory (not all of them have an account any more):</p><ul>${names.map((n) => `<li><code>${n}</code></li>`).join('')}</ul>${login()}`);
      if (req.path === '/login' && req.method === 'POST') return page('Staff', `<h1>Staff sign-in</h1><p class="bad">${req.form.user === ctx.key ? 'Wrong password.' : 'No such user.'}</p>`);
      return null;
    },
    hints: ['Try signing in with each name in the directory and any password. Read the message.', 'Five of the answers are the same. One differs.', 'The name that says Wrong password (instead of No such user) is a real account. Offer that name.'],
    debrief: { title: 'User enumeration', text: 'Different messages for "no such user" and "wrong password" tell an attacker which accounts exist, so they can aim password guessing and phishing at real people. Differences in timing and in the reset flow leak the same fact.', fix: 'Return one identical message and take the same time for both cases, rate-limit by account and by source, and add a second factor so a guessed password is not enough.' },
    proof: async (net, ctx) => { const home = (await net.get('/')).final.res.body; for (const n of [...home.matchAll(/<code>([a-z-]+)<\/code>/g)].map((m) => m[1])) { if ((await net.post('/login', { user: n, password: 'x' })).final.res.body.includes('Wrong password')) return n; } return ''; },
  }),
];
// btoa-free stand in for the argon2 look-alike fields (Node and browsers both lack Buffer in some builds).
function Buffer_b64(s) { return btoa(String(s)).replace(/=+$/, ''); }
