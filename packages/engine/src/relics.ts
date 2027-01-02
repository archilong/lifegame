import type { AttrKey, LifeState, OutcomeTier, ResolveStance } from "@lifegame/schema";
import { clampAttr } from "./effects.js";

export interface RelicUnlockContext {
  stance?: ResolveStance;
  outcomeTier?: OutcomeTier;
  focusCount?: number;
}

export interface RelicDef {
  id: string;
  name: string;
  seal: string;
  eraScope: "all" | "era-1900-1948" | "era-1978-2026" | "era-2027-2060";
  rarity: "common" | "rare" | "legend";
  flavor: string;
  effectSummary: string;
  unlockHint: string;
  relatedAttrs: AttrKey[];
  checkUnlock: (state: LifeState, ctx: RelicUnlockContext) => boolean;
}

export interface TriggeredRelicNote {
  id: string;
  name: string;
  seal: string;
  effectNote: string;
}

export const RELIC_CATALOG: readonly RelicDef[] = [
  {
    id: "relic_library_card",
    name: "泛黄借书证",
    seal: "书",
    eraScope: "all",
    rarity: "common",
    flavor: "边角起毛的借阅卡，记录着无数个在台灯下咬牙翻页的深夜。",
    effectSummary: "学识抉择势能 +1.4；每次获得学识额外 +2",
    unlockHint: "十岁后走上求学/新学之路或学识达到 55",
    relatedAttrs: ["knowledge"],
    checkUnlock: (s) =>
      s.attrs.knowledge >= 55 ||
      (s.age >= 10 &&
        (s.flags.includes("academic_path") ||
          s.flags.includes("rep_new_school") ||
          s.flags.includes("early_reader"))),
  },
  {
    id: "relic_abacus",
    name: "红木旧算盘",
    seal: "算",
    eraScope: "all",
    rarity: "common",
    flavor: "油亮的算珠拨过几十年柴米与账本，教会你算清每一次取舍的价码。",
    effectSummary: "家底抉择势能 +1.4；家底增长 +2，损失减免 25%",
    unlockHint: "家底达到 52 或开启珠算/商贸/创业路线",
    relatedAttrs: ["wealth"],
    checkUnlock: (s) =>
      s.attrs.wealth >= 52 ||
      s.flags.includes("rep_abacus_skill") ||
      s.flags.includes("rep_trade_route") ||
      s.flags.includes("era_started_business") ||
      s.flags.includes("cd_business_sense"),
  },
  {
    id: "relic_mother_coat",
    name: "母亲的旧棉袄",
    seal: "袄",
    eraScope: "all",
    rarity: "rare",
    flavor: "细密针脚缝着家里最朴素的牵挂，风再紧，心里总留着一处热乎。",
    effectSummary: "单局一次：遭遇「代价沉重」时自动护住心气并恢复 +6 心气",
    unlockHint: "年满 14 岁且母亲羁绊达到 72 或亲情达到 70",
    relatedAttrs: ["family", "spirit"],
    checkUnlock: (s) =>
      s.age >= 14 &&
      (s.attrs.family >= 70 ||
        (s.people ?? []).some((p) => p.id === "mother" && p.bondScore >= 72)),
  },
  {
    id: "relic_friend_card",
    name: "江湖人情帖",
    seal: "帖",
    eraScope: "all",
    rarity: "common",
    flavor: "写满电话号码与旧址的小本子，紧要关头总有人肯替你搭一把手。",
    effectSummary: "人脉抉择势能 +1.5；每次获得人脉额外 +2",
    unlockHint: "人脉达到 52 或与发小/师父羁绊深厚",
    relatedAttrs: ["network"],
    checkUnlock: (s) =>
      s.attrs.network >= 52 ||
      s.flags.includes("rep_grain_mercy") ||
      (s.people ?? []).some((p) => (p.id === "friend" || p.id === "mentor") && p.bondScore >= 52),
  },
  {
    id: "relic_thermos",
    name: "老式保温杯",
    seal: "养",
    eraScope: "all",
    rarity: "common",
    flavor: "吃过熬夜与透支的亏之后，你终于明白身子骨才是一切筹码的底盘。",
    effectSummary: "流年调养额外恢复 +3 健康；减缓晚年健康自然衰退",
    unlockHint: "健康曾跌破 46 或年过 36 且健康保持 62 以上",
    relatedAttrs: ["health"],
    checkUnlock: (s) =>
      (s.age >= 16 && s.attrs.health <= 46) || (s.age >= 36 && s.attrs.health >= 62),
  },
  {
    id: "relic_gambit_seal",
    name: "破局金印",
    seal: "破",
    eraScope: "all",
    rarity: "legend",
    flavor: "唯有在关键十字路口敢把筹码推上桌面并赢下一局的人，才配掌此印。",
    effectSummary: "破局筹码上限 +1 并立刻获赠 1 枚；后续「咬牙押注」势能额外 +1.2",
    unlockHint: "在「咬牙押注」姿态下取得一次「破局大成」",
    relatedAttrs: ["spirit", "wealth", "knowledge"],
    checkUnlock: (_s, ctx) => ctx.stance === "all_in" && ctx.outcomeTier === "triumph",
  },
  {
    id: "relic_family_photo",
    name: "泛黄全家福",
    seal: "家",
    eraScope: "all",
    rarity: "rare",
    flavor: "相纸微卷，却定格了一家人最齐整的笑脸；无论走多远都有归处。",
    effectSummary: "亲情抉择势能 +1.5；伴侣或亲情增长额外 +2",
    unlockHint: "与伴侣羁绊达到 58 或同时拥有亲情 ≥ 65 与心气 ≥ 62",
    relatedAttrs: ["family"],
    checkUnlock: (s) =>
      (s.people ?? []).some((p) => p.id === "partner" && p.bondScore >= 58) ||
      (s.attrs.family >= 65 && s.attrs.spirit >= 62),
  },
  {
    id: "relic_fountain_pen",
    name: "旧钢笔与日记本",
    seal: "志",
    eraScope: "all",
    rarity: "common",
    flavor: "墨水早已换过无数管，字里行间留住的是没有被世俗磨平的那口气。",
    effectSummary: "心气抉择势能 +1.5；心气增长 +2",
    unlockHint: "心气达到 64 或完成回忆录/手写长信",
    relatedAttrs: ["spirit"],
    checkUnlock: (s) =>
      s.attrs.spirit >= 64 ||
      s.flags.includes("rep_memoir_done") ||
      s.flags.includes("ft_handwritten_farewell"),
  },
  {
    id: "relic_workshop_badge",
    name: "车间油污工作证",
    seal: "工",
    eraScope: "era-1978-2026",
    rarity: "rare",
    flavor: "塑料封皮沾着机油与铁屑味，见证了一代产业工人最硬实的脊梁。",
    effectSummary: "面对时代与地域逆风时，家底与健康损失减免 30%",
    unlockHint: "在 1962–1998 岁月卷中掌握手艺、进厂或扛过转型",
    relatedAttrs: ["wealth", "health"],
    checkUnlock: (s) =>
      s.eraPackId === "era-1978-2026" &&
      (s.flags.includes("mastered_craft") ||
        s.flags.includes("sy_craft_seed") ||
        s.flags.includes("survived_layoff") ||
        s.flags.includes("entered_industrial_park")),
  },
  {
    id: "relic_south_ticket",
    name: "南下硬座车票",
    seal: "闯",
    eraScope: "era-1978-2026",
    rarity: "rare",
    flavor: "三十小时硬座磨出的不仅是腰酸，更是敢把青春押给远方的胆气。",
    effectSummary: "高风险高回报：大成时核心收益额外 +3，代价沉重时多耗 1 点心气",
    unlockHint: "在岁月卷中南下闯荡、迁往大城或自主创业",
    relatedAttrs: ["wealth", "network"],
    checkUnlock: (s) =>
      s.eraPackId === "era-1978-2026" &&
      (s.flags.includes("migrated_south") ||
        s.flags.includes("moved_to_metropolis") ||
        s.flags.includes("era_started_business") ||
        s.flags.includes("partner_business_success")),
  },
  {
    id: "relic_calloused_hands",
    name: "老茧与蓝图卷",
    seal: "匠",
    eraScope: "era-1978-2026",
    rarity: "rare",
    flavor: "一双既能拧紧螺丝、也能画清图纸的手，在任何风浪里都不至于失语。",
    effectSummary: "学识与家底同步受时代修正加持，大成权重提升",
    unlockHint: "岁月卷中同时具备学识 ≥ 58 与人脉 ≥ 48",
    relatedAttrs: ["knowledge", "wealth"],
    checkUnlock: (s) =>
      s.eraPackId === "era-1978-2026" && s.attrs.knowledge >= 58 && s.attrs.network >= 48,
  },
  {
    id: "relic_press_type",
    name: "铅字校对章",
    seal: "墨",
    eraScope: "era-1900-1948",
    rarity: "rare",
    flavor: "四马路报馆与南迁书桌留下的旧铜印，字小却重若千钧。",
    effectSummary: "民国卷学识与心气抉择势能 +1.8；学识收益 +2",
    unlockHint: "民国卷中走上报馆校对、西南南迁求学或守书铺之路",
    relatedAttrs: ["knowledge", "spirit"],
    checkUnlock: (s) =>
      s.eraPackId === "era-1900-1948" &&
      (s.flags.includes("rep_press_circle") ||
        s.flags.includes("rep_south_scholar") ||
        s.flags.includes("rep_hutong_keeper")),
  },
  {
    id: "relic_silver_dollar",
    name: "压箱银元",
    seal: "银",
    eraScope: "era-1900-1948",
    rarity: "rare",
    flavor: "布包最深处藏着的两块袁大头，乱世里既能救急救荒，也能保住体面。",
    effectSummary: "民国卷家底损失减免 30%；商贸抉择更易大成",
    unlockHint: "民国卷中历练洋行商道或守住老字号/进新厂",
    relatedAttrs: ["wealth"],
    checkUnlock: (s) =>
      s.eraPackId === "era-1900-1948" &&
      (s.flags.includes("rep_trade_route") ||
        s.flags.includes("rep_old_brand") ||
        s.flags.includes("rep_factory_master")),
  },
  {
    id: "relic_manuscript_box",
    name: "手稿樟木箱",
    seal: "箱",
    eraScope: "era-1900-1948",
    rarity: "legend",
    flavor: "阁楼暗格尘封十载的樟木箱，替一整代人守住了一段未被抹去的历史。",
    effectSummary: "全维度势能 +1.6；守信重诺的岁月回响让你晚年心气长青",
    unlockHint: "民国卷中替旧友藏箱守稿或乱世分米济邻",
    relatedAttrs: ["spirit", "network", "knowledge"],
    checkUnlock: (s) =>
      s.eraPackId === "era-1900-1948" &&
      (s.flags.includes("rep_manuscript_keeper") || s.flags.includes("rep_grain_mercy")),
  },
  {
    id: "relic_compute_key",
    name: "算力协作密钥",
    seal: "钥",
    eraScope: "era-2027-2060",
    rarity: "legend",
    flavor: "一枚刻着个人签名的离线硬件密钥，宣告你是算法的主人而非附庸。",
    effectSummary: "未来卷学识与家底势能 +1.8；每次学识/家底增长额外 +2",
    unlockHint: "2027 未来卷中驾驭智能助教、转型人机编排师或创办独立工作室",
    relatedAttrs: ["knowledge", "wealth"],
    checkUnlock: (s) =>
      s.eraPackId === "era-2027-2060" &&
      (s.flags.includes("ft_ai_orchestrator") ||
        s.flags.includes("ft_solo_studio") ||
        s.flags.includes("ft_builder_rep") ||
        s.flags.includes("ft_ai_native")),
  },
  {
    id: "relic_teacup_greenway",
    name: "绿道盖碗茶杯",
    seal: "茶",
    eraScope: "era-2027-2060",
    rarity: "rare",
    flavor: "在算力轰鸣的百岁时代里，端起这只素瓷盖碗，才重新触到活人的慢与暖。",
    effectSummary: "未来卷亲情与心气势能 +1.8；每次亲情/心气增长额外 +2",
    unlockHint: "2027 未来卷中选择线下手作、绿道社区主理人或中场重启",
    relatedAttrs: ["family", "spirit", "health"],
    checkUnlock: (s) =>
      s.eraPackId === "era-2027-2060" &&
      (s.flags.includes("ft_local_host") ||
        s.flags.includes("ft_human_touch") ||
        s.flags.includes("ft_second_curve")),
  },
];

