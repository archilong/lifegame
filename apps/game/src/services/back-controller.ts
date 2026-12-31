import type { LifeSession } from "@lifegame/schema";

export type BackSource = "header" | "android" | "weapp" | "h5-pop" | "test";

export interface BackDriver {
  getRoute: () => string;
  getStackDepth: () => number;
  isPlaySessionActive: () => boolean;
  saveProgress: () => void;
  confirmExitGame: () => Promise<boolean>;
  navigateBack: (delta?: number) => void;
  goHome: () => void;
  goRoute?: (url: string) => void;
  getSessionForMode?: () => LifeSession | null;
  showToast: (title: string) => void;
  exitApp: () => void;
  now: () => number;
}

export type BackOutcome =
  | { type: "ignored" }
  | { type: "close-overlay" }
  | { type: "stay" }
  | { type: "exit-game" }
  | { type: "back" }
  | { type: "home-fallback" }
  | { type: "exit-hint" }
  | { type: "exit-app" };

export const BACK_DEBOUNCE_MS = 450;
export const HOME_DOUBLE_BACK_MS = 2000;

interface OverlayEntry {
  id: symbol;
  close: () => void;
}

export function createBackController(driver: BackDriver) {
  const overlays: OverlayEntry[] = [];
  let lastActionAt = -Infinity;
  let lastHomeBackAt = -Infinity;
  let confirming = false;

  const registerOverlay = (close: () => void) => {
    const id = Symbol("back-overlay");
    const entry: OverlayEntry = { id, close };
    overlays.push(entry);
    return () => {
      const idx = overlays.findIndex((item) => item.id === id);
      if (idx >= 0) overlays.splice(idx, 1);
    };
  };

  const closeTopOverlay = (): boolean => {
    const top = overlays[overlays.length - 1];
    if (!top) return false;
    top.close();
    return true;
  };

  const handleBack = async (source: BackSource = "header"): Promise<BackOutcome> => {
    void source;
    const now = driver.now();
    if (confirming || now - lastActionAt < BACK_DEBOUNCE_MS) {
      return { type: "ignored" };
    }
    lastActionAt = now;

    if (closeTopOverlay()) {
      return { type: "close-overlay" };
    }

    const route = driver.getRoute();
    if (route === "pages/play/index" && driver.isPlaySessionActive()) {
      driver.saveProgress();
      confirming = true;
      let confirmed = false;
      try {
        confirmed = await driver.confirmExitGame();
      } finally {
        confirming = false;
        lastActionAt = driver.now();
      }
      if (!confirmed) return { type: "stay" };
      driver.saveProgress();
      driver.goHome();
      return { type: "exit-game" };
    }

    if (route === "pages/result/index") {
      driver.goHome();
      return { type: "home-fallback" };
    }

    if (route === "pages/lifecard/index" && driver.goRoute) {
      const s = driver.getSessionForMode?.();
      const target =
        s?.lifeMode === "career"
          ? "/pages/career/index"
          : s?.lifeMode === "custom"
            ? "/pages/custom/index"
            : "/pages/index/index";
      driver.goRoute(target);
      return { type: "home-fallback" };
    }

    if (driver.getStackDepth() > 1) {
      driver.navigateBack(1);
      return { type: "back" };
    }

    driver.goHome();
    return { type: "home-fallback" };
  };

  const handleHomeSystemBack = (allowExit: boolean): BackOutcome => {
    const now = driver.now();
    if (confirming || now - lastActionAt < BACK_DEBOUNCE_MS) return { type: "ignored" };
    if (lastHomeBackAt !== -Infinity && now - lastHomeBackAt < BACK_DEBOUNCE_MS) {
      return { type: "ignored" };
    }
    if (now - lastHomeBackAt <= HOME_DOUBLE_BACK_MS) {
      lastActionAt = now;
      lastHomeBackAt = -Infinity;
      if (allowExit) {
        driver.exitApp();
        return { type: "exit-app" };
      }
      return { type: "ignored" };
    }
    lastHomeBackAt = now;
    driver.showToast("再按一次退出");
    return { type: "exit-hint" };
  };

  const resetDebounce = () => {
    lastActionAt = -Infinity;
  };

  return {
    handleBack,
    handleHomeSystemBack,
    registerOverlay,
    closeTopOverlay,
    hasOpenOverlay: () => overlays.length > 0,
    resetDebounce,
  };
}

export type BackController = ReturnType<typeof createBackController>;


