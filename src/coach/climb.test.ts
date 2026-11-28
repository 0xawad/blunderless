import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
import { buildClimb, FREE_FULL, RUNGS, type ClimbInput } from './climb';
import type { Motifs, ThemeStat } from './motifs';
import type { Profile, Signal, SignalId, SignalStatus } from './profile';

const base: ClimbInput = { profile: null, motifs: null, counts: { linesKnown: 0, linesTotal: 130 }, freeGuard: 0, freeLoot: 0, endgamesWon: 0, endgamesTotal: 13 };

function profile(statuses: Partial<Record<SignalId, SignalStatus>>): Profile {
  const signals = Object.entries(statuses).map(
    ([id, status]) => ({ id, status, evidence: `${id} is ${status}`, title: id, value: 0, valueText: '', sample: 10, examples: [], action: { kind: 'play', to: '/play', label: '' }, severity: 0 }) as Signal,
  );
  return { signals } as unknown as Profile;
}

function theme(id: string, recentPct: number, recentAttempts = 20): ThemeStat {
  return { theme: id, label: id, attempts: recentAttempts, solved: 0, solvedPct: recentPct, recentAttempts, recentPct, lastAt: 1 };
}

describe('buildClimb', () => {
  it('has every rung in order, a sentence for each, and nothing known on day one', () => {
    const c = buildClimb(base);
    expect(c.rungs.map((r) => r.id)).toEqual([...RUNGS]);
    for (const id of RUNGS) expect(copy.climb.rungs[id].title).toBeTruthy();
    expect(c.rungs.every((r) => r.status === 'unknown' && r.score === null)).toBe(true);
    expect(c.current).toBe('hang');
    expect(c.solid).toBe(0);
  });

  it('scores a rung from the profile and the drills together', () => {
    const c = buildClimb({ ...base, profile: profile({ hung: 'strong' }), freeGuard: FREE_FULL, freeLoot: FREE_FULL });
    const hang = c.rungs[0];
    expect(hang).toMatchObject({ status: 'solid', score: 100 });
    expect(hang.evidence).toEqual(['hung is strong', copy.climb.freeBest(FREE_FULL)]);
    // The loot drill scores the next rung.
    expect(c.rungs[1].status).toBe('solid');
    expect(c.current).toBe('tactics');
  });

  it('calls a weak signal leaking and stops the climb there', () => {
    const c = buildClimb({ ...base, profile: profile({ hung: 'weak', tactics: 'strong' }) });
    expect(c.rungs[0]).toMatchObject({ status: 'todo', score: 30 });
    expect(c.rungs[2]).toMatchObject({ status: 'solid' });
    expect(c.current).toBe('hang');
  });

  it('reads puzzle themes only with enough recent tries, weighted by tries', () => {
    const motifs = { themes: [theme('fork', 85, 20), theme('pin', 40, 4), theme('mateIn1', 51, 10)] } as unknown as Motifs;
    const c = buildClimb({ ...base, motifs });
    expect(c.rungs[2]).toMatchObject({ status: 'solid', score: 100 }); // the pin is ignored: four tries
    expect(c.rungs[3]).toMatchObject({ status: 'working', score: 60 });
  });

  it('counts repertoire lines and endgames won', () => {
    const c = buildClimb({ ...base, counts: { linesKnown: 12, linesTotal: 130 }, endgamesWon: 13 });
    expect(c.rungs[4]).toMatchObject({ status: 'todo', score: 50 });
    expect(c.rungs[5]).toMatchObject({ status: 'solid', score: 100 });
  });
});