const RELIC_MAP = new Map(RELIC_CATALOG.map((r) => [r.id, r]));

export function getAllRelics(): readonly RelicDef[] {
  return RELIC_CATALOG;
}

export function getRelicById(id: string): RelicDef | undefined {
  return RELIC_MAP.get(id);
}

/** 评估当前状态是否凝聚了新的人生信物（仅在 Era Pack 对局内生效，保证 v1 黄金快照 0 变动） */
export function evaluateNewRelics(state: LifeState, ctx: RelicUnlockContext = {}): string[] {
  if (!state.eraPackId) return [];
  state.relicIds = state.relicIds ?? [];
  const owned = new Set(state.relicIds);
  const newlyEarned: string[] = [];

  for (const relic of RELIC_CATALOG) {
    if (owned.has(relic.id)) continue;
    if (relic.eraScope !== "all" && relic.eraScope !== state.eraPackId) continue;
    if (relic.checkUnlock(state, ctx)) {
      owned.add(relic.id);
      state.relicIds.push(relic.id);
      newlyEarned.push(relic.id);
      if (relic.id === "relic_gambit_seal") {
        state.maxResolveChips = Math.min(4, (state.maxResolveChips ?? 3) + 1);
        state.resolveChips = Math.min(state.maxResolveChips, (state.resolveChips ?? 2) + 1);
      }
    }
  }
  return newlyEarned;
}

