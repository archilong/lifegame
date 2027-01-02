import type {
  ContentBundle,
  CustomFamilyMember,
  CustomStartConfig,
  FamilyBackground,
  FamilyClass,
  LifeSession,
} from "@lifegame/schema";
import { ATTR_KEYS } from "@lifegame/schema";
import { createLife, syncWorldAndLocation } from "./engine.js";
import { clampAttr } from "./effects.js";
import { bondScoreToTier } from "./people.js";
import { applyTagChanges } from "./tags.js";
import { fromMonthIndex } from "./time.js";

export interface CreateCustomOptions {
  lifeMode?: "custom" | "career";
  careerLevelId?: string;
  eraPackId?: string;
  featuredStartId?: string;
  trialId?: string;
}

function extractEraPackFromTags(tags: string[]): string | undefined {
  const found = tags.find((t) => t.startsWith("era:"));
  return found ? found.slice(4) : undefined;
}

const CUSTOM_SETTLEMENT_MODS = {
  city: { network: 2, knowledge: 2, wealth: -1 },
  county: { family: 2, wealth: 1 },
  village: { family: 3, network: -2, knowledge: -1, health: 1 },
} as const;

const CUSTOM_TAG_MODS: Record<string, Record<string, number>> = {
  沿海: { wealth: 2, network: 1 },
  内陆: { family: 1 },
  边疆: { health: -1, network: -1, family: 2 },
  工业: { network: 1, health: -1 },
  农业: { health: 1, family: 1 },
  商贸: { wealth: 2, network: 2 },
  交通: { network: 2 },
  教育强: { knowledge: 3 },
  生活成本高: { wealth: -2 },
  生活成本低: { wealth: 2 },
};

export function validateCustomConfig(
  config: CustomStartConfig,
  content: ContentBundle,
): string[] {
  const errors: string[] = [];
  const daysInMonth = new Date(Date.UTC(config.birthYear, config.birthMonth, 0)).getUTCDate();
  if (config.birthMonth < 1 || config.birthMonth > 12) errors.push("出生月份须在 1-12 月之间");
  if (config.birthDay < 1 || config.birthDay > daysInMonth)
    errors.push(`${config.birthYear} 年 ${config.birthMonth} 月最多只有 ${daysInMonth} 天`);
  if (config.startingAge < 0 || config.startingAge > 80) errors.push("起始年龄须在 0-80 岁");
  const effectiveLocId = config.customLocation?.baseLocationId ?? config.locationId;
  if (!content.locations.some((l) => l.id === effectiveLocId))
    errors.push(`基准地点不存在: ${effectiveLocId}`);
  if (config.customLocation && !config.customLocation.displayName.trim())
    errors.push("自定义地点名称不能为空");
  if (config.attrs) {
    for (const k of ATTR_KEYS) {
      const v = config.attrs[k];
      if (!Number.isFinite(v) || v < 0 || v > 100) errors.push(`${k} 须在 0-100 之间`);
    }
  }
  if (config.seed < -2147483648 || config.seed > 2147483647) errors.push("种子超出 32 位整数范围");
  return errors;
}

