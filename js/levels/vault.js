// Chapter V · Vault. What the browser remembers: localStorage, client-side trust, tokens, and what a script can steal.
// Pages keep text in the browser without sending a single request. The Store tool shows it; the Wire stays silent.
import { doc, esc } from '../net/page.js';
import { b64e, b64d } from '../core/ciphers.js';
import { sha256 } from '../core/hashes.js';

const host = 'vault.hadopsalm.invalid';
const page = (title, body) => doc({ title, theme: 'relay', body });
const L = (o) => ({ chapter: 'vault', host, start: '/', goal: 'Find the three word key.', uses: ['store'], ...o });
const b64u = (s) => b64e(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const atobOf = (body) => b64d(/atob\('([A-Za-z0-9+/=]+)'\)/.exec(body)[1]);

export default [
  L({
    id: 'vault-1', title: 'Quiet Ledger', depth: 11040,
    site: (req, ctx) => {
      if (req.path !== '/') return null;
      return page('Ledger', `<p class="eyebrow">Sediment · 11 040 m</p><h1>Quiet ledger</h1>
<p>This page keeps a private note for you. Watch the Wire: one request, and nothing is posted back.</p>
<div class="card"><b>Saved notes</b><ul id="n"><li class="dim">checking…</li></ul></div>
<p class="dim small">A script can keep text in your browser without ever sending it. The Store tool shows what it kept.</p>
<script>(function(){var k='note';if(!localStorage.getItem(k))localStorage.setItem(k,atob('${b64e(`The key is ${ctx.key}`)}'));document.getElementById('n').innerHTML='<li>1 note saved on this device</li>'})()<\/script>`);
    },
    hints: ['The Wire shows a single request and no cookies. Something else is remembering.', 'Open the Store tool (the new cylinder icon).', 'localStorage has an item called note. Its value holds the key.'],
    debrief: { title: 'Web storage', text: 'localStorage and sessionStorage let any script keep text in the browser with no request at all. It is plain text, readable by every script on the same site, and localStorage never expires on its own. Nothing here is encrypted or private from the page, from extensions, or from malware on the device.', fix: 'Keep secrets out of web storage. Use short-lived, server-side sessions in HttpOnly cookies, and clear stored data on logout.' },
    proof: async (net, ctx) => atobOf((await net.get('/')).final.res.body).replace('The key is ', ''),
  }),
  L({
    id: 'vault-2', title: 'Guest Pass', depth: 11110,
    site: (req, ctx) => {
      if (req.path !== '/') return null;
      return page('Bulletin', `<p class="eyebrow">Sediment · 11 110 m</p><h1>Crew bulletin</h1><div id="v" class="card"></div>
<p class="dim small">The page decides what you may see by reading a value it saved itself. Nobody asked the server.</p>
<script>(function(){var r=localStorage.getItem('role');if(!r){r='guest';localStorage.setItem('role',r)}
var v=document.getElementById('v');
if(r==='officer'){v.innerHTML='<h2>Officers only</h2><p>The key is <b>'+atob('${b64e(ctx.key)}')+'</b></p>'}
else{v.innerHTML='<h2>Public bulletin</h2><p>Tides are mild. Your role: <b>'+r+'</b>.</p>'}})()<\/script>`);
    },
    hints: ['The page says what your role is. Where does it get that from?', 'Open the Store tool and look at the role item.', 'Change guest to officer, then Save and reload.'],
    debrief: { title: 'Never trust the client', text: 'Anything stored in the browser belongs to the person holding it. If access depends on a value the user can edit (a role, a price, a flag), the check is decoration. The edit takes ten seconds in any developer tool.', fix: 'Decide permissions on the server, on every request, from data the user cannot change.' },
    proof: async (net, ctx) => atobOf((await net.get('/')).final.res.body.split("r==='officer'")[1]),
  }),
  L({
    id: 'vault-3', title: 'Unsigned Seal', depth: 11190, uses: [], goal: 'Become an officer and read the key.',
    site: (req, ctx) => {
      if (req.path !== '/') return null;
      const sign = (hh, pp) => sha256(`${hh}.${pp}${ctx.aux}`);
      const tok = req.cookies.pass;
      if (!tok) { const hh = b64u('{"alg":"HS256","typ":"JWT"}'), pp = b64u('{"sub":"deckhand","role":"guest"}'); return { cookies: { pass: `${hh}.${pp}.${sign(hh, pp)}` }, body: page('Gate', `<p class="eyebrow">Sediment · 11 190 m</p><h1>Gate</h1><p>A pass was issued to you. It is a signed token with three parts. Officers see more.</p><p class="dim small">Reload to present it.</p>`) }; }
      const [hh, pp, sg] = tok.split('.');
      let head, body;
      try { head = JSON.parse(b64d(hh)); body = JSON.parse(b64d(pp)); } catch { return page('Gate', `<h1>Gate</h1><p class="bad">That pass is malformed.</p>`); }
      const valid = head.alg === 'none' || (head.alg === 'HS256' && sg === sign(hh, pp));
      if (!valid) return page('Gate', `<h1>Gate</h1><p class="bad">The seal does not match. Pass refused.</p>`);
      if (body.role === 'officer') return page('Gate', `<h1>Officer deck</h1><p>Welcome, ${esc(body.sub)}. The key is <b>${ctx.key}</b></p>`);
      return page('Gate', `<h1>Gate</h1><p>Welcome, ${esc(body.sub)}. Role: <b>${esc(body.role)}</b>. Officers only beyond this point.</p>`);
    },
    hints: ['Your pass is in the Jar. It has three parts separated by dots. Decode the first two with the Bench.', 'The first part names the algorithm. What would a server do if it said there is no signature?', 'Write {"alg":"none","typ":"JWT"} and {"sub":"deckhand","role":"officer"} as Base64, join them with dots, end with a dot, put it in the cookie.'],
    debrief: { title: 'JWT alg none', text: 'A JSON Web Token carries its own header, including which algorithm signed it. Servers that believe the header will accept alg:none, meaning no signature at all, and let anyone mint any role. Several real libraries shipped this flaw. Related bugs let attackers switch RS256 to HS256 or guess weak signing secrets.', fix: 'Pin the algorithm on the server, reject none, use a long random signing key, keep tokens short lived, and verify every claim.' },
    proof: async (net, ctx) => { await net.get('/'); net.jar.set('pass', `${b64u('{"alg":"none","typ":"JWT"}')}.${b64u('{"sub":"deckhand","role":"officer"}')}.`); return (await net.get('/')).final.res.body.match(/<b>([^<]+)</)[1]; },
  }),
  L({
    id: 'vault-4', title: 'Token Thief', depth: 11270, mode: 'alert', winTitle: 'Token stolen.',
    goal: 'Make the page alert() the session token kept in this browser.',
    inject: { kind: 'query', path: '/search', name: 'q', label: 'Search term' },
    storage: (ctx) => ({ local: { token: ctx.key } }),
    alertOk: (msg, ctx) => msg.toLowerCase().includes(ctx.key),
    site: (req) => {
      const shell = (inner) => page('Crew search', `<p class="eyebrow">Sediment · 11 270 m</p><h1>Crew search</h1><p class="dim small">You are signed in. Your session token lives in this browser (localStorage.token).</p>${inner}`);
      if (req.path === '/') return shell(`<form action="/search"><input name="q" placeholder="find a crew member"><button>Search</button></form>`);
      if (req.path === '/search') return shell(`<p>No crew called <b>${req.query.q ?? ''}</b>.</p><p><a href="/">New search</a></p>`);
      return null;
    },
    payload: '<img src=x onerror=alert(localStorage.token)>',
    hints: ['This is a reflected injection like in Brine. The search term lands in the page as HTML.', 'The goal is not alert(1). The token sits in localStorage under the name token.', 'Use an element that runs code on error and alert the stored token: alert(localStorage.token).'],
    debrief: { title: 'XSS meets web storage', text: 'Cross-site scripting runs the attacker\'s code with the page\'s own power, including reading localStorage. A token kept there is a stolen account the moment any injection exists. A cookie marked HttpOnly cannot be read by scripts, which is why session cookies belong there. Modern browsers go further: Chrome\'s Device Bound Session Credentials tie a session to the device\'s hardware key so a copied cookie stops working elsewhere.', fix: 'Do not keep session tokens in localStorage. Use HttpOnly, Secure, SameSite cookies, escape output by context, and set a Content-Security-Policy.' },
  }),
];
