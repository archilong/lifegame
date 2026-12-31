export type BgmTheme =
  | "home"
  | "wuhan_warm"
  | "suzhou_canal"
  | "shenyang_winter"
  | "chengdu_teahouse"
  | "republic_strings"
  | "future_ambient"
  | "street_evening"
  | "solemn"
  | "ending";

const BGM_ENABLED_KEY = "lifegame:v3:bgmEnabled";

interface ThemeScore {
  bpm: number;
  /** 柔润原声钢琴右手旋律（Hz），0 为呼吸留白 */
  melody: number[];
  /** 左手温暖大提琴/和弦铺底（每 4 拍换和声根音 + 五度） */
  chords: [number, number][];
  cutoff: number;
}

const SCORES: Record<BgmTheme, ThemeScore> = {
  home: {
    bpm: 56,
    melody: [261.63, 0, 329.63, 392.0, 0, 440.0, 392.0, 0, 329.63, 293.66, 0, 261.63, 293.66, 0, 329.63, 0],
    chords: [
      [130.81, 196.0],
      [110.0, 164.81],
      [87.31, 130.81],
      [98.0, 146.83],
    ],
    cutoff: 1450,
  },
  wuhan_warm: {
    bpm: 60,
    melody: [349.23, 0, 392.0, 440.0, 0, 523.25, 440.0, 392.0, 349.23, 0, 293.66, 349.23, 392.0, 0, 349.23, 0],
    chords: [
      [174.61, 261.63],
      [146.83, 220.0],
      [116.54, 174.61],
      [130.81, 196.0],
    ],
    cutoff: 1300,
  },
  suzhou_canal: {
    bpm: 54,
    melody: [392.0, 440.0, 0, 493.88, 587.33, 0, 493.88, 440.0, 392.0, 0, 329.63, 392.0, 440.0, 0, 392.0, 0],
    chords: [
      [196.0, 293.66],
      [164.81, 246.94],
      [130.81, 196.0],
      [146.83, 220.0],
    ],
    cutoff: 1600,
  },
  shenyang_winter: {
    bpm: 50,
    melody: [246.94, 0, 293.66, 329.63, 0, 392.0, 329.63, 0, 293.66, 246.94, 0, 220.0, 246.94, 0, 293.66, 0],
    chords: [
      [123.47, 185.0],
      [110.0, 164.81],
      [98.0, 146.83],
      [82.41, 123.47],
    ],
    cutoff: 1080,
  },
  chengdu_teahouse: {
    bpm: 58,
    melody: [329.63, 392.0, 0, 440.0, 523.25, 0, 440.0, 392.0, 329.63, 0, 293.66, 329.63, 392.0, 0, 329.63, 0],
    chords: [
      [164.81, 246.94],
      [130.81, 196.0],
      [146.83, 220.0],
      [110.0, 164.81],
    ],
    cutoff: 1520,
  },
  republic_strings: {
    bpm: 48,
    melody: [293.66, 0, 329.63, 349.23, 0, 440.0, 392.0, 0, 349.23, 329.63, 0, 293.66, 261.63, 0, 293.66, 0],
    chords: [
      [146.83, 220.0],
      [110.0, 164.81],
      [116.54, 174.61],
      [130.81, 196.0],
    ],
    cutoff: 1020,
  },
  future_ambient: {
    bpm: 64,
    melody: [392.0, 0, 493.88, 587.33, 0, 659.25, 587.33, 0, 493.88, 440.0, 0, 392.0, 493.88, 0, 587.33, 0],
    chords: [
      [196.0, 293.66],
      [164.81, 246.94],
      [146.83, 220.0],
      [130.81, 196.0],
    ],
    cutoff: 1850,
  },
  street_evening: {
    bpm: 52,
    melody: [293.66, 0, 349.23, 392.0, 0, 440.0, 392.0, 349.23, 293.66, 0, 261.63, 293.66, 329.63, 0, 293.66, 0],
    chords: [
      [146.83, 220.0],
      [116.54, 174.61],
      [130.81, 196.0],
      [110.0, 164.81],
    ],
    cutoff: 1180,
  },
  solemn: {
    bpm: 48,
    melody: [220.0, 0, 261.63, 0, 293.66, 329.63, 0, 293.66, 261.63, 0, 246.94, 220.0, 0, 196.0, 220.0, 0],
    chords: [
      [110.0, 164.81],
      [87.31, 130.81],
      [98.0, 146.83],
      [82.41, 123.47],
    ],
    cutoff: 960,
  },
  ending: {
    bpm: 52,
    melody: [329.63, 0, 392.0, 440.0, 523.25, 0, 440.0, 392.0, 329.63, 0, 293.66, 329.63, 392.0, 0, 261.63, 0],
    chords: [
      [130.81, 196.0],
      [110.0, 164.81],
      [87.31, 130.81],
      [98.0, 146.83],
    ],
    cutoff: 1380,
  },
};

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let dryBus: GainNode | null = null;
let wetBus: GainNode | null = null;
let lowpass: BiquadFilterNode | null = null;
let stepTimer: number | null = null;
let currentTheme: BgmTheme = "home";
let stepIndex = 0;
let isDucked = false;
let isHidden = false;
let visibilityBound = false;

