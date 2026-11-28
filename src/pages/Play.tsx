import { useCallback, useEffect, useRef, useState } from 'react';
import { BoardRow, Stage, StageBoard, StageControls, StagePanel } from '../components/Stage';
import { BulbIcon, FlipIcon, StepFirstIcon, StepLastIcon, StepNextIcon, StepPrevIcon, UndoIcon } from '../components/icons';
import { San } from '../components/San';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { copy, pick } from '../copy';
import { PageHeader } from '../components/ui';
import { confetti } from '../components/confetti';
import { Board, BoardOverlay } from '../chess/Board';
import { playUci, uciToSan } from '../chess/game';
import { guardCheck, type GuardWarning } from '../chess/guard';
import { getEngine, scoreToCp, winPct, type SearchOptions } from '../engine/engine';
import { db } from '../srs/db';
import { withBook } from '../games/store';
import { useToast } from '../components/Toast';
import { setPrefs, usePrefs } from '../prefs';
import { PlayerBar } from '../components/PlayerBar';
import { clearSavedGame, saveGame, useSavedGame, type SavedGame } from '../play/saved';
import { loadOpenings, nameOpening } from '../games/openings';
import { play as sfx } from '../sound';
import { bookReply, drawAnswer } from '../play/opening';

// The bottom three use Skill Level (Stockfish can't limit itself below 1320
// Elo), so their ratings are rough. The rest use UCI_Elo, which is calibrated.
const LEVELS: SearchOptions[] = [
  { skill: 0, depth: 1 },
  { skill: 3, depth: 3 },
  { skill: 6, depth: 5 },
  { elo: 1400, movetime: 500 },
  { elo: 1700, movetime: 600 },
  { elo: 2000, movetime: 700 },
];
const SETUP_KEY = 'play-setup';
const readSetup = (): Partial<Setup> => {
  try {
    return JSON.parse(localStorage.getItem(SETUP_KEY) ?? '{}');
  } catch {
    return {};
  }
};
const COACH_DEPTH = 10;
const TIMES = [
  { label: 'Untimed', base: 0, inc: 0 },
  { label: '3 + 2', base: 180, inc: 2 },
  { label: '5 + 3', base: 300, inc: 3 },
  { label: '10 + 0', base: 600, inc: 0 },
  { label: '15 + 10', base: 900, inc: 10 },
];

interface Setup {
  level: number;
  time: number;
  color: 'white' | 'black' | 'random';
  guard: boolean;
  cct: boolean;
  /** The engine answers from your repertoire while the position is in it. Absent in older saves, which means on. */
  book?: boolean;
}

type Verdict = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';
const VERDICT_MARK: Record<Verdict, string> = { best: '', good: '', inaccuracy: '?!', mistake: '?', blunder: '??' };

