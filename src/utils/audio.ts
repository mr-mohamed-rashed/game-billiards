let sharedAudioCtx: AudioContext | null = null;
let sharedClackNoiseBuffer: AudioBuffer | null = null;
let sharedCueNoiseBuffer: AudioBuffer | null = null;
let lastClackSoundTime = 0;
let lastCushionSoundTime = 0;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAudioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) sharedAudioCtx = new AudioContextClass();
  }
  if (sharedAudioCtx && sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockAudio() {
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
}

function getNoiseBuffer(
  ctx: AudioContext,
  durationSec: number,
  decaySec: number,
  cache: "clack" | "cue"
): AudioBuffer {
  const existing = cache === "clack" ? sharedClackNoiseBuffer : sharedCueNoiseBuffer;
  if (existing && existing.sampleRate === ctx.sampleRate) {
    return existing;
  }
  const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const output = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * decaySec));
  }
  if (cache === "clack") sharedClackNoiseBuffer = buffer;
  else sharedCueNoiseBuffer = buffer;
  return buffer;
}

/**
 * Realistic phenolic-resin billiard ball-to-ball collision ("clack").
 * Uses fixed high-Q modal partials + ultra-short contact transient (no pitch sweep,
 * which avoids the hollow plastic/ping-pong "bloink" sound).
 */
export function playBallClack(relativeSpeed: number) {
  const now = performance.now();
  if (now - lastClackSoundTime < 26) return;
  lastClackSoundTime = now;

  const ctx = getAudioContext();
  if (!ctx || ctx.state === "suspended") return;
  const t = ctx.currentTime;

  const intensity = Math.min(1.0, Math.max(0.08, relativeSpeed / 16));
  const vol = Math.pow(intensity, 0.85);
  const pitchVar = 0.97 + Math.random() * 0.06;

  // 1. Instantaneous elastic contact transient (crisp high-frequency click)
  try {
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = getNoiseBuffer(ctx, 0.014, 0.0022, "clack");

    const hp = ctx.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.setValueAtTime(3400 * pitchVar, t);
    hp.Q.setValueAtTime(1.4, t);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(vol * 0.65, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.014);

    noiseSrc.connect(hp);
    hp.connect(nGain);
    nGain.connect(ctx.destination);
    noiseSrc.start(t);
  } catch {}

  // 2. Solid phenolic resin modal resonances (fixed frequencies, fast decay)
  const modes: Array<[number, number, number]> = [
    [2280 * pitchVar, 0.34, 0.018],
    [3560 * pitchVar, 0.22, 0.013],
    [5150 * pitchVar, 0.12 * (0.5 + 0.5 * intensity), 0.009],
  ];

  for (let i = 0; i < modes.length; i++) {
    const [freq, amp, decay] = modes[i];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(vol * amp, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + decay);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + decay + 0.003);
  }

  // 3. Subtle slate/mass body thud for physical weight
  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  bodyOsc.type = "sine";
  bodyOsc.frequency.setValueAtTime(215 * pitchVar, t);
  bodyOsc.frequency.exponentialRampToValueAtTime(125, t + 0.016);

  bodyGain.gain.setValueAtTime(vol * 0.16, t);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.018);

  bodyOsc.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  bodyOsc.start(t);
  bodyOsc.stop(t + 0.02);
}

/**
 * Dull rubber/felt rail cushion rebound thump.
 */
export function playCushionBounce(speed: number) {
  const now = performance.now();
  if (now - lastCushionSoundTime < 35) return;
  lastCushionSoundTime = now;

  const ctx = getAudioContext();
  if (!ctx || ctx.state === "suspended") return;
  const t = ctx.currentTime;

  const vol = Math.min(0.85, Math.max(0.06, speed / 18));

  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(135 + Math.random() * 18, t);
  osc.frequency.exponentialRampToValueAtTime(62, t + 0.036);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(260, t);

  gain.gain.setValueAtTime(vol * 0.42, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.042);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(t);
  osc.stop(t + 0.045);
}

