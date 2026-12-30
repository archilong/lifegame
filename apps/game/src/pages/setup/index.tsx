import { useMemo, useState } from "react";
import { View, Text, Picker } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { FAMILY_CLASS_LABELS, ATTR_LABELS } from "@lifegame/schema";
import type { Gender, LifeSession } from "@lifegame/schema";
import { content, startNewLife, advance } from "../../services/game-service";
import { saveSession } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
const days = Array.from({ length: 31 }, (_, i) => `${i + 1} 日`);
const months = Array.from({ length: 12 }, (_, i) => `${i + 1} 月`);
export default function SetupPage() {
  const [gender, setGender] = useState<Gender>("male");
  const [year, setYear] = useState(1978);
  const [monthIdx, setMonthIdx] = useState(5);
  const [dayIdx, setDayIdx] = useState(14);
  const [locationId, setLocationId] = useState("shanghai");
  const [previewSeed, setPreviewSeed] = useState(() => 1978001 + Math.floor(Date.now() % 9999));
  const [birthSession, setBirthSession] = useState<LifeSession | null>(null);
  const loc = content.locations.find((l) => l.id === locationId)!;
  const eraProfile = useMemo(() => {
    return (
      loc.profiles.find((p) => year >= p.eraStart && year <= p.eraEnd) ??
      loc.profiles[loc.profiles.length - 1]!
    );
  }, [loc, year]);
  const generateFamilyCard = (seedOverride?: number) => {
    const s = startNewLife(
      platformStorage,
      { gender, birthYear: year, birthMonth: monthIdx + 1, birthDay: dayIdx + 1, locationId },
      seedOverride ?? previewSeed,
    );
    setBirthSession(s);
    setPreviewSeed(s.seed);
  };
  const beginPlay = () => {
    if (!birthSession) return;
    const out = advance(birthSession);
    saveSession(platformStorage, birthSession);
    (globalThis as { __lifegameSession?: LifeSession | null }).__lifegameSession = birthSession;
    Taro.setStorageSync("lifegame:last-fate-cards", JSON.stringify(out.fateCards));
    Taro.redirectTo({ url: out.ended ? "/pages/lifecard/index" : "/pages/play/index" });
  };
  return (
    <View className="app-shell">
      <View className="masthead">
        <Text className="masthead-title">出生档案</Text>
        <Text className="stamp">未定</Text>
      </View>
      <View className="paper-card">
        <View className="small-title">一、性别</View>
        <View className="grid-2">
          {(["male", "female"] as const).map((g) => (
            <View
              key={g}
              className={`chip-select ${gender === g ? "chip-selected" : ""}`}
              onClick={() => {
                setGender(g);
                setBirthSession(null);
              }}
            >
              {g === "male" ? "男" : "女"}
            </View>
          ))}
        </View>
      </View>
      <View className="paper-card">
        <View className="small-title">二、出生年份（10 个标志性年代）</View>
        <View className="grid-2">
          {content.birthYears.map((y) => (
            <View
              key={y}
              className={`chip-select ${year === y ? "chip-selected" : ""}`}
              onClick={() => {
                setYear(y);
                setBirthSession(null);
              }}
            >
              {y} 年
            </View>
          ))}
        </View>
        <View style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
          <Picker
            mode="selector"
            range={months}
            value={monthIdx}
            onChange={(e) => {
              setMonthIdx(Number(e.detail.value));
              setBirthSession(null);
            }}
          >
            <View className="chip-select" style={{ flex: 1 }}>
              {monthIdx + 1} 月 ▾
            </View>
          </Picker>
          <Picker
            mode="selector"
            range={days}
            value={dayIdx}
            onChange={(e) => {
              setDayIdx(Number(e.detail.value));
              setBirthSession(null);
            }}
          >
            <View className="chip-select" style={{ flex: 1 }}>
              {dayIdx + 1} 日 ▾
            </View>
          </Picker>
        </View>
      </View>
      <View className="paper-card">
        <View className="small-title">三、出生地点（地点卡随年代切换档案）</View>
        <View className="grid-2">
          {content.locations.map((l) => (
            <View
              key={l.id}
              className={`chip-select ${locationId === l.id ? "chip-selected" : ""}`}
              onClick={() => {
                setLocationId(l.id);
                setBirthSession(null);
              }}
            >
              {l.name}
            </View>
          ))}
        </View>
        <View className="ticket-card" style={{ marginTop: "18px", marginBottom: 0 }}>
          <View className="small-title">{eraProfile.archiveName}</View>
          <View className="muted">{loc.description}</View>
        </View>
      </View>
      {!birthSession ? (
        <View className="btn-primary" onClick={() => generateFamilyCard()}>
          查看我的出生与家庭卡
        </View>
      ) : (
        <View className="paper-card">
          <View style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px" }}>
            <Text className="section-title" style={{ margin: 0 }}>
              家庭档案 · 不可直接编辑
            </Text>
            <Text className="stamp">{FAMILY_CLASS_LABELS[birthSession.state.family.class]}</Text>
          </View>
          <View className="attr-row">
            <Text>出生地档案</Text>
            <Text>{birthSession.state.family.residenceName}</Text>
          </View>
          <View className="attr-row">
            <Text>居住性质</Text>
            <Text>
              {birthSession.state.family.hukou === "urban" ? "城镇户口/居民" : "乡村户籍/公社社员"}
            </Text>
          </View>
          <View className="attr-row">
            <Text>家庭结构</Text>
            <Text>
              {
                { core: "核心小家庭", extended: "三代同堂大家庭", single_parent: "单亲/重组家庭" }[
                  birthSession.state.family.structure
                ]
              }
            </Text>
          </View>
          <View className="attr-row">
            <Text>父亲职业</Text>
            <Text>{birthSession.state.family.fatherJob}</Text>
          </View>
          <View className="attr-row">
            <Text>母亲职业</Text>
            <Text>{birthSession.state.family.motherJob}</Text>
          </View>
          <View className="attr-row">
            <Text>兄弟姐妹</Text>
            <Text>{birthSession.state.family.siblings} 人</Text>
          </View>
          <View className="attr-row">
            <Text>家庭经济缓冲</Text>
            <Text>{birthSession.state.family.economicBuffer} / 100</Text>
          </View>
          <View className="attr-row">
            <Text>家庭照护负担</Text>
            <Text>{birthSession.state.family.careBurden} / 100</Text>
          </View>
          <View className="attr-row">
            <Text>家庭关系温度</Text>
            <Text>{birthSession.state.family.relationship} / 100</Text>
          </View>
          <View style={{ marginTop: "16px" }}>
            {(Object.keys(ATTR_LABELS) as Array<keyof typeof ATTR_LABELS>).map((k) => (
              <View className="attr-row" key={k}>
                <Text>{ATTR_LABELS[k]}</Text>
                <Text>{birthSession.state.attrs[k]}</Text>
              </View>
            ))}
          </View>
          <View className="muted" style={{ marginTop: "12px" }}>
            种子编号：{birthSession.seed}（同一起点再来一次可对照不同选择）
          </View>
          <View className="btn-primary" onClick={beginPlay}>
            收下家庭卡，开始 0–6 岁人生
          </View>
          <View
            className="btn-secondary"
            onClick={() => generateFamilyCard((previewSeed * 31 + 17) % 2147483647)}
          >
            换一个起点（家庭重抽免费）
          </View>
        </View>
      )}
    </View>
  );
}
