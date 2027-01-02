import http from "node:http";
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "../../apps/game/dist");
const shotDir = path.resolve(__dirname, "../reports/screenshots-v4-portrait");
mkdirSync(shotDir, { recursive: true });

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp4": "video/mp4",
  ".mp3": "audio/mpeg",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url ?? "/").split("?")[0]!);
  let filePath = path.join(distDir, urlPath === "/" ? "index.html" : urlPath);
  if (filePath.startsWith(distDir) && existsSync(filePath) && path.extname(filePath)) {
    const stat = statSync(filePath);
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(filePath)] ?? "application/octet-stream",
      "Content-Length": stat.size,
    });
    createReadStream(filePath).pipe(res);
    return;
  }
  filePath = path.join(distDir, "index.html");
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(readFileSync(filePath));
});

async function advanceUntil(
  page: import("playwright-core").Page,
  selector: string,
  maxClicks = 22,
) {
  for (let i = 0; i < maxClicks; i++) {
    if (
      await page
        .locator(selector)
        .isVisible()
        .catch(() => false)
    ) {
      return true;
    }
    const dock = page.locator(".dialogue-dock");
    if (await dock.isVisible().catch(() => false)) {
      await dock.click();
    }
    await page.waitForTimeout(150);
  }
  return page
    .locator(selector)
    .isVisible()
    .catch(() => false);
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

  // 标准现代手机竖屏分辨率 390x844
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(shotDir, "01-v4-home.png") });

  const homeOverflow = await page.evaluate(
    () => document.documentElement.scrollHeight > window.innerHeight + 2,
  );

  // 1. 进入时代闯关地图页
  await page.getByText("时代闯关 · 命运试炼").click();
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(shotDir, "02-v4-campaign.png") });

  // 2. 点击第一关「石库门立身」打开试炼卷宗
  await page.locator(".trial-card__title", { hasText: "石库门立身" }).click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(shotDir, "03-v4-trial-dossier.png") });

  // 3. 接下命运进入竖屏舞台
  await page.getByText("接下这份命运 · 开启试炼").click();
  await page.waitForTimeout(550);

  // 推进开篇与第一幕处境，直至命运天平抉择区出现
  const choiceOk = await advanceUntil(page, ".choice-dock", 24);
  if (!choiceOk) throw new Error("Choice dock did not appear on trial 1-1");

  // 切换为「咬牙押注」姿态，验证动态胜算与火焰发光态
  await page.getByText("🔥 咬牙押注").click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotDir, "04-v4-choices-allin.png") });

  // 做出第 1 次押注选择，查看结果态（档位印章 + 浮动数值胶囊 + 归因印章）
  await page.locator(".choice-card:not([disabled])").first().click();
  await page.waitForTimeout(500);
  const dockAfter1 = page.locator(".dialogue-dock");
  if (await dockAfter1.isVisible().catch(() => false)) {
    await dockAfter1.click();
    await page.waitForTimeout(220);
  }
  await page.screenshot({ path: path.join(shotDir, "05-v4-result-scale.png") });

  // 继续推进并完成第 2 次抉择，触发「流年筹谋」幕间策略界面
  const choice2Ok = await advanceUntil(page, ".choice-dock", 20);
  if (!choice2Ok) throw new Error("Second choice dock did not appear");
  await page.locator(".choice-card:not([disabled])").first().click();
  await page.waitForTimeout(350);

  const focusOk = await advanceUntil(page, ".focus-dock", 20);
  if (!focusOk) throw new Error("Life focus dock did not appear after 2nd choice");
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shotDir, "06-v4-life-focus.png") });

  // 选择一次「灯下苦读」流年筹谋并推进到第 3 幕
  await page.getByText("灯下苦读").click();
  await page.waitForTimeout(500);

  // 打开手账验证试炼目标与信物行囊
  await page.getByText("档案", { exact: true }).click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(shotDir, "07-v4-journal.png") });

  await browser.close();
  server.close();

  console.log(
    JSON.stringify({
      ok: pageErrors.length === 0 && !homeOverflow && choiceOk && focusOk,
      homeOverflow,
      choiceOk,
      focusOk,
      pageErrors,
      screenshotsDir: shotDir,
    }),
  );
  if (pageErrors.length > 0 || homeOverflow || !choiceOk || !focusOk) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