const NORMAL_VOLUME = 0.2;
const DUCKED_VOLUME = 0.06;

export function isBgmEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const val = window.localStorage.getItem(BGM_ENABLED_KEY);
    return val !== "0";
  } catch {
    return true;
  }
}

export function setBgmEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BGM_ENABLED_KEY, enabled ? "1" : "0");
  } catch {
    // ignore storage errors
  }
  if (enabled) {
    startBgm(currentTheme);
  } else {
    stopBgm();
  }
}

/** 生成 2.4 秒温暖大厅立体声卷积混响 Impulse Response，消除电子干声 */
function createWarmReverbIR(audioCtx: AudioContext): AudioBuffer {
  const rate = audioCtx.sampleRate;
  const length = Math.floor(rate * 2.4);
  const impulse = audioCtx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const decay = Math.pow(1 - i / length, 2.8);
      const white = Math.random() * 2 - 1;
      // 柔和一阶低通让混响尾音温暖如木质音乐厅
      lp = lp * 0.78 + white * 0.22;
      data[i] = lp * decay * 0.45;
    }
  }
  return impulse;
}

function ensureGraph(): boolean {
  if (typeof window === "undefined") return false;
  if (!ctx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return false;
    ctx = new Ctx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = SCORES[currentTheme].cutoff;
    lowpass.Q.value = 0.6;

    dryBus = ctx.createGain();
    dryBus.gain.value = 0.65;

    wetBus = ctx.createGain();
    wetBus.gain.value = 0.48;

    const convolver = ctx.createConvolver();
    convolver.buffer = createWarmReverbIR(ctx);

    lowpass.connect(dryBus);
    lowpass.connect(convolver);
    convolver.connect(wetBus);

    dryBus.connect(masterGain);
    wetBus.connect(masterGain);
    masterGain.connect(ctx.destination);
  }
  if (!visibilityBound && typeof document !== "undefined") {
    visibilityBound = true;
    document.addEventListener("visibilitychange", () => {
      isHidden = document.hidden;
      updateTargetVolume();
    });
  }
  return true;
}

function updateTargetVolume(): void {
  if (!ctx || !masterGain) return;
  const now = ctx.currentTime;
  const target =
    !isBgmEnabled() || isHidden ? 0.0001 : isDucked ? DUCKED_VOLUME : NORMAL_VOLUME;
  try {
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(target, now, 0.32);
  } catch {
    // ignore Web Audio ramp errors
  }
}

/** 模拟原声柔音钢琴（Felt Piano）：自然击弦瞬态 + 基频/二三谐波差异化衰减 */
function playFeltPianoNote(freq: number, durationSec: number, velocity: number): void {
  if (!ctx || !lowpass || freq <= 0) return;
  const now = ctx.currentTime;
  try {
    const noteGain = ctx.createGain();
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.linearRampToValueAtTime(velocity, now + 0.018);
    noteGain.gain.exponentialRampToValueAtTime(velocity * 0.38, now + 0.35);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    noteGain.connect(lowpass);

    const harmonics: Array<{ ratio: number; amp: number; type: OscillatorType; detune: number }> = [
      { ratio: 1, amp: 0.72, type: "sine", detune: -1.5 },
      { ratio: 1, amp: 0.35, type: "triangle", detune: 1.8 },
      { ratio: 2, amp: 0.16, type: "sine", detune: 0.5 },
      { ratio: 3, amp: 0.04, type: "sine", detune: -0.8 },
    ];

    for (const h of harmonics) {
      const osc = ctx.createOscillator();
      const hg = ctx.createGain();
      osc.type = h.type;
      osc.frequency.setValueAtTime(freq * h.ratio, now);
      osc.detune.setValueAtTime(h.detune, now);
      hg.gain.setValueAtTime(h.amp, now);
      if (h.ratio > 1) {
        // 高次泛音衰减更快，呈现真实木质琴箱温暖感
        hg.gain.exponentialRampToValueAtTime(0.001, now + durationSec * 0.45);
      }
      osc.connect(hg);
      hg.connect(noteGain);
      osc.start(now);
      osc.stop(now + durationSec + 0.08);
    }
  } catch {
    // ignore Web Audio exceptions
  }
}