/** 计算当前持有的信物在本次抉择中贡献的天平势能 */
export function computeRelicMomentumBonus(
  state: LifeState,
  effectAttrs: AttrKey[],
  stance: ResolveStance,
): { momentumBonus: number; activeRelics: RelicDef[] } {
  if (!state.eraPackId || !state.relicIds || state.relicIds.length === 0) {
    return { momentumBonus: 0, activeRelics: [] };
  }
  let bonus = 0;
  const active: RelicDef[] = [];
  const attrSet = new Set(effectAttrs);

  for (const id of state.relicIds) {
    const relic = RELIC_MAP.get(id);
    if (!relic) continue;
    let delta = 0;
    if (id === "relic_library_card" && attrSet.has("knowledge")) delta = 1.4;
    else if (id === "relic_abacus" && attrSet.has("wealth")) delta = 1.4;
    else if (id === "relic_friend_card" && attrSet.has("network")) delta = 1.5;
    else if (id === "relic_family_photo" && attrSet.has("family")) delta = 1.5;
    else if (id === "relic_fountain_pen" && attrSet.has("spirit")) delta = 1.5;
    else if (id === "relic_gambit_seal" && stance === "all_in") delta = 1.2;
    else if (id === "relic_calloused_hands" && (attrSet.has("knowledge") || attrSet.has("wealth"))) {
      delta = 1.4;
    } else if (id === "relic_press_type" && (attrSet.has("knowledge") || attrSet.has("spirit"))) {
      delta = 1.8;
    } else if (id === "relic_silver_dollar" && attrSet.has("wealth")) {
      delta = 1.5;
    } else if (id === "relic_manuscript_box") {
      delta = 1.6;
    } else if (id === "relic_compute_key" && (attrSet.has("knowledge") || attrSet.has("wealth"))) {
      delta = 1.8;
    } else if (id === "relic_teacup_greenway" && (attrSet.has("family") || attrSet.has("spirit"))) {
      delta = 1.8;
    }

    if (delta !== 0) {
      bonus += delta;
      active.push(relic);
    }
  }
  return { momentumBonus: bonus, activeRelics: active };
}

