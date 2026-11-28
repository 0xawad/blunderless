import { lazy, Suspense, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, liveCards, statusOf } from './srs/db';
import { copy } from './copy';
import { ToastProvider } from './components/Toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  BoltIcon,
  BookIcon,
  CrownIcon,
  DumbbellIcon,
  GamesIcon,
  GearIcon,
  MountainIcon,
  PlayIcon,
  PuzzleIcon,
  SoundOffIcon,
  SoundOnIcon,
  TodayIcon,
  TrendIcon,
  UserIcon,
} from './components/icons';
import { EmptyState } from './components/ui';
import { KnoxAvatar } from './components/Knox';
import { ThemeToggle } from './components/ThemeToggle';
import { setPrefs, usePrefs, useRoast } from './prefs';
import { haptic, play, unlockAudio } from './sound';
import { protectStorage } from './storage';
import { QueueNotifier } from './components/QueueStatus';
import { useQueue } from './games/queue';
import { Home } from './pages/Home';
import { Welcome } from './pages/Welcome';
import { Openings } from './pages/Openings';
import { RepertoirePage } from './pages/RepertoirePage';
import { Learn } from './pages/Learn';
import { DrillPage } from './pages/DrillPage';
import { Settings } from './pages/Settings';
import { Train } from './pages/Train';
import { You } from './pages/You';

// Engine-heavy pages load on demand.
const Games = lazy(() => import('./pages/Games').then((m) => ({ default: m.Games })));
const GameReview = lazy(() => import('./pages/GameReview').then((m) => ({ default: m.GameReview })));
const Puzzles = lazy(() => import('./pages/Puzzles').then((m) => ({ default: m.Puzzles })));
const Play = lazy(() => import('./pages/Play').then((m) => ({ default: m.Play })));
const Stats = lazy(() => import('./pages/Stats').then((m) => ({ default: m.Stats })));
const OpeningMap = lazy(() => import('./pages/OpeningMap').then((m) => ({ default: m.OpeningMap })));
const Endgames = lazy(() => import('./pages/Endgames').then((m) => ({ default: m.Endgames })));
const FreeStuff = lazy(() => import('./pages/FreeStuff').then((m) => ({ default: m.FreeStuff })));
const Climb = lazy(() => import('./pages/Climb').then((m) => ({ default: m.Climb })));

// Which section a path belongs to, for the tab title. The router ignores
// case and a trailing slash, so these do too. Keep in step with the <Routes> below.
const sections = (): [RegExp, string][] => [
  [/^\/$/, copy.nav.today],
  [/^\/welcome\/?$/i, copy.nav.welcome],
  [/^\/train\/?$/i, copy.nav.train],
  [/^\/free\/?$/i, copy.nav.free],
  [/^\/(?:openings(?:\/[^/]+(?:\/map)?)?|drill|learn\/[^/]+\/[^/]+)\/?$/i, copy.nav.openings],
  [/^\/puzzles\/?$/i, copy.nav.puzzles],
  [/^\/endgames\/?$/i, copy.nav.endgames],
  [/^\/play\/?$/i, copy.nav.play],
  [/^\/games(?:\/[^/]+)?\/?$/i, copy.nav.games],
  [/^\/(?:stats|progress)\/?$/i, copy.nav.progress],
  [/^\/climb\/?$/i, copy.climb.title],
  [/^\/you\/?$/i, copy.nav.you],
  [/^\/settings\/?$/i, copy.nav.settings],
];
const titleFor = (pathname: string) => copy.nav.pageTitle(sections().find(([path]) => path.test(pathname))?.[1] ?? copy.notFoundTitle);

/** Training and review screens: on phones the board gets the tab bar's space (.focus-mode in shell.css). */
const FOCUS_ROUTES = /^\/(?:learn\/[^/]+\/[^/]+|drill|games\/[^/]+|openings\/[^/]+\/map)\/?$/i;

/** Which of the five sections a path lives in. */
const TRAIN_PATHS = /^\/(?:train|free|puzzles|endgames|openings|drill|learn)(?:\/|$)/i;
const YOU_PATHS = /^\/(?:you|climb|stats|progress|settings)(?:\/|$)/i;

/**
 * Keeps the document in step with the route: the tab title, focus mode, and
 * where the scroll position and keyboard focus land after a navigation.
 */
function RouteSync({ pathname }: { pathname: string }) {
  const previous = useRef(pathname);

  useLayoutEffect(() => {
    document.title = titleFor(pathname);
    document.documentElement.classList.toggle('focus-mode', FOCUS_ROUTES.test(pathname));
  }, [pathname]);
  useLayoutEffect(() => () => document.documentElement.classList.remove('focus-mode'), []);

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    window.scrollTo({ top: 0, behavior: 'instant' });
    const main = document.getElementById('main');
    if (main && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
  }, [pathname]);

  return null;
}

function Skeleton() {
  return (
    <div className="skeleton" role="status" aria-busy="true" aria-label={copy.nav.loading}>
      <span className="sk-title" />
      <span className="sk-line" />
      <span className="sk-block" />
    </div>
  );
}

