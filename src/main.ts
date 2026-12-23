import './style.css';
import { renderAlgebraPanel } from './ui/algebraPanel.js';
import { renderExchangePanel } from './ui/exchangePanel.js';
import { renderHeuristicPanel } from './ui/heuristicPanel.js';
import { renderLimitsPanel } from './ui/limitsPanel.js';
import { renderGeneralPanel } from './ui/generalPanel.js';
import { renderTrialsPanel } from './ui/trialsPanel.js';
import { mountTropicalExchangeChallenge } from './student-challenge.js';

/**
 * Six exhibits, each rendered lazily on first activation.
 *
 * Lazy rendering is why the a11y gate drives the real tab buttons rather than
 * stripping `[hidden]`: a panel that has never been activated is not merely
 * hidden, it is not in the DOM at all, and a scan of it would be a scan of an
 * empty container reporting itself perfectly accessible.
 *
 * [extension] point — a `Scheme` interface would slot in here: each exhibit is
 * already a `(root: HTMLElement) => void` that reads the shared session, so a
 * modified exchange or a tropical signature scheme with its forgery would be
 * added as further entries in this map plus their own panels. Not built here;
 * the page says so.
 */
type PanelKey = 'algebra' | 'exchange' | 'heuristic' | 'limits' | 'general' | 'trials' | 'challenge';

/**
 * The Challenge tab holds the shared student workspace. It is mounted once, at first activation,
 * and never drawn again, so a student's program survives a change of tab.
 */
function renderChallengePanel(root: HTMLElement): void {
  const mount = root.querySelector<HTMLElement>('#challenge');
  if (!mount) throw new Error('Challenge mount point is missing.');
  mountTropicalExchangeChallenge(mount);
}

const renderers: Record<PanelKey, (root: HTMLElement) => void> = {
  algebra: renderAlgebraPanel,
  exchange: renderExchangePanel,
  heuristic: renderHeuristicPanel,
  limits: renderLimitsPanel,
  general: renderGeneralPanel,
  trials: renderTrialsPanel,
  challenge: renderChallengePanel,
};

const rendered = new Set<PanelKey>();

function panelEl(key: PanelKey): HTMLElement {
  return document.getElementById(`panel-${key}`) as HTMLElement;
}

function ensureRendered(key: PanelKey): void {
  if (rendered.has(key)) return;
  renderers[key](panelEl(key));
  rendered.add(key);
}

function selectTab(key: PanelKey): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
  for (const tab of tabs) {
    const isActive = tab.dataset.panel === key;
    tab.setAttribute('aria-selected', String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
    tab.classList.toggle('active', isActive);
    panelEl(tab.dataset.panel as PanelKey).hidden = !isActive;
  }
  ensureRendered(key);
}

/** Every address that opens the Challenge: its own name and two older names (shared programs use #share=). */
const CHALLENGE_HASHES = ['#challenge', '#student-adversary', '#attack-challenge'];

/**
 * Opening the Challenge tab by hand puts #challenge in the address, so the link can be shared;
 * opening any other tab takes a Challenge address away again.
 */
function openTab(key: PanelKey): void {
  const base = `${location.pathname}${location.search}`;
  if (key === 'challenge') {
    if (location.hash !== '#challenge') history.replaceState(null, '', `${base}#challenge`);
  } else if (CHALLENGE_HASHES.includes(location.hash) || location.hash.startsWith('#share=')) {
    history.replaceState(null, '', base);
  }
  selectTab(key);
}

function challengeRequested(): boolean {
  if (location.hash === '#student-adversary' || location.hash === '#attack-challenge') {
    history.replaceState(null, '', `${location.pathname}${location.search}#challenge`);
  }
  return location.hash === '#challenge' || location.hash.startsWith('#share=');
}

/** Show the Challenge for a link. A shared program scrolls the panel itself once it has loaded. */
function openChallengeFromAddress(): boolean {
  if (!challengeRequested()) return false;
  selectTab('challenge');
  if (!location.hash.startsWith('#share=')) {
    requestAnimationFrame(() => document.getElementById('challenge')?.scrollIntoView({ block: 'start' }));
  }
  return true;
}

function wireTabs(): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
  tabs.forEach((tab, index) => {
    // A click shows the panel and brings its top to rest just under the sticky top bar
    // (scroll-margin-top on .panel). The arrow keys below do not scroll, so the focused tab stays in view.
    tab.addEventListener('click', () => {
      const key = tab.dataset.panel as PanelKey;
      openTab(key);
      panelEl(key).scrollIntoView({ block: 'start' });
    });
    // Roving-tabindex arrow-key navigation across the tablist (WAI-ARIA).
    tab.addEventListener('keydown', (event) => {
      let next = -1;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      if (next >= 0) {
        event.preventDefault();
        tabs[next].focus();
        openTab(tabs[next].dataset.panel as PanelKey);
      }
    });
  });
}

wireTabs();
if (!openChallengeFromAddress()) selectTab('algebra');
window.addEventListener('hashchange', () => {
  openChallengeFromAddress();
});
