// Free Stuff: sixty seconds of "what is hanging?". Tap every piece that can be
// won for free, or say nothing is. Logic: src/train/free.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Square } from 'chess.js';
import { Chess } from 'chess.js';
import { copy, pick } from '../copy';
import { getSetting, setSetting } from '../srs/db';
import { buildRun, FREE_MODES, loadFreeRows, readBests, RUN_SECONDS, type FreeBests, type FreeMode, type FreeTask, type PackRow } from '../train/free';
import { KnoxSays, type KnoxMood } from '../components/Knox';
import { Segmented } from '../components/ui';
import { BoltIcon, FlameIcon } from '../components/icons';
import { confetti } from '../components/confetti';
import { play } from '../sound';

const FILES = 'abcdefgh';
const ROLE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

type Phase = 'setup' | 'running' | 'over';
type Mark = 'hit' | 'miss' | 'reveal';

/** An 8×8 board of buttons: fast to tap, no dragging. Pieces reuse the active piece set (.cg-wrap piece). */
function TapBoard({
  fen,
  orientation,
  marks,
  onTap,
  disabled,
}: {
  fen: string;
  orientation: 'w' | 'b';
  marks: Map<Square, Mark>;
  onTap: (sq: Square) => void;
  disabled?: boolean;
}) {
  const board = useMemo(() => new Chess(fen).board(), [fen]);
  const squares: { sq: Square; piece: { type: string; color: string } | null; dark: boolean }[] = [];
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const row = orientation === 'w' ? r : 7 - r;
      const col = orientation === 'w' ? f : 7 - f;
      const cell = board[row][col];
      const sq = `${FILES[col]}${8 - row}` as Square;
      squares.push({ sq, piece: cell ? { type: cell.type, color: cell.color } : null, dark: (row + col) % 2 === 1 });
    }
  }
  return (
    <div className="cg-wrap tapboard" role="group" aria-label={copy.board.label}>
      {squares.map(({ sq, piece, dark }) => {
        const mark = marks.get(sq);
        const name = piece ? `${copy.board.colors[piece.color]} ${copy.board.pieces[piece.type]} ${sq}` : sq;
        return (
          <button
            key={sq}
            type="button"
            className={`tap-sq${dark ? ' dark' : ''}${mark ? ` ${mark}` : ''}`}
            onClick={() => piece && !disabled && onTap(sq)}
            // Between positions the board only looks disabled: a real `disabled` would drop keyboard focus to the page.
            disabled={!piece}
            aria-disabled={disabled || undefined}
            aria-label={name}
          >
            {piece && <piece className={`${piece.color === 'w' ? 'white' : 'black'} ${ROLE[piece.type]}`} />}
          </button>
        );
      })}
    </div>
  );
}

