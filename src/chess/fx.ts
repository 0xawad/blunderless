// Little moments on the board: a burst where a piece is taken, a pulse on a
// king in check, a shockwave and a shake for mate, sparkles for a promotion.
// Plain DOM, added to the board's wrapper and removed when the animation
// ends, so a move never re-renders React. Styles: .sq-fx in src/styles/knox.css.
import { getPrefs } from '../prefs';

export type FxKind = 'capture' | 'check' | 'mate' | 'promote';

/** Where a square sits in the wrapper, as percentages, for either orientation. */
export function squareBox(square: string, orientation: 'white' | 'black'): { left: string; top: string } {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const col = orientation === 'white' ? file : 7 - file;
  const row = orientation === 'white' ? 7 - rank : rank;
  return { left: `${col * 12.5}%`, top: `${row * 12.5}%` };
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function boardFx(wrap: HTMLElement | null, square: string | undefined, kind: FxKind, orientation: 'white' | 'black') {
  if (!wrap || !square || !/^[a-h][1-8]$/.test(square)) return;
  if (getPrefs().animation === 'off' || reducedMotion()) return;
  const el = document.createElement('span');
  el.className = `sq-fx ${kind}`;
  el.setAttribute('aria-hidden', 'true');
  const box = squareBox(square, orientation);
  el.style.left = box.left;
  el.style.top = box.top;
  // Shards for a capture and sparkles for a promotion: a few small children flying out at set angles.
  const bits = kind === 'capture' ? 8 : kind === 'promote' ? 10 : 0;
  for (let i = 0; i < bits; i++) {
    const b = document.createElement('i');
    const angle = (i / bits) * 360 + (kind === 'capture' ? 22 : 0);
    b.style.setProperty('--a', `${angle}deg`);
    b.style.setProperty('--d', `${0.75 + ((i * 37) % 5) * 0.12}`);
    el.appendChild(b);
  }
  wrap.appendChild(el);
  const done = () => el.remove();
  // The ring on ::before ends before the shards and sparkles: let the longest run, then remove.
  window.setTimeout(done, kind === 'mate' ? 1000 : 900);
  if (kind === 'mate') {
    wrap.classList.remove('fx-shake');
    void wrap.offsetWidth; // restart the animation if it is still on
    wrap.classList.add('fx-shake');
    window.setTimeout(() => wrap.classList.remove('fx-shake'), 700);
  }
}
