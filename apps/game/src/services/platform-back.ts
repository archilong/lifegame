import Taro from "@tarojs/taro";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { history } from "@tarojs/router";
import {
  backController,
  setNativeExitHandler,
} from "./navigation-service";

declare global {
  interface Window {
    __lifegameSystemBack?: (source?: "android" | "h5-pop" | "test") => Promise<unknown>;
    __lifegameBackEvents?: Array<{ type: string; detail?: string }>;
  }
}

let installed = false;
let lastKnownHash = "";

function debugBack(type: string, detail?: string) {
  if (typeof window === "undefined") return;
  window.__lifegameBackEvents = window.__lifegameBackEvents ?? [];
  window.__lifegameBackEvents.push({ type, detail });
}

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

function onPopCapture(e: PopStateEvent) {
  const route = currentRouteSafe();
  const stackDepth = safeStackDepth();
  const mustIntercept =
    backController.hasOpenOverlay() ||
    route === "pages/play/index" ||
    route === "pages/result/index" ||
    stackDepth <= 1;

  if (mustIntercept) {
    e.stopImmediatePropagation();
    e.preventDefault();
    const restoreHash = lastKnownHash || window.location.hash;
    const restoreUrl = `${window.location.pathname}${window.location.search}${restoreHash}`;
    window.history.pushState(window.history.state, "", restoreUrl);
    debugBack("intercept-pop", `${route} depth=${stackDepth}`);
    if (route === "pages/index/index" && !backController.hasOpenOverlay()) {
      backController.handleHomeSystemBack(false);
    } else {
      void backController.handleBack("h5-pop");
    }
    return;
  }

  lastKnownHash = window.location.hash;
  debugBack("pass-pop", `${window.location.hash}`);
}

function installPopInterceptor() {
  if (typeof window === "undefined" || process.env.TARO_ENV !== "h5") return;
  lastKnownHash = window.location.hash || "#/pages/index/index";
  window.addEventListener("popstate", onPopCapture, true);
  history.listen(() => {
    lastKnownHash = window.location.hash;
  });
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
      installPopInterceptor();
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
