// Free Stuff: Knox's blunder-check drill.
//
// The single habit that gains the most rating below 1500: before every move,
// see which pieces are free. Theirs (loot) and yours (blunder check). This
// module decides what counts as free in a position, and builds a shuffled run
// of positions from the bundled Lichess puzzle packs.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

export type FreeMode = 'loot' | 'guard' | 'mix';
export const FREE_MODES: readonly FreeMode[] = ['loot', 'guard', 'mix'];
export const RUN_SECONDS = 60;

/** Best run per mode, stored under the 'freeBest' setting. */
export type FreeBests = Partial<Record<FreeMode, number>>;

/** Reads the stored bests. A plain number, from before modes were kept apart, counts as a mixed run. */
export function readBests(v: unknown): FreeBests {
  if (typeof v === 'number' && Number.isFinite(v)) return { mix: v };
  const out: FreeBests = {};
  if (v && typeof v === 'object') {
    for (const m of FREE_MODES) {
      const n = (v as Record<string, unknown>)[m];
      if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[m] = n;
    }
  }
  return out;
}

/** The best of any mode, for a single headline number. */
export const topBest = (b: FreeBests): number => Math.max(0, ...Object.values(b).map((n) => n ?? 0));

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Same position, the other side to move. En passant is dropped: it belonged to the real side to move. */
function withTurn(fen: string, turn: Color): Chess {
  const parts = fen.split(' ');
  if (parts[1] === turn) return new Chess(fen);
  parts[1] = turn;
  parts[3] = '-';
  return new Chess(parts.join(' '), { skipValidation: true });
}

/**
 * The squares of `victim`'s pieces that the other side can win right now: a
 * legal capture exists, and the piece is undefended or the cheapest capturer
 * is worth less than it. Kings never count. A static count, like the one you
 * do over the board, so x-rays and deeper tactics are out of scope.
 */
export function freeSquares(fen: string, victim: Color): Square[] {
  const attacker: Color = victim === 'w' ? 'b' : 'w';
  let board: Chess;
  try {
    board = withTurn(fen, attacker);
  } catch {
    return [];
  }
  const captures = board.moves({ verbose: true }).filter((m) => m.captured && m.captured !== 'k' && !m.isEnPassant());
  const cheapest = new Map<Square, number>();
  for (const m of captures) cheapest.set(m.to, Math.min(cheapest.get(m.to) ?? Infinity, VALUE[m.piece]));

  const out: Square[] = [];
  for (const [sq, by] of cheapest) {
    const piece = board.get(sq);
    if (!piece || piece.color !== victim) continue;
    const defended = board.attackers(sq, victim).length > 0;
    if (!defended || by < VALUE[piece.type]) out.push(sq);
  }
  return out.sort();
}

export interface FreePosition {
  id: string;
  fen: string;
  /** The side you play: the side to move. */
  side: Color;
  /** Enemy pieces you can win. */
  loot: Square[];
  /** Your pieces they can win. */
  guard: Square[];
}

export interface FreeTask {
  pos: FreePosition;
  kind: 'loot' | 'guard';
  answer: Square[];
}

/** A Lichess puzzle row: [id, fen before the opponent's move, uci moves, rating]. */
type PackRow = [string, string, string, number];

/** The position the solver faces: the puzzle's first move (the opponent's) played. */
export function positionFromPuzzle(row: PackRow): FreePosition | null {
  const [id, fen, moves] = row;
  const first = moves.split(' ')[0];
  if (!first) return null;
  try {
    const c = new Chess(fen);
    c.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] });
    const side = c.turn();
    const after = c.fen();
    return { id, fen: after, side, loot: freeSquares(after, side === 'w' ? 'b' : 'w'), guard: freeSquares(after, side) };
  } catch {
    return null;
  }
}

/** Packs that give a good spread: plenty of loose pieces, and plenty of positions with none. */
const PACKS = ['hangingPiece', 'fork', 'pin', 'skewer', 'trappedPiece', 'defensiveMove', 'discoveredAttack'];
/** Rated for players up to about 1500: harder puzzles hide their free pieces behind deeper tactics. */
const MAX_RATING = 1700;

export type { PackRow };

/** The raw puzzle rows a run is drawn from. Cheap: positions are worked out only when a run needs them. */
export async function loadFreeRows(fetcher: (url: string) => Promise<unknown> = (u) => fetch(u).then((r) => r.json())): Promise<PackRow[]> {
  const packs = await Promise.allSettled(PACKS.map((p) => fetcher(`/puzzles/${p}.json`)));
  const out: PackRow[] = [];
  const seen = new Set<string>();
  for (const p of packs) {
    if (p.status !== 'fulfilled' || !Array.isArray(p.value)) continue;
    for (const row of p.value as PackRow[]) {
      if (!Array.isArray(row) || typeof row[1] !== 'string' || typeof row[2] !== 'string' || !(row[3] <= MAX_RATING) || seen.has(row[0])) continue;
      seen.add(row[0]);
      out.push(row);
    }
  }
  return out;
}

function shuffle<T>(xs: T[], rand: () => number): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

/** Roughly this share of tasks have nothing free: "nothing is free" has to be a real answer. */
export const NOTHING_SHARE = 0.3;

/**
 * A shuffled run of tasks for the mode: mostly positions where something is
 * free, with about NOTHING_SHARE where nothing is. Positions are worked out
 * from the rows only until the run is full, so a run costs tens of
 * milliseconds, not seconds.
 */
export function buildRun(rows: readonly PackRow[], mode: FreeMode, length = 40, rand: () => number = Math.random): FreeTask[] {
  const kinds: ('loot' | 'guard')[] = mode === 'mix' ? ['loot', 'guard'] : [mode];
  const want = Math.ceil(length / kinds.length);
  const wantNone = Math.round(want * NOTHING_SHARE);
  const quota = new Map(kinds.map((k) => [k, { some: want - wantNone, none: wantNone }]));
  const tasks: FreeTask[] = [];
  const full = () => [...quota.values()].every((q) => q.some <= 0 && q.none <= 0);

  for (const row of shuffle(rows.slice(), rand)) {
    if (full()) break;
    const pos = positionFromPuzzle(row);
    if (!pos) continue;
    // One task per position, for the first kind that still needs one of its shape.
    for (const kind of shuffle(kinds.slice(), rand)) {
      const q = quota.get(kind)!;
      const has = pos[kind].length > 0;
      if (has && q.some > 0) q.some--;
      else if (!has && q.none > 0) q.none--;
      else continue;
      tasks.push({ pos, kind, answer: pos[kind] });
      break;
    }
  }
  return shuffle(tasks, rand).slice(0, length);
}