/** Counts shown as badges in the nav. */
function useDueCounts() {
  return useLiveQuery(async () => {
    const [cards, puzzles] = await Promise.all([liveCards(), db.puzzles.where('card.due').belowOrEqual(new Date()).count()]);
    return { drill: cards.filter((c) => statusOf(c) === 'due').length, puzzles };
  }, []);
}

interface NavEntry {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
  count?: number;
  countLabel?: (n: number) => string;
  /** Lit for these paths too. */
  match?: RegExp;
}

const navName = (e: NavEntry) => (e.count && e.countLabel ? copy.nav.withCount(e.label, e.countLabel(e.count)) : e.label);

function Count({ n }: { n?: number }) {
  return n ? (
    <span className="count" aria-hidden>
      {n > 99 ? '99+' : n}
    </span>
  ) : null;
}

function Item({ entry, pathname }: { entry: NavEntry; pathname: string }) {
  const extra = entry.match?.test(pathname);
  return (
    <NavLink
      to={entry.to}
      end={entry.end}
      className={({ isActive }) => `rail-item${isActive || extra ? ' active' : ''}`}
      title={entry.label}
      aria-label={navName(entry)}
    >
      {entry.icon}
      <span className="label">{entry.label}</span>
      <Count n={entry.count} />
    </NavLink>
  );
}

function SoundButton({ className = 'iconbtn' }: { className?: string }) {
  const prefs = usePrefs();
  const label = prefs.sound ? copy.nav.soundOff : copy.nav.soundOn;
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        setPrefs({ sound: !prefs.sound });
        if (!prefs.sound) {
          unlockAudio();
          play('move');
        }
      }}
      aria-label={label}
      title={label}
    >
      {prefs.sound ? <SoundOnIcon /> : <SoundOffIcon />}
    </button>
  );
}

/** Background analysis progress, visible from every page while it runs. */
function RailQueue() {
  const q = useQueue();
  if (!q.running) return null;
  const pct = Math.round(((q.done + q.progress) / Math.max(1, q.total)) * 100);
  return (
    <Link to="/games" className="rail-queue">
      <strong>{copy.nav.analysing}</strong>
      <span role="status">{copy.nav.analysingCount(Math.min(q.done + 1, q.total), q.total)}</span>
      <div className="progress" aria-hidden><span style={{ width: `${pct}%` }} /></div>
    </Link>
  );
}

/** The volt pill behind the active phone tab. It slides from tab to tab instead of jumping. */
function TabPill({ pathname }: { pathname: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const pill = ref.current;
    const place = () => {
      const active = pill?.parentElement?.querySelector<HTMLElement>('a.active');
      if (!pill) return;
      if (!active) {
        pill.style.opacity = '0';
        return;
      }
      pill.style.opacity = '1';
      pill.style.width = `${active.offsetWidth}px`;
      pill.style.transform = `translateX(${active.offsetLeft}px)`;
    };
    place();
    // Only animate moves after the first placement, so it doesn't fly in on load.
    const id = requestAnimationFrame(() => pill?.classList.add('ready'));
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('resize', place);
    };
  }, [pathname]);
  return <span ref={ref} className="mtab-pill" aria-hidden />;
}

function Brand() {
  return (
    <NavLink to="/" className="brand" aria-label={copy.brand}>
      <KnoxAvatar size={34} />
      <span className="brand-words">
        <span className="brand-name">{copy.brand}</span>
        <span className="brand-motto">{copy.knox.motto}</span>
      </span>
    </NavLink>
  );
}

function NotFound() {
  return (
    <EmptyState center icon={<KnoxAvatar mood="disappointed" size={72} />} title={copy.notFoundTitle} actions={<Link to="/" className="btn primary">{copy.notFoundCta}</Link>}>
      {copy.notFound}
    </EmptyState>
  );
}

