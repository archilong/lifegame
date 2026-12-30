import type { CustomStartConfig, CustomFamilyMember } from "@lifegame/schema";
import type { StorageAdapter } from "./storage";

function member(partial: Partial<CustomFamilyMember> & { relation: string }): CustomFamilyMember {
  return {
    job: "",
    education: "",
    health: 65,
    alive: true,
    livingTogether: true,
    closeness: 65,
    support: 65,
    careBurden: "none",
    familyClass: "modest",
    educationAttitude: "neutral",
    migrationAttitude: "neutral",
    ...partial,
  };
}

export function createDefaultCustomConfig(seed = 20260101): CustomStartConfig {
  return {
    birthYear: 1985,
    birthMonth: 6,
    birthDay: 15,
    gender: "female",
    locationId: "suzhou",
    startingAge: 0,
    familyClass: "modest",
    tags: [],
    flags: [],
    members: [
      member({
        relation: "父亲",
        job: "国营厂技术员",
        education: "高中",
        educationAttitude: "support",
      }),
      member({
        relation: "母亲",
        job: "小学教师",
        education: "中专",
        closeness: 75,
        support: 75,
        educationAttitude: "support",
      }),
    ],
    personality: ["踏实"],
    note: "",
    seed,
    worldRules: {
      historyMode: "on",
      projectionsEnabled: true,
      eventDensity: "standard",
      luckBias: "standard",
      resultTransparency: "qualitative",
      videoQuality: "standard",
      audio: "on",
    },
  };
}

export const RECOMMENDED_CUSTOM_PRESETS: { name: string; description: string; config: CustomStartConfig }[] = [
  {
    name: "县城双职工",
    description: "1990 年苏州县城，父母都在单位上班，重视教育",
    config: createDefaultCustomConfig(19900615),
  },
  {
    name: "沿海个体户",
    description: "1985 年上海，家里做点小买卖，敢闯敢试",
    config: {
      ...createDefaultCustomConfig(19850909),
      birthYear: 1985,
      birthMonth: 9,
      birthDay: 9,
      locationId: "shanghai",
      familyClass: "middle",
      attrs: { health: 62, knowledge: 20, network: 32, spirit: 62, wealth: 52, family: 58 },
      personality: ["冒险", "外向"],
      customLocation: {
        displayName: "浦东老街商埠",
        baseLocationId: "shanghai",
        settlement: "city",
        tags: ["沿海", "商贸", "生活成本高"],
        narrativeNote: "临街小铺，南来北往的生意人络绎不绝",
      },
      members: [
        member({ relation: "父亲", job: "个体商户", education: "初中", familyClass: "middle", migrationAttitude: "support" }),
        member({ relation: "母亲", job: "服装店帮工", education: "初中", familyClass: "middle", educationAttitude: "support" }),
      ],
    },
  },
  {
    name: "单亲家庭",
    description: "1998 年武汉，由母亲独自拉扯长大，感情深但负担不轻",
    config: {
      ...createDefaultCustomConfig(19981103),
      birthYear: 1998,
      birthMonth: 11,
      birthDay: 3,
      locationId: "wuhan",
      familyClass: "poor",
      attrs: { health: 64, knowledge: 18, network: 18, spirit: 60, wealth: 24, family: 72 },
      flags: ["care_burden_family"],
      members: [
        member({ relation: "母亲", job: "商场售货员", education: "高中", support: 88, closeness: 88, careBurden: "care", educationAttitude: "support" }),
      ],
    },
  },
  {
    name: "乡村多子女",
    description: "1965 年兰州郊外乡村，兄弟姐妹四人，早慧也早操心",
    config: {
      ...createDefaultCustomConfig(19650412),
      birthYear: 1965,
      birthMonth: 4,
      birthDay: 12,
      locationId: "lanzhou",
      familyClass: "poor",
      customLocation: {
        displayName: "陇西河畔村",
        baseLocationId: "lanzhou",
        settlement: "village",
        tags: ["内陆", "农业", "生活成本低"],
        narrativeNote: "土墙院落，几亩薄田",
      },
      members: [
        member({ relation: "父亲", job: "务农", education: "不识字", careBurden: "care" }),
        member({ relation: "母亲", job: "务农持家", education: "不识字" }),
        member({ relation: "哥哥", job: "少年务农", education: "小学" }),
        member({ relation: "妹妹", job: "在家帮忙", education: "小学" }),
        member({ relation: "弟弟", job: "学龄前", education: "未入学" }),
      ],
    },
  },
  {
    name: "侨眷家庭",
    description: "1978 年广州，海外有亲友通信汇款，眼界较开阔",
    config: {
      ...createDefaultCustomConfig(19780721),
      birthYear: 1978,
      birthMonth: 7,
      birthDay: 21,
      locationId: "shanghai",
      familyClass: "middle",
      tags: ["侨眷"],
      attrs: { health: 66, knowledge: 26, network: 30, spirit: 62, wealth: 46, family: 64 },
      customLocation: {
        displayName: "岭南侨乡街区",
        baseLocationId: "shanghai",
        settlement: "city",
        tags: ["沿海", "商贸"],
        narrativeNote: "骑楼底下常能收到海外来信",
      },
    },
  },
];

export function randomCustomConfig(base: CustomStartConfig, storage?: StorageAdapter): CustomStartConfig {
  void storage;
  const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
  const next: CustomStartConfig = structuredClone(base);
  next.birthYear = rand(1910, 2008);
  next.birthMonth = rand(1, 12);
  next.birthDay = rand(1, 28);
  next.locationId = "suzhou";
  next.seed = rand(1, 2147483646);
  return next;
}
