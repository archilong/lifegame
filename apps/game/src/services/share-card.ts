import type { LifeCard, LifeSession } from "@lifegame/schema";
import { ATTR_LABELS } from "@lifegame/schema";
import { tagLabel } from "@lifegame/engine";

export function drawLifeCardOnCanvas(
  canvas: HTMLCanvasElement,
  card: LifeCard,
  seed: number,
): void {
  const W = 900;
  const H = 1560;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建 Canvas 2D 上下文");
  ctx.fillStyle = "#efe6d2";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#26221c";
  ctx.lineWidth = 5;
  ctx.strokeRect(28, 28, W - 56, H - 56);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(38, 38, W - 76, H - 76);
  ctx.fillStyle = "#26221c";
  ctx.font = "bold 46px serif";
  ctx.fillText("人生档案 · 终卷", 70, 115);
  ctx.font = "22px serif";
  ctx.fillStyle = "#6d6254";
  ctx.fillText(
    `编号 NO. ${seed}   ${card.lifeMode === "custom" ? "自定义人生 · 实验档案" : card.lifeMode === "career" ? "生涯关卡 · 岁月长河" : "岁月长河中的一页"}`,
    70,
    152,
  );
  ctx.save();
  ctx.translate(725, 122);
  ctx.rotate(-0.18);
  ctx.strokeStyle = "#9e2b25";
  ctx.lineWidth = 5;
  ctx.strokeRect(-56, -42, 112, 84);
  ctx.fillStyle = "#9e2b25";
  ctx.font = "bold 34px serif";
  ctx.fillText("人生", -34, 12);
  ctx.restore();
  ctx.fillStyle = "#9e2b25";
  ctx.font = "bold 50px serif";
  wrapText(ctx, card.title, 70, 250, W - 140, 62);
  ctx.fillStyle = "#26221c";
  ctx.font = "28px serif";
  ctx.fillText(`${card.locationName} · ${card.archiveName}`, 70, 338);
  ctx.fillText(`生于 ${card.birthDate}  ·  ${card.deathLabel} ${card.deathDate}`, 70, 380);
  ctx.fillText(`一生共做出 ${card.choiceCount} 次关键抉择`, 70, 422);
  drawDivider(ctx, 466);
  ctx.fillStyle = "#9e2b25";
  ctx.font = "bold 30px serif";
  ctx.fillText("人生综述", 70, 514);
  ctx.fillStyle = "#26221c";
  ctx.font = "28px serif";
  wrapText(ctx, card.summary, 70, 562, W - 140, 42);
  drawDivider(ctx, 664);
  ctx.fillStyle = "#9e2b25";
  ctx.font = "bold 30px serif";
  ctx.fillText("三个转折点", 70, 712);
  let y = 760;
  for (const tp of card.turningPoints.slice(0, 3)) {
    ctx.fillStyle = "#26221c";
    ctx.font = "bold 25px serif";
    ctx.fillText(`${tp.age} 岁（${tp.month}）· ${tp.title}`, 70, y);
    ctx.font = "23px serif";
    y = wrapText(ctx, tp.text, 70, y + 34, W - 140, 34) + 26;
  }
  drawDivider(ctx, y + 4);
  y += 52;
  ctx.fillStyle = "#9e2b25";
  ctx.font = "bold 30px serif";
  ctx.fillText("六维终局", 70, y);
  y += 42;
  const attrs = Object.entries(card.finalAttrs);
  attrs.forEach(([k, v], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = 70 + col * 390;
    const by = y + row * 48;
    ctx.fillStyle = "#26221c";
    ctx.font = "24px serif";
    ctx.fillText(ATTR_LABELS[k as keyof typeof ATTR_LABELS] ?? k, bx, by + 20);
    ctx.fillStyle = "#d8ccb5";
    ctx.fillRect(bx + 70, by + 6, 230, 18);
    ctx.fillStyle = "#3f5566";
    ctx.fillRect(bx + 70, by + 6, Math.max(0, Math.min(100, v)) * 2.3, 18);
    ctx.fillStyle = "#26221c";
    ctx.fillText(String(v), bx + 315, by + 22);
  });
  y += 170;
  drawDivider(ctx, y);
  y += 46;
  ctx.fillStyle = "#9e2b25";
  ctx.font = "bold 30px serif";
  ctx.fillText("一句人生注脚", 70, y);
  ctx.fillStyle = "#26221c";
  ctx.font = "italic 29px serif";
  wrapText(ctx, `“${card.epitaph}”`, 70, y + 48, W - 140, 44);
  ctx.fillStyle = "#6d6254";
  ctx.font = "20px serif";
  ctx.fillText(`标签：${card.tags.slice(0, 5).map(tagLabel).join(" / ")}`, 70, H - 64);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
): number {
  let line = "";
  let cy = y;
  for (const ch of text) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxW && line.length > 0) {
      ctx.fillText(line, x, cy);
      line = ch;
      cy += lineH;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, cy);
    cy += lineH;
  }
  return cy;
}

function drawDivider(ctx: CanvasRenderingContext2D, y: number): void {
  ctx.strokeStyle = "#b4a58c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(70, y);
  ctx.lineTo(830, y);
  ctx.stroke();
}
