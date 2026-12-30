import Taro from "@tarojs/taro";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { history } from "@tarojs/router";
import {
  backController,
  setNativeExitHandler,
  consumeProgrammaticBack,
} from "./navigation-service";

declare global {
  interface Window {
    __lifegameSystemBack?: (source?: "android" | "h5-pop" | "test") => Promise<unknown>;
  }
}

let installed = false;
let unblockPop: (() => void) | null = null;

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

function passThroughAndReinstall(tx: { retry: () => void }) {
  const release = unblockPop;
  unblockPop = null;
  if (release) release();
  const unlisten = history.listen(() => {
    unlisten();
    installPopBlocker();
  });
  setTimeout(() => {
    unlisten();
    installPopBlocker();
  }, 400);
  tx.retry();
}

function installPopBlocker() {
  if (typeof window === "undefined" || process.env.TARO_ENV !== "h5" || unblockPop) return;

  const blocker = (tx: { action: string; retry: () => void }) => {
    if (tx.action !== "POP" || consumeProgrammaticBack()) {
      passThroughAndReinstall(tx);
      return;
    }

    const route = currentRouteSafe();
    if (route === "pages/index/index") {
      if (backController.hasOpenOverlay()) {
        void backController.handleBack("h5-pop");
        return;
      }
      const outcome = backController.handleHomeSystemBack(false);
      if (outcome.type === "exit-hint" || outcome.type === "ignored") return;
      passThroughAndReinstall(tx);
      return;
    }

    if (backController.hasOpenOverlay()) {
      void backController.handleBack("h5-pop");
      return;
    }

    const stackDepth = safeStackDepth();
    if (route === "pages/play/index" || route === "pages/result/index" || stackDepth <= 1) {
      void backController.handleBack("h5-pop");
      return;
    }

    passThroughAndReinstall(tx);
  };

  unblockPop = history.block(blocker);
}

function ensureDeepLinkHasHomeEntry() {
  if (typeof window === "undefined" || process.env.TARO_ENV !== "h5") return;
  const rawHash = window.location.hash.replace(/^#/, "") || "/pages/index/index";
  const currentPath = rawHash.startsWith("/") ? rawHash : `/${rawHash}`;
  const isHome = currentPath === "/pages/index/index" || currentPath === "/" || currentPath === "/pages/index/index.html";
  if (isHome || safeStackDepth() > 1) return;
  history.replace("/pages/index/index");
  history.push(currentPath);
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
    setTimeout(() => {
      ensureDeepLinkHasHomeEntry();
      installPopBlocker();
    }, 60);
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
