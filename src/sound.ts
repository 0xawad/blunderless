// Synthesized sound. No audio files, so nothing to download and nothing the
// CSP has to allow.
//
// Everything runs through one bus: a gentle compressor so overlapping sounds
// never clip, plus a short synthetic room reverb on a send so tones sit in a
// space instead of beeping in a vacuum.
//
// Two sets for the board (Settings → Sound style):
//   studio  Knox's own. A soft, rounded "thock" like a good keyboard: a
//           resonant filtered click over a low body. Captures land with a
//           sub drop, checks ring a little glass ping.
//   wood    The classic: a pitched wooden "tock" with a contact click.
// Interface and game-show sounds (Free Stuff hits, streaks, the countdown,
// the theme sweep, a new best) are shared, tuned to one pentatonic scale so
// anything that overlaps stays in key.
import { getPrefs } from './prefs';

export type SoundName =
  | 'move'
  | 'opponent'
  | 'capture'
  | 'check'
  | 'castle'
  | 'promote'
  | 'correct'
  | 'wrong'
  | 'illegal'
  | 'win'
  | 'lose'
  | 'draw'
  | 'tick'
  | 'start'
  // interface and drills
  | 'tap'
  | 'whoosh-dark'
  | 'whoosh-light'
  | 'yoink'
  | 'combo'
  | 'countdown'
  | 'buzzer'
  | 'best'
  | 'knox';

export interface SoundOptions {
  /** Steps up the scale: a streak climbs in pitch with every hit. */
  step?: number;
}

interface Bus {
  c: AudioContext;
  master: GainNode;
  dry: GainNode;
  wet: GainNode;
  noise: AudioBuffer;
}

let bus: Bus | null = null;

/** A second of decaying stereo noise: a cheap, convincing small-room impulse. */
function roomImpulse(c: AudioContext, seconds = 0.9): AudioBuffer {
  const n = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2;
  }
  return buf;
}

function whiteNoise(c: AudioContext, seconds = 1): AudioBuffer {
  const n = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function getBus(): Bus | null {
  if (typeof AudioContext === 'undefined') return null;
  if (!bus) {
    // These are interface sounds, not media: on iPhone and iPad the "ambient" session makes them
    // obey the silent switch and mix with whatever music is already playing instead of stopping it.
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'ambient';
    } catch {
      /* not supported: the default behaviour stands */
    }
    const c = new AudioContext({ latencyHint: 'interactive' });
    const master = c.createGain();
    master.gain.value = 0.85;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.003;
    comp.release.value = 0.12;
    // Take the fizz off the top so nothing sounds digital.
    const tone = c.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 10000;
    master.connect(tone).connect(comp).connect(c.destination);

    const dry = c.createGain();
    dry.connect(master);
    const verb = c.createConvolver();
    verb.buffer = roomImpulse(c);
    const wet = c.createGain();
    wet.gain.value = 0.18;
    wet.connect(verb).connect(master);
    bus = { c, master, dry, wet, noise: whiteNoise(c) };
  }
  if (bus.c.state === 'suspended') bus.c.resume().catch(() => {});
  return bus;
}

/** Sends a node to the dry bus and, scaled by `room`, to the reverb. */
function out(b: Bus, node: AudioNode, room = 0.3) {
  node.connect(b.dry);
  if (room > 0) {
    const send = b.c.createGain();
    send.gain.value = room;
    node.connect(send).connect(b.wet);
  }
}

const vary = (x: number, amount = 0.04) => x * (1 + (Math.random() * 2 - 1) * amount);

/** An envelope: silence, a fast rise to `peak`, an exponential fall to nothing by `t + len`. */
function env(c: AudioContext, t: number, peak: number, len: number, attack = 0.003): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  return g;
}

/** A burst of the shared noise buffer, from a random offset so no two sound the same. */
function noiseBurst(b: Bus, t: number, len: number): AudioBufferSourceNode {
  const n = b.c.createBufferSource();
  n.buffer = b.noise;
  n.start(t, Math.random() * 0.5, len + 0.02);
  return n;
}

