// The Climb's data hook and its seven-segment meter, shared by Today, Train, You and the Climb page.
import { useLiveQuery } from 'dexie-react-hooks';
import { copy } from '../copy';
import { getSetting } from '../srs/db';
import { ENDGAMES } from '../endgames/positions';
import { readBests } from '../train/free';
import { buildClimb, type Climb as ClimbData, type CoachState } from '../coach';

/** Everything the Climb is scored from. Shared with the You page. */
export function useClimb(coach: CoachState): ClimbData | null {
  const extra = useLiveQuery(async () => {
    const [stored, wins] = await Promise.all([getSetting('freeBest'), getSetting<Record<string, string>>('endgameWins')]);
    const b = readBests(stored);
    return {
      freeGuard: Math.max(b.guard ?? 0, b.mix ?? 0),
      freeLoot: Math.max(b.loot ?? 0, b.mix ?? 0), endgamesWon: Object.keys(wins ?? {}).filter((id) => ENDGAMES.some((e) => e.id === id)).length };
  }, []);
  if (coach.loading || !extra) return null;
  return buildClimb({
    profile: coach.profile,
    motifs: coach.motifs,
    counts: coach.counts,
    freeGuard: extra.freeGuard,
    freeLoot: extra.freeLoot,
    endgamesWon: extra.endgamesWon,
    endgamesTotal: ENDGAMES.length,
  });
}

/** Seven little segments, one per habit: the summary on You and Train. */
export function ClimbMeter({ climb }: { climb: ClimbData }) {
  return (
    <div className="climb-meter" role="img" aria-label={copy.climb.summary(climb.solid, climb.rungs.length)}>
      {climb.rungs.map((r) => (
        <span key={r.id} className={`seg-${r.status}${r.id === climb.current ? ' current' : ''}`} />
      ))}
    </div>
  );
}

