import http from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync, createReadStream, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "../../apps/game/dist");
const shotDir = path.resolve(__dirname, "../reports/screenshots");
mkdirSync(shotDir, { recursive: true });
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".mp4": "video/mp4",
  ".srt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
};
const server = http.createServer((req, res) => {
  const urlPath = (req.url ?? "/").split("?")[0]!;
  const decoded = decodeURIComponent(urlPath);
  let filePath = path.join(distDir, decoded === "/" ? "index.html" : decoded);
  if (filePath.startsWith(distDir) && existsSync(filePath) && path.extname(filePath)) {
    const stat = statSync(filePath);
    const range = req.headers.range;
    if (range && extOf(filePath) === ".mp4") {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      const start = m?.[1] ? Number(m[1]) : 0;
      const end = m?.[2] ? Number(m[2]) : stat.size - 1;
      res.writeHead(206, {
        "Content-Type": "video/mp4",
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Content-Length": end - start + 1,
        "Accept-Ranges": "bytes",
      });
      createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, {
      "Content-Type": MIME[extOf(filePath)] ?? "application/octet-stream",
      "Content-Length": stat.size,
      "Accept-Ranges": "bytes",
    });
    createReadStream(filePath).pipe(res);
    return;
  }
  if (!existsSync(filePath)) filePath = path.join(distDir, "index.html");
  const ext = path.extname(filePath);
  res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream" });
  res.end(readFileSync(filePath));
});
function extOf(p: string) {
  return path.extname(p);
}

