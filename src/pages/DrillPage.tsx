import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BoardRow, Stage, StageBoard, StagePanel } from '../components/Stage';
import { Link, useSearchParams } from 'react-router-dom';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { Rating } from 'ts-fsrs';
import { copy, pick } from '../copy';
import { Board } from '../chess/Board';
import { getLine, getRepertoire, type Line } from '../repertoire';
import { Drill } from '../srs/drill';
import { db, dueLines, recordReview } from '../srs/db';
import { play as sfx } from '../sound';
import { EmptyState } from '../components/ui';
import { KnoxSays } from '../components/Knox';
import { BookIcon } from '../components/icons';

type Feedback = { tone: 'good' | 'bad' | 'info'; text: string };
const OPPONENT_DELAY = 450;

export function DrillPage() {
  const [params] = useSearchParams();
  const [queue, setQueue] = useState<Line[] | null>(null);
  const [practice, setPractice] = useState(false);
  const [pos, setPos] = useState(0);
  const [results, setResults] = useState<number[]>([]); // grades

  const load = useCallback(async () => {
    const one = params.get('line');
    const rep = params.get('rep');
    if (one) {
      const l = getLine(one);
      setQueue(l ? [l] : []);
      return;
    }
    const due = await dueLines();
    setQueue(rep ? due.filter((l) => l.repertoireId === rep) : due);
  }, [params]);

  useEffect(() => {
    setPos(0);
    setResults([]);
    setPractice(false);
    load();
  }, [load]);

  const startPractice = async () => {
    const known = (await db.cards.toArray()).map((c) => getLine(c.lineId)).filter((l): l is Line => !!l);
    const shuffled = known.sort(() => Math.random() - 0.5).slice(0, 5);
    setPractice(true);
    setPos(0);
    setResults([]);
    setQueue(shuffled);
  };

  if (queue === null) return null;

  if (queue.length === 0) {
    return (
      <EmptyState
        center
        icon={<BookIcon />}
        title={copy.drill.emptyTitle}
        actions={
          <>
            <button className="btn primary" onClick={startPractice}>{copy.drill.practice}</button>
            <Link to="/openings" className="btn ghost">{copy.home.learnCta}</Link>
          </>
        }
      >
        {copy.drill.emptyBody}
      </EmptyState>
    );
  }

  if (pos >= queue.length) {
    const perfect = results.filter((r) => r === Rating.Good).length;
    return (
      <div className="drill-done">
        <h1>{copy.drill.sessionTitle}</h1>
        <KnoxSays
          size="lg"
          mood={perfect === results.length ? 'impressed' : perfect === 0 ? 'disappointed' : 'smug'}
          action={
            <>
              <Link to="/" className="btn primary">{copy.nav.today}</Link>
              <button className="btn ghost" onClick={startPractice}>{copy.drill.practice}</button>
            </>
          }
        >
          {copy.drill.sessionDone(results.length, perfect)}
        </KnoxSays>
      </div>
    );
  }

  return (
    <DrillRun
      key={`${pos}-${queue[pos].id}`}
      line={queue[pos]}
      counter={`${pos + 1} / ${queue.length}${practice ? ' · practice' : ''}`}
      onFinish={async (d) => {
        if (!practice) await recordReview(d.line.id, d.grade(), d.mistakes, d.failedPlies);
        setResults((r) => [...r, d.grade()]);
      }}
      onNext={() => setPos((p) => p + 1)}
    />
  );
}

function DrillRun({
  line,
  counter,
  onFinish,
  onNext,
}: {
  line: Line;
  counter: string;
  onFinish: (d: Drill) => void;
  onNext: () => void;
}) {
  const rep = getRepertoire(line.repertoireId)!;
  const drill = useMemo(() => new Drill(line, rep.side), [line, rep.side]);
  const [, rerender] = useState(0);
  const [feedback, setFeedback] = useState<Feedback>({ tone: 'info', text: copy.drill.yourMove });
  const [shapes, setShapes] = useState<DrawShape[]>([]);
  const finished = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const tick = () => rerender((n) => n + 1);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const afterMove = useCallback(() => {
    if (drill.done) {
      if (!finished.current) {
        finished.current = true;
        const g = drill.grade();
        setFeedback({
          tone: g === Rating.Good ? 'good' : g === Rating.Hard ? 'info' : 'bad',
          text: pick(g === Rating.Good ? copy.drill.perfect : g === Rating.Hard ? copy.drill.shaky : copy.drill.failed),
        });
        onFinish(drill);
      }
      tick();
      return;
    }
    if (!drill.isUserTurn) {
      tick();
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        if (drill.done || drill.isUserTurn) return;
        drill.playOpponent();
        if (drill.index === 1) setFeedback({ tone: 'info', text: copy.drill.yourMove });
        afterMove();
      }, OPPONENT_DELAY);
    } else {
      tick();
    }
  }, [drill, onFinish]);

  // Black lines open with the opponent's move.
  useEffect(() => {
    if (!drill.isUserTurn && drill.index === 0) {
      setFeedback({ tone: 'info', text: copy.drill.theirMove });
      afterMove();
    }
  }, [drill, afterMove]);

  const onMove = (from: string, to: string, promotion?: string) => {
    if (!drill.isUserTurn) return;
    const result = drill.attempt(from, to, promotion);
    if (result === 'correct') {
      setShapes([]);
      setFeedback({ tone: 'good', text: pick(copy.drill.correct) });
      sfx('correct');
      afterMove();
      return;
    }
    if (drill.revealed) {
      const p = drill.current!;
      setShapes([{ orig: p.from as Key, dest: p.to as Key, brush: 'green' }]);
      setFeedback({ tone: 'bad', text: copy.drill.revealed });
      sfx('wrong');
    } else {
      setFeedback({ tone: 'bad', text: pick(copy.drill.wrong) });
      sfx('wrong');
    }
    tick();
  };

  const hint = () => {
    const p = drill.hint();
    if (p) setShapes([{ orig: p.from as Key, brush: 'yellow' }]);
    tick();
  };

  const last = drill.previous;

  const total = line.plies.length;
  const at = Math.min(drill.index, total);
  return (
    <Stage>
      <StageBoard>
        <BoardRow>
          <Board
            fen={drill.fen}
            orientation={rep.side}
            interactive={!drill.done && drill.isUserTurn}
            lastMove={last && [last.from, last.to]}
            shapes={shapes}
            onMove={onMove}
          />
        </BoardRow>
      </StageBoard>
      <StagePanel
        label={copy.drill.title}
        head={
          <>
            <p className="kicker">{copy.drill.counter(counter)} · {rep.title}</p>
            <h2>{line.label}</h2>
            <p className="muted small">{line.chapterTitle}</p>
            <div className="progress" role="img" aria-label={copy.drill.progress(Math.min(drill.index + 1, total), total)}>
              <span style={{ width: `${(at / total) * 100}%` }} />
            </div>
          </>
        }
        foot={
          drill.done ? (
            <button className="btn primary" onClick={onNext} autoFocus>{copy.drill.next}</button>
          ) : (
            <button className="btn ghost" onClick={hint} disabled={!drill.isUserTurn}>{copy.drill.hint}</button>
          )
        }
      >
        <div className={`feedback ${feedback.tone}`} role="status" aria-live="polite">
          {feedback.text}
        </div>
        {last?.comment && drill.done && <div className="comment">{last.comment}</div>}
        <p className="hint">
          {copy.drill.progress(Math.min(drill.index + 1, total), total)} · {copy.drill.slips(drill.mistakes)}
        </p>
      </StagePanel>
    </Stage>
  );
}
