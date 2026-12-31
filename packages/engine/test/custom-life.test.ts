import { describe, expect, it } from "vitest";
import type { CustomStartConfig } from "@lifegame/schema";
import { contentBundle } from "@lifegame/content/browser";
import {
  advanceToNextChoice,
  choose,
  computeLevelResult,
  createCustomLife,
  decodeShareCode,
  encodeShareCode,
  getCurrentChoices,
  replay,
  serializeSession,
  validateCustomConfig,
} from "../src/index.js";

function baseConfig(overrides: Partial<CustomStartConfig> = {}): CustomStartConfig {
  return {
    birthYear: 1985,
    birthMonth: 5,
    birthDay: 20,
    gender: "female",
    locationId: "suzhou",
    startingAge: 0,
    familyClass: "modest",
    tags: [],
    flags: [],
    members: [
      {
        relation: "父亲",
        job: "中学教师",
        education: "本科",
        health: 70,
        alive: true,
        livingTogether: true,
        closeness: 70,
        support: 80,
        careBurden: "none",
        familyClass: "modest",
        educationAttitude: "support",
        migrationAttitude: "neutral",
      },
    ],
    personality: ["谨慎"],
    note: "",
    seed: 424242,
    worldRules: {
      historyMode: "on",
      projectionsEnabled: true,
      eventDensity: "standard",
      luckBias: "standard",
      resultTransparency: "qualitative",
      videoQuality: "standard",
      audio: "on",
    },
    ...overrides,
  };
}

function runToEnd(session: ReturnType<typeof createCustomLife>, preferFamily = false) {
  advanceToNextChoice(session, contentBundle);
  let guard = 0;
  while (!session.state.ended && guard++ < 300) {
    const views = getCurrentChoices(session, contentBundle).filter((v) => v.available);
    if (views.length === 0) throw new Error("出现无可选处境死路");
    const chosen = preferFamily
      ? (views.find((v) => /家|亲|陪|母|父/.test(v.action.label)) ?? views[0]!)
      : views[guard % views.length]!;
    choose(session, contentBundle, chosen.action.id);
    advanceToNextChoice(session, contentBundle);
  }
  expect(session.state.ended).toBe(true);
  expect(session.lifeCard).not.toBeNull();
}

