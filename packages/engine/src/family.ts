import type {
  FamilyBackground,
  FamilyClass,
  LocationCard,
  LocationEraProfile,
} from "@lifegame/schema";
import { pickWeighted, nextInt } from "./rng.js";
import { nextFloat } from "./rng.js";

export function getProfileForYear(location: LocationCard, year: number): LocationEraProfile {
  const found = location.profiles.find((p) => year >= p.eraStart && year <= p.eraEnd);
  if (found) return found;
  const sorted = [...location.profiles].sort((a, b) => a.eraStart - b.eraStart);
  if (year < sorted[0]!.eraStart) return sorted[0]!;
  return sorted[sorted.length - 1]!;
}

const FATHER_JOBS_URBAN = [
  "国营厂技工",
  "小学教员",
  "机关科员",
  "商店售货员",
  "铁路职工",
  "泥瓦工匠",
  "中学教师",
  "邮局职员",
  "医生",
  "个体小商贩",
];
const FATHER_JOBS_RURAL = [
  "种地农民",
  "生产队社员",
  "村里木匠",
  "民办教师",
  "公社农技员",
  "外出务工泥瓦工",
  "乡村赤脚医生",
];
const MOTHER_JOBS_URBAN = [
  "纺织女工",
  "街道工厂工人",
  "小学教师",
  "百货店员",
  "家庭主妇",
  "护士",
  "食堂职工",
  "缝纫工",
  "会计",
];
const MOTHER_JOBS_RURAL = [
  "务农持家",
  "家庭纺织",
  "生产队社员",
  "乡村妇女干部",
  "村口小卖部帮工",
  "饲养家禽副业",
];

export function generateFamilyBackground(
  rng: { rngState: number },
  profile: LocationEraProfile,
  year: number,
  gender: "male" | "female" = "male",
): FamilyBackground {
  const weights = profile.familyWeights;
  const cls = pickWeighted(
    rng,
    ["poor", "modest", "middle", "well_off"] as const,
    (k) => weights[k] * (gender === "female" && k === "modest" ? 1.05 : 1),
  ) as FamilyClass;
  const ruralProb = profile.tier === "rural" ? 0.88 : profile.tier === "county" ? 0.45 : 0.16;
  const hukou: "urban" | "rural" = nextFloat(rng) < ruralProb ? "rural" : "urban";
  const fatherPool = hukou === "rural" ? FATHER_JOBS_RURAL : FATHER_JOBS_URBAN;
  const motherPool = hukou === "rural" ? MOTHER_JOBS_RURAL : MOTHER_JOBS_URBAN;
  const fatherJob = pick(rng, fatherPool);
  const motherJob = pick(rng, motherPool);
  const structureRoll = nextFloat(rng);
  const structure =
    structureRoll < (year < 1980 ? 0.32 : 0.08)
      ? "extended"
      : structureRoll < (year < 1980 ? 0.34 : 0.2)
        ? "single_parent"
        : "core";
  const parentEducation =
    cls === "well_off"
      ? nextFloat(rng) < 0.6
        ? "high"
        : "medium"
      : cls === "middle"
        ? nextFloat(rng) < 0.45
          ? "medium"
          : "low"
        : nextFloat(rng) < 0.12
          ? "medium"
          : "low";
  const maxSiblings = year < 1975 ? 6 : year < 1990 ? 3 : 2;
  const siblings = nextInt(rng, 0, maxSiblings);
  const classBuffer = { poor: 18, modest: 38, middle: 62, well_off: 84 }[cls];
  const economicBuffer = Math.max(5, Math.min(100, classBuffer + nextInt(rng, -10, 10)));
  const careBurden = Math.min(
    100,
    siblings * 7 + (structure === "extended" ? 18 : 5) + nextInt(rng, -5, 10),
  );
  const relationship = Math.max(
    15,
    Math.min(98, (cls === "well_off" ? 68 : cls === "middle" ? 65 : 58) + nextInt(rng, -20, 25)),
  );
  return {
    class: cls,
    hukou,
    structure,
    fatherJob,
    motherJob,
    parentEducation,
    siblings,
    economicBuffer,
    careBurden,
    relationship,
    residenceName: `${profile.archiveName}·${hukou === "urban" ? "城区街巷" : "郊乡人家"}`,
  };
}

function pick<T>(r: { rngState: number }, arr: T[]): T {
  return arr[nextInt(r, 0, arr.length - 1)]!;
}

export function familyInitialAttrs(family: FamilyBackground, seedRng: { rngState: number }) {
  const healthBase =
    family.class === "poor"
      ? 55
      : family.class === "modest"
        ? 61
        : family.class === "middle"
          ? 66
          : 72;
  return {
    health: clamp100(healthBase + nextInt(seedRng, -4, 4)),
    knowledge: nextInt(seedRng, 6, 12),
    network: Math.round(8 + family.economicBuffer * 0.15 + nextInt(seedRng, -3, 3)),
    spirit: Math.round(45 + (family.relationship - 50) * 0.35 + nextInt(seedRng, -5, 5)),
    wealth: Math.round(family.economicBuffer * 0.85 + nextInt(seedRng, -4, 4)),
    family: Math.round(family.relationship * 0.9 + nextInt(seedRng, -4, 4)),
  };
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}
