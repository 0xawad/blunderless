// Free Stuff: sixty seconds of "what is hanging?". Tap every piece that can be
// won for free, or say nothing is. Logic: src/train/free.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Square } from 'chess.js';
import { Chess } from 'chess.js';
import { copy, pick } from '../copy';
import { getSetting, setSetting } from '../srs/db';
import { buildRun, FREE_MODES, loadFreeRows, RUN_SECONDS, type FreeMode, type FreeTask, type PackRow } from '../train/free';
import { KnoxSays, type KnoxMood } from '../components/Knox';
import { Segmented } from '../components/ui';
import { BoltIcon } from '../components/icons';
import { haptic, play } from '../sound';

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
    <div className="cg-wrap tapboard" role="grid" aria-label={copy.board.label}>
      {squares.map(({ sq, piece, dark }) => {
        const mark = marks.get(sq);
        const name = piece ? `${copy.board.colors[piece.color]} ${copy.board.pieces[piece.type]} ${sq}` : sq;
        return (
          <button
            key={sq}
            type="button"
            className={`tap-sq${dark ? ' dark' : ''}${mark ? ` ${mark}` : ''}`}
            onClick={() => piece && onTap(sq)}
            disabled={disabled || !piece}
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
  const best = useLiveQuery(async () => (await getSetting<number>('freeBest')) ?? 0, [], 0);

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
  scoreRef.current = score;

  useEffect(() => {
    let alive = true;
    loadFreeRows()
      .then((r) => alive && setRows(r))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const task = tasks[index];

  const start = () => {
    if (!rows) return;
    setTasks(buildRun(rows, mode));
    setIndex(0);
    setFound(new Set());
    setMarks(new Map());
    setLocked(false);
    setScore(0);
    setStreak(0);
    setNewBest(false);
    setSay({ text: copy.free.modes[mode].hint, mood: 'smug' });
    deadline.current = Date.now() + RUN_SECONDS * 1000;
    setLeft(RUN_SECONDS);
    setPhase('running');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const finish = useCallback(async () => {
    window.clearTimeout(advanceTimer.current);
    setPhase('over');
    play('win');
    const prev = (await getSetting<number>('freeBest')) ?? 0;
    const final = scoreRef.current;
    if (final > prev) {
      setNewBest(true);
      await setSetting('freeBest', final);
    }
  }, []);

  // The clock.
  useEffect(() => {
    if (phase !== 'running') return;
    const id = window.setInterval(() => {
      const secs = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setLeft(secs);
      if (secs <= 0) void finish();
    }, 200);
    return () => window.clearInterval(id);
  }, [phase, finish]);

  useEffect(() => () => window.clearTimeout(advanceTimer.current), []);

  const next = useCallback(() => {
    setIndex((i) => {
      const n = i + 1;
      if (n >= tasks.length && rows) setTasks((t) => [...t, ...buildRun(rows, mode)]);
      return n;
    });
    setFound(new Set());
    setMarks(new Map());
    setLocked(false);
  }, [tasks.length, rows, mode]);

  /** Clear the position: score it and move on after a beat, so the marks can be seen. */
  const clear = (clean: boolean, extraMarks?: Map<Square, Mark>) => {
    setLocked(true);
    if (extraMarks) setMarks(extraMarks);
    if (clean) {
      setScore((s) => s + 1);
      setStreak((s) => s + 1);
    } else {
      setStreak(0);
    }
    advanceTimer.current = window.setTimeout(next, clean ? 380 : 1100);
  };

  const tap = (sq: Square) => {
    if (!task || locked || phase !== 'running') return;
    if (found.has(sq) || marks.get(sq) === 'miss') return;
    if (task.answer.includes(sq)) {
      const f = new Set(found).add(sq);
      const m = new Map(marks).set(sq, 'hit' as Mark);
      setFound(f);
      setMarks(m);
      play('capture');
      haptic('capture');
      setSay({ text: pick(copy.free.hit), mood: 'impressed' });
      if (f.size === task.answer.length) clear(!marks.size || [...marks.values()].every((x) => x === 'hit'));
    } else {
      setMarks(new Map(marks).set(sq, 'miss'));
      play('wrong');
      haptic('wrong');
      setStreak(0);
      setSay({ text: pick(copy.free.miss), mood: 'disappointed' });
    }
  };

  const nothing = () => {
    if (!task || locked || phase !== 'running') return;
    if (task.answer.length === 0) {
      play('correct');
      setSay({ text: copy.free.rightNothing, mood: 'smug' });
      clear(true);
    } else {
      const m = new Map(marks);
      for (const sq of task.answer) if (!found.has(sq)) m.set(sq, 'reveal');
      play('wrong');
      haptic('wrong');
      setSay({ text: copy.free.wrongNothing, mood: 'shocked' });
      clear(false, m);
    }
  };

  // Keyboard: N or Space for "nothing is free".
  useEffect(() => {
    if (phase !== 'running') return;
    const onKey = (e: KeyboardEvent) => {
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
            <button type="button" className="btn primary lg" onClick={start} disabled={!rows}>
              {rows ? copy.free.start : copy.free.loading}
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
          <strong className="num">{score}</strong>
        </div>
        <div className="fs-timer" role="timer" aria-label={copy.free.seconds(left)}>
          <span className="num">{copy.free.seconds(left)}</span>
          <div className="fs-timebar" aria-hidden><span className={left <= 10 ? 'low' : ''} style={{ width: `${pct}%` }} /></div>
        </div>
        <div className="fs-stat right">
          <span className="kicker">{copy.free.streak}</span>
          <strong className="num">{streak}</strong>
        </div>
      </div>

      <div className="fs-stage">
        {phase !== 'over' && (
          <p className={`fs-prompt ${task.kind}`}>
            <span className="fs-tag">{copy.free.modes[task.kind].label}</span>
            {task.kind === 'loot' ? copy.free.lootPrompt(side) : copy.free.guardPrompt(side)}
          </p>
        )}
        <div className="fs-board">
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
              <button type="button" className="btn lg block fs-nothing" onClick={nothing} disabled={locked}>
                {found.size ? copy.free.nothingMore : copy.free.nothing} <kbd>N</kbd>
              </button>
              <KnoxSays size="sm" mood={say.mood} live label={false}>{say.text}</KnoxSays>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
