import http from "node:http";
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "../../apps/game/dist");
const shotDir = path.resolve(__dirname, "../reports/screenshots-v3-portrait");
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
  await page.screenshot({ path: path.join(shotDir, "01-portrait-home.png") });

  const homeOverflow = await page.evaluate(
    () => document.documentElement.scrollHeight > window.innerHeight + 2,
  );

  // 点击「开启一段人生」进入竖版对照开局页
  await page.getByText("开启一段人生").click();
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(shotDir, "02-portrait-setup.png") });

  // 点击「推开这一年的门」进入入场动画与竖版主舞台
  await page.getByText("推开这一年的门").click();
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(shotDir, "03-portrait-opening.png") });

  // 推进开篇节拍与处境对话直至单列抉择区出现
  for (let i = 0; i < 16; i++) {
    const choiceVisible = await page
      .locator(".choice-dock")
      .isVisible()
      .catch(() => false);
    if (choiceVisible) break;
    const dock = page.locator(".dialogue-dock");
    if (await dock.isVisible().catch(() => false)) {
      await dock.click();
    }
    await page.waitForTimeout(160);
  }
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shotDir, "04-portrait-choices.png") });

  // 做出第一个可用选择，查看结果态与归因印章
  const firstEnabledChoice = page.locator(".choice-card:not([disabled])").first();
  await firstEnabledChoice.click();
  await page.waitForTimeout(500);
  const dockAfter = page.locator(".dialogue-dock");
  if (await dockAfter.isVisible().catch(() => false)) {
    await dockAfter.click();
    await page.waitForTimeout(200);
  }
  await page.screenshot({ path: path.join(shotDir, "05-portrait-result.png") });

  // 打开左上「档案」查看竖版单页手账
  await page.getByText("档案", { exact: true }).click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(shotDir, "06-portrait-journal.png") });

  await browser.close();
  server.close();

  console.log(
    JSON.stringify({
      ok: pageErrors.length === 0 && !homeOverflow,
      homeOverflow,
      pageErrors,
      screenshotsDir: shotDir,
    }),
  );
  if (pageErrors.length > 0 || homeOverflow) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
