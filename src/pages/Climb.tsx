// The Climb: the habits between you and 1500, in order, with where you stand
// on each. Logic: src/coach/climb.ts.
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { copy } from '../copy';
import { getSetting } from '../srs/db';
import { ENDGAMES } from '../endgames/positions';
import { buildClimb, useCoach, type Climb as ClimbData, type CoachState } from '../coach';
import { KnoxSays, type KnoxMood } from '../components/Knox';
import { ArrowRightIcon, CheckIcon, MountainIcon } from '../components/icons';

/** Everything the Climb is scored from. Shared with the You page. */
export function useClimb(coach: CoachState): ClimbData | null {
  const extra = useLiveQuery(async () => {
    const [freeBest, wins] = await Promise.all([getSetting<number>('freeBest'), getSetting<Record<string, string>>('endgameWins')]);
    return { freeBest: freeBest ?? 0, endgamesWon: Object.keys(wins ?? {}).filter((id) => ENDGAMES.some((e) => e.id === id)).length };
  }, []);
  if (coach.loading || !extra) return null;
  return buildClimb({
    profile: coach.profile,
    motifs: coach.motifs,
    counts: coach.counts,
    freeBest: extra.freeBest,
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

export function Climb() {
  const coach = useCoach();
  const climb = useClimb(coach);

  if (!climb) {
    return (
      <div className="skeleton" aria-busy="true" aria-label={copy.nav.loading}>
        <span className="sk-title" />
        <span className="sk-line" />
        <span className="sk-block" />
      </div>
    );
  }

  const current = climb.rungs.find((r) => r.id === climb.current);
  const mood: KnoxMood = climb.solid === climb.rungs.length ? 'impressed' : current?.status === 'todo' ? 'disappointed' : 'smug';

  return (
    <div className="climb">
      <header className="page-header">
        <div className="grow">
          <p className="kicker"><MountainIcon /> {copy.climb.summary(climb.solid, climb.rungs.length)}</p>
          <h1>{copy.climb.title}</h1>
        </div>
      </header>
      <KnoxSays mood={mood}>
        {copy.climb.lead}
        {current && (
          <>
            {' '}
            <strong>{copy.climb.youAreHere}: {copy.climb.rungs[current.id].title}.</strong>
          </>
        )}
      </KnoxSays>

      <ol className="climb-list">
        {climb.rungs.map((r, i) => {
          const here = r.id === climb.current;
          const text = copy.climb.rungs[r.id];
          return (
            <li key={r.id} className={`climb-rung ${r.status}${here ? ' here' : ''}`} style={{ '--i': i } as CSSProperties}>
              <span className="climb-num" aria-hidden>{r.status === 'solid' ? <CheckIcon /> : i + 1}</span>
              <div className="climb-body">
                <div className="climb-head">
                  <h2>{text.title}</h2>
                  <span className={`climb-status ${r.status}`}>{here ? copy.climb.youAreHere : copy.climb.status[r.status]}</span>
                </div>
                <p className="climb-why">{text.why}</p>
                {r.score !== null && (
                  <div className="climb-bar" role="img" aria-label={`${r.score}%`}>
                    <span style={{ width: `${r.score}%` }} />
                  </div>
                )}
                <ul className="climb-evidence">
                  {r.evidence.length ? r.evidence.map((e) => <li key={e}>{e}</li>) : <li className="muted">{copy.climb.noData}</li>}
                </ul>
                <Link to={r.to} className={`btn small ${here ? 'primary' : 'ghost'}`}>
                  {copy.climb.go}
                  <ArrowRightIcon />
                </Link>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
