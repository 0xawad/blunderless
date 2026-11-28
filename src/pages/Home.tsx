// Today: Knox's briefing. One headline from your own numbers, an ordered plan,
// and what your games say. Not a dashboard.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { copy, pick } from '../copy';
import { getSetting } from '../srs/db';
import { repertoires } from '../repertoire';
import { Callout, LineMeter, lineCounts, useCards } from '../components/ui';
import { ArrowRightIcon, BoltIcon, BookIcon, CheckIcon, CrownIcon, FlameIcon, GamesIcon, MountainIcon, PlayIcon, PuzzleIcon, SwordsIcon, TargetIcon } from '../components/icons';
import { useFocus } from '../focus';
import { backupDue, download, markBackedUp, snoozeBackup } from '../storage';
import { exportBackup } from '../srs/backup';
import { QueueStatus } from '../components/QueueStatus';
import { useSavedGame } from '../play/saved';
import { exampleUrl, useCoach, type PlanKind } from '../coach';
import { KnoxSays, type KnoxMood } from '../components/Knox';
import { confetti } from '../components/confetti';
import { play } from '../sound';
import { ClimbMeter, useClimb } from '../components/ClimbMeter';

const STEP_ICON: Record<PlanKind, ReactNode> = {
  drill: <BookIcon />,
  learn: <BookIcon />,
  spar: <SwordsIcon />,
  mistakes: <TargetIcon />,
  puzzles: <PuzzleIcon />,
  review: <GamesIcon />,
  endgame: <CrownIcon />,
  import: <GamesIcon />,
  play: <PlayIcon />,
};

function BackupNudge() {
  const [due, setDue] = useState(false);
  useEffect(() => {
    let alive = true;
    backupDue().then((d) => alive && setDue(d));
    return () => {
      alive = false;
    };
  }, []);
  if (!due) return null;
  const save = async () => {
    download(await exportBackup(), `blunderless-${new Date().toISOString().slice(0, 10)}.json`);
    await markBackedUp();
    setDue(false);
  };
  return (
    <Callout
      actions={
        <>
          <button className="btn small primary" onClick={save}>{copy.settings.backupNow}</button>
          <button className="btn small quiet" onClick={() => snoozeBackup().then(() => setDue(false))}>{copy.settings.backupLater}</button>
        </>
      }
    >
      {copy.settings.backupNudge}
    </Callout>
  );
}

function PlanSkeleton() {
  return (
    <div className="skeleton" aria-busy="true" aria-label={copy.nav.loading}>
      <span className="sk-title" />
      <span className="sk-line" />
      <span className="sk-block" />
      <span className="sk-block short" />
    </div>
  );
}