/** A sine with a pitch glide, through an envelope. */
function tone(b: Bus, t: number, from: number, to: number, len: number, gain: number, type: OscillatorType = 'sine', room = 0.15) {
  const { c } = b;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + len * 0.8);
  const g = env(c, t, gain, len);
  o.connect(g);
  out(b, g, room);
  o.start(t);
  o.stop(t + len + 0.05);
}

// ---------------------------------------------------------------- wood

/** Wooden piece-on-board knock. `pitch` sets the body (lower = heavier), `weight` the loudness and length. */
function tock(b: Bus, t: number, pitch: number, weight = 1) {
  const { c } = b;
  const f = vary(pitch);
  const body = c.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(f * 1.9, t);
  body.frequency.exponentialRampToValueAtTime(f, t + 0.025);
  const bg = env(c, t, 0.32 * weight, 0.09 + 0.05 * weight);
  body.connect(bg);
  out(b, bg, 0.12);
  body.start(t);
  body.stop(t + 0.2 + 0.05 * weight);

  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = vary(2600, 0.08);
  bp.Q.value = 1.4;
  const ng = env(c, t, 0.22 * weight, 0.022, 0.001);
  noiseBurst(b, t, 0.04).connect(bp).connect(ng);
  out(b, ng, 0.08);
}

// ---------------------------------------------------------------- studio

/**
 * The studio "thock": a resonant low-passed click (the felt) over a short low
 * body (the weight), with a little room. Rounder and softer than wood.
 */
function thock(b: Bus, t: number, pitch: number, weight = 1) {
  const { c } = b;
  // Felt: noise through a resonant low-pass that closes fast.
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 7;
  lp.frequency.setValueAtTime(vary(pitch * 9, 0.06), t);
  lp.frequency.exponentialRampToValueAtTime(pitch * 2.2, t + 0.04);
  const ng = env(c, t, 0.5 * weight, 0.06 + 0.02 * weight, 0.0015);
  noiseBurst(b, t, 0.08).connect(lp).connect(ng);
  out(b, ng, 0.1);
  // Weight: a short sine thump under it.
  tone(b, t, vary(pitch * 1.6), pitch * 0.9, 0.07 + 0.04 * weight, 0.28 * weight, 'sine', 0.06);
}

/** Glass ping: two detuned triangles a fifth apart, short and bright. */
function ping(b: Bus, t: number, freq: number, gain = 0.05, len = 0.5) {
  tone(b, t, freq, freq, len, gain, 'triangle', 0.5);
  tone(b, t + 0.004, freq * 1.498, freq * 1.498, len * 0.8, gain * 0.5, 'triangle', 0.5);
}

/** Soft bell: a few slightly inharmonic sine partials with a smooth attack and long tail. */
function bell(b: Bus, t: number, freq: number, opts: { gain?: number; decay?: number; room?: number } = {}) {
  const { c } = b;
  const gain = opts.gain ?? 0.09;
  const decay = opts.decay ?? 0.55;
  const partials: [number, number][] = [
    [1, 1],
    [2.005, 0.28],
    [3.01, 0.08],
  ];
  const g = env(c, t, gain, decay, 0.006);
  out(b, g, opts.room ?? 0.45);
  for (const [ratio, level] of partials) {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq * ratio;
    const pg = c.createGain();
    pg.gain.value = level;
    o.connect(pg).connect(g);
    o.start(t);
    o.stop(t + decay + 0.05);
  }
}

/** A plucked synth note: a saw through a low-pass that snaps shut. Bright, short, game-show. */
function pluck(b: Bus, t: number, freq: number, gain = 0.09, len = 0.22) {
  const { c } = b;
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = freq;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 4;
  lp.frequency.setValueAtTime(freq * 8, t);
  lp.frequency.exponentialRampToValueAtTime(freq * 1.2, t + len * 0.7);
  const g = env(c, t, gain, len, 0.002);
  o.connect(lp).connect(g);
  out(b, g, 0.25);
  o.start(t);
  o.stop(t + len + 0.05);
}

