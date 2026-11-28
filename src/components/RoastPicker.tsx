// Pick how hard Knox goes on you. Three cards, each with a sample line in that voice.
import { copy } from '../copy';
import { ROAST_LEVELS, setPrefs, useRoast, type RoastLevel } from '../prefs';
import { play } from '../sound';
import { KnoxAvatar, type KnoxMood } from './Knox';

const MOOD: Record<RoastLevel, KnoxMood> = { gentle: 'impressed', cheeky: 'smug', savage: 'disappointed' };

export function RoastPicker() {
  const roast = useRoast();
  const pickLevel = (lvl: RoastLevel) => {
    if (lvl === roast) return;
    setPrefs({ roast: lvl });
    play('knox');
  };
  return (
    <div
      className="roast-picker"
      role="radiogroup"
      aria-label={copy.roast.title}
      onKeyDown={(e) => {
        // Arrow keys move the choice, as in any radio group.
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const next = ROAST_LEVELS[(ROAST_LEVELS.indexOf(roast) + step + ROAST_LEVELS.length) % ROAST_LEVELS.length];
        pickLevel(next);
        const group = e.currentTarget;
        requestAnimationFrame(() => group.querySelector<HTMLElement>(`[data-level="${next}"]`)?.focus());
      }}
    >
      {ROAST_LEVELS.map((lvl) => {
        const l = copy.roast.levels[lvl];
        const on = lvl === roast;
        return (
          <button
            key={lvl}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            data-level={lvl}
            className={`roast-card${on ? ' on' : ''}`}
            onClick={() => pickLevel(lvl)}
          >
            <span className="roast-top">
              <KnoxAvatar mood={MOOD[lvl]} size={28} />
              <strong>{l.label}</strong>
              <span className="muted small">{l.desc}</span>
            </span>
            <span className="roast-sample">“{l.sample}”</span>
          </button>
        );
      })}
    </div>
  );
}