export function deriveFamilyFromMembers(config: CustomStartConfig): FamilyBackground {
  const members = config.members;
  const cls: FamilyClass = config.familyClass;
  const fathers = members.filter((m) => /父/.test(m.relation));
  const mothers = members.filter((m) => /母/.test(m.relation));
  const siblings = members.filter((m) => /兄|姐|弟|妹/.test(m.relation));
  const elders = members.filter((m) => /祖辈|爷爷|奶奶|外公|外婆/.test(m.relation));
  const living = members.filter((m) => m.alive && m.livingTogether);
  const avgSupport =
    members.length > 0
      ? members.reduce((s, m) => s + (m.alive ? m.support : 0), 0) / members.length
      : 45;
  const avgCloseness =
    members.length > 0
      ? members.reduce((s, m) => s + (m.alive ? m.closeness : 0), 0) / members.length
      : 50;
  const careBurdenScore =
    members.reduce(
      (s, m) =>
        s + (!m.alive ? 0 : m.careBurden === "long_care" ? 28 : m.careBurden === "care" ? 14 : 0),
      0,
    ) + siblings.length * 4;
  const aliveParents = fathers.filter((m) => m.alive).length + mothers.filter((m) => m.alive).length;
  const hasSingleParentFlag =
    members.some((m) => /单亲/.test(m.relation)) || (aliveParents === 1 && members.length >= 1);
  const parentEduText = members.map((m) => m.education).join(" ");
  const parentEducation =
    /大学|本科|硕士|博士|研究生/.test(parentEduText)
      ? "high"
      : /高中|中专|技校|初中/.test(parentEduText)
        ? "medium"
        : "low";
  const locLabel = config.customLocation?.displayName
    ? config.customLocation.displayName
    : config.locationId;
  const tierLabel =
    config.customLocation?.settlement === "village"
      ? "村落人家"
      : config.customLocation?.settlement === "county"
        ? "县城街巷"
        : "城市街区";
  return {
    class: cls,
    hukou: config.customLocation?.settlement === "village" ? "rural" : "urban",
    structure: hasSingleParentFlag ? "single_parent" : elders.length > 0 ? "extended" : "core",
    fatherJob: fathers[0]?.job || fathers[0]?.relation || "在外谋生",
    motherJob: mothers[0]?.job || mothers[0]?.relation || "持家",
    parentEducation,
    siblings: Math.min(12, siblings.length),
    economicBuffer: { poor: 18, modest: 38, middle: 62, well_off: 84 }[cls],
    careBurden: Math.min(100, careBurdenScore),
    relationship: clampAttr(
      avgCloseness * 0.5 + avgSupport * 0.5 + (living.length > 0 ? 8 : -12),
    ),
    residenceName: `${locLabel}·${tierLabel}`,
  };
}

