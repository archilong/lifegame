import { useEffect, useRef } from "react";
import { View, Text, Canvas } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import type { LifeCard } from "@lifegame/schema";
import { loadCollection, loadSession } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
import { drawLifeCardOnCanvas } from "../../services/share-card";
export default function SharePage() {
  const cardRef = useRef<LifeCard | null>(null);
  const seedRef = useRef(0);
  useDidShow(() => {
    const s = loadSession(platformStorage);
    const col = loadCollection(platformStorage);
    const card = s?.lifeCard ?? col.records[0]?.card ?? null;
    if (!card) return;
    cardRef.current = card;
    seedRef.current = s?.lifeCard ? s.seed : col.records[0]!.record.seed;
    drawOnDomCanvas(card, seedRef.current);
  });
  useEffect(() => {
    const t = setTimeout(() => {
      if (cardRef.current) drawOnDomCanvas(cardRef.current, seedRef.current);
    }, 200);
    return () => clearTimeout(t);
  }, []);
  const download = () => {
    if (process.env.TARO_ENV !== "h5") {
      Taro.showToast({ title: "请在浏览器中长按或下载图片", icon: "none" });
      return;
    }
    const canvases = document.querySelectorAll("canvas");
    const last = canvases[canvases.length - 1] as HTMLCanvasElement | undefined;
    if (!last || !cardRef.current) return;
    drawLifeCardOnCanvas(last, cardRef.current, seedRef.current);
    const url = last.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `人生模拟器-${cardRef.current.title}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    Taro.showToast({ title: "已导出 PNG 长图", icon: "success" });
  };
  return (
    <View className="app-shell">
      <View className="masthead">
        <Text className="masthead-title">分享长图</Text>
        <Text className="stamp">留念</Text>
      </View>
      <View className="paper-card" style={{ textAlign: "center" }}>
        <Canvas
          canvasId="lifeCardShareCanvas"
          id="lifeCardShareCanvas"
          style={{ width: "100%", height: "520px", maxWidth: "360px", border: "1px solid #b4a58c" }}
        />
        <View className="muted" style={{ marginTop: "12px" }}>
          下方按钮可直接下载高清原图（900 × 1560）
        </View>
      </View>
      <View className="btn-primary" onClick={download}>
        下载高清分享长图
      </View>
      <View className="btn-secondary" onClick={() => Taro.navigateBack()}>
        返回人生卡
      </View>
    </View>
  );
}
function drawOnDomCanvas(card: LifeCard, seed: number): void {
  if (typeof document === "undefined") return;
  const list = document.querySelectorAll("canvas");
  const el =
    (document.getElementById("lifeCardShareCanvas") as HTMLCanvasElement | null) ??
    (list[list.length - 1] as HTMLCanvasElement | undefined);
  if (el) drawLifeCardOnCanvas(el, card, seed);
}
