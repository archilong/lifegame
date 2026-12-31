import { useEffect, useState } from "react";

export function LandscapeGuard() {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof screen !== "undefined" && "orientation" in screen) {
      const ori = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      if (typeof ori.lock === "function") {
        void ori.lock("landscape").catch(() => {
          // 浏览器非全屏模式下忽略锁定拒绝，交由 CSS 横屏引导提示
        });
      }
    }
  }, []);

  return (
    <div className={`portrait-guard ${dismissed ? "portrait-guard--dismissed" : ""}`}>
      <div className="portrait-guard__icon" />
      <div className="portrait-guard__title">请横握手机，推开时代画卷</div>
      <div className="portrait-guard__sub">
        《人生模拟器》采用 16:9 宽幅电影舞台呈现，横屏体验最佳。
      </div>
      <button
        type="button"
        className="portrait-guard__skip"
        onClick={() => setDismissed(true)}
      >
        仍以当前视口继续
      </button>
    </div>
  );
}
