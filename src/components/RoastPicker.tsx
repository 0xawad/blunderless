// Pick how hard Knox goes on you. Three cards, each with a sample line in that voice.
import { copy } from '../copy';
import { ROAST_LEVELS, setPrefs, usePrefs, type RoastLevel } from '../prefs';
import { KnoxAvatar, type KnoxMood } from './Knox';

const MOOD: Record<RoastLevel, KnoxMood> = { gentle: 'impressed', cheeky: 'smug', savage: 'disappointed' };

export function RoastPicker() {
  const { roast } = usePrefs();
  return (
    <div className="roast-picker" role="radiogroup" aria-label={copy.roast.title}>
      {ROAST_LEVELS.map((lvl) => {
        const l = copy.roast.levels[lvl];
        const on = lvl === roast;
        return (
          <button key={lvl} type="button" role="radio" aria-checked={on} className={`roast-card${on ? ' on' : ''}`} onClick={() => setPrefs({ roast: lvl })}>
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
