export type BgmTheme =
  | "home"
  | "wuhan_warm"
  | "suzhou_canal"
  | "street_evening"
  | "solemn"
  | "ending";

const BGM_ENABLED_KEY = "lifegame:v3:bgmEnabled";

interface ThemeScore {
  bpm: number;
  /** 主旋律五声音阶/温暖音符频率（Hz），0 表示留白休止 */
  melody: number[];
  /** 低音和弦根音（每 4 拍换一个） */
  bass: number[];
  /** 低通滤镜截止频率，控制温暖度 */
  cutoff: number;
}

const SCORES: Record<BgmTheme, ThemeScore> = {
  // 首页序曲：温暖大调五声（C D E G A）
  home: {
    bpm: 64,
    melody: [261.63, 329.63, 392.0, 0, 440.0, 392.0, 329.63, 293.66, 329.63, 0, 293.66, 261.63, 220.0, 261.63, 293.66, 0],
    bass: [130.81, 110.0, 87.31, 98.0],
    cutoff: 920,
  },
  // 1978 武汉大院：淳厚怀旧（F 大调五声 F G A C D）
  wuhan_warm: {
    bpm: 68,
    melody: [349.23, 392.0, 440.0, 0, 523.25, 440.0, 392.0, 349.23, 293.66, 349.23, 392.0, 0, 440.0, 392.0, 349.23, 0],
    bass: [174.61, 146.83, 116.54, 130.81],
    cutoff: 860,
  },
  // 1998 苏州水巷：江南清雅（G 羽/宫调式 G A B D E）
  suzhou_canal: {
    bpm: 62,
    melody: [392.0, 440.0, 493.88, 587.33, 0, 587.33, 493.88, 440.0, 392.0, 329.63, 392.0, 440.0, 0, 392.0, 329.63, 293.66],
    bass: [196.0, 164.81, 130.81, 146.83],
    cutoff: 1050,
  },
  // 街头暮色：沉静思索（D 小调五声）
  street_evening: {
    bpm: 60,
    melody: [293.66, 349.23, 392.0, 440.0, 0, 392.0, 349.23, 293.66, 261.63, 293.66, 349.23, 0, 329.63, 293.66, 220.0, 0],
    bass: [146.83, 116.54, 130.81, 110.0],
    cutoff: 780,
  },
  // 凝重/离别/风浪：低回克制（A 小调）
  solemn: {
    bpm: 54,
    melody: [220.0, 261.63, 293.66, 0, 329.63, 293.66, 261.63, 0, 246.94, 220.0, 196.0, 0, 220.0, 0, 196.0, 0],
    bass: [110.0, 87.31, 98.0, 82.41],
    cutoff: 660,
  },
  // 终局人生卡：余韵悠长
  ending: {
    bpm: 58,
    melody: [329.63, 392.0, 440.0, 523.25, 0, 440.0, 392.0, 329.63, 293.66, 329.63, 392.0, 0, 329.63, 293.63, 261.63, 0],
    bass: [130.81, 110.0, 87.31, 98.0],
    cutoff: 900,
  },
};

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let lowpass: BiquadFilterNode | null = null;
let stepTimer: number | null = null;
let currentTheme: BgmTheme = "home";
let stepIndex = 0;
let isDucked = false;
let isHidden = false;
let visibilityBound = false;

const NORMAL_VOLUME = 0.16;
const DUCKED_VOLUME = 0.055;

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
    lowpass.connect(masterGain);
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
    masterGain.gain.setTargetAtTime(target, now, 0.28);
  } catch {
    // ignore Web Audio ramp errors
  }
}

function scheduleNote(freq: number, durationSec: number, gainPeak: number, type: OscillatorType): void {
  if (!ctx || !lowpass || freq <= 0) return;
  const now = ctx.currentTime;
  try {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(env);
    env.connect(lowpass);
    osc.start(now);
    osc.stop(now + durationSec + 0.05);
  } catch {
    // ignore audio glitches
  }
}

function tickStep(): void {
  if (!isBgmEnabled() || isHidden || !ctx || ctx.state !== "running") return;
  const score = SCORES[currentTheme];
  const beatSec = 60 / score.bpm;
  const mel = score.melody[stepIndex % score.melody.length] ?? 0;

  if (mel > 0) {
    // 柔和拨弦/温暖电钢音色（基频 + 极轻八度泛音）
    scheduleNote(mel, beatSec * 1.9, 0.28, "triangle");
    scheduleNote(mel * 2, beatSec * 0.9, 0.045, "sine");
  }

  // 每 4 拍铺一层极柔和的低音和弦垫音
  if (stepIndex % 4 === 0) {
    const bassFreq = score.bass[Math.floor(stepIndex / 4) % score.bass.length] ?? 0;
    if (bassFreq > 0) {
      scheduleNote(bassFreq, beatSec * 4.2, 0.24, "sine");
      scheduleNote(bassFreq * 1.5, beatSec * 3.8, 0.09, "sine");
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

  lowpass.frequency.setTargetAtTime(SCORES[currentTheme].cutoff, ctx.currentTime, 0.5);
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
}): BgmTheme {
  if (params.emotion === "sad" || params.emotion === "solemn") return "solemn";
  if (params.sceneKey === "street-evening") return "street_evening";
  if (params.sceneKey === "suzhou-canal" || params.locationId === "suzhou") return "suzhou_canal";
  return "wuhan_warm";
}
