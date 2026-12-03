import { h } from '../core/h.js';
import { icon } from '../core/icons.js';
import { tap } from '../core/haptics.js';
import { get as save } from '../core/store.js';
import { CHAPTERS, isUnlocked } from '../levels/index.js';

/**
 * Chapters open and close in place. They used to be links (#/strata/<id>), and the "open" chapter was recomputed from the URL on every
 * render, so the one that opened by default could never be closed and a tap only ever opened another. The scroll position also
 * jumped, because the whole tab was rebuilt. Now the open set lives here, survives going into a level and back, and a tap touches only
 * the one section.
 */
const openIds = new Set();
let seeded = false;

export function mountStrata(root, deepLink) {
  const s = save();
  const firstUnsolved = CHAPTERS.find((x) => x.levels.some((l) => !s.solved[l.id]));
  if (deepLink && CHAPTERS.some((c) => c.id === deepLink)) { openIds.clear(); openIds.add(deepLink); seeded = true; }
  else if (!seeded) { if (firstUnsolved) openIds.add(firstUnsolved.id); seeded = true; }

  let target = null;
  const sections = CHAPTERS.map((c) => {
    const done = c.levels.filter((l) => s.solved[l.id]).length;
    const body = h('div.chapter-body', { id: `ch-${c.id}`, hidden: !openIds.has(c.id) },
      h('p.muted', c.blurb), h('p.eyebrow.sp', 'Tools · ' + c.tools),
      h('div.card', c.levels.map((l) => {
        const ok = !!s.solved[l.id], un = isUnlocked(l.id, s.solved);
        return h(un ? 'a.concept' : 'div.concept.locked', { href: un ? `#/play/${l.id}` : null, 'aria-disabled': un ? null : 'true' },
          h('span.lvl-n', String(l.n).padStart(2, '0')), h('span.c-main', h('b', un || ok ? l.title : 'Sealed'), h('small', `${l.depth} m`)),
          h('span.c-tag' + (ok ? '.ok' : ''), ok ? icon('check', 16, 2.2) : un ? 'open' : icon('lock', 15)));
      })));
    const head = h('button.chapter-head', { type: 'button', 'aria-expanded': String(openIds.has(c.id)), 'aria-controls': `ch-${c.id}` },
      h('span.rec-kind', c.n), h('span.rec-body', h('b.serif', c.name), h('span', c.zone + ' · ' + c.range)), h('span.muted.mono', `${done}/${c.levels.length}`), h('span.chev', icon('down', 18)));
    const section = h('section.chapter', { 'aria-label': c.name, 'data-ch': c.id }, head, body);
    head.addEventListener('click', () => {
      const willOpen = body.hidden;
      tap(5);
      body.hidden = !willOpen; head.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) openIds.add(c.id); else openIds.delete(c.id);
      // Opening a chapter far down the screen would hide it under the thumb: bring its header up, nothing else moves.
      if (willOpen) requestAnimationFrame(() => { const r = head.getBoundingClientRect(); if (r.top > innerHeight * 0.55) scrollBy({ top: r.top - innerHeight * 0.3, behavior: 'smooth' }); });
    });
    if (c.id === deepLink) target = section;
    return section;
  });

  root.replaceChildren(h('div.strata',
    h('div.page-title', h('div.eyebrow', 'Strata'), h('h1', `${CHAPTERS.length} descents.`), h('p', 'Open any chapter. Within a chapter, each level unlocks the next.')),
    sections));
  // Arriving from Home's "Four descents" list: keep the URL tidy and bring that chapter into view.
  if (target) { history.replaceState(null, '', '#/strata'); requestAnimationFrame(() => target.scrollIntoView({ block: 'start' })); }
  return () => {};
}