export function Play() {
  const [params] = useSearchParams();
  const startFen = params.get('fen') ?? undefined;
  const [setup, setSetupState] = useState<Setup>(() => {
    const saved = readSetup();
    return {
      level: typeof saved.level === 'number' && saved.level >= 0 && saved.level < LEVELS.length ? saved.level : 1,
      time: typeof saved.time === 'number' && saved.time >= 0 && saved.time < TIMES.length ? saved.time : 0,
      color: params.get('color') === 'black' ? 'black' : params.get('color') === 'white' ? 'white' : (saved.color ?? 'white'),
      guard: saved.guard ?? true,
      cct: saved.cct ?? false,
      book: saved.book ?? true,
    };
  });
  const setSetup = (s: Setup) => {
    setSetupState(s);
    try {
      localStorage.setItem(SETUP_KEY, JSON.stringify(s));
    } catch {
      /* private mode */
    }
  };
  const [game, setGame] = useState<{ color: 'white' | 'black'; n: number; resume?: SavedGame } | null>(null);
  const saved = useSavedGame();

  if (game) {
    return (
      <PlayGame
        key={game.n}
        setup={game.resume ? { ...game.resume.setup, color: game.resume.color } : setup}
        color={game.color}
        startFen={game.resume ? game.resume.startFen : startFen}
        resume={game.resume}
        onNew={() => {
          clearSavedGame();
          setGame(null);
        }}
        onRematch={() => {
          clearSavedGame();
          // Same opponent and clock, other colour, as over the board.
          setGame({ color: game.color === 'white' ? 'black' : 'white', n: Date.now() });
        }}
      />
    );
  }

  const valid = (() => {
    if (!startFen) return true;
    try {
      new Chess(startFen);
      return true;
    } catch {
      return false;
    }
  })();

  return (
    <>
      <PageHeader title={copy.play.title} lead={startFen && valid ? copy.play.fromLine : copy.play.lead} />
      {saved && !startFen && (
        <section className="card resume">
          <div>
            <strong>{copy.play.resumeTitle}</strong>
            <div className="muted small">{copy.play.resumeSub(saved.moves.length, copy.play.levels[saved.setup.level] ?? '', saved.color)}</div>
          </div>
          <div className="row">
            <button className="btn primary" onClick={() => { window.scrollTo({ top: 0 }); setGame({ color: saved.color, n: Date.now(), resume: saved }); }}>{copy.play.resume}</button>
            <button className="btn ghost" onClick={clearSavedGame}>{copy.play.discard}</button>
          </div>
        </section>
      )}
      <section className="card setup">
        <p className="kicker setup-label" id="lbl-level">{copy.play.level}</p>
        <div className="segmented level-grid" role="group" aria-labelledby="lbl-level">
          {copy.play.levels.map((name, i) => (
            <button key={name} className={`level ${setup.level === i ? 'on' : ''}`} aria-pressed={setup.level === i} onClick={() => setSetup({ ...setup, level: i })}>
              <span>{name}</span>
              <small>{copy.play.levelElo[i]}</small>
            </button>
          ))}
        </div>

        <p className="kicker setup-label" id="lbl-time">{copy.play.time}</p>
        <div className="segmented" role="group" aria-labelledby="lbl-time">
          {TIMES.map((t, i) => (
            <button key={t.label} className={setup.time === i ? 'on' : ''} aria-pressed={setup.time === i} onClick={() => setSetup({ ...setup, time: i })}>
              {t.label}
            </button>
          ))}
        </div>

        <p className="kicker setup-label" id="lbl-color">{copy.play.color}</p>
        <div className="segmented" role="group" aria-labelledby="lbl-color">
          {(['white', 'black', 'random'] as const).map((c) => (
            <button key={c} className={setup.color === c ? 'on' : ''} onClick={() => setSetup({ ...setup, color: c })}>
              {c !== 'random' && <span className={`player-dot ${c}`} aria-hidden />}
              {copy.play.colors[c]}
            </button>
          ))}
        </div>

        <label className="check">
          <input type="checkbox" checked={setup.book !== false} onChange={(e) => setSetup({ ...setup, book: e.target.checked })} />
          <span>
            <strong>{copy.play.book}</strong> <span className="muted">{copy.play.bookHint}</span>
          </span>
        </label>
        <label className="check">
          <input type="checkbox" checked={setup.guard} onChange={(e) => setSetup({ ...setup, guard: e.target.checked })} />
          <span>
            <strong>{copy.play.guard}</strong> <span className="muted">{copy.play.guardHint}</span>
          </span>
        </label>
        <label className="check">
          <input type="checkbox" checked={setup.cct} onChange={(e) => setSetup({ ...setup, cct: e.target.checked })} />
          <span>
            <strong>{copy.play.cct}</strong> <span className="muted">{copy.play.cctHint}</span>
          </span>
        </label>
        <CoachToggle />

        <button
          className="btn primary lg"
          disabled={!valid}
          onClick={() => {
            clearSavedGame();
            window.scrollTo({ top: 0 });
            setGame({
              color: setup.color === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : setup.color,
              n: Date.now(),
            });
          }}
        >
          {copy.play.start}
        </button>
      </section>
    </>
  );
}

function CoachToggle() {
  const prefs = usePrefs();
  return (
    <label className="check">
      <input type="checkbox" checked={prefs.coach} onChange={(e) => setPrefs({ coach: e.target.checked })} />
      <span>
        <strong>{copy.play.coach}</strong> <span className="muted">{copy.play.coachHint}</span>
      </span>
    </label>
  );
}

