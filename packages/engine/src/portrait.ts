import type {
  AttributionCategory,
  LifeSession,
  PortraitEnding,
} from "@lifegame/schema";

interface ArchetypeRule {
  id: string;
  title: string;
  summary: string;
  match: (session: LifeSession) => boolean;
}

const ARCHETYPES: ArchetypeRule[] = [
  // 民国卷专属主轴
  {
    id: "arch_republic_merchant",
    title: "十里洋场商脉客",
    summary: "从石库门算盘与外滩洋行起步，在烽火与商潮的夹缝里凭信用与眼力守住一方基业。",
    match: (s) =>
      s.state.eraPackId === "era-1900-1948" &&
      (s.state.flags.includes("rep_trade_route") || s.state.flags.includes("rep_old_brand")) &&
      s.state.attrs.wealth >= 48,
  },
  {
    id: "arch_republic_literati",
    title: "烽火书院守墨人",
    summary: "笔墨与书箱伴你穿越动荡半生，即便山河颠簸，你终究没有让心里的那一盏文脉熄灭。",
    match: (s) =>
      s.state.eraPackId === "era-1900-1948" &&
      (s.state.flags.includes("rep_press_circle") ||
        s.state.flags.includes("rep_south_scholar") ||
        s.state.flags.includes("rep_memoir_done") ||
        s.state.flags.includes("rep_manuscript_keeper")),
  },
  {
    id: "arch_republic_keeper",
    title: "乱世守信义士",
    summary: "粮荒分米、暗格护稿，你未必位高权重，却在最难的年景里把“厚道”二字刻进了街坊口碑。",
    match: (s) =>
      s.state.eraPackId === "era-1900-1948" &&
      (s.state.flags.includes("rep_grain_mercy") || s.state.flags.includes("rep_hutong_keeper")),
  },
  // 2027 未来推演卷专属主轴
  {
    id: "arch_future_orchestrator",
    title: "算力潮头编排师",
    summary: "在智能体接管常规岗位的浪潮中，你用人类判断与跨域创造力完成了从执行者到掌舵人的跃迁。",
    match: (s) =>
      s.state.eraPackId === "era-2027-2060" &&
      (s.state.flags.includes("ft_ai_orchestrator") || s.state.flags.includes("ft_solo_studio")),
  },
  {
    id: "arch_future_slow_guardian",
    title: "百岁慢城守望者",
    summary: "当算法让一切加速，你却选择在绿道茶香与陪伴里守住活人最不可替代的真实温度。",
    match: (s) =>
      s.state.eraPackId === "era-2027-2060" &&
      (s.state.flags.includes("ft_local_host") || s.state.flags.includes("ft_handwritten_farewell")),
  },
  {
    id: "arch_future_second_curve",
    title: "中场重启行路人",
    summary: "在百岁时代的半山腰，你勇敢推翻旧履历重返课堂，硬生生把一辈子活出了两段滚烫人生。",
    match: (s) =>
      s.state.eraPackId === "era-2027-2060" && s.state.flags.includes("ft_second_curve"),
  },
  // 改开岁月卷主轴
  {
    id: "arch_industrial_pioneer",
    title: "弄潮实业家",
    summary: "在改开与产业换代的浪口亲手闯出一条路，吃过亏、扛过债，最终在时代版图上留下了自己的印记。",
    match: (s) =>
      (s.state.flags.includes("era_started_business") || s.state.tags.includes("job:biz")) &&
      s.state.attrs.wealth >= 68,
  },
  {
    id: "arch_tech_engineer",
    title: "园区拓荒工程师",
    summary: "把半生岁月写进了图纸、产线与代码里，在工业园区与高新走廊的灯火中站稳了脚跟。",
    match: (s) =>
      (s.state.flags.includes("entered_industrial_park") || s.state.tags.includes("job:tech")) &&
      s.state.attrs.knowledge >= 64,
  },
  {
    id: "arch_scholar_mentor",
    title: "杏坛守灯人",
    summary: "你没有追逐每一次喧嚣风口，而是把学识与耐心沉淀在书桌、讲台与后辈的目光里。",
    match: (s) =>
      (s.state.flags.includes("academic_path") || s.state.tags.includes("edu:college")) &&
      s.state.attrs.knowledge >= 72,
  },
  {
    id: "arch_master_craftsman",
    title: "车间老匠人",
    summary: "从学徒到老师傅，手上的老茧记住了机器的脾气，也记住了工厂与手艺最沉实的年代。",
    match: (s) =>
      s.state.flags.includes("mastered_craft") ||
      (s.state.tags.includes("job:worker") && s.state.attrs.spirit >= 55),
  },
  {
    id: "arch_migrant_builder",
    title: "异乡筑巢者",
    summary: "背着行李离开熟悉的水土，在陌生的城市里一砖一瓦挣出一方灯火，从此故乡在身后，家在眼前。",
    match: (s) =>
      (s.state.flags.includes("migrated_south") || s.state.flags.includes("moved_to_metropolis")) &&
      s.state.attrs.wealth >= 52,
  },
  {
    id: "arch_hometown_guardian",
    title: "故土守望者",
    summary: "潮水来去，你终究留在了父母身旁与熟悉的街巷里；日子未必大富大贵，却把人情与根脉守得安稳。",
    match: (s) =>
      s.state.flags.includes("stayed_hometown") && s.state.attrs.family >= 62,
  },
  {
    id: "arch_family_pillar",
    title: "家门顶梁柱",
    summary: "每逢家里起风波，你总是第一个伸手扛住的人；虽舍弃过几回远行，却换来一家人的体面与周全。",
    match: (s) =>
      s.state.attrs.family >= 70 &&
      (s.state.flags.includes("supported_family_crisis") || s.state.flags.includes("cared_for_parents")),
  },
  {
    id: "arch_public_servant",
    title: "安稳体制人",
    summary: "在风浪起伏的几十年里，你选了秩序与安稳那条路；少了大起大落，却也保住了岁月的从容。",
    match: (s) =>
      s.state.flags.includes("stable_unit_path") || s.state.tags.includes("job:public"),
  },
  {
    id: "arch_resilient_survivor",
    title: "逆风行路人",
    summary: "时代转弯时你曾被狠狠颠簸过，改制、病痛或生计轮番考验，可你咬牙一步步把日子重新扶正。",
    match: (s) =>
      (s.state.flags.includes("survived_layoff") || s.state.flags.includes("hardship_burden")) &&
      s.state.attrs.spirit >= 52,
  },
  {
    id: "arch_free_wanderer",
    title: "烟火自在客",
    summary: "不肯被一张履历表框住，干过行当、逛过南北，晚年回看，最值钱的是那颗没被磨平的心气。",
    match: (s) => s.state.attrs.spirit >= 70,
  },
  {
    id: "arch_quiet_prosperity",
    title: "小康烟火家",
    summary: "没有惊天动地的传奇，却在买房、育儿、攒钱与四季三餐里，稳稳过出了普通人最踏实的丰足。",
    match: (s) => s.state.attrs.wealth >= 55 && s.state.attrs.health >= 45,
  },
  {
    id: "arch_ordinary_witness",
    title: "时代普通见证者",
    summary: "你像千万中国家庭里的普通一员，顺着时代河流往前走，有遗憾、有暖意，也完整地活过了自己的年代。",
    match: () => true,
  },
];