export function FreeStuff() {
  const [params] = useSearchParams();
  const initialMode = FREE_MODES.find((m) => m === params.get('mode')) ?? 'mix';
  const [mode, setMode] = useState<FreeMode>(initialMode);
  const [phase, setPhase] = useState<Phase>('setup');
  const [rows, setRows] = useState<PackRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const bests = useLiveQuery(async () => readBests(await getSetting('freeBest')), [], {} as FreeBests);
  const best = bests[mode] ?? 0;

  const [tasks, setTasks] = useState<FreeTask[]>([]);
  const [index, setIndex] = useState(0);
  const [found, setFound] = useState<Set<Square>>(new Set());
  const [marks, setMarks] = useState<Map<Square, Mark>>(new Map());
  const [locked, setLocked] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [left, setLeft] = useState(RUN_SECONDS);
  const [say, setSay] = useState<{ text: string; mood: KnoxMood }>({ text: '', mood: 'smug' });
  const [newBest, setNewBest] = useState(false);
  const deadline = useRef(0);
  const advanceTimer = useRef<number | undefined>(undefined);
  const scoreRef = useRef(0);
  const finished = useRef(false);
  /** The new-best fanfare's timers: cancelled by a new run or by leaving the page. */
  const celebrate = useRef<number[]>([]);
  const quiet = () => {
    celebrate.current.forEach((id) => window.clearTimeout(id));
    celebrate.current = [];
  };
  const boardRef = useRef<HTMLDivElement>(null);
  const [pop, setPop] = useState(0);
  scoreRef.current = score;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    let alive = true;
    loadFreeRows()
      .then((r) => {
        if (!alive) return;
        // Every pack failed (offline before they were cached): say so rather than start an empty run.
        if (r.length === 0) setFailed(true);
        else setRows(r);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const task = tasks[index];

  const start = () => {
    if (!rows?.length) return;
    quiet();
    const run = buildRun(rows, mode);
    if (run.length === 0) return setFailed(true);
    setTasks(run);
    setIndex(0);
    setFound(new Set());
    setMarks(new Map());
    setLocked(false);
    setScore(0);
    setStreak(0);
    setNewBest(false);
    finished.current = false;
    play('start');
    setSay({ text: copy.free.modes[mode].hint, mood: 'smug' });
    deadline.current = Date.now() + RUN_SECONDS * 1000;
    setLeft(RUN_SECONDS);
    setPhase('running');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const finish = useCallback(async () => {
    // The clock's interval can fire again before the phase change lands: end the run once.
    if (finished.current) return;
    finished.current = true;
    window.clearTimeout(advanceTimer.current);
    setPhase('over');
    play('buzzer');
    const final = scoreRef.current;
    const stored = readBests(await getSetting('freeBest'));
    const runMode = modeRef.current;
    if (final > (stored[runMode] ?? 0)) {
      setNewBest(true);
      await setSetting('freeBest', { ...stored, [runMode]: final });
      celebrate.current.push(
        window.setTimeout(() => {
          play('best');
          confetti();
        }, 450),
        window.setTimeout(() => play('knox'), 1400),
      );
    }
  }, []);

  // The clock, and a tick for each of the last five seconds.
  useEffect(() => {
    if (phase !== 'running') return;
    let lastTick = RUN_SECONDS;
    const id = window.setInterval(() => {
      const secs = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setLeft(secs);
      if (secs > 0 && secs <= 5 && secs < lastTick) play('countdown');
      lastTick = secs;
      if (secs <= 0) void finish();
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, finish]);

  useEffect(
    () => () => {
      window.clearTimeout(advanceTimer.current);
      quiet();
    },
    [],
  );

  const next = useCallback(() => {
    const n = index + 1;
    // Ran out of positions: deal another run onto the end.
    if (n >= tasks.length && rows) setTasks((t) => [...t, ...buildRun(rows, mode)]);
    setIndex(n);
    setFound(new Set());
    setMarks(new Map());
    setLocked(false);
  }, [index, tasks.length, rows, mode]);

  /** Clear the position: score it and move on after a beat, so the marks can be seen. */
  const clear = (clean: boolean, extraMarks?: Map<Square, Mark>) => {
    setLocked(true);
    if (extraMarks) setMarks(extraMarks);
    if (clean) {
      const run = streak + 1;
      setScore((x) => x + 1);
      setStreak(run);
      setPop((k) => k + 1);
      if (run % 5 === 0) {
        window.setTimeout(() => play('combo', { step: Math.min(4, run / 5 - 1) }), 120);
        setSay({ text: copy.free.combo(run), mood: 'impressed' });
      }
    } else {
      setStreak(0);
    }
    advanceTimer.current = window.setTimeout(next, clean ? 380 : 1100);
  };

  const shake = () => {
    const el = boardRef.current;
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  };

  const hadMiss = () => [...marks.values()].includes('miss');

  const tap = (sq: Square) => {
    if (!task || locked || phase !== 'running') return;
    if (found.has(sq) || marks.get(sq) === 'miss') return;
    if (task.answer.includes(sq)) {
      const f = new Set(found).add(sq);
      setFound(f);
      setMarks(new Map(marks).set(sq, 'hit'));
      play('yoink', { step: Math.min(8, streak + f.size - 1) });
      setSay({ text: pick(copy.free.hit), mood: 'impressed' });
      if (f.size === task.answer.length) clear(!hadMiss());
    } else {
      setMarks(new Map(marks).set(sq, 'miss'));
      play('wrong');
      shake();
      setStreak(0);
      setSay({ text: pick(copy.free.miss), mood: 'disappointed' });
    }
  };

  const nothing = () => {
    if (!task || locked || phase !== 'running') return;
    if (task.answer.length === found.size) {
      // Nothing (more) was free. Clean only if no wrong taps on the way.
      play('correct');
      setSay({ text: copy.free.rightNothing, mood: 'smug' });
      clear(!hadMiss());
    } else {
      const m = new Map(marks);
      for (const sq of task.answer) if (!found.has(sq)) m.set(sq, 'reveal');
      play('wrong');
      shake();
      setSay({ text: copy.free.wrongNothing, mood: 'shocked' });
      clear(false, m);
    }
  };

  // Keyboard: N for "nothing is free".
  useEffect(() => {
    if (phase !== 'running') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.key === 'n' || e.key === 'N') nothing();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (phase === 'setup' || !task) {
    return (
      <div className="fs">
        <header className="page-header">
          <div className="grow">
            <p className="kicker"><BoltIcon /> {copy.nav.train}</p>
            <h1>{copy.free.title}</h1>
            <p className="lead">{copy.free.tagline}</p>
          </div>
        </header>
        <KnoxSays size="md">{copy.free.lead}</KnoxSays>
        <section className="fs-setup panel">
          <Segmented
            label={copy.free.title}
            value={mode}
            onChange={setMode}
            block
            options={FREE_MODES.map((m) => ({ value: m, label: copy.free.modes[m].label }))}
          />
          <p className="fs-hint">{copy.free.modes[mode].hint}</p>
          <p className="muted small">{copy.free.rules}</p>
          <div className="fs-setup-foot">
            <div className="fs-best">
              <span className="kicker">{copy.free.best}</span>
              <strong className="num">{best || '—'}</strong>
            </div>
            <button type="button" className="btn primary lg" onClick={start} disabled={!rows?.length}>
              {rows ? copy.free.start : failed ? copy.free.title : copy.free.loading}
            </button>
          </div>
          {failed && <p className="field-error">{copy.free.none}</p>}
        </section>
      </div>
    );
  }

  const side = task.pos.side === 'w' ? copy.board.colors.w : copy.board.colors.b;
  const pct = (left / RUN_SECONDS) * 100;

  return (
    <div className={`fs fs-run${phase === 'over' ? ' over' : ''}`}>
      <div className="fs-hud">
        <div className="fs-stat">
          <span className="kicker">{copy.free.score}</span>
          <strong className="num fs-score" key={pop}>{score}</strong>
          {pop > 0 && phase === 'running' && <span className="fs-plus" key={`p${pop}`} aria-hidden>+1</span>}
        </div>
        <div className="fs-timer" role="timer" aria-label={copy.free.seconds(left)}>
          <span className="num">{copy.free.seconds(left)}</span>
          <div className="fs-timebar" aria-hidden><span className={left <= 10 ? 'low' : ''} style={{ width: `${pct}%` }} /></div>
        </div>
        <div className={`fs-stat right${streak >= 5 ? ' hot' : ''}`}>
          <span className="kicker">{copy.free.streak}</span>
          <strong className="num">{streak >= 5 && <FlameIcon aria-hidden />}{streak}</strong>
        </div>
      </div>

      <div className="fs-stage">
        {phase !== 'over' && (
          <p className={`fs-prompt ${task.kind}`}>
            <span className="fs-tag">{copy.free.modes[task.kind].label}</span>
            {task.kind === 'loot' ? copy.free.lootPrompt(side) : copy.free.guardPrompt(side)}
          </p>
        )}
        <div className="fs-board" ref={boardRef}>
          <TapBoard fen={task.pos.fen} orientation={task.pos.side} marks={marks} onTap={tap} disabled={locked || phase === 'over'} />
        </div>
        <div className="fs-side">
          {phase === 'over' ? (
            <div className="fs-over">
              <p className="kicker">{copy.free.over}</p>
              <p className="fs-big num">{score}</p>
              {newBest && <span className="chip on">{copy.free.newBest}</span>}
              <KnoxSays mood={score >= 15 ? 'impressed' : score >= 8 ? 'smug' : 'disappointed'}>{copy.free.result(score)}</KnoxSays>
              <div className="cluster">
                <button type="button" className="btn primary lg" onClick={start}>{copy.free.again}</button>
                <button type="button" className="btn ghost lg" onClick={() => setPhase('setup')}>{copy.free.modes[mode].label}</button>
              </div>
            </div>
          ) : (
            <>
              <button type="button" className="btn lg block fs-nothing" onClick={nothing} aria-disabled={locked || undefined}>
                {found.size ? copy.free.nothingMore : copy.free.nothing} <kbd>N</kbd>
              </button>
              <KnoxSays size="sm" mood={say.mood} live label={false} replay={say.text}>{say.text}</KnoxSays>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
