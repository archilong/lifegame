import { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, Input } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { ATTR_KEYS, ATTR_LABELS, FAMILY_CLASS_LABELS, FAMILY_CLASS_SCHEMA_VALUES } from "./labels";
import type { CustomFamilyMember, CustomStartConfig } from "@lifegame/schema";
import { estimateCustomCompatibility, validateCustomConfig } from "@lifegame/engine";
import {
  content,
  startCustomLife,
  advance,
} from "../../services/game-service";
import { saveSession } from "../../services/storage";
import {
  loadPresets,
  savePreset,
  renamePreset,
  copyPreset,
  deletePreset,
} from "../../services/storage";
import type { SavedPreset } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
import {
  createDefaultCustomConfig,
  RECOMMENDED_CUSTOM_PRESETS,
} from "../../services/custom-presets";
import PageHeader from "../../components/PageHeader";
import BottomActionBar from "../../components/BottomActionBar";
import { useBackOverlay } from "../../hooks/useBackOverlay";
import { usePreserveScroll } from "../../hooks/usePreserveScroll";
import { platformStorage as formStorage } from "../../services/platform-storage";

const CUSTOM_DRAFT_KEY = "lifegame:custom-draft:v1";

function loadDraft(): {
  config: CustomStartConfig;
  useCustomLoc: boolean;
  tab: number;
  locked: Record<string, boolean>;
} | null {
  try {
    const raw = formStorage.getItem(CUSTOM_DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const TABS = ["时代与地点", "家庭与关系", "自身与天赋", "资源与起点", "世界规则"] as const;
const LOC_TAGS = ["沿海", "内陆", "边疆", "工业", "农业", "商贸", "交通", "教育强", "生活成本高", "生活成本低"];
const TAG_OPTIONS = [
  { value: "edu:primary", label: "小学学历" },
  { value: "edu:senior", label: "高中学历" },
  { value: "job:factory", label: "工厂职业" },
  { value: "job:merchant", label: "经商经历" },
  { value: "loc:migrant", label: "外来迁徙" },
  { value: "mar:married", label: "已婚" },
  { value: "care:children", label: "育有子女" },
];
const FLAG_OPTIONS = [
  { value: "self_taught", label: "自学成才" },
  { value: "craft_interest", label: "学过一门手艺" },
  { value: "migrant_experience", label: "曾经搬过家" },
  { value: "early_earner", label: "早年贴补家用" },
];

function numInput(value: number, onChange: (n: number) => void, testId?: string) {
  return (
    <Input
      className="text-input"
      type="number"
      value={String(value)}
      data-testid={testId}
      onInput={(e) => {
        const n = Number(e.detail.value);
        onChange(Number.isFinite(n) ? n : 0);
      }}
    />
  );
}

export default function CustomPage() {
  const [initialDraft] = useState(() => loadDraft());
  const [tab, setTab] = useState(() => initialDraft?.tab ?? 0);
  const [config, setConfig] = useState<CustomStartConfig>(
    () => initialDraft?.config ?? createDefaultCustomConfig(),
  );
  const [useCustomLoc, setUseCustomLoc] = useState(() => initialDraft?.useCustomLoc ?? false);
  const [presets, setPresets] = useState<SavedPreset[]>(() => loadPresets(platformStorage));
  const [presetName, setPresetName] = useState("");
  const [presetOpen, setPresetOpen] = useState(false);
  const [locked, setLocked] = useState<Record<string, boolean>>(() => initialDraft?.locked ?? {});
  const [customTagInput, setCustomTagInput] = useState("");
  const submittingRef = useRef(false);
  usePreserveScroll("pages/custom/index");
  useBackOverlay(presetOpen, () => setPresetOpen(false));
  useEffect(() => {
    formStorage.setItem(
      CUSTOM_DRAFT_KEY,
      JSON.stringify({ config, useCustomLoc, tab, locked }),
    );
  }, [config, useCustomLoc, tab, locked]);

  const errors = useMemo(() => validateCustomConfig(config, content), [config]);
  const compat = useMemo(() => estimateCustomCompatibility(config, content), [config]);
  const patch = (p: Partial<CustomStartConfig>) => setConfig((c) => ({ ...c, ...p }));

  const toggleLocTag = (tag: string) => {
    const cur = config.customLocation?.tags ?? [];
    const next = cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag];
    patch({
      customLocation: {
        displayName: config.customLocation?.displayName ?? "自定义小镇",
        baseLocationId: config.customLocation?.baseLocationId ?? config.locationId,
        settlement: config.customLocation?.settlement ?? "county",
        tags: next,
        narrativeNote: config.customLocation?.narrativeNote ?? "",
      },
    });
    setUseCustomLoc(true);
  };

  const randomize = (all: boolean) => {
    const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
    const next = structuredClone(config);
    const trySet = (key: string, fn: () => void) => {
      if (!locked[key] || all) fn();
    };
    trySet("gender", () => (next.gender = Math.random() > 0.5 ? "male" : "female"));
    trySet("birthYear", () => (next.birthYear = rand(1900, 2008)));
    trySet("birthMonth", () => (next.birthMonth = rand(1, 12)));
    trySet("birthDay", () => (next.birthDay = rand(1, 28)));
    trySet("location", () => {
      const loc = content.locations[rand(0, content.locations.length - 1)]!;
      next.locationId = loc.id;
      if (next.customLocation) next.customLocation.baseLocationId = loc.id;
    });
    trySet("familyClass", () => {
      next.familyClass = FAMILY_CLASS_SCHEMA_VALUES[rand(0, 3)]!;
    });
    trySet("attrs", () => {
      if (all) {
        next.attrs = undefined;
      }
    });
    trySet("seed", () => (next.seed = rand(1, 2147483646)));
    setConfig(next);
  };

  const begin = () => {
    if (errors.length > 0 || submittingRef.current) return;
    submittingRef.current = true;
    const clean: CustomStartConfig = structuredClone(config);
    if (!useCustomLoc) delete clean.customLocation;
    const session = startCustomLife(platformStorage, clean);
    const out = advance(session);
    saveSession(platformStorage, session);
    (globalThis as { __lifegameSession?: unknown }).__lifegameSession = session;
    Taro.setStorageSync("lifegame:last-fate-cards", JSON.stringify(out.fateCards));
    Taro.redirectTo({ url: out.ended ? "/pages/lifecard/index" : "/pages/play/index" });
  };

  const updateMember = (idx: number, p: Partial<CustomFamilyMember>) => {
    const members = config.members.map((m, i) => (i === idx ? { ...m, ...p } : m));
    patch({ members });
  };

  return (
    <View className="app-shell" data-testid="custom-page">
      <PageHeader title="自定义起点" />
      <View className="masthead">
        <Text className="masthead-title">自定义起点</Text>
        <Text className="stamp">自定义人生</Text>
      </View>

      <View style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "14px" }}>
        <View className="btn-secondary" style={{ flex: 1, margin: 0, fontSize: "24px", padding: "14px 8px" }} onClick={() => randomize(false)}>
          未锁字段随机
        </View>
        <View className="btn-secondary" data-testid="custom-reset-btn" style={{ flex: 1, margin: 0, fontSize: "24px", padding: "14px 8px" }} onClick={() => { setConfig(createDefaultCustomConfig(config.seed)); setUseCustomLoc(false); setLocked({}); setTab(0); }}>
          重置
        </View>
        <View className="btn-secondary" data-testid="custom-preset-btn" style={{ flex: 1, margin: 0, fontSize: "24px", padding: "14px 8px" }} onClick={() => setPresetOpen(true)}>
          我的预设（{presets.length}）
        </View>
      </View>

      <View className="small-title">推荐预设</View>
      <View style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginBottom: "18px" }}>
        {RECOMMENDED_CUSTOM_PRESETS.map((p) => (
          <View
            key={p.name}
            className="chip-select"
            style={{ fontSize: "22px", padding: "10px 14px" }}
            onClick={() => {
              setConfig(structuredClone(p.config));
              setUseCustomLoc(Boolean(p.config.customLocation));
            }}
          >
            {p.name}
          </View>
        ))}
      </View>

      <View className="grid-3" style={{ marginBottom: "16px" }}>
        {TABS.map((label, i) => (
          <View
            key={label}
            className={`chip-select ${tab === i ? "chip-selected" : ""}`}
            style={{ fontSize: "22px", padding: "12px 6px" }}
            onClick={() => setTab(i)}
          >
            {label}
          </View>
        ))}
      </View>

      {tab === 0 && (
        <View className="paper-card">
          <View className="small-title">出生时间与性别</View>
          {(["birthYear", "birthMonth", "birthDay"] as const).map((field) => (
            <View className="attr-row" key={field} style={{ alignItems: "center" }}>
              <Text>{field === "birthYear" ? "出生年（1500-2300）" : field === "birthMonth" ? "出生月" : "出生日"}</Text>
              <View style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                {numInput(config[field], (n) => patch({ [field]: n }), `custom-${field}`)}
                <Text
                  className="tag-pill"
                  onClick={() => setLocked((l) => ({ ...l, [field]: !l[field] }))}
                >
                  {locked[field] ? "已锁" : "锁"}
                </Text>
              </View>
            </View>
          ))}
          <View style={{ margin: "12px 0 4px", color: "#9e2b25", fontSize: "23px" }}>
            {(config.birthYear < 1900 || config.birthYear > 2100) && "超出 1900-2100 年份，将自动进入架空世界（不触发历史事件）"}
          </View>
          <View className="small-title" style={{ marginTop: "16px" }}>性别</View>
          <View className="grid-2">
            {(["female", "male"] as const).map((g) => (
              <View key={g} className={`chip-select ${config.gender === g ? "chip-selected" : ""}`} onClick={() => patch({ gender: g })}>
                {g === "female" ? "女" : "男"}
              </View>
            ))}
          </View>
          <View className="small-title" style={{ marginTop: "18px" }}>预设地点（8 张地点卡）</View>
          <View className="grid-2">
            {content.locations.map((l) => (
              <View
                key={l.id}
                className={`chip-select ${config.locationId === l.id ? "chip-selected" : ""}`}
                onClick={() =>
                  patch({
                    locationId: l.id,
                    customLocation: config.customLocation
                      ? { ...config.customLocation, baseLocationId: l.id }
                      : undefined,
                  })
                }
              >
                {l.name}
              </View>
            ))}
          </View>
          <View className="small-title" style={{ marginTop: "18px" }}>自定义地点（可选）</View>
          <View className="attr-row" style={{ alignItems: "center" }}>
            <Text>启用自定义地点名称</Text>
            <View className={`chip-select ${useCustomLoc ? "chip-selected" : ""}`} onClick={() => {
              if (useCustomLoc) patch({ customLocation: undefined });
              else patch({ customLocation: { displayName: "江南小镇", baseLocationId: config.locationId, settlement: "county", tags: ["教育强"], narrativeNote: "" } });
              setUseCustomLoc(!useCustomLoc);
            }}>
              {useCustomLoc ? "已启用" : "未启用"}
            </View>
          </View>
          {useCustomLoc && (
            <View>
              <View className="attr-row" style={{ alignItems: "center" }}>
                <Text>地点名称</Text>
                <Input
                  className="text-input"
                  data-testid="custom-location-name"
                  value={config.customLocation?.displayName ?? ""}
                  onInput={(e) =>
                    patch({
                      customLocation: {
                        displayName: e.detail.value,
                        baseLocationId: config.customLocation?.baseLocationId ?? config.locationId,
                        settlement: config.customLocation?.settlement ?? "county",
                        tags: config.customLocation?.tags ?? [],
                        narrativeNote: config.customLocation?.narrativeNote ?? "",
                      },
                    })
                  }
                />
              </View>
              <View className="small-title" style={{ marginTop: "10px" }}>城乡属性</View>
              <View className="grid-3">
                {([["city", "城市"], ["county", "县城"], ["village", "乡村"]] as const).map(([v, label]) => (
                  <View
                    key={v}
                    className={`chip-select ${config.customLocation?.settlement === v ? "chip-selected" : ""}`}
                    onClick={() =>
                      patch({
                        customLocation: {
                          displayName: config.customLocation?.displayName ?? "江南小镇",
                          baseLocationId: config.customLocation?.baseLocationId ?? config.locationId,
                          settlement: v,
                          tags: config.customLocation?.tags ?? [],
                          narrativeNote: config.customLocation?.narrativeNote ?? "",
                        },
                      })
                    }
                  >
                    {label}
                  </View>
                ))}
              </View>
              <View className="small-title" style={{ marginTop: "10px" }}>地域标签（小幅修正属性）</View>
              {LOC_TAGS.map((tag) => (
                <Text
                  key={tag}
                  className={`tag-pill ${config.customLocation?.tags.includes(tag) ? "tag-pill-red" : ""}`}
                  onClick={() => toggleLocTag(tag)}
                >
                  {tag}
                </Text>
              ))}
            </View>
          )}
        </View>
      )}

      {tab === 1 && (
        <View>
          <View className="paper-card">
            <View className="small-title">家庭阶层</View>
            <View className="grid-2">
              {FAMILY_CLASS_SCHEMA_VALUES.map((c) => (
                <View key={c} className={`chip-select ${config.familyClass === c ? "chip-selected" : ""}`} onClick={() => patch({ familyClass: c })}>
                  {FAMILY_CLASS_LABELS[c]}
                </View>
              ))}
            </View>
          </View>
          {config.members.map((m, idx) => (
            <View key={idx} className="paper-card">
              <View style={{ display: "flex", justifyContent: "space-between" }}>
                <Text className="small-title">成员 {idx + 1} · {m.relation}</Text>
                <Text style={{ color: "#9e2b25", fontSize: "24px" }} onClick={() => patch({ members: config.members.filter((_, i) => i !== idx) })}>删除</Text>
              </View>
              <View className="attr-row" style={{ alignItems: "center" }}>
                <Text>关系</Text>
                <Input className="text-input" value={m.relation} onInput={(e) => updateMember(idx, { relation: e.detail.value })} />
              </View>
              <View className="attr-row" style={{ alignItems: "center" }}>
                <Text>职业</Text>
                <Input className="text-input" value={m.job} onInput={(e) => updateMember(idx, { job: e.detail.value })} />
              </View>
              <View className="attr-row" style={{ alignItems: "center" }}>
                <Text>学历</Text>
                <Input className="text-input" value={m.education} onInput={(e) => updateMember(idx, { education: e.detail.value })} />
              </View>
              <View className="attr-row" style={{ alignItems: "center" }}>
                <Text>亲近度</Text>
                {numInput(m.closeness, (n) => updateMember(idx, { closeness: Math.min(100, Math.max(0, n)) }))}
              </View>
              <View className="attr-row" style={{ alignItems: "center" }}>
                <Text>支持度</Text>
                {numInput(m.support, (n) => updateMember(idx, { support: Math.min(100, Math.max(0, n)) }))}
              </View>
              <View style={{ display: "flex", gap: "8px", marginTop: "8px", flexWrap: "wrap" }}>
                <Text className={`tag-pill ${m.alive ? "tag-pill-red" : ""}`} onClick={() => updateMember(idx, { alive: !m.alive })}>{m.alive ? "在世" : "已故"}</Text>
                <Text className={`tag-pill ${m.livingTogether ? "tag-pill-red" : ""}`} onClick={() => updateMember(idx, { livingTogether: !m.livingTogether })}>{m.livingTogether ? "同住" : "不同住"}</Text>
                <Text className={`tag-pill ${m.careBurden !== "none" ? "tag-pill-red" : ""}`} onClick={() => updateMember(idx, { careBurden: m.careBurden === "none" ? "care" : m.careBurden === "care" ? "long_care" : "none" })}>
                  照护：{m.careBurden === "none" ? "无" : m.careBurden === "care" ? "需要照顾" : "长期照护"}
                </Text>
              </View>
              <View style={{ marginTop: "8px" }}>
                <Text className="muted">教育态度：</Text>
                {([["support", "支持"], ["neutral", "中立"], ["oppose", "反对"]] as const).map(([v, label]) => (
                  <Text key={v} className={`tag-pill ${m.educationAttitude === v ? "tag-pill-red" : ""}`} onClick={() => updateMember(idx, { educationAttitude: v })}>{label}</Text>
                ))}
              </View>
            </View>
          ))}
          <View className="btn-secondary" onClick={() => patch({ members: [...config.members, { relation: "兄弟姐妹", job: "学生", education: "小学", health: 70, alive: true, livingTogether: true, closeness: 65, support: 60, careBurden: "none", familyClass: config.familyClass, educationAttitude: "neutral", migrationAttitude: "neutral" }] })}>
            + 添加家庭成员
          </View>
        </View>
      )}

      {tab === 2 && (
        <View className="paper-card">
          <View className="small-title">六项属性（不填则按家庭推导；当前{config.attrs ? "手动指定" : "自动推导"}）</View>
          <View className="btn-secondary" style={{ fontSize: "24px", padding: "12px" }} onClick={() => patch({ attrs: config.attrs ? undefined : { health: 60, knowledge: 20, network: 20, spirit: 55, wealth: 40, family: 65 } })}>
            {config.attrs ? "恢复家庭自动推导" : "开启属性手动覆盖"}
          </View>
          {config.attrs &&
            ATTR_KEYS.map((k) => (
              <View className="attr-row" key={k} style={{ alignItems: "center" }}>
                <Text>{ATTR_LABELS[k]}</Text>
                {numInput(config.attrs![k], (n) => patch({ attrs: { ...config.attrs!, [k]: Math.min(100, Math.max(0, n)) } }))}
              </View>
            ))}
          <View className="small-title" style={{ marginTop: "18px" }}>初始标签</View>
          {TAG_OPTIONS.map((t) => (
            <Text
              key={t.value}
              className={`tag-pill ${config.tags.includes(t.value) ? "tag-pill-red" : ""}`}
              onClick={() => patch({ tags: config.tags.includes(t.value) ? config.tags.filter((x) => x !== t.value) : [...config.tags, t.value] })}
            >
              {t.label}
            </Text>
          ))}
          <View className="attr-row" style={{ alignItems: "center", marginTop: "8px" }}>
            <Input className="text-input" placeholder="自定义标签（如 hobby:woodwork）" value={customTagInput} onInput={(e) => setCustomTagInput(e.detail.value)} />
            <Text className="tag-pill" onClick={() => { if (customTagInput.trim()) { patch({ tags: [...config.tags, customTagInput.trim()].slice(0, 30) }); setCustomTagInput(""); } }}>添加</Text>
          </View>
          <View className="small-title" style={{ marginTop: "16px" }}>初始经历标记</View>
          {FLAG_OPTIONS.map((f) => (
            <Text
              key={f.value}
              className={`tag-pill ${config.flags.includes(f.value) ? "tag-pill-red" : ""}`}
              onClick={() => patch({ flags: config.flags.includes(f.value) ? config.flags.filter((x) => x !== f.value) : [...config.flags, f.value] })}
            >
              {f.label}
            </Text>
          ))}
          <View className="small-title" style={{ marginTop: "16px" }}>性格倾向</View>
          {["谨慎", "冒险", "恋家", "外向", "坚韧"].map((p) => (
            <Text
              key={p}
              className={`tag-pill ${config.personality.includes(p) ? "tag-pill-red" : ""}`}
              onClick={() => patch({ personality: config.personality.includes(p) ? config.personality.filter((x) => x !== p) : [...config.personality, p].slice(0, 6) })}
            >
              {p}
            </Text>
          ))}
        </View>
      )}

      {tab === 3 && (
        <View className="paper-card">
          <View className="small-title">起始年龄（0-80 岁）</View>
          <View className="attr-row" style={{ alignItems: "center" }}>
            <Text>{config.startingAge} 岁</Text>
            {numInput(config.startingAge, (n) => patch({ startingAge: Math.min(80, Math.max(0, n)) }), "custom-starting-age")}
          </View>
          <View className="muted">起始年龄大于 0 时，将从对应年龄开始，并生成一段“此前人生摘要”，不重放童年命运卡。</View>
          <View className="small-title" style={{ marginTop: "18px" }}>随机种子</View>
          <View className="attr-row" style={{ alignItems: "center" }}>
            {numInput(config.seed, (n) => patch({ seed: Math.trunc(n) }), "custom-seed")}
            <Text className="tag-pill" onClick={() => patch({ seed: (config.seed * 31 + 17) % 2147483647 || 1 })}>换一个</Text>
          </View>
        </View>
      )}

      {tab === 4 && (
        <View className="paper-card">
          {(
            [
              ["historyMode", "历史模式", [["on", "开启"], ["off", "架空（关闭）"]]],
              ["eventDensity", "事件密度", [["sparse", "稀疏"], ["standard", "标准"], ["dense", "密集"]]],
              ["luckBias", "运气偏移", [["hardship", "波折"], ["standard", "标准"], ["smooth", "顺遂"]]],
              ["resultTransparency", "结果透明度", [["qualitative", "定性"], ["numeric", "数值"]]],
              ["videoQuality", "视频清晰度", [["standard", "标准"], ["data_saver", "省流"]]],
              ["audio", "旁白配音", [["on", "开启"], ["muted", "静音"]]],
            ] as const
          ).map(([key, label, opts]) => (
            <View key={key} style={{ marginBottom: "14px" }}>
              <View className="small-title">{label}</View>
              <View className="grid-3">
                {opts.map(([val, labelText]) => (
                  <View
                    key={val}
                    className={`chip-select ${config.worldRules[key] === val ? "chip-selected" : ""}`}
                    style={{ fontSize: "24px", padding: "12px 6px" }}
                    onClick={() => patch({ worldRules: { ...config.worldRules, [key]: val } })}
                  >
                    {labelText}
                  </View>
                ))}
              </View>
            </View>
          ))}
          <View className="attr-row">
            <Text>推演内容（2027+）</Text>
            <Text onClick={() => patch({ worldRules: { ...config.worldRules, projectionsEnabled: !config.worldRules.projectionsEnabled } })}>
              {config.worldRules.projectionsEnabled ? "开启" : "关闭"}
            </Text>
          </View>
        </View>
      )}

      <View className="ticket-card" data-testid="custom-birth-preview">
        <View style={{ display: "flex", justifyContent: "space-between" }}>
          <Text className="small-title">出生卡实时预览</Text>
          <Text className="stamp">自定义人生</Text>
        </View>
        <View className="body-text" style={{ fontSize: "26px" }}>
          {config.birthYear}-{String(config.birthMonth).padStart(2, "0")}-{String(config.birthDay).padStart(2, "0")} ·{" "}
          {config.gender === "female" ? "女" : "男"} ·{" "}
          {useCustomLoc ? config.customLocation?.displayName : content.locations.find((l) => l.id === config.locationId)?.name}
        </View>
        <View className="muted">起始年龄 {config.startingAge} 岁 · 阶层 {FAMILY_CLASS_LABELS[config.familyClass]} · 种子 {config.seed}</View>
        <View className="muted">兼容度评估 {compat.score}/100：{compat.notes.join("；")}</View>
        {errors.length > 0 && (
          <View data-testid="custom-errors" style={{ color: "#9e2b25", fontSize: "24px", marginTop: "8px" }}>
            {errors.map((e) => <View key={e}>· {e}</View>)}
          </View>
        )}
      </View>

      <BottomActionBar>
        <View
          className={`btn-primary ${errors.length > 0 ? "btn-disabled" : ""}`}
          data-testid="custom-start-btn"
          style={errors.length > 0 ? { opacity: 0.45 } : undefined}
          onClick={begin}
        >
          开始这段人生（自定义模式）
        </View>
      </BottomActionBar>

      {presetOpen && (
        <View className="drawer-mask" onClick={() => setPresetOpen(false)}>
          <View className="drawer" onClick={(e) => e.stopPropagation()}>
            <View className="section-title">我的起点预设（仅存本机）</View>
            <View className="attr-row" style={{ alignItems: "center" }}>
              <Input className="text-input" placeholder="预设名称" value={presetName} onInput={(e) => setPresetName(e.detail.value)} />
              <View className="btn-secondary" style={{ margin: 0, padding: "10px 16px", fontSize: "24px" }} onClick={() => {
                setPresets(savePreset(platformStorage, presetName || "我的起点", { ...config, customLocation: useCustomLoc ? config.customLocation : undefined }));
                setPresetName("");
              }}>保存</View>
            </View>
            {presets.map((p) => (
              <View key={p.id} className="paper-card">
                <View className="small-title">{p.name}</View>
                <View style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <Text className="tag-pill tag-pill-red" onClick={() => {
                    setConfig(structuredClone(p.config as CustomStartConfig));
                    setUseCustomLoc(Boolean((p.config as CustomStartConfig).customLocation));
                    setPresetOpen(false);
                  }}>读取</Text>
                  <Text className="tag-pill" onClick={() => {
                    const name = typeof prompt === "function" ? prompt("重命名预设", p.name) : `${p.name}（新名）`;
                    if (name) setPresets(renamePreset(platformStorage, p.id, name));
                  }}>重命名</Text>
                  <Text className="tag-pill" onClick={() => setPresets(copyPreset(platformStorage, p.id))}>复制</Text>
                  <Text className="tag-pill" onClick={() => setPresets(deletePreset(platformStorage, p.id))}>删除</Text>
                </View>
              </View>
            ))}
            <View className="btn-primary" onClick={() => setPresetOpen(false)}>关闭</View>
          </View>
        </View>
      )}
    </View>
  );
}
