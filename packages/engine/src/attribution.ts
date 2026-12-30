import type { Action, AttrKey, FiveAttribution, LifeState, Outcome } from "@lifegame/schema";
import { ATTR_LABELS } from "@lifegame/schema";

export interface ModifierResult {
  era: Record<AttrKey, number>;
  region: Record<AttrKey, number>;
  family: Record<AttrKey, number>;
  accumulation: Record<AttrKey, number>;
  eraNotes: Record<AttrKey, string[]>;
  regionNotes: Record<AttrKey, string[]>;
  familyNotes: Record<AttrKey, string[]>;
  accumulationNotes: Record<AttrKey, string[]>;
}

function emptyMap(): Record<AttrKey, number> {
  return { health: 0, knowledge: 0, network: 0, spirit: 0, wealth: 0, family: 0 };
}
function emptyNotes(): Record<AttrKey, string[]> {
  return { health: [], knowledge: [], network: [], spirit: [], wealth: [], family: [] };
}

export function computeModifiers(
  state: LifeState,
  activeEvents: { name: string; environment: { mods: Partial<Record<AttrKey, number>> } }[],
  attrsToMod: AttrKey[],
): ModifierResult {
  const result: ModifierResult = {
    era: emptyMap(),
    region: emptyMap(),
    family: emptyMap(),
    accumulation: emptyMap(),
    eraNotes: emptyNotes(),
    regionNotes: emptyNotes(),
    familyNotes: emptyNotes(),
    accumulationNotes: emptyNotes(),
  };
  for (const key of attrsToMod) {
    let eraSum = 0;
    const sources: string[] = [];
    for (const ev of activeEvents) {
      const m = ev.environment.mods[key] ?? 0;
      if (m !== 0) {
        eraSum += m;
        sources.push(ev.name);
      }
    }
    result.era[key] = eraSum;
    if (sources.length > 0) result.eraNotes[key]!.push(sources.slice(0, 2).join("、"));
    const regionRaw = state.regionMods[key] ?? 0;
    result.region[key] = Math.round(regionRaw);
    if (result.region[key] !== 0) result.regionNotes[key]!.push(state.archiveName);
    result.family[key] = familyMod(state, key);
    if (result.family[key] !== 0) result.familyNotes[key]!.push(familyReason(state, key));
    const acc = accumulationMod(state, key);
    result.accumulation[key] = acc.value;
    if (acc.reason) result.accumulationNotes[key]!.push(acc.reason);
  }
  return result;
}

export function familyMod(state: LifeState, attr: AttrKey): number {
  const cls = state.family.class;
  const table: Record<string, Partial<Record<AttrKey, number>>> = {
    poor: { wealth: -2, knowledge: -1 },
    modest: { wealth: -1, family: 1 },
    middle: { wealth: 1, family: 1 },
    well_off: { wealth: 2, network: 1 },
  };
  let val = table[cls]?.[attr] ?? 0;
  if (attr === "knowledge" && state.family.parentEducation === "high") val += 1;
  if (attr === "knowledge" && state.family.parentEducation === "low") val -= 1;
  return val;
}

function familyReason(state: LifeState, attr: AttrKey): string {
  const map: Record<string, string> = {
    poor: "贫寒之家",
    modest: "温饱之家",
    middle: "小康之家",
    well_off: "优渥之家",
  };
  if (attr === "knowledge" && state.family.parentEducation === "high") return "父母受教育程度较高";
  if (attr === "knowledge" && state.family.parentEducation === "low") return "父母受教育程度有限";
  return `出身${map[state.family.class]}`;
}

function accumulationMod(state: LifeState, attr: AttrKey): { value: number; reason: string } {
  const current = state.attrs[attr] ?? 50;
  if (attr === "knowledge") {
    if (current < 25) return { value: -1, reason: "学识底子尚薄" };
    if (current >= 75) return { value: 1, reason: "深厚学识产生复利" };
  }
  if (attr === "network" && state.tags.includes("job:tech")) {
    return { value: 1, reason: "专业岗位积累人脉" };
  }
  if (state.flags.includes("hardship_burden") && attr === "spirit") {
    return { value: -1, reason: "早年重担磨耗心气" };
  }
  if (state.flags.includes("self_taught") && attr === "knowledge") {
    return { value: 1, reason: "早年自学底子受益" };
  }
  if (state.tags.includes("care:both") && attr === "spirit") {
    return { value: -1, reason: "上有老下有小牵扯精力" };
  }
  if (attr === "health" && current >= 75) {
    return { value: 1, reason: "长期良好体魄底子" };
  }
  if (attr === "health" && current <= 25) {
    return { value: -1, reason: "体弱状态拖累恢复" };
  }
  return { value: 0, reason: "" };
}

export function buildFiveAttribution(
  attrsToMod: AttrKey[],
  computed: ModifierResult,
  luckByAttr: Record<string, number>,
  archiveName: string,
): FiveAttribution {
  const sum = (rec: Record<string, number>) => attrsToMod.reduce((s, a) => s + (rec[a] ?? 0), 0);
  const firstNote = (map: Record<string, string[]>, fallback: string) => {
    for (const a of attrsToMod) {
      if ((map[a] ?? []).length > 0) return map[a]!.join("、");
    }
    return fallback;
  };
  const eraSum = sum(computed.era);
  const regionSum = sum(computed.region);
  const familySum = sum(computed.family);
  const accSum = sum(computed.accumulation);
  const luckSum = Object.values(luckByAttr).reduce((s, n) => s + n, 0);
  return {
    era: {
      value: eraSum,
      note:
        eraSum !== 0
          ? `${firstNote(computed.eraNotes, "时代大势")}带来时代修正 ${fmt(eraSum)}`
          : "当前时代大势对此选择影响中性",
    },
    region: {
      value: regionSum,
      note:
        regionSum !== 0
          ? `${archiveName}的地域条件带来地方修正 ${fmt(regionSum)}`
          : `${archiveName}对此结果地域影响中性`,
    },
    family: {
      value: familySum,
      note:
        familySum !== 0
          ? `${firstNote(computed.familyNotes, "家庭背景")}带来家庭修正 ${fmt(familySum)}`
          : "家庭出身对此结果影响中性",
    },
    accumulation: {
      value: accSum,
      note:
        accSum !== 0
          ? `${firstNote(computed.accumulationNotes, "个人积累")}带来积累修正 ${fmt(accSum)}`
          : `凭借既有积累与${ATTR_LABELS[attrsToMod[0] ?? "spirit"]}底子稳定发挥`,
    },
    luck: {
      value: luckSum,
      note:
        luckSum === 0
          ? "时运平稳，没有额外运气起伏"
          : luckSum > 0
            ? `时运相助，额外添了 +${luckSum} 分转机`
            : `运气欠佳，多了 ${luckSum} 分波折`,
    },
  };
}

function fmt(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}
