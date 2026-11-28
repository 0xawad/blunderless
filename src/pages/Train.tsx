// Train: every drill in one place, with the one Knox would pick first.
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { copy } from '../copy';
import { getSetting } from '../srs/db';
import { readBests, topBest } from '../train/free';
import { useCoach } from '../coach';
import { KnoxSays } from '../components/Knox';
import { ArrowRightIcon, BoltIcon, BookIcon, CrownIcon, DumbbellIcon, MountainIcon, PuzzleIcon } from '../components/icons';
import { ClimbMeter, useClimb } from '../components/ClimbMeter';

export function Train() {
  const coach = useCoach();
  const climb = useClimb(coach);
  const best = useLiveQuery(async () => topBest(readBests(await getSetting('freeBest'))), [], 0);
  const { counts } = coach;

  // Knox's pick: the habit you are on in the Climb, else today's next step.
  const rung = climb?.rungs.find((r) => r.id === climb.current);
  const pickTo = rung?.to ?? coach.plan?.next?.to ?? '/free';
  const pickTitle = rung ? copy.climb.rungs[rung.id].title : coach.plan?.next?.title ?? copy.free.title;
  const pickWhy = rung ? copy.climb.rungs[rung.id].why : copy.free.lead;

  return (
    <div className="train">
      <header className="page-header">
        <div className="grow">
          <p className="kicker"><DumbbellIcon /> {copy.nav.train}</p>
          <h1>{copy.train.title}</h1>
          <p className="lead">{copy.train.lead}</p>
        </div>
      </header>

      <KnoxSays
        action={
          <Link to={pickTo} className="btn primary">
            {pickTitle}
            <ArrowRightIcon />
          </Link>
        }
      >
        <strong>{copy.train.recommended}:</strong> {pickWhy}
      </KnoxSays>

      <div className="train-grid">
        <Link to="/free" className="train-tile hero">
          <span className="train-icon"><BoltIcon /></span>
          <span className="train-text">
            <strong>{copy.free.title}</strong>
            <span>{copy.train.freeSub}</span>
          </span>
          {best > 0 && (
            <span className="train-stat">
              <span className="kicker">{copy.free.best}</span>
              <b className="num">{best}</b>
            </span>
          )}
        </Link>
        <Link to="/puzzles" className="train-tile">
          <span className="train-icon"><PuzzleIcon /></span>
          <span className="train-text">
            <strong>{copy.nav.puzzles}</strong>
            <span>{copy.train.puzzlesSub(counts.puzzlesDue)}</span>
          </span>
          {counts.puzzlesDue > 0 && <span className="count">{counts.puzzlesDue}</span>}
        </Link>
        <Link to="/openings" className="train-tile">
          <span className="train-icon"><BookIcon /></span>
          <span className="train-text">
            <strong>{copy.nav.openings}</strong>
            <span>{copy.train.openingsSub(counts.linesDue)}</span>
          </span>
          {counts.linesDue > 0 && <span className="count">{counts.linesDue}</span>}
        </Link>
        <Link to="/endgames" className="train-tile">
          <span className="train-icon"><CrownIcon /></span>
          <span className="train-text">
            <strong>{copy.nav.endgames}</strong>
            <span>{copy.train.endgamesSub}</span>
          </span>
        </Link>
        <Link to="/climb" className="train-tile wide">
          <span className="train-icon"><MountainIcon /></span>
          <span className="train-text">
            <strong>{copy.climb.title}</strong>
            <span>{climb ? copy.climb.summary(climb.solid, climb.rungs.length) : copy.train.climbSub}</span>
          </span>
          {climb && <ClimbMeter climb={climb} />}
        </Link>
      </div>
    </div>
  );
}
