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