/** 温暖弦乐/大提琴铺底（慢起音、慢消散） */
function playWarmStringPad(freq: number, durationSec: number, gainPeak: number): void {
  if (!ctx || !lowpass || freq <= 0) return;
  const now = ctx.currentTime;
  try {
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + durationSec * 0.32);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    env.connect(lowpass);

    for (const detune of [-4, 4]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(detune, now);
      osc.connect(env);
      osc.start(now);
      osc.stop(now + durationSec + 0.1);
    }
  } catch {
    // ignore
  }
}

function tickStep(): void {
  if (!isBgmEnabled() || isHidden || !ctx || ctx.state !== "running") return;
  const score = SCORES[currentTheme];
  const beatSec = 60 / score.bpm;
  const mel = score.melody[stepIndex % score.melody.length] ?? 0;

  if (mel > 0) {
    // 轻微人手力度起伏，避免机械感
    const humanVel = 0.22 + ((stepIndex * 7) % 5) * 0.015;
    playFeltPianoNote(mel, beatSec * 2.8, humanVel);
  }

  if (stepIndex % 4 === 0) {
    const chord = score.chords[Math.floor(stepIndex / 4) % score.chords.length];
    if (chord) {
      playWarmStringPad(chord[0], beatSec * 4.4, 0.14);
      playWarmStringPad(chord[1], beatSec * 4.0, 0.08);
    }
  }

  stepIndex = (stepIndex + 1) % 64;
}

export function startBgm(theme?: BgmTheme): void {
  if (theme) currentTheme = theme;
  if (!isBgmEnabled()) return;
  if (!ensureGraph() || !ctx || !lowpass) return;

  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  lowpass.frequency.setTargetAtTime(SCORES[currentTheme].cutoff, ctx.currentTime, 0.6);
  updateTargetVolume();

  if (stepTimer !== null) {
    window.clearInterval(stepTimer);
    stepTimer = null;
  }

  const intervalMs = Math.round((60 / SCORES[currentTheme].bpm) * 1000);
  tickStep();
  stepTimer = window.setInterval(tickStep, intervalMs);
}

export function setBgmTheme(theme: BgmTheme): void {
  if (currentTheme === theme && stepTimer !== null) {
    updateTargetVolume();
    return;
  }
  currentTheme = theme;
  stepIndex = 0;
  if (isBgmEnabled()) {
    startBgm(theme);
  }
}

export function setBgmDucking(ducked: boolean): void {
  isDucked = ducked;
  updateTargetVolume();
}

export function stopBgm(): void {
  if (stepTimer !== null) {
    window.clearInterval(stepTimer);
    stepTimer = null;
  }
  updateTargetVolume();
}

export function resolveBgmTheme(params: {
  locationId?: string;
  sceneKey?: string;
  emotion?: string;
  eraPackId?: string;
}): BgmTheme {
  if (params.emotion === "sad" || params.emotion === "solemn") return "solemn";
  if (params.eraPackId === "era-1900-1948" || params.sceneKey === "shanghai-bund" || params.sceneKey === "beiping-hutong") {
    return "republic_strings";
  }
  if (params.eraPackId === "era-2027-2060" || params.sceneKey === "future-shanghai" || params.sceneKey === "future-chengdu") {
    return "future_ambient";
  }
  if (params.sceneKey === "street-evening") return "street_evening";
  if (params.sceneKey === "shenyang-factory" || params.locationId === "shenyang") {
    return "shenyang_winter";
  }
  if (params.sceneKey === "chengdu-teahouse" || params.locationId === "chengdu") {
    return "chengdu_teahouse";
  }
  if (params.sceneKey === "suzhou-canal" || params.locationId === "suzhou") return "suzhou_canal";
  return "wuhan_warm";
}