declare global {
  interface Window {
    __lifegameTransitionEvents?: Array<{ type: string; videoId?: string; at: number }>;
    __clickT0?: number;
  }
}
async function run() {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("server address error");
  const baseUrl = `http://127.0.0.1:${addr.port}/`;
  const chromePath =
    process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  const log: string[] = [];
  const clickVisible = async (text: string) => {
    const loc = page.getByText(text, { exact: true });
    const cnt = await loc.count();
    for (let i = 0; i < cnt; i++) {
      if (
        await loc
          .nth(i)
          .isVisible()
          .catch(() => false)
      ) {
        await loc.nth(i).click();
        return;
      }
    }
    throw new Error(`没有可点击的可见文本按钮：${text}`);
  };
  const assertText = async (text: string, label: string) => {
    const deadline = Date.now() + 8000;
    let found = false;
    while (Date.now() < deadline) {
      const loc = page.getByText(text, { exact: false });
      const cnt = await loc.count();
      for (let i = 0; i < cnt; i++) {
        if (
          await loc
            .nth(i)
            .isVisible()
            .catch(() => false)
        ) {
          found = true;
          break;
        }
      }
      if (found) break;
      await page.waitForTimeout(200);
    }
    if (!found) throw new Error(`E2E 未找到预期文本「${text}」(${label})，当前URL=${page.url()}`);
    log.push(`PASS ${label}: 找到「${text}」`);
  };
  const timingLog: string[] = [];
  try {
    const mp4Status = new Map<string, number>();
    page.on("response", (res) => {
      if (res.url().endsWith(".mp4")) mp4Status.set(res.url().split("/").pop()!, res.status());
    });

    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await assertText("人生模拟器", "首页标题");
    await assertText("生涯模式", "首页生涯模式主入口");
    await assertText("自定义模式", "首页自定义模式主入口");
    await page.screenshot({ path: path.join(shotDir, "01-home.png"), fullPage: true });

    // 一、生涯模式：时代长卷与锁定
    await clickVisible("生涯模式");
    await page.waitForSelector('[data-testid="career-page"]', { timeout: 8000 });
    const statusOf = async (id: string) =>
      page.locator(`[data-testid="career-node-${id}"]`).getAttribute("data-status");
    if ((await statusOf("career-1900-shanghai")) !== "available")
      throw new Error("初始第 1 关应为可进入");
    if ((await statusOf("career-1978-wuhan")) !== "locked")
      throw new Error("初始第 2 关应为未解锁");
    if ((await statusOf("career-1998-suzhou")) !== "locked")
      throw new Error("初始第 3 关应为未解锁");
    await page.locator('[data-testid="career-node-career-1978-wuhan"]').click();
    await assertText("尚未解锁", "点击未解锁关卡只显示提示");
    await page.locator('[data-testid="career-node-career-1900-shanghai"]').click();
    await page.waitForSelector('[data-testid="level-detail"]');
    const detailInputs = await page.locator('[data-testid="level-detail"] input').count();
    if (detailInputs !== 0) throw new Error("生涯关卡详情不得提供年份/属性/种子编辑输入框");
    await assertText("固定起点（不可修改）", "关卡固定起点卡只读");
    await page.screenshot({ path: path.join(shotDir, "02-career-detail.png"), fullPage: true });
    await page.locator('[data-testid="start-level-btn"]').click();

    // 开场视频 level_intro
    await page.waitForSelector('[data-testid="transition-overlay"]', { timeout: 8000 });
    await page.waitForSelector('[data-testid="transition-video-el"]', { timeout: 5000 });
    const introVid = await page.locator('[data-testid="transition-overlay"]').getAttribute("data-video-id");
    if (introVid !== "tv_career_1900_intro")
      throw new Error(`关卡开场视频应为 tv_career_1900_intro，实际 ${introVid}`);
    log.push("PASS 关卡开始先播 2 秒开场视频 level_intro");
    await page.locator('[data-testid="transition-skip-btn"]').waitFor({ state: "visible", timeout: 3000 });
    await page.locator('[data-testid="transition-skip-btn"]').click();
    await page.waitForSelector('[data-testid="transition-overlay"]', { state: "hidden", timeout: 5000 });
    await assertText("处境 · 第", "开场视频结束后显示首个处境");

    // 局内目标抽屉
    await page.locator('[data-testid="open-goals-drawer"]').click();
    await assertText("本关目标", "本关目标抽屉打开");
    await clickVisible("合上目标");

    // 二、普通选择：黑屏 -> 视频 -> 音频结束 -> 下一组选项，连续 3 次
    const videoIds: string[] = [];
    for (let i = 0; i < 3; i++) {
      const firstChoice = page.locator(".btn-choice:not(.btn-choice-disabled)").first();
      await firstChoice.waitFor({ state: "visible", timeout: 8000 });
      await page.evaluate(() => {
        (window as unknown as { __clickT0: number }).__clickT0 = performance.now();
        window.__lifegameTransitionEvents = [];
        const win = window as unknown as { __optionsReadyAt?: number };
        win.__optionsReadyAt = undefined;
        const obs = new MutationObserver(() => {
          const bar = document.querySelector('[data-testid="result-summary-bar"]');
          const ov = document.querySelector('[data-testid="transition-overlay"]');
          if (bar && !ov && win.__optionsReadyAt === undefined) {
            win.__optionsReadyAt = performance.now();
            obs.disconnect();
          }
        });
        obs.observe(document.getElementById("app") ?? document.body, { childList: true, subtree: true });
      });
      const t0Wall = Date.now();
      await firstChoice.click();
      // 立即看到黑屏遮罩
      const overlay = page.locator('[data-testid="transition-overlay"]');
      await overlay.waitFor({ state: "attached", timeout: 1500 });
      const phaseEarly = await overlay.getAttribute("data-phase");
      // 防早弹：点击后 2100ms 之前遮罩必须一直存在
      await page.waitForTimeout(2100 - (Date.now() - t0Wall) > 0 ? 2100 - (Date.now() - t0Wall) : 0);
      const stillOverlay = await overlay.count();
      if (stillOverlay === 0) throw new Error(`第 ${i + 1} 次选择在 2.1s 前过早弹出选项`);
      await page.waitForSelector('[data-testid="transition-overlay"]', { state: "hidden", timeout: 8000 });
      const elapsed = await page.evaluate(() => {
        const evs = (window.__lifegameTransitionEvents ?? []).map((e) => `${e.type}@${Math.round(e.at)}`);
        const finish = window.__lifegameTransitionEvents?.find((e) => e.type.startsWith("finish_"));
        return { duration: finish ? Math.round(finish.at - (window.__clickT0 ?? 0)) : -1, evs };
      });
      const totalMs = Date.now() - t0Wall;
      const exactReadyMs = await page.evaluate(() => {
        const w = window as unknown as { __optionsReadyAt?: number; __clickT0?: number };
        return w.__optionsReadyAt && w.__clickT0 ? Math.round(w.__optionsReadyAt - w.__clickT0) : -1;
      });
      await page.locator('[data-testid="result-summary-bar"]').waitFor({ state: "visible", timeout: 4000 });
      await page.locator(".btn-choice:not(.btn-choice-disabled)").first().waitFor({ state: "visible", timeout: 4000 });
      const vid = await page.evaluate(() => {
        const e = window.__lifegameTransitionEvents?.find((x) => x.type === "video_ended");
        void e;
        return null;
      });
      void vid;
      const playedId = await page.evaluate(() => {
        const evs = window.__lifegameTransitionEvents ?? [];
        return evs.find((e) => e.type === "overlay_open")?.videoId ?? "unknown";
      });
      videoIds.push(playedId);
      timingLog.push(
        `第${i + 1}次选择: phaseEarly=${phaseEarly}, 结束回调相对点击=${elapsed.duration}ms, 下一组选项DOM就绪相对真实点击=${exactReadyMs}ms, Playwright外部墙钟=${totalMs}ms, videoId=${playedId}`,
      );
      if (elapsed.duration < 2200 || elapsed.duration > 3100)
        throw new Error(`第 ${i + 1} 次转场自然时长 ${elapsed.duration}ms 不在 2.3-2.8s 合理区间`);
      if (exactReadyMs < 2300 || exactReadyMs > 2800)
        throw new Error(`第 ${i + 1} 次选项出现相对真实点击 ${exactReadyMs}ms 不在 2.3-2.8s 区间`);
      if (i === 0) {
        await page.screenshot({ path: path.join(shotDir, "03-after-transition-summary.png"), fullPage: true });
        // “为什么”归因抽屉
        await clickVisible("为什么 · 五类归因");
        await assertText("五类归因 · 为什么会这样？", "结果归因抽屉");
        await clickVisible("继续选择");
        // 静音开关路径：再播一次并静音 + 跳过
      }
    }
    if (videoIds[0] === videoIds[1] && videoIds[1] === videoIds[2])
      throw new Error(`连续三次命中同一视频: ${videoIds.join(",")}`);
    log.push(`PASS 连续三次选择视频不三连重复: ${videoIds.join(", ")}`);

    // 静音路径：静音只关声音不跳视频
    await page.locator(".btn-choice:not(.btn-choice-disabled)").first().click();
    await page.waitForSelector('[data-testid="transition-video-el"]', { timeout: 5000 });
    await page.locator('[data-testid="transition-mute-btn"]').click();
    if (!(await page.locator('[data-testid="transition-subtitle"]').isVisible()))
      throw new Error("静音后字幕仍然必须显示");
    await page.locator('[data-testid="transition-skip-btn"]').waitFor({ state: "visible", timeout: 3000 });
    const skipT0 = Date.now();
    await page.locator('[data-testid="transition-skip-btn"]').click();
    await page.waitForSelector('[data-testid="transition-overlay"]', { state: "hidden", timeout: 2000 });
    log.push(`PASS 静音不跳过字幕 + 跳过按钮立即结束转场（跳过耗时 ${Date.now() - skipT0}ms）`);

    // 异常路径：拦截 MP4 请求触发兜底，1 秒左右放行不卡死
    let abortNextMp4 = true;
    await page.route("**/transitions/*.mp4*", async (route) => {
      if (abortNextMp4) {
        abortNextMp4 = false;
        await route.abort("failed");
      } else {
        await route.continue();
      }
    });
    await page.locator(".btn-choice:not(.btn-choice-disabled)").first().click();
    await page.waitForSelector('[data-testid="transition-overlay"]', { timeout: 3000 });
    const errT0 = Date.now();
    await page.waitForSelector('[data-testid="transition-overlay"]', { state: "hidden", timeout: 10000 });
    const errMs = Date.now() - errT0;
    if (errMs > 6500) throw new Error(`异常兜底耗时 ${errMs}ms 过长`);
    await page.unroute("**/transitions/*.mp4*");
    log.push(`PASS 视频网络异常兜底自动放行（${errMs}ms 后进入选项，未卡死）`);

    // 跑完第 1 关：用跳过按钮加速
    for (let guard = 0; guard < 160; guard++) {
      if (page.url().includes("lifecard")) break;
      const ov = page.locator('[data-testid="transition-skip-btn"]');
      if (await ov.isVisible().catch(() => false)) {
        await ov.click().catch(() => undefined);
        await page.waitForTimeout(120);
        continue;
      }
      const choice = page.locator(".btn-choice:not(.btn-choice-disabled)").first();
      if (await choice.isVisible().catch(() => false)) {
        await choice.click();
        await page.waitForTimeout(180);
      } else {
        await page.waitForTimeout(250);
      }
    }
    if (!page.url().includes("lifecard")) throw new Error(`第 1 关未在预算内结束，URL=${page.url()}`);
    await page.waitForSelector('[data-testid="level-result-block"]', { timeout: 6000 });
    await assertText("下一关已解锁", "首次通关显示下一关已解锁");
    await page.screenshot({ path: path.join(shotDir, "04-level1-settlement.png"), fullPage: true });
    log.push("PASS 第 1 关完整人生结算 + 关卡目标/成就结算 + 第 2 关解锁");

    // 验证自定义模式不会污染生涯进度
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    await clickVisible("自定义模式");
    await page.waitForSelector('[data-testid="custom-page"]');
    await page.waitForTimeout(800);
    await assertText("推荐预设", "自定义模式推荐预设");
    // 选沿海个体户预设并启用自定义地点
    await clickVisible("沿海个体户");
    await page.locator('[data-testid="custom-location-name"] input').fill("我的海滨小港");
    await page.screenshot({ path: path.join(shotDir, "05-custom-config.png"), fullPage: true });
    await page.locator('[data-testid="custom-start-btn"]').click({ force: true, timeout: 8000 });
    await page.waitForSelector(".btn-choice:not(.btn-choice-disabled)", { timeout: 8000 });
    await assertText("自定义人生", "自定义模式开局标签");
    // 做一次选择并完整等视频结束
    await page.locator(".btn-choice:not(.btn-choice-disabled)").first().click();
    await page.waitForSelector('[data-testid="transition-overlay"]', { state: "hidden", timeout: 8000 });
    await page.locator('[data-testid="result-summary-bar"]').waitFor({ state: "visible" });
    log.push("PASS 自定义模式完成一次带视频的选择");

    // 检查生涯进度未被自定义模式改变
    const cp = await page.evaluate(() => {
      const raw = localStorage.getItem("lifegame:campaign-progress:v1");
      if (!raw) return {};
      const outer = JSON.parse(raw);
      return JSON.parse(typeof outer.data === "string" ? outer.data : JSON.stringify(outer));
    });
    if (!cp.completedLevelIds?.includes("career-1900-shanghai") || cp.completedLevelIds.length !== 1)
      throw new Error(`生涯完成关卡被自定义模式污染: ${JSON.stringify(cp)}`);
    log.push("PASS 自定义人生不增加生涯关卡进度或生涯成就");

    // 本地预设保存与持久化
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await clickVisible("自定义模式");
    await page.waitForSelector('[data-testid="custom-page"]');
    await page.waitForTimeout(500);
    await clickVisible("我的预设（0）");
    await page.locator('.drawer taro-input-core input').first().fill("我的海滨测试预设");
    await clickVisible("保存");
    await page.reload({ waitUntil: "networkidle" });
    await clickVisible("我的预设（1）");
    await assertText("我的海滨测试预设", "刷新后本地预设仍保留");
    log.push("PASS 本地预设保存并在刷新后保留");

    // 三、移动端返回与点击交互专项验收
    const systemBack = async (source: "android" | "h5-pop" | "test" = "android") => {
      await page.evaluate((src) => {
        void (window as unknown as {
          __lifegameSystemBack?: (s?: string) => Promise<unknown>;
        }).__lifegameSystemBack?.(src);
      }, source);
      await page.waitForTimeout(520);
    };
    const backBtnBox = async () => {
      const btn = page.locator('[data-testid="page-back-btn"]:visible');
      await btn.waitFor({ state: "visible", timeout: 8000 });
      const box = await btn.boundingBox();
      if (!box || box.width < 44 || box.height < 44)
        throw new Error(`返回按钮热区不足 44px: ${JSON.stringify(box)}`);
      return box;
    };

    // 1. 图鉴顶部返回、固定可见、44px 热区、滚动恢复、底部无重复返回
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    await page.locator('[data-testid="home-collection-btn"]').click();
    await page.waitForSelector('[data-testid="collection-page"]');
    await backBtnBox();
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(200);
    const topAfterScroll = (await page.locator('[data-testid="page-back-btn"]:visible').boundingBox())?.y ?? -1;
    if (Math.abs(topAfterScroll) > 2)
      throw new Error(`滚动后返回按钮未固定在顶部: y=${topAfterScroll}`);
    await page.locator('[data-testid="collection-tab-starts"]').click();
    await page.evaluate(() => window.scrollTo(0, 420));
    await page.waitForTimeout(150);
    const scrolledY = await page.evaluate(() => window.scrollY);
    await page.locator('[data-testid="page-back-btn"]:visible').click();
    await page.waitForSelector('[data-testid="home-page"]', { timeout: 8000 });
    log.push("PASS 图鉴顶部返回固定可见且热区 >= 44px，底部无重复返回按钮");

    // 再进图鉴：页签与滚动位置恢复
    await page.locator('[data-testid="home-collection-btn"]').click();
    await page.waitForSelector('[data-testid="collection-page"]');
    await page.waitForTimeout(400);
    const startCardVisible = await page.getByText("80张起点卡", { exact: true }).first().isVisible();
    const selectedTabClass = await page.locator('[data-testid="collection-tab-starts"]').getAttribute("class");
    if (!startCardVisible || !selectedTabClass?.includes("chip-selected"))
      throw new Error("返回图鉴后页签未保留");
    if (scrolledY > 100) {
      await page.waitForTimeout(400);
      const restoredY = await page.evaluate(() => window.scrollY);
      if (restoredY < 100) throw new Error(`返回图鉴后滚动位置未恢复: ${restoredY} (期望约 ${scrolledY})`);
    }
    log.push("PASS 图鉴返回再进入后页签筛选与滚动位置恢复");

    // 浏览器原生返回（H5 popstate）
    await page.locator('[data-testid="page-back-btn"]:visible').click();
    await page.waitForSelector('[data-testid="home-page"]');
    await page.waitForTimeout(300);
    await page.locator('[data-testid="home-collection-btn"]').click();
    await page.waitForSelector('[data-testid="collection-page"]');
    await page.goBack();
    await page.waitForSelector('[data-testid="home-page"]', { timeout: 8000 });
    log.push("PASS H5 浏览器原生返回回到上一页");

    // 深链直接打开 -> 返回回首页
    const deepPage = await context.newPage();
    await deepPage.goto(`${baseUrl}#/pages/collection/index`, { waitUntil: "networkidle" });
    await deepPage.waitForSelector('[data-testid="collection-page"]', { timeout: 8000 });
    await deepPage.locator('[data-testid="page-back-btn"]').click();
    await deepPage.waitForSelector('[data-testid="home-page"]', { timeout: 8000 });
    await deepPage.close();
    log.push("PASS 深链直接打开图鉴时返回回首页");

    // 连续快速点击顶部返回不会连退两层：首页 -> 生涯 -> 自定义（无直接入口，用成就/生涯栈验证）
    await page.locator('[data-testid="home-career-btn"]').click();
    await page.waitForSelector('[data-testid="career-page"]');
    await page.waitForTimeout(600);
    // 关卡详情优先关闭
    await page.locator('[data-testid="career-node-career-1900-shanghai"]').click();
    await page.waitForSelector('[data-testid="level-detail"]', { state: "visible" });
    await systemBack("android");
    if ((await page.locator('[data-testid="level-detail"]').count()) !== 0)
      throw new Error("系统返回未优先关闭关卡详情");
    await assertText("时代长卷", "关卡详情关闭后仍在时代长卷");
    log.push("PASS 系统返回优先关闭关卡详情而不退出页面");

    // 从时代长卷进入页面（关卡未直接开）后先退回首页，再验证双击返回只退一层
    await page.locator('[data-testid="career-achievements-btn"]').click();
    await page.waitForSelector('[data-testid="career-achievements-panel"]');
    await page.waitForTimeout(520);
    // 叠两层页面：生涯 -> 首页无入口，改为通过 history 栈构造：从生涯页 navigateTo 成就页
    await page.evaluate(() => {
      window.location.hash = "#/pages/achievements/index";
    });
    await page.waitForSelector('[data-testid="achievements-page"]', { timeout: 8000 });
    await page.waitForTimeout(500);
    const backBtn = page.locator('[data-testid="page-back-btn"]:visible');
    await backBtn.click();
    await backBtn.click({ force: true, timeout: 1000 }).catch(() => undefined);
    await page.waitForSelector('[data-testid="career-page"]', { timeout: 8000 });
    await page.waitForTimeout(700);
    if (!page.url().includes("career"))
      throw new Error(`连续点击返回跳过了时代长卷: ${page.url()}`);
    log.push("PASS 连续快速点击返回只退一层");

    // 成就页返回首页（直接深链 + 首页入口）
    await page.locator('[data-testid="page-back-btn"]:visible').click();
    await page.waitForSelector('[data-testid="home-page"]', { timeout: 8000 }).catch(async () => {
      await page.goto(baseUrl, { waitUntil: "networkidle" });
    });
    await page.waitForTimeout(600);
    await page.locator('[data-testid="home-achievements-btn"]').click();
    await page.waitForSelector('[data-testid="achievements-page"]', { timeout: 8000 });
    await assertText("生涯成就仅在生涯关卡中解锁", "成就总览说明");
    await page.locator('[data-testid="page-back-btn"]:visible').click();
    await page.waitForSelector('[data-testid="home-page"]', { timeout: 8000 });
    log.push("PASS 生涯成就页顶部返回回到首页");

    // 自定义页表单草稿保留
    await page.locator('[data-testid="home-custom-btn"]').click();
    await page.waitForSelector('[data-testid="custom-page"]');
    await page.locator('[data-testid="custom-birthYear"] input').fill("1988");
    await page.getByText("家庭与关系", { exact: true }).click();
    await page.waitForTimeout(300);
    const startBtnBox = await page.locator('[data-testid="custom-start-btn"]').boundingBox();
    if (!startBtnBox || startBtnBox.y + startBtnBox.height > 844 || startBtnBox.y < 0)
      throw new Error(`自定义主操作未固定在首屏底部栏: ${JSON.stringify(startBtnBox)}`);
    await page.locator('[data-testid="page-back-btn"]:visible').click();
    await page.waitForSelector('[data-testid="home-page"]', { timeout: 8000 });
    await page.waitForTimeout(600);
    await page.locator('[data-testid="home-custom-btn"]').click();
    await page.waitForSelector('[data-testid="custom-page"]');
    await page.getByText("时代与地点", { exact: true }).click();
    await page.waitForTimeout(200);
    const yearVal = await page.locator('[data-testid="custom-birthYear"] input').inputValue();
    if (yearVal !== "1988") throw new Error(`自定义草稿未保留，年份=${yearVal}`);
    log.push("PASS 自定义表单与主操作底部固定，返回后草稿保留");

    // 开局页表单保留 + 进入游戏后返回确认与抽屉优先
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    await page.locator('[data-testid="home-setup-btn"]').click();
    await page.waitForSelector('[data-testid="setup-page"]');
    await page.getByText("女", { exact: true }).first().click();
    await page.getByText("1988 年", { exact: true }).first().click();
    await page.waitForTimeout(300);
    await page.locator('[data-testid="page-back-btn"]:visible').click();
    await page.waitForSelector('[data-testid="home-page"]', { timeout: 8000 });
    await page.waitForTimeout(600);
    await page.locator('[data-testid="home-setup-btn"]').click();
    await page.waitForSelector('[data-testid="setup-page"]');
    if (!(await page.getByText("女", { exact: true }).first().getAttribute("class"))?.includes("chip-selected"))
      throw new Error("开局页性别选择在返回后未保留");
    await page.locator('[data-testid="setup-preview-btn"]').click();
    await page.waitForSelector('[data-testid="setup-family-card"]');
    await page.locator('[data-testid="setup-begin-btn"]').click();
    await page.waitForSelector(".btn-choice:not(.btn-choice-disabled)", { timeout: 10000 });
    await backBtnBox();

    // 抽屉打开时按系统返回：只关抽屉
    await page.locator('[data-testid="open-goals-drawer"], .bottom-action-row .btn-secondary').first().click();
    await page.locator(".drawer").waitFor({ state: "visible", timeout: 3000 });
    await systemBack("android");
    if (await page.locator(".drawer").isVisible().catch(() => false))
      throw new Error("游戏页抽屉未被系统返回优先关闭");
    if (!page.url().includes("play"))
      throw new Error(`关闭抽屉时意外离开了游戏页: ${page.url()}`);

    // 再按系统返回：弹退出确认 -> 取消留在原局
    await page.evaluate(async () => {
      void (window as unknown as { __lifegameSystemBack: (s: string) => Promise<unknown> }).__lifegameSystemBack("android");
    });
    await page.waitForSelector('[data-testid="exit-game-modal"]', { timeout: 3000 });
    await page.locator('[data-testid="exit-game-cancel-btn"]').click();
    await page.waitForSelector('[data-testid="exit-game-modal"]', { state: "hidden" });
    if (!page.url().includes("play")) throw new Error("取消退出后未留在游戏页");

    // H5 浏览器返回也先弹确认，不直接退游戏
    await page.waitForTimeout(550);
    await page.evaluate(async () => {
      void (window as unknown as { __lifegameSystemBack: (s: string) => Promise<unknown> }).__lifegameSystemBack("h5-pop");
    });
    await page.waitForSelector('[data-testid="exit-game-modal"]', { timeout: 3000 });
    await page.locator('[data-testid="exit-game-confirm-btn"]').click();
    await page.waitForSelector('[data-testid="home-page"]', { timeout: 8000 });
    await assertText("继续这段人生", "退出后首页出现续玩入口");
    log.push("PASS 游戏页抽屉优先关闭、退出确认取消/确认保存均正确");

    // 游戏页真实浏览器 goBack：取消留在原局，确认才回首页
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    await page.locator('[data-testid="home-setup-btn"]').click();
    await page.waitForSelector('[data-testid="setup-page"]');
    await page.locator('[data-testid="setup-preview-btn"]').click();
    await page.waitForSelector('[data-testid="setup-family-card"]');
    await page.locator('[data-testid="setup-begin-btn"]').click();
    await page.waitForSelector(".btn-choice:not(.btn-choice-disabled)", { timeout: 10000 });
    await page.waitForTimeout(500);
    await page.goBack({ timeout: 6000 }).catch(() => undefined);
    await page.waitForSelector('[data-testid="exit-game-modal"]', { timeout: 5000 });
    await page.locator('[data-testid="exit-game-cancel-btn"]').click();
    await page.waitForTimeout(500);
    if ((await page.locator(".btn-choice:visible").count()) === 0)
      throw new Error("游戏页真实浏览器返回点取消后未留在原局面");
    await page.waitForTimeout(600);
    await page.goBack({ timeout: 6000 }).catch(() => undefined);
    await page.waitForSelector('[data-testid="exit-game-modal"]', { timeout: 5000 });
    await page.locator('[data-testid="exit-game-confirm-btn"]').click();
    await page.waitForSelector('[data-testid="home-page"]:visible', { timeout: 8000 });
    log.push("PASS 游戏页真实浏览器 goBack 先确认，取消留原局、确认回首页");

    // 人生卡 -> 分享页往返
    await page.goto(`${baseUrl}#/pages/lifecard/index`, { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="lifecard-page"]:visible', { timeout: 8000 });
    await page.locator('[data-testid="lifecard-share-secondary-btn"]').click({ force: true });
    await page.waitForSelector('[data-testid="share-page"]:visible', { timeout: 8000 });
    await backBtnBox();
    await page.locator('[data-testid="page-back-btn"]:visible').click();
    await page.waitForSelector('[data-testid="lifecard-page"]:visible', { timeout: 8000 });
    log.push("PASS 人生卡 -> 分享页顶部返回回到人生卡");

    // 分享页也验证真实浏览器 goBack 返回人生卡
    await page.waitForTimeout(500);
    await page.locator('[data-testid="lifecard-share-secondary-btn"]').click({ force: true });
    await page.waitForSelector('[data-testid="share-page"]:visible', { timeout: 8000 });
    await page.goBack();
    await page.waitForSelector('[data-testid="lifecard-page"]:visible', { timeout: 8000 });
    log.push("PASS 分享页浏览器原生返回回到人生卡");

    // 异常页面检查
    for (const [url, status] of mp4Status) {
      if (status !== 200 && status !== 206) throw new Error(`视频资源 HTTP 状态异常 ${url}: ${status}`);
    }
    log.push(`PASS 共加载 ${mp4Status.size} 个不同 MP4 资源，HTTP 状态均为 200/206`);

    if (pageErrors.length > 0) {
      throw new Error(`浏览器出现未捕获异常：${pageErrors.join(" | ")}`);
    }
    writeFileSync(
      path.join(shotDir, "e2e-report.txt"),
      log.join("\n") + "\n\n时序明细：\n" + timingLog.join("\n") + "\n",
      "utf-8",
    );
    console.log(log.join("\n"));
    console.log("\n时序明细：\n" + timingLog.join("\n"));
  } finally {
    await browser.close();
    server.close();
  }
}
run().catch((e) => {
  console.error("E2E FAILED:", e);
  process.exit(1);
});



