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
let speechToken = 0;
let manifestPromise: Promise<Record<string, string>> | null = null;
let manifestCache: Record<string, string> | null = null;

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

function sanitizeForSpeech(text: string): string {
  return text
    .replace(/[“”"「」『』]/g, "")
    .replace(/——/g, "，")
    .replace(/\s+/g, " ")
    .trim();
}

// 与 tools/src/generate-era-voices.ts 完全一致的双 FNV-1a 哈希
export function hashSpeechText(text: string): string {
  const clean = sanitizeForSpeech(text);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export function preloadVoiceManifest(): Promise<Record<string, string>> {
  if (manifestCache) return Promise.resolve(manifestCache);
  if (manifestPromise) return manifestPromise;
  if (typeof fetch === "undefined") {
    manifestCache = {};
    return Promise.resolve(manifestCache);
  }
  manifestPromise = fetch("./voice/manifest.json")
    .then((res) => (res.ok ? (res.json() as Promise<Record<string, string>>) : {}))
    .then((data) => {
      manifestCache = data ?? {};
      return manifestCache;
    })
    .catch(() => {
      manifestCache = {};
      return manifestCache;
    });
  return manifestPromise;
}

export function stopNarration(): void {
  speechToken += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
      activeAudio.src = "";
    } catch {
      // ignore
    }
    activeAudio = null;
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

  const playUrl = (url: string) => {
    if (myToken !== speechToken || typeof Audio === "undefined") {
      finish();
      return;
    }
    try {
      const audio = new Audio(url);
      audio.preload = "auto";
      audio.playbackRate = req.fast ? 1.14 : 1.0;
      audio.volume = 0.96;
      activeAudio = audio;

      let started = false;
      const markStart = () => {
        if (started || myToken !== speechToken) return;
        started = true;
        setBgmDucking(true);
        req.onStart?.();
      };

      audio.onplaying = markStart;
      audio.onended = finish;
      audio.onerror = finish;
      void audio
        .play()
        .then(markStart)
        .catch(() => {
          // 浏览器首次手势前阻止自动播放时静默结束，绝不回退机械音
          finish();
        });
    } catch {
      finish();
    }
  };

  // 1. 若节拍显式指定了 audioUrl，直接播放
  if (req.audioUrl) {
    playUrl(req.audioUrl);
    return;
  }

  // 2. 通过预生成的微软神经网络真人多角色配音清单匹配离线 MP3
  const key = hashSpeechText(req.text);
  if (manifestCache) {
    const url = manifestCache[key];
    if (url) {
      playUrl(url);
    } else {
      finish();
    }
    return;
  }

  void preloadVoiceManifest().then((map) => {
    if (myToken !== speechToken) return;
    const url = map[key];
    if (url) {
      playUrl(url);
    } else {
      finish();
    }
  });
}