export function Home() {
  const coach = useCoach();
  const climb = useClimb(coach);
  const cards = useCards();
  const focus = useFocus();
  // null = loaded and not set; undefined = still loading.
  const username = useLiveQuery(async () => (await getSetting<string>('username')) ?? (await getSetting<string>('lichessUsername')) ?? null, []);
  const savedGame = useSavedGame();
  const [greeting] = useState(() => pick(copy.home.greetings));
  const allDoneNow = !!coach.plan && coach.plan.steps.length > 0 && coach.plan.doneCount === coach.plan.steps.length;
  // The day's plan done: confetti, once a day.
  useEffect(() => {
    if (!allDoneNow) return;
    const today = new Date().toDateString();
    try {
      if (localStorage.getItem('confettiDay') === today) return;
    } catch {
      return;
    }
    const id = window.setTimeout(() => {
      // Marked as seen only once it actually plays.
      try {
        localStorage.setItem('confettiDay', today);
      } catch {
        /* storage blocked: it may show again, which is fine */
      }
      confetti();
      play('best');
    }, 500);
    return () => window.clearTimeout(id);
  }, [allDoneNow]);

  const plan = coach.plan;
  if (coach.loading || !plan || !focus || username === undefined) return <PlanSkeleton />;

  const { profile, counts, streak } = coach;
  const total = plan.steps.length;
  const next = plan.next;
  const allDone = total > 0 && plan.doneCount === total;
  const focused = repertoires.filter((r) => focus.includes(r.id));
  const weak = profile?.top ?? [];
  const enoughGames = (profile?.sample.window ?? 0) >= 8;
  const mood: KnoxMood = allDone ? 'impressed' : weak.length > 0 ? 'disappointed' : 'smug';
  const pct = total ? (plan.doneCount / total) * 100 : 0;

  return (
    <div className="today">
      <div className="today-main">
      <header className="today-head">
        <div className="today-hello">
          <p className="kicker">{copy.today.hello(username)}</p>
          <span className={`streak-chip${streak ? ' on' : ''}`}>
            <FlameIcon />
            {copy.today.streak(streak)}
          </span>
        </div>
        <h1>{greeting}</h1>
      </header>

      <KnoxSays size="lg" mood={mood} className="today-take">
        {plan.headline}
      </KnoxSays>

      <div className="today-notices">
        <QueueStatus />
        {savedGame && (
          <Callout tone="brand" actions={<Link to="/play" className="btn small primary">{copy.today.resume}</Link>}>
            <strong>{copy.play.resumeHome}.</strong>{' '}
            {copy.play.resumeSub(savedGame.moves.length, copy.play.levels[savedGame.setup.level] ?? '', savedGame.color)}
          </Callout>
        )}
        <BackupNudge />
      </div>

      <section className="plan-card" aria-label={copy.today.planLabel}>
        <div className="plan-top">
          <div className="plan-ring" style={{ '--pct': `${pct}%` } as CSSProperties} role="img" aria-label={copy.today.progress(plan.doneCount, total)}>
            <span className="num">{plan.doneCount}<small>/{total}</small></span>
          </div>
          <div className="plan-meta">
            <h2>{allDone ? copy.today.allDoneTitle : copy.today.title}</h2>
            <span className="muted">{copy.today.minutesLeft(plan.minutes)}</span>
          </div>
          {next ? (
            <Link to={next.to} className="btn primary lg plan-go">
              {plan.doneCount > 0 ? copy.today.continue : copy.today.start}
              <ArrowRightIcon />
            </Link>
          ) : plan.bonus ? (
            <Link to={plan.bonus.to} className="btn ghost lg plan-go">
              {plan.bonus.title}
              <ArrowRightIcon />
            </Link>
          ) : null}
        </div>

        <ol className="plan-steps">
          {plan.steps.map((st, i) => {
            const current = next?.id === st.id;
            return (
              <li key={st.id} className={`${st.done ? 'done' : ''}${current ? ' current' : ''}`} style={{ '--i': i } as CSSProperties}>
                <Link to={st.to} className="plan-step" aria-current={current ? 'step' : undefined}>
                  <span className="plan-num" aria-hidden>{st.done ? <CheckIcon /> : STEP_ICON[st.kind]}</span>
                  <span className="plan-step-main">
                    <strong>{st.title}</strong>
                    <span className="plan-reason">{st.reason}</span>
                  </span>
                  <span className="plan-min">{st.done ? copy.today.doneLabel : copy.today.minutes(st.minutes)}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
      </div>

      <div className="today-side">
      <section className="today-section">
        <div className="section-head">
          <h2>{copy.today.quick}</h2>
        </div>
        <div className="quick-grid">
          <Link to="/free" className="quick-tile volt">
            <BoltIcon />
            <strong>{copy.free.title}</strong>
            <span>{copy.train.freeSub}</span>
          </Link>
          <Link to="/puzzles" className="quick-tile">
            <PuzzleIcon />
            <strong>{copy.nav.puzzles}</strong>
            <span>{copy.train.puzzlesSub(counts.puzzlesDue)}</span>
          </Link>
          <Link to="/play" className="quick-tile">
            <PlayIcon />
            <strong>{copy.nav.play}</strong>
            <span>{copy.home.playSub}</span>
          </Link>
          <Link to="/climb" className="quick-tile">
            <MountainIcon />
            <strong>{copy.climb.title}</strong>
            {climb ? <ClimbMeter climb={climb} /> : <span>{copy.train.climbSub}</span>}
          </Link>
        </div>
      </section>

      <section className="today-section">
        <div className="section-head">
          <div>
            <h2>{copy.today.saysTitle}</h2>
            {enoughGames && profile?.basisText && <p className="muted small">{profile.basisText}</p>}
          </div>
          {enoughGames && <Link to="/stats">{copy.today.allSignals}</Link>}
        </div>
        {!enoughGames ? (
          <div className="says-empty">
            <p>{counts.toAnalyse > 0 && counts.games > 0 ? copy.today.saysEmptyNeedAnalysis(counts.toAnalyse) : copy.today.saysEmptyNoGames}</p>
            <Link to="/games" className="btn ghost">{copy.today.saysCta}</Link>
          </div>
        ) : weak.length === 0 ? (
          <p className="muted">{copy.today.saysClean}</p>
        ) : (
          <ul className="leak-list">
            {weak.map((w) => (
              <li key={w.id} className="leak">
                <div className="leak-head">
                  <strong>{w.title}</strong>
                  <span className="leak-value num">{w.valueText}</span>
                </div>
                <p>{w.evidence}</p>
                <div className="cluster">
                  <Link to={w.action.to} className="btn small primary">{w.action.label}</Link>
                  {w.examples[0] && <Link to={exampleUrl(w.examples[0])} className="btn small quiet">{copy.today.example}</Link>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {focused.length > 0 && (
        <section className="today-section">
          <div className="section-head">
            <h2>{copy.today.focusTitle}</h2>
            <Link to="/openings">{copy.today.focusAll}</Link>
          </div>
          <div className="open-grid">
            {focused.map((r) => {
              const c = lineCounts(r, cards);
              return (
                <Link key={r.id} to={`/openings/${r.id}`} className="open-tile">
                  <span className="kicker">{r.side === 'white' ? copy.rep.asWhite : copy.rep.asBlack}</span>
                  <strong>{r.title}</strong>
                  <LineMeter known={c.known} inProgress={c.learning + c.due} total={c.total} label={copy.today.focusProgress(c.known, c.total)} />
                  <span className="open-foot">
                    <span className="muted small">{copy.today.focusProgress(c.known, c.total)}</span>
                    {c.due > 0 && <span className="badge due">{copy.today.focusDue(c.due)}</span>}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
      </div>
    </div>
  );
}