/** Filtered noise sweeping up or down: air moving. The theme switch. */
function sweep(b: Bus, t: number, up: boolean, len = 0.42) {
  const { c } = b;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 2.2;
  const [from, to] = up ? [350, 5200] : [4800, 320];
  bp.frequency.setValueAtTime(from, t);
  bp.frequency.exponentialRampToValueAtTime(to, t + len);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.2, t + len * 0.45);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  noiseBurst(b, t, len).connect(bp).connect(g);
  out(b, g, 0.35);
}

/** A low, rounded "nope": a sine sliding down, no buzz. */
function thud(b: Bus, t: number, from: number, to: number, dur: number, gain = 0.16) {
  tone(b, t, from, to, dur, gain, 'sine', 0.15);
}

/**
 * Knox clearing his throat: a buzzy voice through two vowel formants, pitch
 * rising then falling, "hm-HM". Short enough to be a character, not a sample.
 */
function voice(b: Bus, t: number) {
  const { c } = b;
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(118, t);
  o.frequency.linearRampToValueAtTime(150, t + 0.09);
  o.frequency.setValueAtTime(132, t + 0.13);
  o.frequency.linearRampToValueAtTime(176, t + 0.22);
  o.frequency.exponentialRampToValueAtTime(120, t + 0.34);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.03, t + 0.11);
  g.gain.exponentialRampToValueAtTime(0.13, t + 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
  for (const [f, q, lvl] of [
    [520, 6, 1],
    [1150, 8, 0.55],
  ] as const) {
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f;
    bp.Q.value = q;
    const lg = c.createGain();
    lg.gain.value = lvl;
    o.connect(bp).connect(lg).connect(g);
  }
  out(b, g, 0.2);
  o.start(t);
  o.stop(t + 0.4);
}

// Notes (Hz). Everything melodic sits on C major pentatonic so overlapping cues never clash.
const N = { C4: 261.63, E4: 329.63, G4: 392, A4: 440, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98 };
const SCALE = [N.C5, N.D5, N.E5, N.G5, N.A5, N.C6, N.D6, N.E6, N.G6];
const scaleAt = (step: number) => SCALE[Math.min(SCALE.length - 1, Math.max(0, step))];

type Player = (b: Bus, t: number, o: SoundOptions) => void;

const WOOD: Partial<Record<SoundName, Player>> = {
  move: (b, t) => tock(b, t, 210, 1),
  // The other side's piece lands a little lower and softer, so you can hear whose move it was without looking.
  opponent: (b, t) => tock(b, t, 178, 0.85),
  capture: (b, t) => {
    tock(b, t, 150, 1.4);
    tock(b, t + 0.035, 230, 0.55);
  },
  castle: (b, t) => {
    tock(b, t, 220, 0.45);
    tock(b, t + 0.085, 185, 0.45);
  },
  check: (b, t) => {
    tock(b, t, 200, 1);
    bell(b, t + 0.01, N.E6, { gain: 0.05, decay: 0.45 });
  },
  promote: (b, t) => {
    tock(b, t, 220, 0.8);
    bell(b, t + 0.03, N.G5, { gain: 0.06, decay: 0.4 });
    bell(b, t + 0.11, N.C6, { gain: 0.07, decay: 0.6 });
  },
};

const STUDIO: Partial<Record<SoundName, Player>> = {
  move: (b, t) => thock(b, t, 150, 1),
  opponent: (b, t) => thock(b, t, 118, 0.85),
  capture: (b, t) => {
    thock(b, t, 120, 1.35);
    // a snap on top, and a sub drop underneath: the piece is gone
    thock(b, t + 0.028, 260, 0.45);
    tone(b, t + 0.01, 110, 48, 0.22, 0.26, 'sine', 0.05);
  },
  castle: (b, t) => {
    thock(b, t, 160, 0.6);
    thock(b, t + 0.09, 132, 0.7);
  },
  check: (b, t) => {
    thock(b, t, 145, 1);
    ping(b, t + 0.015, N.E6, 0.045, 0.55);
  },
  promote: (b, t) => {
    thock(b, t, 150, 0.8);
    [N.G5, N.C6, N.E6].forEach((f, i) => ping(b, t + 0.04 + i * 0.06, f, 0.035, 0.45));
  },
};

