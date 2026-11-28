// The Climb: the habits between you and 1500, in order, with where you stand
// on each. Logic: src/coach/climb.ts.
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { copy } from '../copy';
import { useCoach } from '../coach';
import { useClimb } from '../components/ClimbMeter';
import { KnoxSays, type KnoxMood } from '../components/Knox';
import { ArrowRightIcon, CheckIcon, MountainIcon } from '../components/icons';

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
