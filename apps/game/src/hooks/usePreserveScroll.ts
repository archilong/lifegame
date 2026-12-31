import { useRef } from "react";
import { useDidHide, useDidShow } from "@tarojs/taro";
import { useEffect } from "react";

const scrollMemory = new Map<string, number>();

export function usePreserveScroll(pageKey: string) {
  const posRef = useRef(0);
  useDidShow(() => {
    const saved = scrollMemory.get(pageKey) ?? 0;
    if (typeof window === "undefined" || saved <= 0) return;
    let attempts = 0;
    const restore = () => {
      window.scrollTo(0, saved);
      attempts += 1;
      if (attempts < 5 && Math.abs(window.scrollY - saved) > 4) {
        setTimeout(restore, 80);
      }
    };
    setTimeout(restore, 30);
  });
  useDidHide(() => {
    if (typeof window !== "undefined") scrollMemory.set(pageKey, window.scrollY || posRef.current);
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => {
      posRef.current = window.scrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scrollMemory.set(pageKey, window.scrollY || posRef.current);
      window.removeEventListener("scroll", onScroll);
    };
  }, [pageKey]);
}
