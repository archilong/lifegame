import { describe, expect, it, vi } from "vitest";
import {
  createBackController,
  BACK_DEBOUNCE_MS,
  HOME_DOUBLE_BACK_MS,
  type BackDriver,
} from "./back-controller";

function makeDriver(overrides: Partial<BackDriver> = {}) {
  const state = {
    route: "pages/collection/index",
    stackDepth: 2,
    playActive: false,
    confirmed: true,
    clock: 10_000,
  };
  const driver: BackDriver = {
    getRoute: () => state.route,
    getStackDepth: () => state.stackDepth,
    isPlaySessionActive: () => state.playActive,
    saveProgress: vi.fn(),
    confirmExitGame: vi.fn(async () => state.confirmed),
    navigateBack: vi.fn(),
    goHome: vi.fn(),
    showToast: vi.fn(),
    exitApp: vi.fn(),
    now: () => state.clock,
    ...overrides,
  };
  return {
    driver,
    state,
    advance: (ms: number) => {
      state.clock += ms;
    },
  };
}

describe("统一返回服务", () => {
  it("有弹窗/抽屉时优先关闭遮罩，不离开当前页", async () => {
    const { driver, advance } = makeDriver();
    const ctrl = createBackController(driver);
    const close = vi.fn();
    const unregister = ctrl.registerOverlay(close);

    const first = await ctrl.handleBack("header");
    expect(first).toEqual({ type: "close-overlay" });
    expect(close).toHaveBeenCalledTimes(1);
    expect(driver.navigateBack).not.toHaveBeenCalled();

    advance(BACK_DEBOUNCE_MS + 10);
    unregister();
    const second = await ctrl.handleBack("header");
    expect(second).toEqual({ type: "back" });
    expect(driver.navigateBack).toHaveBeenCalledWith(1);
  });

  it("连续快速点击返回会被防抖拦截，不会一次退两层", async () => {
    const { driver, advance } = makeDriver();
    const ctrl = createBackController(driver);
    await ctrl.handleBack("header");
    advance(50);
    const dup = await ctrl.handleBack("header");
    expect(dup).toEqual({ type: "ignored" });
    expect(driver.navigateBack).toHaveBeenCalledTimes(1);
  });

  it("进行中的游戏返回先保存并确认，取消则留在当前页", async () => {
    const { driver, state, advance } = makeDriver();
    state.route = "pages/play/index";
    state.playActive = true;
    state.confirmed = false;
    const ctrl = createBackController(driver);

    const res = await ctrl.handleBack("android");
    expect(res).toEqual({ type: "stay" });
    expect(driver.saveProgress).toHaveBeenCalled();
    expect(driver.goHome).not.toHaveBeenCalled();

    advance(BACK_DEBOUNCE_MS + 10);
    state.confirmed = true;
    const res2 = await ctrl.handleBack("android");
    expect(res2).toEqual({ type: "exit-game" });
    expect(driver.goHome).toHaveBeenCalledTimes(1);
    expect(driver.navigateBack).not.toHaveBeenCalled();
  });

  it("确认弹窗展示期间的重复返回会被忽略", async () => {
    let release!: (v: boolean) => void;
    const confirmExitGame = vi.fn(() => new Promise<boolean>((r) => (release = r)));
    const { driver } = makeDriver({ confirmExitGame });
    driver.getRoute = () => "pages/play/index";
    driver.isPlaySessionActive = () => true;
    const ctrl = createBackController(driver);

    const p1 = ctrl.handleBack("android");
    const p2 = await ctrl.handleBack("android");
    expect(p2).toEqual({ type: "ignored" });
    release(true);
    expect(await p1).toEqual({ type: "exit-game" });
    expect(confirmExitGame).toHaveBeenCalledTimes(1);
  });

  it("深链直接打开（栈深为 1）回首页，结算页返回首页", async () => {
    const { driver } = makeDriver();
    const ctrl = createBackController(driver);
    driver.getStackDepth = () => 1;
    expect(await ctrl.handleBack("header")).toEqual({ type: "home-fallback" });
    expect(driver.goHome).toHaveBeenCalledTimes(1);

    driver.getStackDepth = () => 3;
    driver.getRoute = () => "pages/result/index";
    ctrl.resetDebounce();
    expect(await ctrl.handleBack("header")).toEqual({ type: "home-fallback" });
    expect(driver.goHome).toHaveBeenCalledTimes(2);
  });

  it("首页系统返回双击退出：首次提示，2000ms 内第二次退出", () => {
    const { driver, advance } = makeDriver();
    const ctrl = createBackController(driver);
    expect(ctrl.handleHomeSystemBack(true)).toEqual({ type: "exit-hint" });
    expect(driver.showToast).toHaveBeenCalledWith("再按一次退出");
    advance(300);
    expect(ctrl.handleHomeSystemBack(true)).toEqual({ type: "ignored" });
    advance(500);
    expect(ctrl.handleHomeSystemBack(true)).toEqual({ type: "exit-app" });
    expect(driver.exitApp).toHaveBeenCalledTimes(1);

    advance(HOME_DOUBLE_BACK_MS + 200);
    expect(ctrl.handleHomeSystemBack(true)).toEqual({ type: "exit-hint" });
  });
});
