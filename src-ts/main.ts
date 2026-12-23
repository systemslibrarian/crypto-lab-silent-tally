import './style.css';
import { initWasm } from './wasm.js';
import type { AppState } from './types.js';
import { HOSPITALS } from './types.js';
import { renderExhibit1, canAdvanceExhibit1 } from './exhibits/exhibit1.js';
import { renderExhibit2, canAdvanceExhibit2 } from './exhibits/exhibit2.js';
import { renderExhibit3, computeShares, canAdvanceExhibit3 } from './exhibits/exhibit3.js';
import { renderExhibit4, canAdvanceExhibit4 } from './exhibits/exhibit4.js';
import { renderExhibit5, computeLocalSums, canAdvanceExhibit5 } from './exhibits/exhibit5.js';
import { renderExhibit6, canAdvanceExhibit6 } from './exhibits/exhibit6.js';
import { mountSilentTallyChallenge } from '../src/student-challenge.js';

const state: AppState = {
  currentExhibit: 1,
  hospitals: HOSPITALS.map(h => ({ ...h })),
  shareData: new Map(),
  localSums: [],
  reconstructedTotal: null,
  coalitionSelection: new Set(),
};

const exhibitContainer = document.getElementById('exhibit-container')!;
const progressEl = document.getElementById('progress')!;
const btnPrev = document.getElementById('btn-prev') as HTMLButtonElement;
const btnNext = document.getElementById('btn-next') as HTMLButtonElement;
const loadingOverlay = document.getElementById('loading-overlay')!;
const themeToggle = document.getElementById('theme-toggle') as HTMLButtonElement;
/** The exhibit strip: one button per exhibit, numbered, above the exhibits. */
const stripItems = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-strip-exhibit]'));

function applyTheme(theme: 'dark' | 'light'): void {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
  themeToggle.textContent = theme === 'dark' ? '🌙' : '☀️';
  themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
}

function canLeave(exhibit: number): boolean {
  switch (exhibit) {
    case 1: return canAdvanceExhibit1();
    case 2: return canAdvanceExhibit2(state);
    case 3: return canAdvanceExhibit3();
    case 4: return canAdvanceExhibit4();
    case 5: return canAdvanceExhibit5();
    case 6: return canAdvanceExhibit6();
    default: return false;
  }
}

function canAdvance(): boolean {
  return canLeave(state.currentExhibit);
}

/** The strip obeys the same gate as Next: an exhibit opens only once every exhibit before it can be left. */
function canReach(exhibit: number): boolean {
  for (let earlier = 1; earlier < exhibit; earlier++) {
    if (!canLeave(earlier)) return false;
  }
  return true;
}

function revealExhibit(): void {
  exhibitContainer.focus();
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  exhibitContainer.scrollIntoView({
    behavior: prefersReducedMotion ? 'auto' : 'smooth',
    block: 'start',
  });
}

function render(focusExhibit = false): void {
  progressEl.textContent = `Exhibit ${state.currentExhibit} of 6`;
  btnPrev.disabled = state.currentExhibit === 1;
  btnNext.disabled = state.currentExhibit === 6 || !canAdvance();
  for (const item of stripItems) {
    const exhibit = Number(item.dataset.stripExhibit);
    item.disabled = !canReach(exhibit);
    if (exhibit === state.currentExhibit) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
  }

  switch (state.currentExhibit) {
    case 1:
      renderExhibit1(exhibitContainer, state);
      break;
    case 2:
      renderExhibit2(exhibitContainer, state, () => render(false));
      break;
    case 3:
      computeShares(state);
      renderExhibit3(exhibitContainer, state);
      break;
    case 4:
      renderExhibit4(exhibitContainer, state);
      break;
    case 5:
      computeLocalSums(state);
      renderExhibit5(exhibitContainer, state);
      break;
    case 6:
      renderExhibit6(exhibitContainer, state, () => render(false));
      break;
  }

  if (focusExhibit) revealExhibit();
}

btnPrev.addEventListener('click', () => {
  if (state.currentExhibit > 1) {
    state.currentExhibit--;
    render(true);
  }
});

btnNext.addEventListener('click', () => {
  if (state.currentExhibit < 6 && canAdvance()) {
    state.currentExhibit++;
    render(true);
  }
});

for (const item of stripItems) {
  item.addEventListener('click', () => {
    const exhibit = Number(item.dataset.stripExhibit);
    if (!canReach(exhibit)) return;
    if (exhibit === state.currentExhibit) {
      revealExhibit();
      return;
    }
    // A jump skips the exhibits in between. Exhibit 3 draws the shares that Exhibits 4 to 6 show,
    // so draw them now if the walk has not reached Exhibit 3 yet (once drawn, they are kept).
    if (exhibit >= 3) computeShares(state);
    state.currentExhibit = exhibit;
    render(true);
  });
}

// Keyboard navigation: left/right arrows
document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  // The Challenge panel's controls own their keys too: an arrow key there must not move the page
  // to another exhibit while a student works on a program.
  if (e.target instanceof Element && e.target.closest('#challenge')) return;
  // A focused overflow region owns its arrow keys. In particular, the share
  // matrix is wider than a phone viewport; changing exhibits here would make
  // its off-screen columns unreachable to keyboard users.
  if (e.target instanceof Element && e.target.closest('[data-arrow-scroll]')) return;
  if (e.key === 'ArrowLeft' && state.currentExhibit > 1) {
    state.currentExhibit--;
    render(true);
  } else if (e.key === 'ArrowRight' && state.currentExhibit < 6 && canAdvance()) {
    state.currentExhibit++;
    render(true);
  }
});

themeToggle.addEventListener('click', () => {
  const currentTheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
});

/**
 * The Challenge panel stands below the exhibits, so it is mounted after the first exhibit is
 * drawn: a link to #challenge then scrolls to where the panel really is.
 */
function mountChallenge(): void {
  const challenge = document.getElementById('challenge');
  if (!challenge) return;
  mountSilentTallyChallenge(challenge);

  // #challenge itself, and the two names that earlier Challenge links in the catalog used.
  const openChallengeLinks = (): void => {
    if (!['#challenge', '#student-adversary', '#attack-challenge'].includes(location.hash)) return;
    if (location.hash !== '#challenge') history.replaceState(null, '', `${location.pathname}${location.search}#challenge`);
    challenge.scrollIntoView({ block: 'start' });
  };
  openChallengeLinks();
  window.addEventListener('hashchange', openChallengeLinks);
}

async function main(): Promise<void> {
  try {
    const initialTheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(initialTheme);
    await initWasm();
    loadingOverlay.style.display = 'none';
    loadingOverlay.setAttribute('aria-hidden', 'true');
    render(false);
    mountChallenge();
  } catch (err) {
    loadingOverlay.innerHTML = `
      <div class="text-center">
        <p class="text-red-400 text-sm">Failed to initialize WASM core.</p>
        <p class="text-gray-500 text-xs mt-2">${err instanceof Error ? err.message : String(err)}</p>
      </div>
    `;
  }
}

main();
