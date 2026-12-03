import { h } from './core/h.js';
import { icon, logo } from './core/icons.js';
import { get as save, update } from './core/store.js';
import { setHaptics, mountIosHaptics } from './core/haptics.js';
import { trackViewport } from './core/viewport.js';
import { lockZoom } from './core/touch.js';
import { mountRail, resetRail } from './ui/rail.js';
import { closeEditor } from './ui/editor.js';
import { mountInstallHint, hideInstallHint } from './ui/install.js';
import { mountHome, mountIntro } from './screens/home.js';
import { mountStrata } from './screens/strata.js';
import { mountGlass } from './screens/glass.js';
import { mountBench } from './screens/benchscreen.js';
import { mountRecord } from './screens/record.js';
import { mountLevel } from './screens/level.js';
import { rankOf } from './levels/index.js';
import { closeSheet } from './ui/sheet.js';

const TABS = [['home', 'Descent', 'home', '#/'], ['strata', 'Strata', 'strata', '#/strata'], ['bench', 'Bench', 'bench', '#/bench'], ['record', 'Record', 'record', '#/record'], ['glass', 'Glass', 'lens', '#/glass']];
const TITLE = { home: 'Hadopsalm · Hymns from the hadal dark', strata: 'Strata · Hadopsalm', bench: 'Bench · Hadopsalm', record: 'Record · Hadopsalm', glass: 'Glasshouse · Hadopsalm' };
const nav = (hash) => { location.hash = hash; };

const app = document.getElementById('app');
let cleanup = () => {};
let lastTab = null;            // the tab on screen right now (null in play / intro)
const scrollMem = {};          // per tab: where you were, so coming back from a level does not throw you to the top

function route() {
  // Leaving a tab: remember its scroll. Safari never fires focusout for a field that is removed, so end focus ourselves.
  if (lastTab) scrollMem[lastTab] = window.scrollY;
  const fromPlay = document.documentElement.classList.contains('in-play');
  closeEditor(); document.activeElement?.blur?.(); resetRail(); hideInstallHint();
  cleanup(); closeSheet(); cleanup = () => {};
  const [, a, b, c] = (location.hash || '#/').split('/'), s = save();
  const shell = h('main.shell');
  const view = h('div.view');
  lastTab = null;
  if (!s.seenIntro) {
    shell.dataset.view = 'start'; shell.append(view); app.replaceChildren(shell);
    cleanup = mountIntro(view, () => { update((x) => { x.seenIntro = true; }); nav('#/'); route(); });
    return;
  }
  if (a === 'play' && b) { app.replaceChildren(h('div.play-root', view)); view.className = 'view-play'; cleanup = mountLevel(view, b, nav); return; }
  const tab = ['strata', 'bench', 'record', 'glass'].includes(a) ? a : 'home';
  shell.dataset.view = tab;
  const r = rankOf(s.solved);
  shell.append(
    h('header.topbar', h('a.brand', { href: '#/' }, logo(28), h('span', 'HADOPSALM')), h('div.chips', h('span.chip', { 'aria-label': `Rank ${r.name}` }, icon('flame', 14), r.name), h('span.chip', { 'aria-label': `${r.deepest} metres` }, icon('strata', 14), `${r.deepest} m`))),
    view,
    h('nav.tabbar', { 'aria-label': 'Main' }, TABS.map(([id, label, ic, href]) => h('a.tab', { href, 'aria-current': id === tab ? 'page' : null }, icon(ic, 22), h('span', label)))));
  app.replaceChildren(shell);
  document.title = TITLE[tab];
  cleanup = tab === 'strata' ? mountStrata(view, b) : tab === 'bench' ? mountBench(view) : tab === 'record' ? mountRecord(view, nav) : tab === 'glass' ? mountGlass(view, nav, b, c) : mountHome(view);
  lastTab = tab;
  // Same tab again after a level: restore. A different tab, or a fresh visit: start at the top. A Strata deep link scrolls itself.
  if (!(tab === 'strata' && b)) window.scrollTo(0, fromPlay ? (scrollMem[tab] || 0) : 0);
  mountInstallHint();
}

setHaptics(save().settings.haptics);
document.documentElement.style.setProperty('--fs', save().settings.fontSize + 'px');
lockZoom();
trackViewport();
mountRail();
mountIosHaptics();
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && document.querySelector('meta[name=build]')?.content === 'prod') {
  const had = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded) { reloaded = true; location.reload(); } });   // a new deploy: pick it up straight away
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => { /* non-fatal */ }));
}
