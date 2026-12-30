import Taro from "@tarojs/taro";
import type { LifeSession } from "@lifegame/schema";
import { loadSession, saveSession } from "./storage";
import { platformStorage, getSessionHolder } from "./platform-storage";
import { createBackController, type BackController } from "./back-controller";
export type { BackDriver, BackOutcome, BackSource, BackController } from "./back-controller";

let activePlaySaver: (() => void) | null = null;
export function setActivePlaySaver(saver: (() => void) | null) {
  activePlaySaver = saver;
}

let activeExitConfirmRequester: (() => Promise<boolean>) | null = null;
export function setActiveExitConfirmRequester(requester: (() => Promise<boolean>) | null) {
  activeExitConfirmRequester = requester;
}

function currentRoute(): string {
  try {
    const pages = Taro.getCurrentPages();
    const route = pages[pages.length - 1]?.route;
    if (route) return route.replace(/^\//, "");
  } catch {
    // fallback below
  }
  if (typeof window !== "undefined") {
    const hash = window.location.hash.replace(/^#/, "").split("?")[0] ?? "";
    if (hash) return hash.replace(/^\//, "");
  }
  return "pages/index/index";
}

function getStackDepth(): number {
  try {
    return Taro.getCurrentPages().length;
  } catch {
    return 1;
  }
}

function currentPlaySession(): LifeSession | null {
  const s = getSessionHolder().__lifegameSession ?? loadSession(platformStorage);
  if (!s || s.lifeCard || s.state.ended) return null;
  return s;
}

function currentPlaySessionForMode(): LifeSession | null {
  return getSessionHolder().__lifegameSession ?? loadSession(platformStorage);
}

let appExitImpl: (() => void) | null = null;
export function setNativeExitHandler(handler: (() => void) | null) {
  appExitImpl = handler;
}

let programmaticPopInFlight = 0;

export function markProgrammaticBack() {
  programmaticPopInFlight++;
  setTimeout(() => {
    programmaticPopInFlight = Math.max(0, programmaticPopInFlight - 1);
  }, 1200);
}

export function consumeProgrammaticBack(): boolean {
  if (programmaticPopInFlight > 0) {
    programmaticPopInFlight = 0;
    return true;
  }
  return false;
}

export const backController: BackController = createBackController({
  getRoute: currentRoute,
  getStackDepth,
  isPlaySessionActive: () => Boolean(currentPlaySession()),
  saveProgress: () => {
    const s = getSessionHolder().__lifegameSession ?? loadSession(platformStorage);
    if (s) {
      saveSession(platformStorage, s);
      getSessionHolder().__lifegameSession = s;
    }
    if (activePlaySaver) activePlaySaver();
  },
  confirmExitGame: async () => {
    if (activeExitConfirmRequester) {
      return activeExitConfirmRequester();
    }
    try {
      const res = await Taro.showModal({
        title: "退出本局？",
        content: "进度已保存，下次可从首页“继续这段人生”接着玩。",
        confirmText: "保存并退出",
        cancelText: "继续游戏",
        confirmColor: "#9e2b25",
      });
      return Boolean(res.confirm);
    } catch {
      return false;
    }
  },
  navigateBack: (delta = 1) => {
    markProgrammaticBack();
    void Taro.navigateBack({ delta });
  },
  goHome: () => {
    void Taro.reLaunch({ url: "/pages/index/index" });
  },
  goRoute: (url: string) => {
    void Taro.reLaunch({ url });
  },
  getSessionForMode: () => currentPlaySessionForMode(),
  showToast: (title) => {
    void Taro.showToast({ title, icon: "none", duration: 1600 });
  },
  exitApp: () => {
    if (appExitImpl) appExitImpl();
  },
  now: () => Date.now(),
});

export function goBackFromHeader() {
  return backController.handleBack("header");
}

const FORWARD_LOCK_MS = 400;
let lastForwardAt = 0;

export function navigateForward(url: string) {
  const now = Date.now();
  if (now - lastForwardAt < FORWARD_LOCK_MS) return;
  lastForwardAt = now;
  void Taro.navigateTo({ url });
}
