// Fails when a module imports a name another module does not export, or imports a file that does not exist.
// The browser refuses to start the whole app in that case (a blank black screen), and a build never notices.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
const root = new URL('../js', import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });
const files = walk(root), src = Object.fromEntries(files.map((f) => [f, readFileSync(f, 'utf8')]));
const exported = (s) => {
  const e = new Set();
  for (const m of s.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/g)) e.add(m[1]);
  for (const m of s.matchAll(/export\s*\{([^}]*)\}/g)) m[1].split(',').forEach((x) => { const t = x.trim().split(/\s+as\s+/).pop(); if (t) e.add(t); });
  if (/export\s+default\b/.test(s)) e.add('default');
  return e;
};
const names = Object.fromEntries(files.map((f) => [f, exported(src[f])]));
let bad = 0;
for (const f of files) {
  for (const m of src[f].matchAll(/import\s*\{([^}]*)\}\s*from\s*'(\.[^']+)'/g)) {
    const target = resolve(dirname(f), m[2]);
    if (!names[target]) { console.error(`${f.slice(root.length + 1)}: cannot find ${m[2]}`); bad++; continue; }
    for (const n of m[1].split(',')) {
      const name = n.trim().split(/\s+as\s+/)[0];
      if (name && !names[target].has(name)) { console.error(`${f.slice(root.length + 1)}: ${m[2]} does not export "${name}"`); bad++; }
    }
  }
}
console.log(bad ? `${bad} broken import(s)` : `ok: imports resolve across ${files.length} modules`);
process.exit(bad ? 1 : 0);
