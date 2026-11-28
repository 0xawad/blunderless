// Knox, the coach. A knight in shades, and the speech bubble he talks through.
// Styles: src/styles/knox.css.
import { useEffect, useRef, type ReactNode } from 'react';
import { copy } from '../copy';

export type KnoxMood = 'smug' | 'impressed' | 'disappointed' | 'shocked';

/**
 * The knight's head, facing left, in a 64×64 box. One path, so it reads at
 * favicon size and scales up cleanly.
 */
const HEAD =
  'M17 57 L47 57 C50 45 52 31 45 20 C41 14 35 11.5 31.5 11.5 L28.5 5 L24 11.5 C19 13.5 14 19 11 25.5 C9.5 28.5 9.5 31.5 11.5 33.5 L13.5 35.5 C15.5 36.5 18.5 35.5 21.5 33.5 C23.5 32.5 25.5 33.5 25.5 35.5 C23.5 41 18.5 46 17 57 Z';

/**
 * The coach's face. Decorative: whatever he says is text next to him.
 *
 * Every feature is drawn once and the mood decides which show and where they
 * sit (see "Knox's moods" in knox.css), so a change of mood animates. Each
 * mood has its own brow, eye, mouth and one extra, readable at 32px:
 *   smug          shades on, one cocky brow up, a smirk
 *   impressed     shades pushed up on his head, bright eye, open grin, a sparkle
 *   disappointed  shades slid down his nose, half-shut eye, sad brow, frown, sweat
 *   shocked       shades knocked off, wide eye, brow shot up, mouth open, jolt marks
 * When the mood changes he does a small double-take (the .react class).
 */
export function KnoxAvatar({ mood = 'smug', size = 40, bare, className = '' }: { mood?: KnoxMood; size?: number; bare?: boolean; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = ref.current;
    if (!el) return;
    el.classList.remove('react');
    void el.getBoundingClientRect(); // restart the animation
    el.classList.add('react');
  }, [mood]);

  return (
    <svg
      ref={ref}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={`knox-avatar ${bare ? 'bare' : ''} mood-${mood} ${className}`}
      aria-hidden
      focusable="false"
      onAnimationEnd={(e) => e.currentTarget.classList.remove('react')}
    >
      {!bare && <circle cx="32" cy="32" r="32" className="knox-disc" />}
      <g transform={bare ? undefined : 'translate(3 3) scale(0.9)'}>
        <g className="knox-face">
          <path d={HEAD} className="knox-head" />
          <path d="M40 18 L44.5 16.5 M44.5 24 L49 23 M47 31 L51 31" className="knox-mane" />

          {/* brows */}
          <path d="M16.4 16.4 L24.6 14.4" className="knox-brow f-smug" />
          <path d="M16.4 15.4 L24.4 17.6" className="knox-brow f-disappointed" />
          <path d="M16 13.6 C18.4 11.4 22.4 11.4 24.8 13.2" className="knox-brow f-shocked" />

          {/* eye: shown when the shades are off it */}
          <g className="knox-eye-wrap">
            <circle cx="21" cy="21.5" r="2.9" className="knox-eye" />
            <circle cx="21.7" cy="21" r="1.15" className="knox-eye-dot" />
          </g>
          <path d="M17.9 21.6 A3.1 3.1 0 0 1 24.1 21.6 Z" className="knox-lidfill f-disappointed" />

          {/* mouths */}
          <path d="M13.2 31.2 C15 32.6 17.4 32.4 19.4 30.4" className="knox-mouth f-smug" />
          <path d="M12.8 30.2 C14.6 34.8 19.2 34.8 21.2 29.8 C18.4 31 15.4 31.2 12.8 30.2 Z" className="knox-mouth-fill f-impressed" />
          <path d="M13 33.4 C15 31.2 17.8 31.2 19.8 33.2" className="knox-mouth f-disappointed" />
          <ellipse cx="16" cy="32" rx="2.2" ry="2.8" className="knox-mouth-fill f-shocked" />

          {/* one extra per mood, on the disc in front of his face */}
          <path d="M8.6 7.6 L9.6 10.6 L12.6 11.6 L9.6 12.6 L8.6 15.6 L7.6 12.6 L4.6 11.6 L7.6 10.6 Z" className="knox-extra f-impressed" />
          <path d="M10.6 10.2 C12.4 13 13.2 14.4 13.2 15.6 A2.6 2.6 0 0 1 8 15.6 C8 14.4 8.8 13 10.6 10.2 Z" className="knox-sweat f-disappointed" />
          <path d="M5.4 9.4 L8.8 12.6 M3.8 15 L7.8 15.6 M7.2 5.6 L9.6 9.6" className="knox-jolt f-shocked" />

          <g className="knox-shades">
            <path d="M13 19.6 L37 18.2" className="knox-rim" />
            <path d="M13.5 19.6 L29 18.7 C29.4 21.6 28.4 24.4 24.6 24.6 L18.4 24.9 C15 25 13.6 22.6 13.5 19.6 Z" className="knox-lens" />
            <path d="M16.6 21 L19.4 20.8" className="knox-glint" />
          </g>
        </g>
      </g>
    </svg>
  );
}

/**
 * Knox talking. `size`: sm for inline remarks, md for page intros, lg for the
 * hero on Today and Welcome. `live` announces the line to screen readers when
 * it changes (feedback during a drill).
 */
export function KnoxSays({
  children,
  mood = 'smug',
  size = 'md',
  label = true,
  live,
  action,
  className = '',
  replay,
}: {
  children: ReactNode;
  mood?: KnoxMood;
  size?: 'sm' | 'md' | 'lg';
  label?: boolean;
  live?: boolean;
  action?: ReactNode;
  className?: string;
  /** Change it to replay the bubble's entrance (a new line in the same spot). */
  replay?: string | number;
}) {
  const px = size === 'lg' ? 64 : size === 'md' ? 44 : 32;
  return (
    <div className={`knox-says ${size} ${className}`} role={live ? 'status' : undefined}>
      <KnoxAvatar mood={mood} size={px} />
      <div key={replay} className="knox-bubble">
        {label && <span className="knox-name">{copy.knox.name}</span>}
        <div className="knox-text">{children}</div>
        {action && <div className="knox-action">{action}</div>}
      </div>
    </div>
  );
}
