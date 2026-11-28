// The theme switch. The icon is one drawing that morphs: a sun whose rays
// retract and spin while a shadow slides across the disc to carve a crescent.
// Switching spreads the new theme from the button in a circle (View
// Transitions), with a whoosh: down for dark, up for light.
import { useId, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { copy } from '../copy';
import { setTheme, useTheme, type Theme } from '../theme';
import { play } from '../sound';

type StartViewTransition = (update: () => void) => { finished: Promise<void> };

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
  if (!start || reduced || willBeDark === wasDark) {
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
  const t = start(() => flushSync(() => setTheme(next)));
  t.finished.finally(() => root.classList.remove('theme-switching'));
}

/** Where a click happened, or the centre of the element for a keyboard press. */
export function originOf(e: MouseEvent<HTMLElement>): { x: number; y: number } {
  if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY };
  const r = e.currentTarget.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function ThemeIcon({ dark }: { dark: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 24 24" className={`theme-icon${dark ? ' is-dark' : ''}`} aria-hidden focusable="false">
      <mask id={`tm-${id}`}>
        <rect width="24" height="24" fill="white" />
        <circle className="ti-cut" cx="17" cy="7" r="6.5" fill="black" />
      </mask>
      <circle className="ti-core" cx="12" cy="12" r="8" mask={`url(#tm-${id})`} fill="currentColor" />
      <g className="ti-rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i * Math.PI) / 4;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          return <line key={i} x1={12 + c * 8.2} y1={12 + s * 8.2} x2={12 + c * 10.4} y2={12 + s * 10.4} />;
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
