// The theme switch. The icon morphs: the sun shrinks away as its rays spin
// and retract, and a crescent moon swings in with a couple of stars.
// Switching spreads the new theme from the button in a circle (View
// Transitions), with a whoosh: down for dark, up for light.
import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { copy } from '../copy';
import { setTheme, useTheme, type Theme } from '../theme';
import { play } from '../sound';

type StartViewTransition = (update: () => void) => { finished: Promise<void>; ready: Promise<void> };

/** Bumped per switch, so an older transition finishing never strips the class from a newer one. */
let generation = 0;

/**
 * Switches the theme, revealing it in a circle from (x, y). Falls back to an
 * instant switch where View Transitions are missing or motion is reduced.
 */
export function switchTheme(next: Theme, origin?: { x: number; y: number }) {
  const root = document.documentElement;
  const willBeDark = next === 'dark' || (next === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const wasDark = root.dataset.theme === 'dark' || (root.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  if (willBeDark !== wasDark) play(willBeDark ? 'whoosh-dark' : 'whoosh-light');

  const start = (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition?.bind(document);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A hidden tab (another tab or the OS switched the theme) cannot run a transition: just switch.
  if (!start || reduced || willBeDark === wasDark || document.hidden) {
    setTheme(next);
    return;
  }
  const x = origin?.x ?? innerWidth / 2;
  const y = origin?.y ?? innerHeight / 2;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty('--vt-x', `${x}px`);
  root.style.setProperty('--vt-y', `${y}px`);
  root.style.setProperty('--vt-r', `${r}px`);
  root.classList.add('theme-switching');
  const mine = ++generation;
  const t = start(() => flushSync(() => setTheme(next)));
  // An aborted transition rejects these; the theme has still switched, so there is nothing to report.
  t.ready.catch(() => {});
  t.finished
    .catch(() => {})
    .finally(() => {
      if (mine === generation) root.classList.remove('theme-switching');
    });
}

/** Where a click happened, or the centre of the element for a keyboard press. */
export function originOf(e: MouseEvent<HTMLElement>): { x: number; y: number } {
  if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY };
  const r = e.currentTarget.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function ThemeIcon({ dark }: { dark: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`theme-icon${dark ? ' is-dark' : ''}`} aria-hidden focusable="false">
      {/* Two shapes that trade places, rather than an animated mask (Safari won't repaint one). */}
      <circle className="ti-core" cx="12" cy="12" r="4.4" fill="currentColor" />
      <path className="ti-moon" d="M15.6 3.4a8.6 8.6 0 1 0 5 15.1A7 7 0 0 1 15.6 3.4z" fill="currentColor" />
      <g className="ti-rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i * Math.PI) / 4;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          return <line key={i} x1={12 + c * 7} y1={12 + s * 7} x2={12 + c * 9.4} y2={12 + s * 9.4} />;
        })}
      </g>
      <g className="ti-stars" fill="currentColor">
        <circle cx="19.5" cy="15.5" r="0.9" />
        <circle cx="15.5" cy="20" r="0.6" />
      </g>
    </svg>
  );
}

export function ThemeToggle({ className = 'iconbtn' }: { className?: string }) {
  const { dark } = useTheme();
  const label = dark ? copy.nav.themeLight : copy.nav.themeDark;
  return (
    <button
      type="button"
      className={`${className} theme-toggle`}
      onClick={(e) => switchTheme(dark ? 'light' : 'dark', originOf(e))}
      aria-label={label}
      title={label}
    >
      <ThemeIcon dark={dark} />
    </button>
  );
}
