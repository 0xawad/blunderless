import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildRun, freeSquares, loadFreeRows, positionFromPuzzle, type FreePosition } from './free';

describe('freeSquares', () => {
  it('finds an undefended piece the other side can take', () => {
    // White's knight on e5 is attacked by the black queen on e7 and nothing defends it.
    const fen = '4k3/4q3/8/4N3/8/8/8/4K3 w - - 0 1';
    expect(freeSquares(fen, 'w')).toEqual(['e5']);
    // The knight on e5 does not reach e7, so nothing of Black's is free.
    expect(freeSquares(fen, 'b')).toEqual([]);
  });

  it('counts a defended piece only when a cheaper piece attacks it', () => {
    // Black rook d5 defended by the e6 pawn, attacked by White's c4 pawn: still free (pawn takes rook).
    expect(freeSquares('4k3/8/4p3/3r4/2P5/8/8/4K3 w - - 0 1', 'b')).toEqual(['d5']);
    // Same rook attacked only by White's queen: defended, and the queen is worth more. Not free.
    expect(freeSquares('4k3/8/4p3/3r4/8/8/3Q4/4K3 w - - 0 1', 'b')).toEqual([]);
  });

  it('never counts kings and respects pins', () => {
    // The black bishop on d4 is loose, but the only white piece that reaches it, the e2 knight, is pinned by the e8 rook.
    const fen = '4r1k1/8/8/8/3b4/8/4N3/4K3 w - - 0 1';
    expect(freeSquares(fen, 'b')).toEqual([]);
    // Unpin it (king off the file) and the bishop is free.
    expect(freeSquares('4r1k1/8/8/8/3b4/8/4N3/3K4 w - - 0 1', 'b')).toEqual(['d4']);
  });

  it('works for the side not on move', () => {
    // Black to move; White's undefended rook a1 is attacked by the black bishop h8.
    expect(freeSquares('6kb/8/8/8/8/8/8/R5K1 b - - 0 1', 'w')).toEqual(['a1']);
  });
});

describe('positions from the puzzle packs', () => {
  it('plays the opening move and marks hanging pieces', () => {
    const pack = JSON.parse(readFileSync('public/puzzles/hangingPiece.json', 'utf8')) as [string, string, string, number][];
    const positions = pack.slice(0, 40).map(positionFromPuzzle).filter((p): p is FreePosition => p !== null);
    expect(positions.length).toBe(40);
    // Most "hanging piece" puzzles leave something of the opponent's loose.
    expect(positions.filter((p) => p.loot.length > 0).length).toBeGreaterThan(20);
  });

  it('loads every pack from disk and builds a balanced run', async () => {
    const rows = await loadFreeRows(async (url) => JSON.parse(readFileSync(`public${url}`, 'utf8')));
    expect(rows.length).toBeGreaterThan(2000);
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const mode of ['loot', 'guard', 'mix'] as const) {
      const run = buildRun(rows, mode, 40, rand);
      expect(run.length).toBe(40);
      const none = run.filter((t) => t.answer.length === 0).length;
      expect(none).toBeGreaterThan(4);
      expect(none).toBeLessThan(20);
      if (mode !== 'mix') expect(run.every((t) => t.kind === mode)).toBe(true);
    }
  });
});

describe('readBests', () => {
  it('reads per-mode bests and treats an old single number as a mixed run', async () => {
    const { readBests, topBest } = await import('./free');
    expect(readBests(12)).toEqual({ mix: 12 });
    expect(readBests({ loot: 9, guard: 4, junk: 3, mix: 'x' })).toEqual({ loot: 9, guard: 4 });
    expect(readBests(undefined)).toEqual({});
    expect(topBest({ loot: 9, guard: 14 })).toBe(14);
    expect(topBest({})).toBe(0);
  });
});
