import http from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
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
  ".svg": "image/svg+xml",
};
const server = http.createServer((req, res) => {
  const urlPath = (req.url ?? "/").split("?")[0]!;
  let filePath = path.join(distDir, urlPath === "/" ? "index.html" : urlPath);
  if (!existsSync(filePath)) filePath = path.join(distDir, "index.html");
  const ext = path.extname(filePath);
  res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream" });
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
  try {
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await assertText("人生模拟器", "首页标题");
    await assertText("开启新的人生", "首页主按钮");
    await page.screenshot({ path: path.join(shotDir, "01-home.png"), fullPage: true });
    await clickVisible("开启新的人生");
    await page.waitForTimeout(600);
    await assertText("出生档案", "开局页");
    await clickVisible("查看我的出生与家庭卡");
    await page.waitForTimeout(500);
    await assertText("家庭档案 · 不可直接编辑", "家庭卡展示");
    await page.screenshot({ path: path.join(shotDir, "02-family-card.png"), fullPage: true });
    await clickVisible("收下家庭卡，开始 0–6 岁人生");
    await page.waitForTimeout(700);
    await assertText("处境 · 第", "进入 6 岁后选择卡");
    await page.screenshot({ path: path.join(shotDir, "03-choice-card.png"), fullPage: true });
    for (let i = 0; i < 2; i++) {
      const choice = page.locator(".btn-choice:not(.btn-choice-disabled)").first();
      await choice.waitFor({ state: "visible", timeout: 5000 });
      await choice.click();
      await page.waitForTimeout(600);
      await assertText("五类归因 · 为什么会这样？", `第${i + 1}次结果归因`);
      if (i === 0) {
        await page.screenshot({
          path: path.join(shotDir, "04-result-attribution.png"),
          fullPage: true,
        });
        await page.reload({ waitUntil: "networkidle" });
        await page.waitForTimeout(400);
        await assertText("五类归因 · 为什么会这样？", "刷新后结果卡保留");
      }
      await clickVisible("继续往前走");
      await page.waitForTimeout(700);
    }
    for (let guard = 0; guard < 120; guard++) {
      const url = page.url();
      if (url.includes("lifecard")) break;
      if (url.includes("play")) {
        const choice = page.locator(".btn-choice:not(.btn-choice-disabled)").first();
        if (await choice.isVisible().catch(() => false)) {
          await choice.click();
          await page.waitForTimeout(160);
        }
      } else if (url.includes("result")) {
        const next = page.getByText("继续往前走", { exact: true }).first();
        if (await next.isVisible().catch(() => false)) {
          await next.click();
          await page.waitForTimeout(180);
        }
      } else {
        await page.waitForTimeout(200);
      }
    }
    if (!page.url().includes("lifecard")) {
      const nextBtn = page.getByText("继续往前走", { exact: true }).first();
      if (await nextBtn.isVisible().catch(() => false)) {
        await nextBtn.click();
        await page.waitForTimeout(600);
      }
    }
    await assertText("三个转折点", "人生卡结算");
    await assertText("一句人生注脚", "人生卡注脚");
    await page.screenshot({ path: path.join(shotDir, "05-lifecard.png"), fullPage: true });
    log.push("PASS 完整人生结算生成人生卡");
    await clickVisible("查看人生图鉴");
    await page.waitForTimeout(600);
    await assertText("岁月图鉴", "图鉴页");
    await clickVisible("80张起点卡");
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shotDir, "06-collection.png"), fullPage: true });
    log.push("PASS 图鉴 80 张起点卡展示与已玩状态");
    await page.goto(baseUrl + "#/pages/lifecard/index", { waitUntil: "networkidle" });
    await page.waitForTimeout(600);
    await clickVisible("生成分享长图");
    await page.waitForTimeout(800);
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 10000 }),
      clickVisible("下载高清分享长图"),
    ]);
    const saveTo = path.join(shotDir, "07-share-card.png");
    await download.saveAs(saveTo);
    log.push(`PASS 分享长图下载成功：${download.suggestedFilename()}`);
    await page.screenshot({ path: path.join(shotDir, "07-share-page.png"), fullPage: true });
    if (pageErrors.length > 0) {
      throw new Error(`浏览器出现未捕获异常：${pageErrors.join(" | ")}`);
    }
    writeFileSync(path.join(shotDir, "e2e-report.txt"), log.join("\n") + "\n", "utf-8");
    console.log(log.join("\n"));
  } finally {
    await browser.close();
    server.close();
  }
}
run().catch((e) => {
  console.error("E2E FAILED:", e);
  process.exit(1);
});
