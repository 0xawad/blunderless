// The Climb: Knox's path to 1500. Seven habits in the order they win games
// below that level, each scored from what the app already measures: the
// weakness profile from your reviewed games, puzzle solve rates by theme,
// the Free Stuff drill, your repertoire and endgame drills.
//
// Every number is optional. A rung with nothing to go on is 'unknown', and the
// first rung that is not solid is where you are.
import { copy } from '../copy';
import type { CoachCounts } from './data';
import type { Motifs, ThemeStat } from './motifs';
import type { Profile, SignalId, SignalStatus } from './profile';

export type RungId = 'hang' | 'loot' | 'tactics' | 'mates' | 'openings' | 'convert' | 'clock';
export type RungStatus = 'solid' | 'working' | 'todo' | 'unknown';

export const RUNGS: readonly RungId[] = ['hang', 'loot', 'tactics', 'mates', 'openings', 'convert', 'clock'];

/** At or above: solid. Below WORKING: leaking. */
export const SOLID = 85;
export const WORKING = 60;
/** A puzzle theme needs this many recent attempts before its rate counts. */
export const MIN_THEME_TRIES = 8;
/** Free Stuff positions cleared in one run that count as full marks. */
export const FREE_FULL = 16;
/** Repertoire lines known that count as "two openings, known cold". */
export const LINES_FULL = 24;

export interface Rung {
  id: RungId;
  status: RungStatus;
  /** 0-100, or null with nothing to go on. */
  score: number | null;
  /** What the score is made of, in words. */
  evidence: string[];
  /** Where to train it. */
  to: string;
}

export interface Climb {
  rungs: Rung[];
  /** The first rung that is not solid; null when every one is. */
  current: RungId | null;
  solid: number;
}

export interface ClimbInput {
  profile: Profile | null;
  motifs: Motifs | null;
  counts: Pick<CoachCounts, 'linesKnown' | 'linesTotal'>;
  /** Best Free Stuff runs (positions cleared), 0 if never played: guarding your own pieces, and taking theirs. A mixed run counts for both. */
  freeGuard: number;
  freeLoot: number;
  endgamesWon: number;
  endgamesTotal: number;
}

const SIGNAL_SCORE: Record<SignalStatus, number | null> = { strong: 100, ok: 72, weak: 30, insufficient: null };

const TO: Record<RungId, string> = {
  hang: '/free?mode=guard',
  loot: '/free?mode=loot',
  tactics: '/puzzles?theme=fork',
  mates: '/puzzles?theme=mateIn1',
  openings: '/openings',
  convert: '/endgames',
  clock: '/play',
};

type Metric = { score: number; text: string } | null;

function signal(profile: Profile | null, id: SignalId): Metric {
  const sig = profile?.signals.find((x) => x.id === id);
  if (!sig) return null;
  const score = SIGNAL_SCORE[sig.status];
  return score === null ? null : { score, text: sig.evidence };
}

function themes(motifs: Motifs | null, ids: readonly string[]): Metric {
  const stats = (motifs?.themes ?? []).filter((t: ThemeStat) => ids.includes(t.theme) && t.recentAttempts >= MIN_THEME_TRIES && t.recentPct !== null);
  if (stats.length === 0) return null;
  const tries = stats.reduce((n, t) => n + t.recentAttempts, 0);
  const pct = Math.round(stats.reduce((n, t) => n + (t.recentPct ?? 0) * t.recentAttempts, 0) / tries);
  const label = stats.map((t) => t.label).join(', ');
  // A solve rate of 85% is mastery (see MASTERED in motifs.ts): score it as full marks.
  return { score: Math.min(100, Math.round((pct / 85) * 100)), text: copy.climb.themeRate(label, pct, tries) };
}

function ratio(have: number, full: number, text: string): Metric {
  if (full <= 0) return null;
  return { score: Math.min(100, Math.round((have / full) * 100)), text };
}

function rung(id: RungId, metrics: Metric[]): Rung {
  const have = metrics.filter((m): m is NonNullable<Metric> => m !== null);
  if (have.length === 0) return { id, status: 'unknown', score: null, evidence: [], to: TO[id] };
  const score = Math.round(have.reduce((n, m) => n + m.score, 0) / have.length);
  const status: RungStatus = score >= SOLID ? 'solid' : score >= WORKING ? 'working' : 'todo';
  return { id, status, score, evidence: have.map((m) => m.text), to: TO[id] };
}

export function buildClimb(input: ClimbInput): Climb {
  const { profile, motifs, counts, freeGuard, freeLoot, endgamesWon, endgamesTotal } = input;
  const drill = (n: number) => (n > 0 ? ratio(n, FREE_FULL, copy.climb.freeBest(n)) : null);

  const rungs: Rung[] = [
    rung('hang', [signal(profile, 'hung'), drill(freeGuard)]),
    rung('loot', [themes(motifs, ['hangingPiece']), drill(freeLoot)]),
    rung('tactics', [signal(profile, 'tactics'), themes(motifs, ['fork', 'pin', 'skewer', 'discoveredAttack'])]),
    rung('mates', [signal(profile, 'mates'), themes(motifs, ['mateIn1', 'mateIn2', 'backRankMate'])]),
    rung('openings', [
      signal(profile, 'prep'),
      counts.linesKnown > 0 ? ratio(counts.linesKnown, Math.min(LINES_FULL, counts.linesTotal), copy.climb.linesKnown(counts.linesKnown, counts.linesTotal)) : null,
    ]),
    rung('convert', [signal(profile, 'conversion'), endgamesWon > 0 ? ratio(endgamesWon, endgamesTotal, copy.climb.endgamesWon(endgamesWon, endgamesTotal)) : null]),
    rung('clock', [signal(profile, 'clock')]),
  ];

  const current = rungs.find((r) => r.status !== 'solid')?.id ?? null;
  return { rungs, current, solid: rungs.filter((r) => r.status === 'solid').length };
}