export function createCustomLife(
  content: ContentBundle,
  rawConfig: CustomStartConfig,
  opts: CreateCustomOptions = {},
): LifeSession {
  const config = structuredClone(rawConfig);
  const baseLocationId = config.customLocation?.baseLocationId ?? config.locationId;
  const resolvedEraPackId = opts.eraPackId ?? extractEraPackFromTags(config.tags);
  const session = createLife(
    content,
    {
      gender: config.gender,
      birthYear: config.birthYear,
      birthMonth: config.birthMonth,
      birthDay: config.birthDay,
      locationId: baseLocationId,
      eraPackId: resolvedEraPackId,
      featuredStartId: opts.featuredStartId,
    },
    config.seed,
  );
  session.lifeMode = opts.lifeMode ?? "custom";
  session.careerLevelId = opts.careerLevelId;
  session.customConfig = config;
  if (opts.trialId) session.state.trialId = opts.trialId;

  const st = session.state;
  st.baseLocationId = baseLocationId;
  const displayName = config.customLocation?.displayName;
  if (displayName) st.displayLocationName = displayName;

  const historyOff =
    config.worldRules.historyMode === "off" || config.birthYear < 1900 || config.birthYear > 2100;
  st.historyModeOff = historyOff;
  st.projectionsEnabled = config.worldRules.projectionsEnabled;
  st.eventDensity = config.worldRules.eventDensity;
  st.luckBias = config.worldRules.luckBias;
  st.worldRules = { ...config.worldRules, historyMode: historyOff ? "off" : "on" };
  session.history = session.history.filter((h) => h.kind !== "world");
  session.seenWorldEventIds = [];

  const family = deriveFamilyFromMembers(config);
  st.family = family;

  // Phase 3：将玩家自定义的家庭成员真正同步到关键人物（KeyPerson）系统，驱动舞台立牌、手账与故事弧
  if (st.people && st.people.length > 0 && config.members.length > 0) {
    const customFather = config.members.find((m) => /父/.test(m.relation));
    const customMother = config.members.find((m) => /母/.test(m.relation));
    for (const person of st.people) {
      const matched = person.id === "father" ? customFather : person.id === "mother" ? customMother : undefined;
      if (!matched) continue;
      person.alive = matched.alive;
      person.statusTag = matched.alive ? matched.job || person.statusTag : "已故";
      const bondScore = Math.max(
        -60,
        Math.min(90, Math.round((matched.closeness - 45) * 1.15 + 32)),
      );
      person.bondScore = bondScore;
      person.bond = bondScoreToTier(bondScore);
      person.note = matched.alive
        ? `${matched.job || matched.relation}（${matched.education || "普通学历"}），对你的前程${
            matched.educationAttitude === "support"
              ? "寄予厚望"
              : matched.educationAttitude === "oppose"
                ? "更看重早日谋生"
                : "顺其自然"
          }。`
        : "早年离世，只留下旧物件与长久思念。";
    }
  }

  const customMods: Record<string, number> = {};
  if (config.customLocation) {
    const sm = CUSTOM_SETTLEMENT_MODS[config.customLocation.settlement];
    for (const [k, v] of Object.entries(sm)) customMods[k] = (customMods[k] ?? 0) + v;
    for (const tag of config.customLocation.tags) {
      const m = CUSTOM_TAG_MODS[tag];
      if (m) {
        for (const [k, v] of Object.entries(m)) customMods[k] = (customMods[k] ?? 0) + v;
      }
    }
  }
  st.customRegionMods = customMods;

  const defaultAttrs = {
    health: clampAttr(58 + (family.class === "well_off" ? 8 : family.class === "poor" ? -6 : 0)),
    knowledge: clampAttr(
      10 + (family.parentEducation === "high" ? 8 : family.parentEducation === "medium" ? 3 : 0),
    ),
    network: clampAttr(Math.round(12 + family.economicBuffer * 0.14)),
    spirit: clampAttr(Math.round(44 + (family.relationship - 50) * 0.35)),
    wealth: clampAttr(Math.round(family.economicBuffer * 0.85)),
    family: clampAttr(Math.round(family.relationship * 0.88)),
  };
  st.attrs = config.attrs
    ? { ...config.attrs }
    : { ...defaultAttrs, ...applyMemberDerivedBonus(config.members) };

  const tags = applyTagChanges(["mar:single", "loc:local"], config.tags, []).tags;
  if (config.tags.includes("job:teacher") && !tags.includes("career:teacher"))
    tags.push("career:teacher");
  st.tags = Array.from(new Set(tags)).sort();
  const flagSet = new Set<string>(config.flags);
  for (const m of config.members) {
    if (m.alive && m.careBurden !== "none") flagSet.add("care_burden_family");
    if (/教师|老师|教员/.test(m.job)) flagSet.add("family_has_teacher");
    if (m.educationAttitude === "support") flagSet.add("family_supports_study");
    if (m.migrationAttitude === "support") flagSet.add("family_supports_migrate");
    if (!m.alive) flagSet.add("family_member_lost");
  }
  if (config.personality.includes("恋家")) flagSet.add("personality_homeloving");
  st.flags = Array.from(flagSet).sort();

  if (config.startingAge > 0) {
    const offsetMonths = config.startingAge * 12;
    st.currentMonthIndex = st.birthMonthIndex + offsetMonths;
    st.currentMonth = fromMonthIndex(st.currentMonthIndex).str;
    st.age = config.startingAge;
    st.lastChoiceMonthIndex = st.currentMonthIndex - 32;
    st.nextChoiceAfterMonthIndex = st.currentMonthIndex;
    st.fateCardCount = st.fateTargetCount;
    st.nextFateMonthOffset = 9999;
    const priorSummary = `出生后在${displayName ?? baseLocationId}的家中长大，在时代与家庭的共同浸润下度过了此前 ${config.startingAge} 年，带着既有的人生底色站到了新的路口。`;
    session.history.push({
      monthIndex: st.birthMonthIndex + 36,
      month: fromMonthIndex(st.birthMonthIndex + 36).str,
      age: 3,
      kind: "fate",
      title: "此前人生摘要",
      text: priorSummary,
      score: 10,
      delta: {},
    });
  }
  syncWorldAndLocation(session, content);
  return session;
}

function applyMemberDerivedBonus(members: CustomFamilyMember[]) {
  if (members.length === 0) return {};
  const avgSupport = members.reduce((s, m) => s + (m.alive ? m.support : 0), 0) / members.length;
  const eduSupport = members.some((m) => m.educationAttitude === "support") ? 4 : 0;
  return {
    family: clampAttr(45 + (avgSupport - 50) * 0.5),
    knowledge: clampAttr(10 + eduSupport),
  };
}

export interface CompatibilityEstimate {
  score: number;
  notes: string[];
}