const SHARED: Record<SoundName, Player> = {
  move: (b, t, o) => STUDIO.move!(b, t, o),
  opponent: (b, t, o) => STUDIO.opponent!(b, t, o),
  capture: (b, t, o) => STUDIO.capture!(b, t, o),
  castle: (b, t, o) => STUDIO.castle!(b, t, o),
  check: (b, t, o) => STUDIO.check!(b, t, o),
  promote: (b, t, o) => STUDIO.promote!(b, t, o),
  // A move that is not allowed: two short dull taps, quieter than "wrong" because nothing was lost.
  illegal: (b, t) => {
    thud(b, t, 190, 150, 0.07, 0.16);
    thud(b, t + 0.09, 190, 150, 0.07, 0.14);
  },
  correct: (b, t) => {
    bell(b, t, N.E5, { gain: 0.06, decay: 0.35, room: 0.35 });
    bell(b, t + 0.075, N.A5, { gain: 0.07, decay: 0.55, room: 0.35 });
  },
  wrong: (b, t) => {
    thud(b, t, 260, 150, 0.2, 0.3);
    thud(b, t + 0.12, 200, 110, 0.24, 0.22);
  },
  win: (b, t) => {
    [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => bell(b, t + i * 0.085, f, { gain: 0.065, decay: 0.9 + i * 0.15 }));
    ping(b, t + 0.36, N.E6, 0.03, 1.1);
  },
  lose: (b, t) => {
    [N.A4, N.E4, N.C4].forEach((f, i) => bell(b, t + i * 0.13, f, { gain: 0.07, decay: 0.8, room: 0.5 }));
  },
  draw: (b, t) => {
    bell(b, t, N.G4, { gain: 0.06, decay: 0.6 });
    bell(b, t + 0.16, N.G4, { gain: 0.05, decay: 0.8 });
  },
  tick: (b, t) => bell(b, t, 1568, { gain: 0.06, decay: 0.12, room: 0.1 }),
  start: (b, t) => {
    pluck(b, t, N.G4, 0.07, 0.2);
    pluck(b, t + 0.08, N.C5, 0.08, 0.3);
  },
  // A tiny tactile click for toggles and pickers.
  tap: (b, t) => {
    const { c } = b;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = vary(3400, 0.1);
    bp.Q.value = 3;
    const g = env(c, t, 0.14, 0.018, 0.001);
    noiseBurst(b, t, 0.03).connect(bp).connect(g);
    out(b, g, 0.05);
  },
  'whoosh-dark': (b, t) => {
    sweep(b, t, false);
    tone(b, t + 0.18, N.G4, N.C4, 0.5, 0.05, 'sine', 0.6);
  },
  'whoosh-light': (b, t) => {
    sweep(b, t, true);
    ping(b, t + 0.2, N.G5, 0.03, 0.6);
  },
  // Free Stuff: a piece snatched. Climbs the scale with the streak.
  yoink: (b, t, o) => {
    const f = scaleAt(o.step ?? 0);
    tone(b, t, f * 0.5, f, 0.08, 0.12, 'triangle', 0.1);
    pluck(b, t + 0.03, f, 0.08, 0.2);
  },
  // Every fifth in a row: a little chord stab.
  combo: (b, t, o) => {
    const root = scaleAt((o.step ?? 0) + 2);
    [1, 1.25, 1.5].forEach((r, i) => pluck(b, t + i * 0.018, root * r, 0.055, 0.35));
    ping(b, t + 0.06, root * 2, 0.03, 0.5);
  },
  countdown: (b, t) => {
    const { c } = b;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 5;
    const g = env(c, t, 0.22, 0.05, 0.001);
    noiseBurst(b, t, 0.06).connect(bp).connect(g);
    out(b, g, 0.1);
    tone(b, t, 1046, 1046, 0.06, 0.05, 'sine', 0.1);
  },
  buzzer: (b, t) => {
    tone(b, t, 196, 190, 0.45, 0.07, 'square', 0.25);
    tone(b, t, 98, 95, 0.45, 0.1, 'sine', 0.2);
  },
  best: (b, t) => {
    [N.C5, N.E5, N.G5, N.C6, N.E6].forEach((f, i) => pluck(b, t + i * 0.07, f, 0.07, 0.3));
    [N.G6, N.E6].forEach((f, i) => ping(b, t + 0.4 + i * 0.09, f, 0.03, 1.2));
  },
  knox: (b, t) => voice(b, t),
};

