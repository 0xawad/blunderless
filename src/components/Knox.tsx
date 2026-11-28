// Knox, the coach. A knight in shades, and the speech bubble he talks through.
// Styles: src/styles/knox.css.
import type { ReactNode } from 'react';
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
 * Every feature is always drawn and the mood only moves them (see .knox-avatar
 * in knox.css), so a change of mood animates: the shades slide up when he is
 * impressed, down his nose when he is disappointed, and fly off when shocked.
 */
export function KnoxAvatar({ mood = 'smug', size = 40, bare, className = '' }: { mood?: KnoxMood; size?: number; bare?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={`knox-avatar ${bare ? 'bare' : ''} mood-${mood} ${className}`}
      aria-hidden
      focusable="false"
    >
      {!bare && <circle cx="32" cy="32" r="32" className="knox-disc" />}
      <g transform={bare ? undefined : 'translate(3 3) scale(0.9)'}>
        <g className="knox-face">
          <path d={HEAD} className="knox-head" />
          <path d="M40 18 L44.5 16.5 M44.5 24 L49 23 M47 31 L51 31" className="knox-mane" />
          <g className="knox-eye-wrap">
            <circle cx="21" cy="21.5" r="2.6" className="knox-eye" />
            <circle cx="21.6" cy="21" r="0.9" className="knox-eye-dot" />
          </g>
          <path d="M17.6 19.8 L24.2 19.4" className="knox-lid" />
          <path d="M13.2 31.2 C15 32.6 17.4 32.4 19.2 30.6" className="knox-mouth m-smug" />
          <path d="M13 31.5 C15.5 33.8 18.5 33.2 20.5 30.4" className="knox-mouth m-impressed" />
          <path d="M13.4 32.6 L19 32" className="knox-mouth m-disappointed" />
          <ellipse cx="15.6" cy="31.8" rx="1.8" ry="1.4" className="knox-mouth-o m-shocked" />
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
