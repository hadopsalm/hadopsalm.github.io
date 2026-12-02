// Home Screen hint. iOS has no install event, so we teach Share, then Add to Home Screen, once; Chromium gets the real prompt.
// Ported from Noctiluca. Shown on the main tabs only, after a short pause, and snoozed for two weeks when dismissed.
import { h } from '../core/h.js';
import { icon } from '../core/icons.js';
import { isIOS } from '../core/haptics.js';

const KEY = 'hadopsalm.installHint';
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let evt = null, timer = 0, shown = false, el = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); evt = e; });

const snoozed = () => { try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < 14 * 864e5; } catch { return false; } };
function dismiss() { el?.remove(); el = null; try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ } }
export function hideInstallHint() { clearTimeout(timer); el?.remove(); el = null; }

export function mountInstallHint() {
  hideInstallHint();
  if (shown || standalone() || snoozed() || !(evt || isIOS)) return;
  timer = setTimeout(() => {
    if (!document.querySelector('.tabbar') || document.querySelector('.fe, .sheet-wrap')) return;
    shown = true;
    el = h('aside.install', { role: 'status' },
      h('div.install-icon', h('img', { src: 'apple-touch-icon.png', alt: '', width: '44', height: '44' })),
      h('div.install-copy', h('b', 'Keep Hadopsalm on your Home Screen'),
        evt ? h('span', 'Install it for full screen play, even offline.')
          : h('span', 'Tap ', icon('share', 14), ' then ', h('em', icon('squarePlus', 14), ' Add to Home Screen'))),
      evt && h('button.install-go', { 'aria-label': 'Install app', onClick: async () => { try { await evt.prompt(); } catch { /* cancelled */ } evt = null; dismiss(); } }, icon('chevron', 18)),
      h('button.install-x', { 'aria-label': 'Dismiss', onClick: dismiss }, icon('x', 16)));
    document.body.append(el);
  }, 5000);
}
