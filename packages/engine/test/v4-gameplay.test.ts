import { describe, expect, it } from "vitest";
import type { ContentBundle, LifeFocusId, ResolveStance } from "@lifegame/schema";
import {
  advanceToNextChoice,
  applyLifeFocus,
  choose,
  computeTrialSettlement,
  createLife,
  createTrialLife,
  deserializeSession,
  evaluateTrialProgress,
  getAllRelics,
  getCurrentChoices,
  getUpcomingEraForecast,
  replay,
  rewindToChoice,
  serializeSession,
  shouldOfferLifeFocus,
} from "../src/index.js";
import contentJson from "../../content/dist/compiled-content.json";

const content = contentJson as unknown as ContentBundle;

describe("v4 creative gameplay mechanics (Destiny Scale, Life Focus, Relics, Era Trials)", () => {
  it("supports stances (all_in/hedge/steady), life focus, relics, and 100% deterministic replay", () => {
    const s = createLife(
      content,
      {
        gender: "male",
        birthYear: 1978,
        birthMonth: 9,
        birthDay: 1,
        locationId: "wuhan",
        eraPackId: "era-1978-2026",
        featuredStartId: "start_1978_wuhan",
      },
      197888,
    );

    expect(s.state.resolveChips).toBe(2);
    expect(s.state.maxResolveChips).toBe(3);

    const focuses: LifeFocusId[] = ["study", "hustle", "bonds", "rest"];
    let focusUsed = 0;
    let sawAllIn = false;
    let sawHedge = false;

    while (!s.state.ended) {
      const out = advanceToNextChoice(s, content);
      if (out.status === "ended") break;

      const steadyViews = getCurrentChoices(s, content, "steady").filter((v) => v.available);
      const allInViews = getCurrentChoices(s, content, "all_in").filter((v) => v.available);
      expect(steadyViews.length).toBeGreaterThan(0);
      expect(steadyViews[0]!.odds).toBeDefined();
      expect(allInViews[0]!.odds!.momentum).toBeGreaterThanOrEqual(steadyViews[0]!.odds!.momentum);

      let stance: ResolveStance = "steady";
      if (s.state.choiceCount === 1 && s.state.resolveChips > 0) {
        stance = "all_in";
        sawAllIn = true;
      } else if (s.state.choiceCount === 3) {
        stance = "hedge";
        sawHedge = true;
      }

      choose(s, content, steadyViews[0]!.action.id, stance);

      if (shouldOfferLifeFocus(s)) {
        const forecast = getUpcomingEraForecast(s, content);
        expect(Array.isArray(forecast)).toBe(true);
        const fId = focuses[focusUsed % focuses.length]!;
        const fOut = applyLifeFocus(s, content, fId);
        expect(fOut.focusId).toBe(fId);
        focusUsed += 1;
        // 同一 choiceCount 不应重复触发筹谋
        expect(shouldOfferLifeFocus(s)).toBe(false);
      }
    }

    expect(sawAllIn).toBe(true);
    expect(sawHedge).toBe(true);
    expect(focusUsed).toBeGreaterThanOrEqual(3);
    expect(s.state.relicIds.length).toBeGreaterThanOrEqual(2);
    expect(s.lifeCard?.relicIds?.length).toBe(s.state.relicIds.length);

    // 确定性回放必须精确复现全部姿态、流年筹谋、信物与终局人生卡
    const replayed = replay(content, s);
    expect(replayed.focusRecords).toEqual(s.focusRecords);
    expect(replayed.state.relicIds).toEqual(s.state.relicIds);
    expect(replayed.state.attrs).toEqual(s.state.attrs);
    expect(replayed.lifeCard).toEqual(s.lifeCard);
    expect(JSON.parse(serializeSession(replayed))).toEqual(JSON.parse(serializeSession(s)));
  });

  it("rejects all_in stance when resolveChips is 0 and restores chip on rest focus", () => {
    const s = createLife(
      content,
      {
        gender: "female",
        birthYear: 1998,
        birthMonth: 9,
        birthDay: 1,
        locationId: "suzhou",
        eraPackId: "era-1978-2026",
        featuredStartId: "start_1998_suzhou",
      },
      199877,
    );
    advanceToNextChoice(s, content);
    s.state.resolveChips = 0;
    const avail = getCurrentChoices(s, content, "steady").filter((v) => v.available);
    expect(() => choose(s, content, avail[0]!.action.id, "all_in")).toThrow(/筹码不足/);

    const restOut = applyLifeFocus(s, content, "rest");
    expect(restOut.chipsGained).toBe(1);
    expect(s.state.resolveChips).toBe(1);
  });

  it("persists and reloads 2027 future lives cleanly with bespoke parents and portrait endings", () => {
    const s = createLife(
      content,
      {
        gender: "female",
        birthYear: 2027,
        birthMonth: 9,
        birthDay: 1,
        locationId: "chengdu",
        eraPackId: "era-2027-2060",
        featuredStartId: "start_2027_chengdu",
      },
      202766,
    );
    expect(s.state.people.some((p) => p.statusTag.includes("远程") || p.statusTag.includes("社区"))).toBe(true);

    const forecast = getUpcomingEraForecast(s, content);
    expect(forecast.length).toBeGreaterThanOrEqual(0);

    while (!s.state.ended) {
      const out = advanceToNextChoice(s, content);
      if (out.status === "ended") break;
      const avail = getCurrentChoices(s, content).filter((v) => v.available);
      choose(s, content, avail[0]!.action.id);
    }

    // 关键修复验收：2027 未来卷必须通过 LifeSessionSchema 序列化与反序列化校验
    const reloaded = deserializeSession(serializeSession(s));
    expect(reloaded.initialInput.birthYear).toBe(2027);
    expect(reloaded.lifeCard?.portrait?.eraEpitaph).toContain("智纪推演");
  });

  it("catalogs 16 unique Life Relics covering all three Era Packs", () => {
    const relics = getAllRelics();
    expect(relics.length).toBe(16);
    const ids = new Set(relics.map((r) => r.id));
    expect(ids.size).toBe(16);
    expect(relics.some((r) => r.eraScope === "era-1900-1948")).toBe(true);
    expect(relics.some((r) => r.eraScope === "era-1978-2026")).toBe(true);
    expect(relics.some((r) => r.eraScope === "era-2027-2060")).toBe(true);
  });

  it("validates all 9 Era Trials: strict EraPack isolation, 100% clearable, and every star target reachable", () => {
    expect(content.trialChapters.length).toBe(3);
    expect(content.eraTrials.length).toBe(9);

    type StrategyName =
      | "first_study"
      | "second_hustle"
      | "family_bonds"
      | "health_rest"
      | "mercy_scholar"
      | "balanced_gambit"
      | "alt_a"
      | "alt_b"
      | "alt_c";

    const strategies: StrategyName[] = [
      "first_study",
      "second_hustle",
      "family_bonds",
      "health_rest",
      "mercy_scholar",
      "balanced_gambit",
      "alt_a",
      "alt_b",
      "alt_c",
    ];

    for (const trial of content.eraTrials) {
      let clearedCount = 0;
      const reachedStars = new Set<string>();
      let bestSingleRunStars = 0;

      for (let sIdx = 0; sIdx < strategies.length; sIdx++) {
        const strat = strategies[sIdx]!;
        const session = createTrialLife(content, trial.id);
        expect(session.state.trialId).toBe(trial.id);
        expect(session.state.eraPackId).toBe(trial.eraPackId);

        let guard = 0;
        while (!session.state.ended && guard++ < 80) {
          const out = advanceToNextChoice(session, content);
          if (out.status === "ended") break;
          // 严格零穿帮：每幕处境必须来自该关绑定的 EraPack
          expect(session.currentSituation?.eraPackId).toBe(trial.eraPackId);

          const avail = getCurrentChoices(session, content).filter((v) => v.available);
          expect(avail.length).toBeGreaterThan(0);

          const pickBy = (re: RegExp) => avail.find((v) => re.test(v.action.label));
          const chosen = (() => {
            if (strat === "first_study") {
              return pickBy(/学堂|报馆|南下|书|读|考|研|编排|重启|回忆录|长信/) ?? avail[0]!;
            }
            if (strat === "second_hustle") {
              return pickBy(/洋行|商|账|厂|作坊|钱|工作室|园区|创业|单飞/) ?? avail[avail.length - 1]!;
            }
            if (strat === "family_bonds") {
              return pickBy(/家|亲|陪|慢城|知音|分出|藏进|绿道|手写|回忆录/) ?? avail[0]!;
            }
            if (strat === "health_rest") {
              return pickBy(/稳妥|慢城|陪|绿道|留|新楼|长信|回忆录|分出/) ?? avail[0]!;
            }
            if (strat === "mercy_scholar") {
              return pickBy(/分出|藏进|知音|回忆录|长信|重启|编排|绿道|南下|新式/) ?? avail[0]!;
            }
            if (strat === "balanced_gambit") {
              return avail[guard % avail.length]!;
            }
            if (strat === "alt_a") return avail[0]!;
            if (strat === "alt_b") return avail[avail.length - 1]!;
            return avail[(guard + sIdx) % avail.length]!;
          })();

          // 智能使用姿态：高价值/风险路口押注，低健康时藏锋
          let stance: ResolveStance = "steady";
          if (session.state.attrs.health < 36) {
            stance = "hedge";
          } else if (
            session.state.resolveChips > 0 &&
            (strat === "balanced_gambit" || strat === "first_study" || strat === "second_hustle") &&
            (chosen.action.hintType === "risky" || guard % 3 === 1)
          ) {
            stance = "all_in";
          }

          choose(session, content, chosen.action.id, stance);

          if (shouldOfferLifeFocus(session)) {
            const focusPick: LifeFocusId = (() => {
              if (session.state.attrs.health < 44 || (session.state.resolveChips === 0 && guard % 2 === 0)) {
                return "rest";
              }
              if (strat === "first_study") return guard % 4 === 0 ? "rest" : "study";
              if (strat === "second_hustle") return guard % 4 === 0 ? "bonds" : "hustle";
              if (strat === "family_bonds") return "bonds";
              if (strat === "health_rest") return guard % 4 === 0 ? "bonds" : "rest";
              if (strat === "mercy_scholar") return guard % 4 === 0 ? "bonds" : "study";
              // 动态补短板（适合六边形均衡与综合三星）
              const pairs: Array<[LifeFocusId, number]> = [
                ["rest", session.state.attrs.health],
                ["study", session.state.attrs.knowledge],
                ["hustle", session.state.attrs.wealth],
                ["bonds", Math.min(session.state.attrs.family, session.state.attrs.network)],
              ];
              pairs.sort((a, b) => a[1] - b[1]);
              return pairs[0]![0];
            })();
            applyLifeFocus(session, content, focusPick);
          }
        }

        expect(session.state.ended).toBe(true);
        const settlement = computeTrialSettlement(session, content);
        expect(settlement).not.toBeNull();
        if (settlement!.cleared) clearedCount += 1;
        bestSingleRunStars = Math.max(bestSingleRunStars, settlement!.starsEarned);
        for (const sr of settlement!.starResults) {
          if (sr.achieved) reachedStars.add(sr.target.id);
        }
      }

      expect(clearedCount, `关卡 ${trial.id} 必须可通关`).toBeGreaterThan(0);
      for (const st of trial.starTargets) {
        expect(
          reachedStars.has(st.id),
          `关卡 ${trial.id} 的星印 ${st.id}（${st.title}）在模拟策略中必须可达`,
        ).toBe(true);
      }
      expect(bestSingleRunStars, `关卡 ${trial.id} 单局至少可达成 2 星以上`).toBeGreaterThanOrEqual(2);
    }
  }, 20000);

  it("preserves trialId, stance/focus history, and increments trialRewindsUsed on rewindToChoice", () => {
    const trial = content.eraTrials[0]!;
    const s = createTrialLife(content, trial.id);
    for (let i = 0; i < 4 && !s.state.ended; i++) {
      const out = advanceToNextChoice(s, content);
      if (out.status === "ended") break;
      const avail = getCurrentChoices(s, content).filter((v) => v.available);
      choose(s, content, avail[0]!.action.id, i === 0 ? "all_in" : "steady");
      if (shouldOfferLifeFocus(s)) {
        applyLifeFocus(s, content, "study");
      }
    }
    expect(s.focusRecords.length).toBeGreaterThanOrEqual(1);
    const rewound = rewindToChoice(content, s, 2);
    expect(rewound.state.trialId).toBe(trial.id);
    expect(rewound.state.trialRewindsUsed).toBe(1);
    expect(rewound.choices.filter((c) => !c.isFateCard).length).toBe(2);
    expect(rewound.focusRecords.length).toBe(1);
    expect(evaluateTrialProgress(rewound, content)?.trial.id).toBe(trial.id);
  });
});