type Pending = { uci: string; fen: string; warning: GuardWarning };
interface Logged { san: string; color: 'w' | 'b'; verdict?: Verdict; better?: string }
type Side = 'w' | 'b';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function PlayGame({
  setup,
  color,
  startFen,
  resume,
  onNew,
  onRematch,
}: {
  setup: Setup;
  color: 'white' | 'black';
  startFen?: string;
  resume?: SavedGame;
  onNew: () => void;
  onRematch: () => void;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const prefs = usePrefs();
  const [chess] = useState(() => {
    const c = new Chess(startFen);
    for (const u of resume?.moves ?? []) if (!playUci(c, u)) break;
    return c;
  });
  const [fen, setFen] = useState(chess.fen());
  const [last, setLast] = useState<[string, string] | undefined>(() => {
    const m = chess.history({ verbose: true }).at(-1);
    return m ? [m.from, m.to] : undefined;
  });
  const [pending, setPending] = useState<Pending | null>(null);
  const [cct, setCct] = useState([false, false, false]);
  const [saves, setSaves] = useState(resume?.saves ?? 0);
  const [hints, setHints] = useState(resume?.hints ?? 0);
  const [hint, setHint] = useState<{ level: 1 | 2; uci: string } | null>(null);
  const [thinking, setThinking] = useState(false);
  // The coach is grading your last move: undo waits, so it cannot race the engine's reply.
  // A game in progress is a focus screen: on phones the tab bar gives its space to the board.
  useEffect(() => {
    document.documentElement.classList.add('focus-mode');
    return () => document.documentElement.classList.remove('focus-mode');
  }, []);
  const [grading, setGrading] = useState(false);
  // Bumped by every undo, so a verdict that arrives late for an undone move is dropped.
  const undoGen = useRef(0);
  // The engine failed to reply; clocks are frozen until Retry.
  const [stuck, setStuckState] = useState(false);
  const stuckRef = useRef(false);
  const setStuck = (v: boolean) => {
    if (stuckRef.current && !v) clock.current.since = performance.now();
    stuckRef.current = v;
    setStuckState(v);
  };
  const [result, setResult] = useState<'win' | 'loss' | 'draw' | null>(null);
  const [reason, setReason] = useState<'time' | 'resign' | 'agreed' | null>(null);
  // What the engine said to your last draw offer; cleared by the next move.
  const [drawReply, setDrawReply] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [log, setLog] = useState<Logged[]>((resume?.log as Logged[] | undefined) ?? []);
  const [verdict, setVerdict] = useState<{ v: Verdict; san: string; better?: string; quip?: string } | null>(null);
  const [view, setView] = useState<number | null>(null); // ply being looked at; null = live
  const [flipped, setFlipped] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const pre = useRef<{ fen: string; best: string; win: number } | null>(null); // eval before your move
  const alive = useRef(true);
  const resultRef = useRef(result);
  resultRef.current = result;
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  const mine: Side = color === 'white' ? 'w' : 'b';
  const theirs: Side = mine === 'w' ? 'b' : 'w';
  const sign = mine === 'w' ? 1 : -1;
  const sync = () => setFen(chess.fen());
  const myWin = (score: { cp?: number; mate?: number }, turn: Side) =>
    winPct(sign * (turn === 'w' ? 1 : -1) * scoreToCp(score as never));

  // ---- clocks -------------------------------------------------------------
  const tc = TIMES[setup.time] ?? TIMES[0];
  const timed = tc.base > 0;
  const clock = useRef(
    (() => {
      const hist = chess.history({ verbose: true });
      const moved = { w: hist.filter((m) => m.color === 'w').length, b: hist.filter((m) => m.color === 'b').length };
      return {
        w: resume?.clocks.w ?? tc.base * 1000,
        b: resume?.clocks.b ?? tc.base * 1000,
        since: performance.now(),
        moved,
        warned: false,
      };
    })(),
  );
  /** Milliseconds left for a side, counting the running turn. */
  const left = (side: Side) => {
    const c = clock.current;
    const running = timed && !resultRef.current && chess.turn() === side && c.moved[side] > 0;
    return c[side] - (running ? performance.now() - c.since : 0);
  };
  /** Book the time for the move `mover` just made. A side's first move is free, like on Lichess. */
  const punch = (mover: Side) => {
    if (!timed) return;
    const c = clock.current;
    const now = performance.now();
    if (c.moved[mover] > 0) c[mover] = c[mover] - (now - c.since) + tc.inc * 1000;
    c.moved[mover]++;
    c.since = now;
  };

  const finish = useCallback((r: 'win' | 'loss' | 'draw', why: 'time' | 'resign' | 'agreed' | null = null) => {
    if (resultRef.current) return;
    // Book the turn that was running, so the clocks show what was really left.
    const c = clock.current;
    const side = chess.turn() as Side;
    if (timed && c.moved[side] > 0) c[side] = Math.max(0, c[side] - (performance.now() - c.since));
    c.since = performance.now();
    resultRef.current = r;
    setResult(r);
    setReason(why);
    setView(null);
    sfx(r === 'loss' ? 'lose' : r);
    if (r === 'win') window.setTimeout(() => confetti(), 250);
  }, []);

  useEffect(() => {
    if (!timed || result) return;
    const id = window.setInterval(() => {
      if (stuckRef.current) {
        clock.current.since = performance.now(); // frozen: nobody's time runs while the engine is down
        return;
      }
      const side = chess.turn() as Side;
      const ms = left(side);
      if (ms <= 0 && clock.current.moved[side] > 0) {
        clock.current[side] = 0;
        finish(side === mine ? 'loss' : 'win', 'time');
        return;
      }
      if (side === mine && clock.current.moved[mine] > 0) {
        if (!clock.current.warned && ms < 10_000) {
          clock.current.warned = true;
          sfx('tick');
        } else if (clock.current.warned && ms > 15_000) {
          clock.current.warned = false; // increment brought you back; warn again next time
        }
      }
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed, result]);

  // Keep the game on disk so leaving the page (or the app) doesn't lose it.
  useEffect(() => {
    const moves = chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
    if (result || moves.length === 0) {
      // Finished, or undone back to the start: there is nothing to resume.
      clearSavedGame();
      return;
    }
    saveGame({
      v: 1,
      setup: { level: setup.level, time: setup.time, guard: setup.guard, cct: setup.cct },
      color,
      startFen,
      moves,
      clocks: { w: left('w'), b: left('b') },
      log,
      saves,
      hints,
      savedAt: Date.now(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, log, result, saves, hints]);

  // Time spent thinking before you leave counts too: snapshot the clocks on the way out.
  const abandoned = useRef(false);
  const latest = useRef({ log, saves, hints });
  latest.current = { log, saves, hints };
  useEffect(() => {
    const snapshot = () => {
      if (resultRef.current || abandoned.current || !timed) return;
      const moves = chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
      if (!moves.length) return;
      saveGame({
        v: 1,
        setup: { level: setup.level, time: setup.time, guard: setup.guard, cct: setup.cct },
        color,
        startFen,
        moves,
        clocks: { w: left('w'), b: left('b') },
        log: latest.current.log,
        saves: latest.current.saves,
        hints: latest.current.hints,
        savedAt: Date.now(),
      });
    };
    // pagehide is not reliably delivered when a phone backgrounds and later kills the app; visibilitychange is.
    const onHide = () => document.visibilityState === 'hidden' && snapshot();
    window.addEventListener('pagehide', snapshot);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', snapshot);
      document.removeEventListener('visibilitychange', onHide);
      snapshot();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Name the opening as it develops (Chess.com shows this under the moves).
  const [openingName, setOpeningName] = useState<string>();
  useEffect(() => {
    const hist = chess.history({ verbose: true });
    if (hist.length > 30 || startFen) return;
    let alive = true;
    loadOpenings()
      .then((book) => {
        if (!alive) return;
        const o = nameOpening(hist.map((m) => ({ fenAfter: m.after })), book);
        if (o) setOpeningName(o.name);
      })
      .catch(() => undefined);
    return () => void (alive = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen]);

  const checkOver = useCallback(() => {
    if (!chess.isGameOver()) return false;
    if (chess.isCheckmate()) finish(chess.turn() === mine ? 'loss' : 'win');
    else finish('draw');
    return true;
  }, [chess, mine, finish]);

  /** Quietly evaluate your position so hints and the coach have a reference. */
  const prepare = useCallback(async () => {
    const at = chess.fen();
    try {
      const r = await getEngine().search(at, { depth: COACH_DEPTH });
      if (alive.current && chess.fen() === at) pre.current = { fen: at, best: r.bestmove, win: myWin(r.score, chess.turn()) };
    } catch {
      /* hints just won't be available */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chess]);

  const engineMove = useCallback(async () => {
    setStuck(false);
    setThinking(true);
    const t0 = performance.now();
    try {
      // Short on time, the engine plays faster, like a person would.
      const budget = timed ? left(theirs) : Infinity;
      const opts = { ...LEVELS[setup.level] };
      // Depth-limited (weak) levels stay weak; only the timed levels speed up.
      if (budget < 30_000 && opts.movetime) opts.movetime = Math.max(60, Math.min(opts.movetime, budget / 25));
      const at = chess.fen();
      // While the game is still inside your repertoire, the reply comes from it, so you
      // meet the lines you studied. Out of book, the engine thinks for itself.
      const fromBook = setup.book !== false ? bookReply(at, color) : null;
      let r: { bestmove: string };
      if (fromBook) {
        r = { bestmove: fromBook };
      } else {
        try {
          r = await getEngine().search(at, opts);
        } catch {
          r = await getEngine().search(at, opts); // getEngine() respawns a dead worker; one more try
        }
      }
      if (chess.fen() !== at) return; // the position changed under us (undo): this reply is stale
      // A human-ish pause: instant replies feel robotic, long ones feel broken.
      // Openings go quickly, like they do for people who know them.
      const early = chess.history().length < 12 ? 0.45 : 1;
      const want = (timed ? Math.min(2200, Math.max(220, budget / 100)) : rand(380, 850)) * early * rand(0.7, 1.3);
      await sleep(Math.max(0, want - (performance.now() - t0)));
      if (!alive.current || resultRef.current) return;
      const m = r.bestmove ? playUci(chess, r.bestmove) : null;
      if (m) {
        punch(m.color as Side);
        setLast([m.from, m.to]);
        setLog((l) => [...l, { san: m.san, color: m.color }]);
      }
      sync();
      if (!checkOver()) prepare();
    } catch {
      if (alive.current) {
        // Stop the engine's clock: it must not lose on time for a move it never got to make.
        setStuck(true);
        toast(copy.engine.failed, 'bad');
      }
    } finally {
      if (alive.current) setThinking(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chess, setup.level, checkOver, toast, prepare]);

  // Engine opens when you're Black. The ref stops StrictMode's double mount
  // from asking it twice.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    sfx('start');
    if (chess.turn() !== mine && !chess.isGameOver()) engineMove();
    else prepare();
  }, [chess, mine, engineMove, prepare]);

  const commit = async (uci: string) => {
    if (resultRef.current) return;
    const before = pre.current?.fen === chess.fen() ? pre.current : null;
    const m = playUci(chess, uci);
    if (!m) return;
    punch(m.color as Side);
    setLast([m.from, m.to]);
    setPending(null);
    setHint(null);
    setDrawReply(null);
    setCct([false, false, false]);
    setView(null);
    sync();
    const entry: Logged = { san: m.san, color: m.color };
    setLog((l) => [...l, entry]);
    if (checkOver()) return;

    // Coach: grade the move you just played against the pre-move evaluation.
    const played = chess.fen();
    const gen = undoGen.current;
    const grade = async () => {
      if (!prefs.coach || !before) return;
      try {
        const after = await getEngine().search(played, { depth: COACH_DEPTH });
        // An undo since then means this move is no longer in the game.
        if (!alive.current || undoGen.current !== gen) return;
        const drop = before.win - myWin(after.score, played.split(' ')[1] as Side);
        const v: Verdict =
          uci === before.best ? 'best' : drop < 5 ? 'good' : drop < 12 ? 'inaccuracy' : drop < 25 ? 'mistake' : 'blunder';
        const better = v === 'best' || v === 'good' ? undefined : uciToSan(before.fen, before.best);
        const quips = copy.review.knoxOn[v];
        setVerdict({ v, san: m.san, better, quip: quips ? pick(quips) : undefined });
        setLog((l) => l.map((x) => (x === entry ? { ...x, verdict: v, better } : x)));
        if (v === 'blunder') sfx('wrong');
      } catch {
        /* no verdict this time */
      }
    };

    if (timed) {
      // The engine's clock is running: its search goes first, and the verdict follows
      // whenever the engine has a spare moment. Grading never costs it time.
      engineMove();
      void grade();
      return;
    }
    // Untimed: the verdict comes first, so you read it before the reply lands. Undo
    // waits meanwhile, and a position that changed under us cancels the reply.
    setGrading(true);
    await grade();
    if (alive.current) setGrading(false);
    if (chess.fen() !== played || resultRef.current) return;
    engineMove();
  };

  const onMove = (from: string, to: string, promotion?: string) => {
    const probe = new Chess(chess.fen());
    const m = playUci(probe, from + to + (promotion ?? ''));
    if (!m) return sync();
    const uci = from + to + (m.promotion ?? '');
    if (setup.guard) {
      const [w] = guardCheck(probe.fen(), { to: m.to, captured: m.captured });
      if (w) {
        setPending({ uci, fen: probe.fen(), warning: w });
        setLast([from, to]);
        sfx('tick');
        return;
      }
    }
    commit(uci);
  };

  const takeBack = () => {
    setPending(null);
    setSaves((s) => s + 1);
    setLast(undefined);
    sync();
  };

  /** Undo your last move (and the engine's reply if it already came). Untimed games only. */
  const undo = () => {
    if (thinking || grading || result || timed) return;
    undoGen.current++;
    // Take back your last move, plus the engine's reply when it has already answered.
    const n = chess.turn() === mine ? 2 : 1;
    // Nothing of yours to take back (e.g. only the engine's first move is on the board).
    if (chess.history().length < n) return;
    for (let i = 0; i < n; i++) chess.undo();
    setLog((l) => l.slice(0, -n));
    setVerdict(null);
    setHint(null);
    setPending(null);
    setCct([false, false, false]);
    setView(null);
    const prev = chess.history({ verbose: true }).at(-1);
    setLast(prev ? [prev.from, prev.to] : undefined);
    sync();
    if (chess.turn() === mine) prepare();
    else engineMove();
  };

  // Leaving for a new game abandons this one: the unmount snapshot must not save it again.
  const newGame = () => {
    abandoned.current = true;
    onNew();
  };

  const resign = () => {
    if (!confirmResign) {
      setConfirmResign(true);
      window.setTimeout(() => alive.current && setConfirmResign(false), 8000);
      return;
    }
    finish('loss', 'resign');
  };

  /**
   * Offer a draw. The engine is not sentimental: it agrees only when the game is
   * old enough to have a shape and it does not think it is better. Declining costs
   * you nothing, and one offer per position is all you get.
   */
  const offerDraw = async () => {
    if (!myTurn || asking) return;
    const at = chess.fen();
    if (drawAnswer(chess.history().length, 0) === 'too-early') return setDrawReply(copy.play.drawTooEarly);
    setAsking(true);
    try {
      let win = pre.current?.fen === at ? pre.current.win : undefined;
      if (win === undefined) win = myWin((await getEngine().search(at, { depth: COACH_DEPTH })).score, chess.turn());
      if (!alive.current || chess.fen() !== at || resultRef.current) return;
      // `win` is your winning chance: the engine takes the draw when you are at least level.
      if (drawAnswer(chess.history().length, win) === 'accept') finish('draw', 'agreed');
      else setDrawReply(copy.play.drawDeclined);
    } catch {
      if (alive.current) setDrawReply(copy.play.drawNoAnswer);
    } finally {
      if (alive.current) setAsking(false);
    }
  };

  // You can only take back a move of your own: with just the engine's first move on the board there is none.
  const canUndo = chess.history().length >= (chess.turn() === mine ? 2 : 1);

  const askHint = async () => {
    if (!myTurn) return;
    const at = chess.fen();
    let best = pre.current?.fen === at ? pre.current.best : '';
    if (!best) {
      try {
        best = (await getEngine().search(at, { depth: COACH_DEPTH })).bestmove;
      } catch {
        return;
      }
    }
    if (!best || !alive.current || chess.fen() !== at) return;
    setHints((h) => h + 1);
    setHint((h) => ({ level: h?.uci === best && h.level === 1 ? 2 : 1, uci: best }));
  };

  const saving = useRef(false);
  const review = async () => {
    if (saving.current) return;
    saving.current = true;
    chess.setHeader('White', color === 'white' ? 'You' : 'Stockfish');
    chess.setHeader('Black', color === 'black' ? 'You' : 'Stockfish');
    const r = result ?? 'loss';
    chess.setHeader('Result', r === 'draw' ? '1/2-1/2' : (r === 'win') === (color === 'white') ? '1-0' : '0-1');
    if (timed) chess.setHeader('TimeControl', `${tc.base}+${tc.inc}`);
    const row = withBook({
      id: `local:${Date.now()}`,
      source: 'local',
      pgn: chess.pgn(),
      white: color === 'white' ? 'You' : `Stockfish (${copy.play.levels[setup.level]})`,
      black: color === 'black' ? 'You' : `Stockfish (${copy.play.levels[setup.level]})`,
      userColor: color,
      result: r,
      timeClass: 'training',
      endTime: new Date(),
    });
    await db.games.add(row);
    clearSavedGame();
    navigate(`/games/${encodeURIComponent(row.id)}`);
  };

  // ---- browsing the moves ---------------------------------------------------
  const history = chess.history({ verbose: true });
  const plyCount = history.length;
  const viewing = view !== null && view < plyCount;
  const shownFen = viewing ? (view === 0 ? history[0]?.before ?? fen : history[view - 1].after) : pending ? pending.fen : fen;
  const shownLast: [string, string] | undefined = viewing ? (view > 0 ? [history[view - 1].from, history[view - 1].to] : undefined) : last;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input, select, textarea')) return;
      if (e.key === 'ArrowLeft') setView((v) => Math.max(0, (v ?? plyCount) - 1));
      if (e.key === 'ArrowRight') setView((v) => (v === null || v + 1 >= plyCount ? null : v + 1));
      if (e.key === 'f') setFlipped((x) => !x);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [plyCount]);

  const cctReady = !setup.cct || cct.every(Boolean);
  const myTurn = chess.turn() === mine && !result && !pending && !thinking;
  const shapes: DrawShape[] = [];
  if (!viewing && pending) shapes.push({ orig: pending.warning.square as Key, brush: 'red' });
  if (!viewing && hint && myTurn) {
    shapes.push(
      hint.level === 1
        ? { orig: hint.uci.slice(0, 2) as Key, brush: 'yellow' }
        : { orig: hint.uci.slice(0, 2) as Key, dest: hint.uci.slice(2, 4) as Key, brush: 'green' },
    );
  }
  const w = pending?.warning;
  const startsBlack = log[0]?.color === 'b';
  const pairs: { n: number; moves: { m: Logged; i: number }[] }[] = [];
  log.forEach((m, i) => {
    if (m.color === 'w' || !pairs.length) pairs.push({ n: pairs.length + 1, moves: [{ m, i }] });
    else pairs[pairs.length - 1].moves.push({ m, i });
  });
  const myVerdicts = log.filter((l) => l.verdict);
  const summary = myVerdicts.length
    ? (['best', 'good', 'inaccuracy', 'mistake', 'blunder'] as Verdict[])
        .map((v) => ({ v, n: myVerdicts.filter((l) => l.verdict === v).length }))
        .filter((x) => x.n)
    : [];

  const orientation = flipped ? (color === 'white' ? 'black' : 'white') : color;
  const bottom: Side = orientation === 'white' ? 'w' : 'b';
  const bar = (side: Side) => {
    const me = side === mine;
    return (
      <PlayerBar
        name={me ? copy.play.you : 'Stockfish'}
        sub={me ? undefined : `${copy.play.levels[setup.level]} · ${copy.play.levelElo[setup.level]}`}
        side={side === 'w' ? 'white' : 'black'}
        fen={shownFen}
        clock={timed ? clock.current[side] / 1000 : undefined}
        runningSince={timed && !result && chess.turn() === side && clock.current.moved[side] > 0 ? clock.current.since : undefined}
        active={!result && chess.turn() === side}
      />
    );
  };
  const overText = result ? (reason === 'time' ? copy.play.onTime[result] : reason === 'resign' ? copy.play.resigned : reason === 'agreed' ? copy.play.drawAgreed : pick(copy.play.over[result])) : '';

  const top: Side = bottom === 'w' ? 'b' : 'w';
  const inPlay = !result && plyCount > 0;
  const tally = summary.map((x) => copy.play.verdictCount(x.n, x.v)).join(' · ');

  return (
    <Stage bars controls className="pl">
      <StageBoard>
        {bar(top)}
        <BoardRow>
          <Board
            fen={shownFen}
            orientation={orientation}
            interactive={!viewing && myTurn && cctReady}
            premovable={!viewing && !result && !pending && !setup.cct}
            lastMove={shownLast}
            shapes={shapes}
            onMove={onMove}
            resizable
            overlay={
              result && !dismissed ? (
                <BoardOverlay>
                  <h2>{copy.play.overTitle[result]}</h2>
                  <p className="muted">{overText}</p>
                  {tally && <p className="muted">{tally}</p>}
                  <div className="row">
                    {plyCount > 0 && <button className="btn primary" onClick={review} autoFocus>{copy.play.review}</button>}
                    <button className="btn ghost" onClick={onRematch} autoFocus={plyCount === 0}>{copy.play.rematch}</button>
                    <button className="btn quiet small" onClick={() => setDismissed(true)}>{copy.play.lookAtBoard}</button>
                  </div>
                </BoardOverlay>
              ) : null
            }
          />
        </BoardRow>
        {bar(bottom)}
        <StageControls>
          <div className="stepper">
            <button className="btn" onClick={() => setView(0)} aria-label={copy.play.nav.first} disabled={!plyCount}><StepFirstIcon /></button>
            <button className="btn" onClick={() => setView((v) => Math.max(0, (v ?? plyCount) - 1))} aria-label={copy.play.nav.prev} disabled={!plyCount || view === 0}><StepPrevIcon /></button>
            <button className="btn" onClick={() => setView((v) => (v === null || v + 1 >= plyCount ? null : v + 1))} aria-label={copy.play.nav.next} disabled={!viewing}><StepNextIcon /></button>
            <button className="btn" onClick={() => setView(null)} aria-label={copy.play.nav.live} disabled={!viewing}><StepLastIcon /></button>
            <button className="btn" onClick={() => setFlipped((x) => !x)} aria-label={copy.play.flip} title={`${copy.play.flip} (F)`}><FlipIcon /></button>
          </div>
          {!result && (
            <div className="pl-aids">
              <button className="btn ghost" onClick={askHint} disabled={!myTurn || viewing}><BulbIcon />{copy.play.hint}</button>
              {!timed && <button className="btn ghost" onClick={undo} disabled={thinking || grading || !canUndo}><UndoIcon />{copy.play.undo}</button>}
            </div>
          )}
        </StageControls>
      </StageBoard>

      <StagePanel
        label={copy.play.title}
        head={
          <>
            <p className="kicker">
              {copy.play.versus(copy.play.levels[setup.level] ?? '', copy.play.levelElo[setup.level] ?? '')}
              {timed ? ` · ${TIMES[setup.time].label}` : ''}
            </p>
            <h2>{openingName || copy.play.panelTitle}</h2>
          </>
        }
        foot={
          result ? (
            <>
              {plyCount > 0 && <button className="btn primary" onClick={review}>{copy.play.review}</button>}
              <button className="btn ghost" onClick={onRematch}>{copy.play.rematch}</button>
              <button className="btn quiet" onClick={newGame}>{copy.play.newGame}</button>
            </>
          ) : confirmResign ? (
            <>
              <button className="btn danger-solid" onClick={resign}>{copy.play.resignConfirm}</button>
              <button className="btn ghost" onClick={() => setConfirmResign(false)}>{copy.play.cancel}</button>
            </>
          ) : inPlay ? (
            <>
              <button className="btn ghost" onClick={offerDraw} disabled={!myTurn || asking || viewing}>{copy.play.offerDraw}</button>
              <button className="btn danger" onClick={resign}>{copy.play.resign}</button>
            </>
          ) : (
            // Nothing played yet: leaving costs nothing, so no resignation is needed.
            <button className="btn ghost" onClick={newGame}>{copy.play.changeSetup}</button>
          )
        }
      >
        {result ? (
          <div className={`feedback ${result === 'win' ? 'good' : result === 'loss' ? 'bad' : 'info'}`}>
            <div>
              {overText}
              {tally && (
                <div className="muted small">
                  {tally}
                  {hints ? ` · ${copy.play.hintsUsed(hints)}` : ''}
                </div>
              )}
            </div>
          </div>
        ) : w ? (
          <div className="feedback bad" role="alert">
            <div>
              <strong>{copy.play.warnTitle}</strong>{' '}
              {w.kind === 'mate'
                ? copy.play.warn.mate
                : w.kind === 'hanging'
                  ? copy.play.warn.hanging(w.piece)
                  : copy.play.warn['cheap-capture'](w.piece, w.by ?? 'piece')}
              <div className="row">
                <button className="btn primary small" onClick={takeBack} autoFocus>{copy.play.takeBack}</button>
                <button className="btn ghost small" onClick={() => commit(pending!.uci)}>{copy.play.playAnyway}</button>
              </div>
            </div>
          </div>
        ) : (
          <div className="feedback info" role="status">
            {thinking && <span className="spinner" aria-hidden />}
            {thinking ? pick(copy.play.thinking) : hint ? copy.play.hintShown(hint.level) : copy.play.yourTurn}
          </div>
        )}

        {viewing && (
          <div className="viewing" role="status">
            <span>{copy.play.viewing(view === 0 ? 0 : Math.ceil(view / 2))}</span>
            <button className="btn small" onClick={() => setView(null)}>{copy.play.backToLive}</button>
          </div>
        )}

        {stuck && !result && (
          <div className="feedback bad" role="alert">
            <div>
              {copy.play.engineStuck}
              <div className="row">
                <button className="btn small" onClick={() => engineMove()}>{copy.play.engineRetry}</button>
              </div>
            </div>
          </div>
        )}
        {drawReply && !result && <p className="muted small" role="status">{drawReply}</p>}
        {verdict && !result && !w && !viewing && (
          <div className={`verdict ${verdict.v}`} role="status">
            <span className="verdict-main">
              <strong>{verdict.san}{VERDICT_MARK[verdict.v]}</strong> {copy.play.verdicts[verdict.v]}
              {verdict.better ? ` · ${copy.play.betterWas(verdict.better)}` : ''}
            </span>
            {verdict.quip && <span className="verdict-quip">{verdict.quip}</span>}
          </div>
        )}

        {setup.cct && myTurn && !viewing && (
          <div className="chips">
            {copy.play.cctChips.map((c, i) => (
              <button key={c} className="chip" aria-pressed={cct[i]} onClick={() => setCct(cct.map((v, j) => (j === i ? !v : v)))}>
                {c}
              </button>
            ))}
          </div>
        )}

        {pairs.length > 0 ? (
          <div className="panel-section">
            <ol className="moves-grid">
              {pairs.map((pair) => (
                <li key={pair.n}>
                  <span className="num">{pair.n}.</span>
                  {startsBlack && pair.n === 1 && <span className="mvcell muted">…</span>}
                  {pair.moves.map(({ m, i }) => {
                    const on = viewing ? view === i + 1 : i === plyCount - 1;
                    return (
                      <button
                        key={i}
                        className={`mvcell ${m.verdict ?? ''} ${on ? 'on' : ''}`}
                        title={m.better ? copy.play.betterWas(m.better) : undefined}
                        onClick={() => setView(i + 1 >= plyCount ? null : i + 1)}
                      >
                        <San san={m.san} color={m.color} />
                        {m.verdict && VERDICT_MARK[m.verdict]}
                      </button>
                    );
                  })}
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        <p className="hint">
          {copy.play.youPlay(color)} · {setup.guard ? copy.play.guardOn : copy.play.guardOff}
          {prefs.coach ? ` · ${copy.play.coachOn}` : ''}
          {saves ? ` · ${copy.play.saves(saves)}` : ''}
          {hints ? ` · ${copy.play.hintsUsed(hints)}` : ''}
        </p>
      </StagePanel>
    </Stage>
  );
}