// Two sounds of the same kind fired within a few ms (e.g. a move echoed by
// two listeners) should play once, not phase against each other.
const lastAt: Partial<Record<SoundName, number>> = {};

/** Full-scale level of the master bus; the volume setting scales it down. */
const MASTER = 1.15;

// Vibration patterns in ms. Kept short: a tap you feel, not a buzz you notice.
const HAPTICS: Partial<Record<SoundName, number | number[]>> = {
  move: 8,
  capture: 14,
  castle: [8, 30, 8],
  check: [10, 40, 12],
  promote: [10, 30, 10, 30, 16],
  wrong: [18, 40, 18],
  illegal: [12, 30, 12],
  correct: 10,
  win: [12, 40, 12, 40, 24],
  lose: 30,
  tap: 5,
  yoink: 12,
  combo: [10, 30, 10, 30, 20],
  countdown: 6,
  buzzer: [40, 30, 40],
  best: [12, 40, 12, 40, 12, 40, 30],
};

/** A short vibration for an event, where the device supports it and the setting is on. Works with sound muted. */
export function haptic(name: SoundName) {
  if (!getPrefs().haptics) return;
  const pattern = HAPTICS[name];
  if (pattern === undefined || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* blocked until the first tap, or not allowed: ignore */
  }
}

export function play(name: SoundName, opts: SoundOptions = {}) {
  const prefs = getPrefs();
  if (!prefs.sound) return haptic(name);
  const b = getBus();
  if (!b) return;
  const now = b.c.currentTime;
  if (now - (lastAt[name] ?? -1) < 0.03) return;
  lastAt[name] = now;
  haptic(name);
  try {
    // Relative level only: the device's own volume governs the final output.
    b.master.gain.setValueAtTime(MASTER * Math.max(0, Math.min(1, prefs.volume)), now);
    const player = (prefs.soundSet === 'wood' ? WOOD[name] : undefined) ?? SHARED[name];
    // A hair of lookahead so the first envelope point is never in the past.
    player(b, now + 0.005, opts);
  } catch {
    /* audio not available */
  }
}

/** Picks the right sound for a move that just happened. */
export function playMove(opts: { capture?: boolean; check?: boolean; castle?: boolean; promote?: boolean; mate?: boolean; opponent?: boolean }) {
  if (opts.mate) return play('check');
  if (opts.promote) return play('promote');
  if (opts.check) return play('check');
  if (opts.capture) return play('capture');
  if (opts.castle) return play('castle');
  play(opts.opponent ? 'opponent' : 'move');
}

/**
 * Browsers need a user gesture before audio starts; call this from any click.
 * Does nothing while sounds are off, so a muted app never builds an audio graph.
 */
export function unlockAudio() {
  if (getPrefs().sound) getBus();
}

/**
 * Building the audio graph (context + reverb impulse) takes a few dozen ms.
 * Done lazily on the first move, it stalls that move's animation, so do it
 * in idle time after the first interaction instead.
 */
export function warmAudioOnFirstInteraction() {
  const warm = () => {
    window.removeEventListener('pointerdown', warm, true);
    window.removeEventListener('keydown', warm, true);
    if ('requestIdleCallback' in window) requestIdleCallback(unlockAudio, { timeout: 500 });
    else setTimeout(unlockAudio, 50);
  };
  window.addEventListener('pointerdown', warm, true);
  window.addEventListener('keydown', warm, true);
}
