// You: your climb, the numbers that matter, the coach's voice, installing the app.
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { copy } from '../copy';
import { getSetting } from '../srs/db';
import { readBests, topBest } from '../train/free';
import { useCoach } from '../coach';
import { KnoxAvatar, KnoxSays } from '../components/Knox';
import { RoastPicker } from '../components/RoastPicker';
import { InstallCard } from '../components/InstallCard';
import { ArrowRightIcon, GearIcon, TrendIcon, UserIcon } from '../components/icons';
import { ClimbMeter, useClimb } from '../components/ClimbMeter';

export function You() {
  const coach = useCoach();
  const climb = useClimb(coach);
  const names = useLiveQuery(async () => ({
    chesscom: await getSetting<string>('username'),
    lichess: await getSetting<string>('lichessUsername'),
    freeBest: topBest(readBests(await getSetting('freeBest'))),
  }), []);
  const { counts, streak } = coach;
  const name = names?.chesscom ?? names?.lichess;
  const current = climb?.rungs.find((r) => r.id === climb.current);

  return (
    <div className="you">
      <header className="you-head">
        <div className="you-avatar" aria-hidden>{name ? name.slice(0, 1).toUpperCase() : <UserIcon />}</div>
        <div>
          <p className="kicker">{copy.nav.you}</p>
          <h1>{name ?? copy.today.hello(null)}</h1>
          <p className="muted">
            {[names?.chesscom && `Chess.com · ${names.chesscom}`, names?.lichess && `Lichess · ${names.lichess}`].filter(Boolean).join('   ') || copy.today.account.none}
          </p>
        </div>
      </header>

      <div className="you-stats">
        <div className="you-stat">
          <span className="kicker">{copy.progress.streak}</span>
          <strong className="num">{streak}</strong>
        </div>
        <div className="you-stat">
          <span className="kicker">{copy.puzzles.title}</span>
          <strong className="num">{counts.puzzleRating}</strong>
        </div>
        <div className="you-stat">
          <span className="kicker">{copy.progress.lines}</span>
          <strong className="num">{counts.linesKnown}<small>/{counts.linesTotal}</small></strong>
        </div>
        <div className="you-stat">
          <span className="kicker">{copy.free.title}</span>
          <strong className="num">{names?.freeBest ?? 0}</strong>
        </div>
      </div>

      <Link to="/climb" className="you-climb">
        <div className="you-climb-text">
          <span className="kicker">{copy.climb.title}</span>
          <strong>{current ? `${copy.climb.youAreHere}: ${copy.climb.rungs[current.id].title}` : climb ? copy.climb.summary(climb.solid, climb.rungs.length) : copy.train.climbSub}</strong>
        </div>
        {climb && <ClimbMeter climb={climb} />}
        <ArrowRightIcon className="chev" />
      </Link>

      <InstallCard />

      <section className="you-section">
        <div className="section-head">
          <h2>{copy.you.coachCard}</h2>
        </div>
        <div className="you-coach">
          <KnoxAvatar size={56} />
          <div>
            <strong>{copy.knox.title}</strong>
            <p className="muted">{copy.knox.bio}</p>
          </div>
        </div>
        <h3 className="you-sub">{copy.roast.title}</h3>
        <p className="muted small">{copy.roast.hint}</p>
        <RoastPicker />
      </section>

      <nav className="you-links" aria-label={copy.nav.you}>
        <Link to="/stats" className="you-link">
          <TrendIcon />
          <span>
            <strong>{copy.you.report}</strong>
            <span className="muted small">{copy.you.reportSub}</span>
          </span>
          <ArrowRightIcon className="chev" />
        </Link>
        <Link to="/settings" className="you-link">
          <GearIcon />
          <span>
            <strong>{copy.you.settings}</strong>
            <span className="muted small">{copy.settings.accounts} · {copy.settings.boardTitle} · {copy.settings.data}</span>
          </span>
          <ArrowRightIcon className="chev" />
        </Link>
      </nav>

      <KnoxSays size="sm" mood="smug" label={false}>{copy.knox.motto}</KnoxSays>
    </div>
  );
}