/** `roast` is unused here: it is in the props so a new roast level re-renders the shell. */
function Shell(_props: { roast: string }) {
  const onboarded = useLiveQuery(async () => (await db.settings.get('onboarded'))?.value === true, [], null);
  const { pathname } = useLocation();
  const due = useDueCounts();

  // Once you have progress worth keeping, ask the browser not to evict it.
  const hasProgress = useLiveQuery(async () => (await db.cards.count()) + (await db.attempts.count()) > 0, [], false);
  useEffect(() => {
    if (hasProgress) void protectStorage();
  }, [hasProgress]);

  if (onboarded === null) return null;
  if (!onboarded && pathname !== '/welcome') return <Navigate to="/welcome" replace />;
  if (onboarded && pathname === '/welcome') return <Navigate to="/" replace />;

  const today: NavEntry = { to: '/', label: copy.nav.today, icon: <TodayIcon />, end: true };
  const train: NavEntry = {
    to: '/train',
    label: copy.nav.train,
    icon: <DumbbellIcon />,
    match: TRAIN_PATHS,
    count: (due?.drill ?? 0) + (due?.puzzles ?? 0),
    countLabel: (n) => copy.today.focusDue(n),
  };
  const free: NavEntry = { to: '/free', label: copy.nav.free, icon: <BoltIcon /> };
  const puzzles: NavEntry = { to: '/puzzles', label: copy.nav.puzzles, icon: <PuzzleIcon />, count: due?.puzzles, countLabel: copy.nav.puzzlesDue };
  const openings: NavEntry = { to: '/openings', label: copy.nav.openings, icon: <BookIcon />, count: due?.drill, countLabel: copy.nav.linesDue, match: /^\/(?:drill|learn)(?:\/|$)/i };
  const endgames: NavEntry = { to: '/endgames', label: copy.nav.endgames, icon: <CrownIcon /> };
  const playE: NavEntry = { to: '/play', label: copy.nav.play, icon: <PlayIcon /> };
  const games: NavEntry = { to: '/games', label: copy.nav.games, icon: <GamesIcon /> };
  const climb: NavEntry = { to: '/climb', label: copy.nav.climb, icon: <MountainIcon /> };
  const report: NavEntry = { to: '/stats', label: copy.nav.progress, icon: <TrendIcon /> };
  const you: NavEntry = { to: '/you', label: copy.nav.you, icon: <UserIcon />, match: YOU_PATHS };
  const settings: NavEntry = { to: '/settings', label: copy.nav.settings, icon: <GearIcon /> };

  return (
    <ToastProvider>
      <QueueNotifier />
      <RouteSync pathname={pathname} />
      <a href="#main" className="skip">{copy.nav.skip}</a>
      <div className={`app${onboarded ? '' : ' bare'}`}>
        {onboarded && (
          <>
            <aside className="rail">
              <Brand />
              <nav aria-label={copy.nav.main} className="rail-nav">
                <Item entry={today} pathname={pathname} />
                <NavLink to="/train" end className={({ isActive }) => `rail-group link${isActive ? ' active' : ''}`}>{copy.nav.groupTrain}</NavLink>
                <span className="rail-compact"><Item entry={{ ...train, count: undefined, match: undefined, end: true }} pathname={pathname} /></span>
                <Item entry={free} pathname={pathname} />
                <Item entry={puzzles} pathname={pathname} />
                <Item entry={openings} pathname={pathname} />
                <Item entry={endgames} pathname={pathname} />
                <p className="rail-group">{copy.nav.groupPlay}</p>
                <Item entry={playE} pathname={pathname} />
                <Item entry={games} pathname={pathname} />
                <NavLink to="/you" end className={({ isActive }) => `rail-group link${isActive ? ' active' : ''}`}>{copy.nav.you}</NavLink>
                <span className="rail-compact"><Item entry={{ ...you, match: undefined, end: true }} pathname={pathname} /></span>
                <Item entry={climb} pathname={pathname} />
                <Item entry={report} pathname={pathname} />
                <Item entry={settings} pathname={pathname} />
              </nav>
              <div className="rail-spacer" />
              <RailQueue />
              <div className="rail-foot">
                <SoundButton />
                <ThemeToggle />
              </div>
            </aside>

            <header className="mbar">
              <Brand />
              <div className="mbar-actions">
                <SoundButton />
                <ThemeToggle />
              </div>
            </header>
          </>
        )}

        <main id="main" className="main" tabIndex={-1}>
          <div className="main-inner">
            <ErrorBoundary resetKey={pathname}>
              <Suspense fallback={<Skeleton />}>
                <div className="page" key={pathname}>
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/welcome" element={<Welcome />} />
                    <Route path="/train" element={<Train />} />
                    <Route path="/free" element={<FreeStuff />} />
                    <Route path="/openings" element={<Openings />} />
                    <Route path="/openings/:repId" element={<RepertoirePage />} />
                    <Route path="/openings/:repId/map" element={<OpeningMap />} />
                    <Route path="/learn/:repId/:index" element={<Learn />} />
                    <Route path="/drill" element={<DrillPage />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/games" element={<Games />} />
                    <Route path="/games/:id" element={<GameReview />} />
                    <Route path="/puzzles" element={<Puzzles />} />
                    <Route path="/play" element={<Play />} />
                    <Route path="/stats" element={<Stats />} />
                    <Route path="/progress" element={<Navigate to="/stats" replace />} />
                    <Route path="/climb" element={<Climb />} />
                    <Route path="/you" element={<You />} />
                    <Route path="/endgames" element={<Endgames />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </div>
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>

        {onboarded && (
          <nav className="mtabs" aria-label={copy.nav.main}>
            <TabPill pathname={pathname} />
            {[today, train, playE, games, you].map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                aria-label={navName(l)}
                onClick={() => haptic('tap')}
                className={({ isActive }) => (isActive || l.match?.test(pathname) ? 'active' : '')}
              >
                <span className="mtab-icon">
                  {l.icon}
                  <Count n={l.count} />
                </span>
                <span className="mtab-label">{l.label}</span>
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </ToastProvider>
  );
}

/**
 * Re-renders everything from the root when the roast level changes, so every
 * screen reads the new voice. A re-render, not a remount: the page keeps its
 * state, scroll position and focus.
 */
function Voice() {
  const roast = useRoast();
  return <Shell roast={roast} />;
}

export function App() {
  return (
    <BrowserRouter>
      <Voice />
    </BrowserRouter>
  );
}
