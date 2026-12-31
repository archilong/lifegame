import Taro from "@tarojs/taro";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { history } from "@tarojs/router";
import { backController, setNativeExitHandler } from "./navigation-service";

declare global {
  interface Window {
    __lifegameSystemBack?: (source?: "android" | "h5-pop" | "test") => Promise<unknown>;
  }
}

let installed = false;
let unblock: (() => void) | null = null;
let reblockTimer: ReturnType<typeof setTimeout> | null = null;

function currentRouteSafe(): string {
  try {
    const pages = Taro.getCurrentPages();
    const r = pages[pages.length - 1]?.route;
    if (r) return r.replace(/^\//, "");
  } catch {
    // ignore
  }
  if (typeof window !== "undefined") {
    return window.location.hash.replace(/^#\/?/, "").split("?")[0] || "pages/index/index";
  }
  return "pages/index/index";
}

function safeStackDepth(): number {
  try {
    return Taro.getCurrentPages().length;
  } catch {
    return 1;
  }
}

function needsPopBlock(): boolean {
  const route = currentRouteSafe();
  if (route === "pages/index/index") {
    return backController.hasOpenOverlay();
  }
  return (
    backController.hasOpenOverlay() ||
    route === "pages/play/index" ||
    route === "pages/result/index" ||
    safeStackDepth() <= 1
  );
}

function uninstallBlocker() {
  if (reblockTimer) clearTimeout(reblockTimer);
  reblockTimer = null;
  if (unblock) {
    unblock();
    unblock = null;
  }
}

function ensureBlockerState() {
  if (typeof window === "undefined" || process.env.TARO_ENV !== "h5") return;
  if (needsPopBlock()) {
    if (!unblock) installBlocker();
  } else {
    uninstallBlocker();
  }
}

function installBlocker() {
  if (typeof window === "undefined" || process.env.TARO_ENV !== "h5") return;
  uninstallBlocker();
  unblock = history.block((tx) => {
    if (tx.action !== "POP" || !needsPopBlock()) {
      passAndReblock(tx);
      return;
    }
    void backController.handleBack("h5-pop");
  });
}

function passAndReblock(tx: { retry: () => void }) {
  uninstallBlocker();
  tx.retry();
  reblockTimer = setTimeout(() => ensureBlockerState(), 120);
}

export function setupSystemBack(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;

  window.__lifegameSystemBack = async (source = "test") => {
    if (currentRouteSafe() === "pages/index/index") {
      return backController.handleHomeSystemBack(Capacitor.isNativePlatform());
    }
    return backController.handleBack(
      source === "android" ? "android" : source === "h5-pop" ? "h5-pop" : "test",
    );
  };

  if (process.env.TARO_ENV === "h5") {
    setInterval(() => ensureBlockerState(), 100);
    if (Capacitor.isNativePlatform()) {
      setNativeExitHandler(() => {
        void CapacitorApp.exitApp();
      });
      void CapacitorApp.addListener("backButton", () => {
        if (currentRouteSafe() === "pages/index/index") {
          void backController.handleHomeSystemBack(true);
        } else {
          void backController.handleBack("android");
        }
      });
    }
  }
}