export function playPocketDrop() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(160, t);
  osc.frequency.exponentialRampToValueAtTime(55, t + 0.16);
  gain.gain.setValueAtTime(0.85, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.22);
}

/**
 * Realistic chalked leather cue-tip strike on the cue ball.
 * Combines a dry leather/chalk transient, a tight wooden shaft/ball thump,
 * and a subtle high-frequency phenolic click for hard shots.
 */
export function playCueStrike(power: number) {
  const ctx = getAudioContext();
  if (!ctx || ctx.state === "suspended") return;
  const t = ctx.currentTime;

  const intensity = Math.min(1.0, Math.max(0.15, power / 100));
  const vol = Math.pow(intensity, 0.8);
  const pitchVar = 0.96 + Math.random() * 0.08;

  // 1. Dry leather tip / chalk transient
  try {
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = getNoiseBuffer(ctx, 0.022, 0.0045, "cue");

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime((1650 + intensity * 700) * pitchVar, t);
    bp.Q.setValueAtTime(1.8, t);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(vol * 0.58, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.02);

    noiseSrc.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noiseSrc.start(t);
  } catch {}

  // 2. Tight wooden shaft / solid ball body thump (very short, no cartoon sweep)
  const thumpOsc = ctx.createOscillator();
  const thumpFilter = ctx.createBiquadFilter();
  const thumpGain = ctx.createGain();

  thumpOsc.type = "triangle";
  thumpOsc.frequency.setValueAtTime(210 * pitchVar, t);
  thumpOsc.frequency.exponentialRampToValueAtTime(92, t + 0.022);

  thumpFilter.type = "lowpass";
  thumpFilter.frequency.setValueAtTime(520, t);

  thumpGain.gain.setValueAtTime(vol * 0.52, t);
  thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.026);

  thumpOsc.connect(thumpFilter);
  thumpFilter.connect(thumpGain);
  thumpGain.connect(ctx.destination);
  thumpOsc.start(t);
  thumpOsc.stop(t + 0.028);

  // 3. Crisp phenolic tip-to-ball click (more audible on firm/break shots)
  const clickOsc = ctx.createOscillator();
  const clickGain = ctx.createGain();
  clickOsc.type = "sine";
  clickOsc.frequency.setValueAtTime(2450 * pitchVar, t);

  clickGain.gain.setValueAtTime(vol * 0.16 * (0.4 + 0.6 * intensity), t);
  clickGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.011);

  clickOsc.connect(clickGain);
  clickGain.connect(ctx.destination);
  clickOsc.start(t);
  clickOsc.stop(t + 0.014);
}

export function playFoulBuzzer() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(130, t);
  osc.frequency.setValueAtTime(110, t + 0.12);
  gain.gain.setValueAtTime(0.4, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.28);
}

export function playMissedSound() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime;

  // Realistic cue sports missed shot sound (subtle soft descending tone)
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = "sine";
  osc.frequency.setValueAtTime(260, t);
  osc.frequency.exponentialRampToValueAtTime(170, t + 0.12);
  osc.frequency.exponentialRampToValueAtTime(120, t + 0.26);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(380, t);
  filter.frequency.exponentialRampToValueAtTime(150, t + 0.26);

  gain.gain.setValueAtTime(0.32, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(t);
  osc.stop(t + 0.28);
}

export function playSuccessChime() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t + i * 0.08);
    gain.gain.setValueAtTime(0.25, t + i * 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t + i * 0.08);
    osc.stop(t + i * 0.08 + 0.25);
  });
}

export function playCinematicWhoosh() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = "sine";
  osc.frequency.setValueAtTime(160, t);
  osc.frequency.exponentialRampToValueAtTime(42, t + 0.65);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(420, t);
  filter.frequency.exponentialRampToValueAtTime(75, t + 0.65);

  gain.gain.setValueAtTime(0.001, t);
  gain.gain.linearRampToValueAtTime(0.4, t + 0.12);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(t);
  osc.stop(t + 0.65);
}