export function estimateCustomCompatibility(
  config: CustomStartConfig,
  content: ContentBundle,
): CompatibilityEstimate {
  const notes: string[] = [];
  let score = 100;
  const errs = validateCustomConfig(config, content);
  if (errs.length > 0) return { score: 0, notes: errs };
  const attrs = config.attrs;
  if (attrs) {
    if (attrs.health < 25) {
      score -= 18;
      notes.push("初始健康偏低，早年需格外注意休养与就医");
    }
    if (attrs.wealth < 15) {
      score -= 10;
      notes.push("初始家底较薄，高成本选择会更早受限");
    }
    if (attrs.family < 25) notes.push("亲情起点较低，家庭支持类处境可能更难达成");
  }
  if (config.worldRules.historyMode === "off") {
    score -= 4;
    notes.push("历史模式关闭：不触发时代简报，但通用人生处境正常推进");
  }
  if (config.birthYear < 1900 || config.birthYear > 2100) {
    notes.push("出生年份超出 1900-2100 时间线范围，自动按架空世界运行");
  }
  if (notes.length === 0) notes.push("起点结构稳定，适合顺畅体验完整人生");
  return { score: Math.max(10, Math.min(100, score)), notes };
}

export function encodeShareCode(config: CustomStartConfig): string {
  const clean = { ...config, note: "" };
  const json = JSON.stringify({ v: 1, config: clean });
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  let hash = 0;
  for (const ch of b64) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `LS2.${hash.toString(36)}.${b64}`;
}

export function decodeShareCode(code: string): CustomStartConfig | null {
  try {
    const [prefix, check, b64raw] = code.trim().split(".");
    if (prefix !== "LS2" || !check || !b64raw) return null;
    let hash = 0;
    for (const ch of b64raw) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    if (hash.toString(36) !== check) return null;
    const b64 = b64raw.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as {
      v: number;
      config: CustomStartConfig;
    };
    return parsed.v === 1 ? parsed.config : null;
  } catch {
    return null;
  }
}

export interface DecodedFateCode {
  kind: "standard" | "custom";
  birthYear: number;
  locationId: string;
  gender: "male" | "female";
  seed: number;
  eraPackId?: string;
  featuredStartId?: string;
  customConfig?: CustomStartConfig;
}

/** 统一命运代码编码：自定义局使用 LS2 完整基因码，标准时代对照局使用轻量 LG3 命运码 */
export function encodeFateCode(source: {
  initialInput: {
    birthYear: number;
    locationId: string;
    gender: "male" | "female";
    eraPackId?: string;
    featuredStartId?: string;
  };
  seed: number;
  customConfig?: CustomStartConfig;
}): string {
  if (source.customConfig) {
    return encodeShareCode(source.customConfig);
  }
  const g = source.initialInput.gender === "female" ? "F" : "M";
  const ep = source.initialInput.eraPackId ?? "era-1978-2026";
  const fs = source.initialInput.featuredStartId ?? "";
  return `LG3.${source.initialInput.birthYear}.${source.initialInput.locationId}.${g}.${source.seed}.${ep}${fs ? `.${fs}` : ""}`;
}

export function decodeFateCode(raw: string): DecodedFateCode | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("LS2.")) {
    const cfg = decodeShareCode(trimmed);
    if (!cfg) return null;
    return {
      kind: "custom",
      birthYear: cfg.birthYear,
      locationId: cfg.customLocation?.baseLocationId ?? cfg.locationId,
      gender: cfg.gender,
      seed: cfg.seed,
      eraPackId: extractEraPackFromTags(cfg.tags),
      customConfig: cfg,
    };
  }
  if (trimmed.startsWith("LG3.")) {
    const parts = trimmed.split(".");
    const birthYear = Number(parts[1]);
    const locationId = parts[2];
    const g = parts[3];
    const seed = Number(parts[4]);
    const eraPackId = parts[5] || "era-1978-2026";
    const featuredStartId = parts[6] || undefined;
    if (
      !Number.isInteger(birthYear) ||
      birthYear < 1900 ||
      birthYear > 2100 ||
      !locationId ||
      (g !== "M" && g !== "F") ||
      !Number.isFinite(seed)
    ) {
      return null;
    }
    return {
      kind: "standard",
      birthYear,
      locationId,
      gender: g === "F" ? "female" : "male",
      seed: Math.trunc(seed),
      eraPackId,
      featuredStartId,
    };
  }
  return null;
}