const ATTR_CAT_LABELS: Record<AttributionCategory, string> = {
  era: "时代大势",
  region: "一方水土",
  family: "原生家底",
  accumulation: "个人积累",
  luck: "时运机缘",
};

export function buildPortraitEnding(session: LifeSession): PortraitEnding {
  const state = session.state;
  const archetype = ARCHETYPES.find((a) => a.match(session)) ?? ARCHETYPES[ARCHETYPES.length - 1]!;

  // 关系底色（5 种）
  const people = state.people ?? [];
  const partner = people.find((p) => p.role === "伴侣");
  const avgBond =
    people.length > 0
      ? people.reduce((sum, p) => sum + p.bondScore, 0) / people.length
      : state.attrs.family - 20;
  const hasIndebted = people.some((p) => p.bond === "indebted");
  const hasEstranged = people.some((p) => p.bond === "estranged");

  let relationTone: PortraitEnding["relationTone"] = "warm_hearth";
  let relationToneLabel = "灯火可亲";
  if (partner && partner.bondScore >= 60) {
    relationTone = "devoted_pair";
    relationToneLabel = "相濡以沫";
  } else if (hasIndebted) {
    relationTone = "indebted";
    relationToneLabel = "亏欠难平";
  } else if (hasEstranged && avgBond < 15) {
    relationTone = "solitary";
    relationToneLabel = "独行半生";
  } else if (avgBond >= 42 || state.attrs.family >= 65) {
    relationTone = "warm_hearth";
    relationToneLabel = "灯火可亲";
  } else {
    relationTone = "partings";
    relationToneLabel = "聚散有时";
  }

  // 五类归因占比排序
  const totals = state.attributionTotals;
  const grandTotal =
    Object.values(totals).reduce((s, n) => s + Math.abs(n), 0) || 1;
  const sortedCats = (["era", "region", "family", "accumulation", "luck"] as const)
    .map((category) => ({
      category,
      label: ATTR_CAT_LABELS[category],
      percent: Math.round((Math.abs(totals[category]) / grandTotal) * 100),
    }))
    .sort((a, b) => b.percent - a.percent);

  const top1 = sortedCats[0]!;
  const top2 = sortedCats[1]!;

  // 动态时代注脚
  const eraPhrase =
    state.birthYear <= 1948
      ? "生于民国风云之世"
      : state.birthYear >= 2027
        ? "行于智纪推演之年"
        : state.birthYear <= 1969
          ? "长于工业建国之秋"
          : state.birthYear <= 1985
            ? "生于改开浪起之年"
            : state.birthYear >= 1995
              ? "长于千禧换代之交"
              : "行于岁月更迭之间";
  const top1Clause: Record<AttributionCategory, string> = {
    era: "你一次次被时代大潮推着转身",
    region: "脚下这座城的风土与机会深深刻进了命运",
    family: "原生家庭的托举与牵绊左右了大半步子",
    accumulation: "真正替你撑开局面的，是日积月累的手艺与底气",
    luck: "几回关键路口的阴差阳错改写了原本的轨道",
  };
  const top2Clause: Record<AttributionCategory, string> = {
    era: "也终究在时代风口里看清了自己的分量。",
    region: "而地域冷暖始终在背后默默计价。",
    family: "同时从未真正放下过身后的那盏家灯。",
    accumulation: "而每一次咬牙攒下的筹码都没有白费。",
    luck: "也在几分偶然里尝尽了世事无常。",
  };

  const eraEpitaph = `${eraPhrase}，${top1Clause[top1.category]}，${top2Clause[top2.category]}`;

  // 最深牵绊人物总结
  let keyPersonSummary = "";
  if (people.length > 0) {
    const deepest = [...people].sort((a, b) => b.bondScore - a.bondScore)[0]!;
    keyPersonSummary = `这一生牵绊最深的人是${deepest.role}「${deepest.name}」（${deepest.alive ? `${deepest.age}岁 · ${deepest.statusTag}` : "已故，音容犹在"}）。`;
  }

  return {
    archetypeId: archetype.id,
    archetypeTitle: archetype.title,
    archetypeSummary: archetype.summary,
    relationTone,
    relationToneLabel,
    eraEpitaph,
    topAttributions: sortedCats,
    keyPersonSummary,
  };
}