describe("custom start mode", () => {
  it("validates real calendar dates, age and base location", () => {
    expect(validateCustomConfig(baseConfig({ birthMonth: 2, birthDay: 30 }), contentBundle)).not.toEqual([]);
    expect(validateCustomConfig(baseConfig({ startingAge: 99 }), contentBundle)).not.toEqual([]);
    expect(validateCustomConfig(baseConfig({ locationId: "atlantis" }), contentBundle)).not.toEqual([]);
    expect(validateCustomConfig(baseConfig(), contentBundle)).toEqual([]);
  });

  it("supports startingAge 20 and 40 with prior life summary and no childhood fate replay", () => {
    for (const age of [20, 40]) {
      const s = createCustomLife(contentBundle, baseConfig({ startingAge: age }));
      expect(s.state.age).toBe(age);
      expect(s.history.some((h) => h.title === "此前人生摘要")).toBe(true);
      advanceToNextChoice(s, contentBundle);
      expect(s.state.fateCardCount).toBe(s.state.fateTargetCount);
    }
  });

  it("uses custom location displayName with base location rules and region tag mods", () => {
    const s = createCustomLife(
      contentBundle,
      baseConfig({
        locationId: "chengdu",
        customLocation: {
          displayName: "乐山滨江小镇",
          baseLocationId: "chengdu",
          settlement: "county",
          tags: ["商贸", "生活成本低"],
          narrativeNote: "测试地点",
        },
      }),
    );
    expect(s.state.displayLocationName).toBe("乐山滨江小镇");
    expect(s.state.baseLocationId).toBe("chengdu");
    runToEnd(s);
    expect(s.lifeCard!.displayLocationName).toBe("乐山滨江小镇");
    expect(s.lifeCard!.lifeMode).toBe("custom");
  });

  it("forces history off outside 1900-2100 and never triggers WorldEvent when off", () => {
    for (const year of [1850, 2180, 1990]) {
      const s = createCustomLife(
        contentBundle,
        baseConfig({
          birthYear: year,
          worldRules: { ...baseConfig().worldRules, historyMode: "off" },
        }),
      );
      runToEnd(s);
      expect(s.state.activeEventIds).toEqual([]);
      expect(s.history.filter((h) => h.kind === "world")).toEqual([]);
      expect(s.state.historyModeOff).toBe(true);
    }
    const autoOff = createCustomLife(contentBundle, baseConfig({ birthYear: 1820 }));
    expect(autoOff.state.historyModeOff).toBe(true);
  });

  it("respects projectionsEnabled=false for future events", () => {
    const s = createCustomLife(
      contentBundle,
      baseConfig({
        birthYear: 2000,
        worldRules: { ...baseConfig().worldRules, projectionsEnabled: false },
      }),
    );
    for (let i = 0; i < 40 && !s.state.ended; i++) {
      expect(s.state.activeEventIds.every((id) => !contentBundle.worldEvents.find((w) => w.id === id)?.isProjection)).toBe(true);
      advanceToNextChoice(s, contentBundle);
      if (s.state.ended || !s.currentSituation) break;
      const first = getCurrentChoices(s, contentBundle).find((v) => v.available);
      if (!first) break;
      choose(s, contentBundle, first.action.id);
    }
  });

  it("survives extreme attrs (0 and 100), age 80 and replay reproduces identical state", () => {
    for (const val of [0, 100]) {
      const s = createCustomLife(
        contentBundle,
        baseConfig({
          startingAge: 80,
          attrs: { health: val, knowledge: val, network: val, spirit: val, wealth: val, family: val },
          worldRules: { ...baseConfig().worldRules, luckBias: "hardship", eventDensity: "dense" },
        }),
      );
      runToEnd(s, true);
      const r = replay(contentBundle, s);
      expect(r.lifeCard?.endingId).toBe(s.lifeCard!.endingId);
      expect(serializeSession(r)).toBe(serializeSession(s));
    }
  });

  it("encodes and decodes share codes with checksum", () => {
    const cfg = baseConfig({ note: "私人备注不应外传" });
    const code = encodeShareCode(cfg);
    const decoded = decodeShareCode(code);
    expect(decoded?.birthYear).toBe(1985);
    expect(decoded?.note).toBe("");
    expect(decodeShareCode(code.slice(0, -2) + "aa")).toBeNull();
  });

  it("career mode tracks 9 achievements and all 9 are reachable in simulation", () => {
    const strategies = ["study", "work", "family", "risky", "mixed"] as const;
    const unlocked = new Set<string>();
    for (const level of contentBundle.careerLevels) {
      for (const a of level.achievements) expect(unlocked.has(a.id)).toBe(false);
    }
    for (const level of contentBundle.careerLevels) {
      for (const strat of strategies) {
        for (let variant = 0; variant < 8; variant++) {
          const cfg = {
            ...level.start,
            seed: variant === 0 ? level.start.seed : (level.start.seed + variant * 9973) % 2147483647,
          };
          const s = createCustomLife(contentBundle, cfg, {
            lifeMode: "career",
            careerLevelId: level.id,
          });
          advanceToNextChoice(s, contentBundle);
          let guard = 0;
          while (!s.state.ended && guard++ < 300) {
            const avail = getCurrentChoices(s, contentBundle).filter((v) => v.available);
            const pick = (() => {
              const by = (re: RegExp) => avail.find((v) => re.test(v.action.label));
              if (strat === "study") return by(/学|读|考|书|课|研|技/) ?? avail[0]!;
              if (strat === "work") return by(/工|职|干|厂|活|商|赚|营|店/) ?? avail[0]!;
              if (strat === "family") return by(/家|亲|陪|照|顾|母|父|婚|住/) ?? avail[0]!;
              if (strat === "risky") return by(/闯|迁|走|南|创|辞|试/) ?? avail[(variant + guard) % avail.length]!;
              return avail[(variant * 3 + guard * 7) % avail.length]!;
            })();
            choose(s, contentBundle, pick.action.id);
            advanceToNextChoice(s, contentBundle);
          }
          for (const m of s.state.careerMilestones) unlocked.add(m);
          const res = computeLevelResult(contentBundle, s, [], []);
          expect(res?.firstClear).toBe(true);
        }
      }
      const levelAch = level.achievements.map((a) => a.id);
      for (const id of levelAch) expect(unlocked.has(id)).toBe(true);
    }
  }, 20000);
});