/** 结算阶段：让生效的人生信物真实改写本次结果增量，并返回高光触发清单 */
export function applyRelicPostModifiers(
  state: LifeState,
  finalDelta: Partial<Record<AttrKey, number>>,
  outcomeTier: OutcomeTier | undefined,
  stance: ResolveStance,
): TriggeredRelicNote[] {
  if (!state.eraPackId || !state.relicIds || state.relicIds.length === 0) return [];
  const triggered: TriggeredRelicNote[] = [];
  const owned = new Set(state.relicIds);
  state.relicOneShotUsed = state.relicOneShotUsed ?? [];

  const bump = (attr: AttrKey, add: number, relic: RelicDef, note: string) => {
    const before = state.attrs[attr] ?? 50;
    const next = clampAttr(before + add);
    const actual = next - before;
    if (actual !== 0) {
      state.attrs[attr] = next;
      finalDelta[attr] = (finalDelta[attr] ?? 0) + actual;
      triggered.push({ id: relic.id, name: relic.name, seal: relic.seal, effectNote: note });
    }
  };

  if (owned.has("relic_library_card") && (finalDelta.knowledge ?? 0) > 0) {
    bump("knowledge", 2, RELIC_MAP.get("relic_library_card")!, "学识复利 +2");
  }
  if (owned.has("relic_abacus")) {
    const relic = RELIC_MAP.get("relic_abacus")!;
    if ((finalDelta.wealth ?? 0) > 0) {
      bump("wealth", 2, relic, "精打细算，家底额外 +2");
    } else if ((finalDelta.wealth ?? 0) <= -4) {
      const save = Math.max(1, Math.round(Math.abs(finalDelta.wealth!) * 0.25));
      bump("wealth", save, relic, `算清账目，止损 +${save} 家底`);
    }
  }
  if (owned.has("relic_friend_card") && (finalDelta.network ?? 0) > 0) {
    bump("network", 2, RELIC_MAP.get("relic_friend_card")!, "旧交牵线，人脉 +2");
  }
  if (owned.has("relic_family_photo") && (finalDelta.family ?? 0) > 0) {
    bump("family", 2, RELIC_MAP.get("relic_family_photo")!, "家灯温存，亲情 +2");
  }
  if (owned.has("relic_fountain_pen") && (finalDelta.spirit ?? 0) > 0) {
    bump("spirit", 2, RELIC_MAP.get("relic_fountain_pen")!, "落笔自省，心气 +2");
  }
  if (owned.has("relic_workshop_badge")) {
    const relic = RELIC_MAP.get("relic_workshop_badge")!;
    if ((finalDelta.wealth ?? 0) <= -4) {
      const save = Math.max(1, Math.round(Math.abs(finalDelta.wealth!) * 0.3));
      bump("wealth", save, relic, `手艺托底，止损 +${save} 家底`);
    } else if ((finalDelta.health ?? 0) <= -4) {
      const save = Math.max(1, Math.round(Math.abs(finalDelta.health!) * 0.3));
      bump("health", save, relic, `车间底子，减伤 +${save} 健康`);
    }
  }
  if (owned.has("relic_south_ticket")) {
    const relic = RELIC_MAP.get("relic_south_ticket")!;
    if (outcomeTier === "triumph") {
      const targetAttr: AttrKey = (finalDelta.wealth ?? 0) >= (finalDelta.network ?? 0) ? "wealth" : "network";
      bump(targetAttr, 3, relic, `远行胆气，大成红利 +3`);
    } else if (outcomeTier === "costly") {
      bump("spirit", -1, relic, "异乡独扛，心气 -1");
    }
  }
  if (owned.has("relic_press_type") && (finalDelta.knowledge ?? 0) > 0) {
    bump("knowledge", 2, RELIC_MAP.get("relic_press_type")!, "铅字风骨，学识 +2");
  }
  if (owned.has("relic_silver_dollar") && (finalDelta.wealth ?? 0) <= -4) {
    const save = Math.max(1, Math.round(Math.abs(finalDelta.wealth!) * 0.3));
    bump("wealth", save, RELIC_MAP.get("relic_silver_dollar")!, `压箱银元应急，止损 +${save} 家底`);
  }
  if (owned.has("relic_manuscript_box") && outcomeTier === "triumph") {
    bump("spirit", 2, RELIC_MAP.get("relic_manuscript_box")!, "守信余韵，心气 +2");
  }
  if (owned.has("relic_compute_key")) {
    const relic = RELIC_MAP.get("relic_compute_key")!;
    if ((finalDelta.knowledge ?? 0) > 0) {
      bump("knowledge", 2, relic, "人机杠杆，学识 +2");
    } else if ((finalDelta.wealth ?? 0) > 0) {
      bump("wealth", 2, relic, "算力复利，家底 +2");
    }
  }
  if (owned.has("relic_teacup_greenway")) {
    const relic = RELIC_MAP.get("relic_teacup_greenway")!;
    if ((finalDelta.family ?? 0) > 0) {
      bump("family", 2, relic, "慢城温度，亲情 +2");
    } else if ((finalDelta.spirit ?? 0) > 0) {
      bump("spirit", 2, relic, "盖碗从容，心气 +2");
    }
  }
  if (owned.has("relic_gambit_seal") && stance === "all_in") {
    const relic = RELIC_MAP.get("relic_gambit_seal")!;
    triggered.push({ id: relic.id, name: relic.name, seal: relic.seal, effectNote: "破局金印加持押注势能" });
  }
  // 母亲的旧棉袄：单局一次护盾，遭遇 costly 时回补心气
  if (
    owned.has("relic_mother_coat") &&
    outcomeTier === "costly" &&
    !state.relicOneShotUsed.includes("relic_mother_coat")
  ) {
    state.relicOneShotUsed.push("relic_mother_coat");
    bump("spirit", 6, RELIC_MAP.get("relic_mother_coat")!, "旧棉袄护住心气，回补 +6 心气");
  }

  return triggered;
}
