import { setBgmDucking } from "./bgm-service";

const NARRATION_ENABLED_KEY = "lifegame:v3:narrationEnabled";

export interface NarrationRequest {
  text: string;
  speaker?: string;
  audioUrl?: string;
  fast?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
}

let activeAudio: HTMLAudioElement | null = null;
let cachedZhVoice: SpeechSynthesisVoice | null = null;
let speechToken = 0;

export function isNarrationEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const val = window.localStorage.getItem(NARRATION_ENABLED_KEY);
    return val !== "0";
  } catch {
    return true;
  }
}

export function setNarrationEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NARRATION_ENABLED_KEY, enabled ? "1" : "0");
  } catch {
    // ignore storage errors
  }
  if (!enabled) {
    stopNarration();
  }
}

function pickBestChineseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return cachedZhVoice;

  const zhVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith("zh"),
  );
  if (zhVoices.length === 0) return null;

  // 优先选择更自然的神经网络/高保真中文语音（如 Microsoft Xiaoxiao / Yunxi / Google 普通话 / Tingting）
  const preferredKeywords = ["xiaoxiao", "yunxi", "xiaoyi", "natural", "google", "tingting", "huihui"];
  for (const kw of preferredKeywords) {
    const hit = zhVoices.find((v) => v.name.toLowerCase().includes(kw));
    if (hit) {
      cachedZhVoice = hit;
      return hit;
    }
  }
  cachedZhVoice = zhVoices.find((v) => v.lang.toLowerCase() === "zh-cn") ?? zhVoices[0] ?? null;
  return cachedZhVoice;
}

function sanitizeForSpeech(text: string): string {
  return text
    .replace(/[“”"「」『』]/g, "")
    .replace(/——/g, "，")
    .replace(/\s+/g, " ")
    .trim();
}

export function stopNarration(): void {
  speechToken += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  setBgmDucking(false);
}

export function speakNarration(req: NarrationRequest): void {
  stopNarration();
  if (!isNarrationEnabled()) {
    req.onEnd?.();
    return;
  }

  const myToken = speechToken;
  const finish = () => {
    if (myToken !== speechToken) return;
    setBgmDucking(false);
    req.onEnd?.();
  };

  // 1. 优先播放预录的高品质旁白/配音文件（Phase 2+ 无缝升级路径）
  if (req.audioUrl && typeof Audio !== "undefined") {
    try {
      const audio = new Audio(req.audioUrl);
      activeAudio = audio;
      setBgmDucking(true);
      req.onStart?.();
      audio.onended = finish;
      audio.onerror = finish;
      void audio.play().catch(finish);
      return;
    } catch {
      // fallback to speechSynthesis
    }
  }

  // 2. 本地自然中文旁白解说（Web Speech API）
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    finish();
    return;
  }

  const clean = sanitizeForSpeech(req.text);
  if (!clean) {
    finish();
    return;
  }

  try {
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = "zh-CN";
    const voice = pickBestChineseVoice();
    if (voice) utter.voice = voice;

    // 根据旁白与说话人微调语速和音调，提升剧场区分度
    const baseRate = req.fast ? 1.18 : 0.98;
    utter.rate = baseRate;
    if (req.speaker?.includes("父亲") || req.speaker?.includes("师傅")) {
      utter.pitch = 0.88;
    } else if (req.speaker?.includes("母亲") || req.speaker?.includes("林敏")) {
      utter.pitch = 1.06;
    } else {
      // 旁白解说：沉稳克制
      utter.pitch = 0.96;
    }
    utter.volume = 0.92;

    utter.onstart = () => {
      if (myToken !== speechToken) return;
      setBgmDucking(true);
      req.onStart?.();
    };
    utter.onend = finish;
    utter.onerror = finish;

    window.speechSynthesis.speak(utter);
  } catch {
    finish();
  }
}
