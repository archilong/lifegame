import type { ContentBundle, LifeInput } from "@lifegame/schema";
import {
  advanceToNextChoice,
  choose,
  createLife,
  getCurrentChoices,
  replay,
} from "@lifegame/engine";
export type PolicyName = "balanced" | "risky" | "conservative" | "wealth_focus" | "knowledge_focus";
export function pickActionByPolicy(
  policy: PolicyName,
  views: ReturnType<typeof getCurrentChoices>,
  rng: () => number,
) {
  const available = views.filter((v) => v.available);
  const pool = available.length > 0 ? available : views;
  if (policy === "risky") {
    return (
      pool.find((v) => v.action.hintType === "risky") ?? pool[Math.floor(rng() * pool.length)]!
    ).action;
  }
  if (policy === "conservative") {
    return (pool.find((v) => v.action.hintType === "safe") ?? pool[0]!).action;
  }
  if (policy === "wealth_focus") {
    const sorted = [...pool].sort(
      (a, b) => (b.action.costs.wealth ?? 0) - (a.action.costs.wealth ?? 0),
    );
    return sorted[0]!.action;
  }
  if (policy === "knowledge_focus") {
    const edu = pool.find((v) => v.action.label.includes("读") || v.action.label.includes("学"));
    return (edu ?? pool[0]!).action;
  }
  return pool[Math.floor(rng() * pool.length)]!.action;
}
export interface SimulationSummary {
  total: number;
  avgLifespan: number;
  minLifespan: number;
  maxLifespan: number;
  avgChoices: number;
  minChoices: number;
  maxChoices: number;
  in25to35Share: number;
  fateCardCounts: Record<number, number>;
  endings: Record<string, number>;
  startCombosCompleted: number;
  totalStartCombos: number;
  situationCoverage: number;
  coveredSituations: number;
  totalSituations: number;
  replayVerified: number;
  actionUsage: Record<string, number>;
  unreachableBySimSituations: string[];
  unreachableBySimEndings: string[];
}
export function runBatchSimulation(
  bundle: ContentBundle,
  opts: { runsPerCombo?: number; seedBase?: number; checkReplay?: boolean } = {},
): SimulationSummary {
  const runsPerCombo = opts.runsPerCombo ?? 20;
  const seedBase = opts.seedBase ?? 20261230;
  const policies: PolicyName[] = [
    "balanced",
    "risky",
    "conservative",
    "wealth_focus",
    "knowledge_focus",
  ];
  const combos: { input: LifeInput; label: string }[] = [];
  for (const y of [1978, 2008]) {
    for (const loc of ["shanghai", "lanzhou"]) {
      for (const gender of ["male", "female"] as const) {
        combos.push({
          label: `${y}-${loc}-${gender}`,
          input: { gender, birthYear: y, birthMonth: 6, birthDay: 15, locationId: loc },
        });
      }
    }
  }
  for (const y of bundle.birthYears) {
    if (y === 1978 || y === 2008) continue;
    for (let li = 0; li < bundle.locations.length; li++) {
      const loc = bundle.locations[li]!;
      // 交替覆盖男女，保证早期年代的女性专属处境也有可触达的组合样本
      const gender = (y + li) % 2 === 0 ? ("male" as const) : ("female" as const);
      combos.push({
        label: `${y}-${loc.id}-${gender}`,
        input: { gender, birthYear: y, birthMonth: 6, birthDay: 1, locationId: loc.id },
      });
    }
  }
  // 额外补齐 1900、1912 两个民国早期出生年份的全部女性城市组合，覆盖时代女性专属模板
  for (const y of [1900, 1912]) {
    for (const loc of bundle.locations) {
      combos.push({
        label: `${y}-${loc.id}-female`,
        input: { gender: "female", birthYear: y, birthMonth: 6, birthDay: 1, locationId: loc.id },
      });
    }
  }
  let total = 0;
  const lifespans: number[] = [];
  const choices: number[] = [];
  let in25to35 = 0;
  const fateCardCounts: Record<number, number> = {};
  const endings: Record<string, number> = {};
  const coveredSit = new Set<string>();
  const actionUsage: Record<string, number> = {};
  let replayVerified = 0;
  let rngCounter = seedBase;
  const detRng = () => {
    rngCounter = (Math.imul(rngCounter, 1664525) + 1013904223) >>> 0;
    return rngCounter / 4294967296;
  };
  for (const combo of combos) {
    for (let i = 0; i < runsPerCombo; i++) {
      const seed = seedBase + total * 97 + i * 13;
      const s = createLife(bundle, combo.input, seed);
      const policy = policies[(total + i) % policies.length]!;
      let guard = 0;
      while (!s.state.ended && guard < 300) {
        guard += 1;
        const out = advanceToNextChoice(s, bundle);
        if (out.status === "ended") break;
        const views = getCurrentChoices(s, bundle);
        if (views.length === 0) {
          throw new Error(`advanceToNextChoice 返回 choice 但无可选项: ${combo.label}`);
        }
        const chosen = pickActionByPolicy(policy, views, detRng);
        actionUsage[chosen.id] = (actionUsage[chosen.id] ?? 0) + 1;
        choose(s, bundle, chosen.id);
        for (const sit of bundle.situations) {
          if ((s.state.triggeredCounts[sit.id] ?? 0) > 0) coveredSit.add(sit.id);
        }
      }
      if (s.lifeCard === null) {
        throw new Error(`人生未正常结算人生卡: ${combo.label} seed=${seed} age=${s.state.age}`);
      }
      total += 1;
      lifespans.push(s.state.age);
      choices.push(s.state.choiceCount);
      if (s.state.choiceCount >= 25 && s.state.choiceCount <= 35) in25to35 += 1;
      fateCardCounts[s.state.fateCardCount] = (fateCardCounts[s.state.fateCardCount] ?? 0) + 1;
      const eid = s.lifeCard.endingId;
      endings[eid] = (endings[eid] ?? 0) + 1;
      if (opts.checkReplay && replayVerified < 20) {
        const rp = replay(bundle, s);
        if (
          rp.lifeCard?.endingId !== s.lifeCard.endingId ||
          rp.state.choiceCount !== s.state.choiceCount
        ) {
          throw new Error(`批量模拟回放不一致: ${combo.label} seed=${seed}`);
        }
        replayVerified += 1;
      }
    }
  }
  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  return {
    total,
    avgLifespan: Number(avg(lifespans).toFixed(2)),
    minLifespan: Math.min(...lifespans),
    maxLifespan: Math.max(...lifespans),
    avgChoices: Number(avg(choices).toFixed(2)),
    minChoices: Math.min(...choices),
    maxChoices: Math.max(...choices),
    in25to35Share: Number((in25to35 / total).toFixed(3)),
    fateCardCounts,
    endings,
    startCombosCompleted: combos.length,
    totalStartCombos: bundle.birthYears.length * bundle.locations.length,
    situationCoverage: Number((coveredSit.size / bundle.situations.length).toFixed(3)),
    coveredSituations: coveredSit.size,
    totalSituations: bundle.situations.length,
    replayVerified,
    actionUsage,
    unreachableBySimSituations: bundle.situations
      .filter((s) => !coveredSit.has(s.id))
      .map((s) => s.id),
    unreachableBySimEndings: bundle.endings.filter((e) => !endings[e.id]).map((e) => e.id),
  };
}
