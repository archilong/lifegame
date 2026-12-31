import { describe, expect, it } from "vitest";
import type { ContentBundle } from "@lifegame/schema";
import {
  advanceToNextChoice,
  choose,
  createCustomLife,
  createLife,
  decodeFateCode,
  encodeFateCode,
  getCurrentChoices,
  replay,
  rewindToChoice,
  serializeSession,
} from "../src/index.js";
import contentJson from "../../content/dist/compiled-content.json";

const content = contentJson as unknown as ContentBundle;

describe("v3 Era Pack (1978·武汉 vs 1998·苏州) simulation & replay", () => {
  const pair = [
    {
      name: "1978·武汉",
      input: {
        gender: "male" as const,
        birthYear: 1978,
        birthMonth: 9,
        birthDay: 1,
        locationId: "wuhan",
        eraPackId: "era-1978-2026",
        featuredStartId: "start_1978_wuhan",
      },
      seed: 197809,
    },
    {
      name: "1998·苏州",
      input: {
        gender: "female" as const,
        birthYear: 1998,
        birthMonth: 9,
        birthDay: 1,
        locationId: "suzhou",
        eraPackId: "era-1978-2026",
        featuredStartId: "start_1998_suzhou",
      },
      seed: 199809,
    },
  ];

  it("runs both Phase 1 locked contrast starts cleanly with key people, stamps, portrait ending, and 100% deterministic replay", () => {
    for (const item of pair) {
      const s = createLife(content, item.input, item.seed);
      expect(s.state.eraPackId).toBe("era-1978-2026");
      expect(s.state.people.length).toBeGreaterThanOrEqual(2);
      expect(s.state.people.some((p) => p.role === "父亲")).toBe(true);
      expect(s.state.people.some((p) => p.role === "母亲")).toBe(true);

      let seenStamps = 0;
      while (!s.state.ended) {
        const out = advanceToNextChoice(s, content);
        if (out.status === "ended") break;
        expect(s.currentSituation?.eraPackId).toBe("era-1978-2026");
        const views = getCurrentChoices(s, content).filter((v) => v.available);
        expect(views.length).toBeGreaterThan(0);
        // 确认不再出现误导性的 32 个月精力文案
        for (const v of views) {
          expect(v.costLabels.some((c) => c.includes("个月精力"))).toBe(false);
        }
        const res = choose(s, content, views[0]!.action.id);
        if (res.topStamps && res.topStamps.length > 0) seenStamps += 1;
      }

      expect(s.state.choiceCount).toBeGreaterThanOrEqual(8);
      expect(seenStamps).toBeGreaterThan(0);
      expect(s.lifeCard).not.toBeNull();
      expect(s.lifeCard!.portrait).toBeDefined();
      expect(s.lifeCard!.portrait!.archetypeTitle.length).toBeGreaterThan(0);
      expect(s.lifeCard!.portrait!.eraEpitaph.length).toBeGreaterThan(0);

      // 100% 确定性回放校验
      const replayed = replay(content, s);
      expect(replayed.lifeCard).toEqual(s.lifeCard);
      expect(replayed.choices).toEqual(s.choices);
      expect(JSON.parse(serializeSession(replayed))).toEqual(JSON.parse(serializeSession(s)));
    }
  });

  it("supports Phase 2 Shenyang 1962 & Chengdu 1988 starts and Phase 3 custom people sync, branch rewind, and fate codes", () => {
    const sy = createLife(
      content,
      {
        gender: "male",
        birthYear: 1962,
        birthMonth: 10,
        birthDay: 1,
        locationId: "shenyang",
        eraPackId: "era-1978-2026",
        featuredStartId: "start_1962_shenyang",
      },
      196210,
    );
    for (let i = 0; i < 4 && !sy.state.ended; i++) {
      const out = advanceToNextChoice(sy, content);
      if (out.status === "ended") break;
      const views = getCurrentChoices(sy, content).filter((v) => v.available);
      choose(sy, content, views[0]!.action.id);
    }
    const nonFate = sy.choices.filter((c) => !c.isFateCard);
    expect(nonFate.length).toBeGreaterThanOrEqual(3);

    // Phase 3 分岔口重来：回到第 1 步，处境 ID 与历史长度必须精确一致
    const rewound = rewindToChoice(content, sy, 1);
    expect(rewound.choices.filter((c) => !c.isFateCard).length).toBe(1);
    expect(rewound.currentSituation?.id).toBe(nonFate[1]!.situationId);

    // Phase 3 命运代码编解码往返
    const stdCode = encodeFateCode(sy);
    const decodedStd = decodeFateCode(stdCode);
    expect(decodedStd?.kind).toBe("standard");
    expect(decodedStd?.birthYear).toBe(1962);
    expect(decodedStd?.locationId).toBe("shenyang");
    expect(decodedStd?.seed).toBe(196210);

    // Phase 3 真·自定义沙盒：父母职业同步写入关键人物系统并接入 Era Pack
    const customSession = createCustomLife(
      content,
      {
        gender: "female",
        birthYear: 1988,
        birthMonth: 9,
        birthDay: 1,
        startingAge: 0,
        locationId: "chengdu",
        familyClass: "middle",
        members: [
          {
            relation: "父亲",
            alive: true,
            health: 78,
            job: "中学教师",
            education: "大专/本科",
            familyClass: "middle",
            closeness: 72,
            support: 75,
            educationAttitude: "support",
            migrationAttitude: "neutral",
            careBurden: "none",
            livingTogether: true,
          },
          {
            relation: "母亲",
            alive: true,
            health: 80,
            job: "医院护士",
            education: "大专/本科",
            familyClass: "middle",
            closeness: 78,
            support: 74,
            educationAttitude: "support",
            migrationAttitude: "neutral",
            careBurden: "none",
            livingTogether: true,
          },
        ],
        tags: ["era:era-1978-2026"],
        flags: ["early_reader"],
        personality: ["好学沉静"],
        worldRules: {
          historyMode: "on",
          projectionsEnabled: true,
          eventDensity: "standard",
          luckBias: "standard",
          resultTransparency: "qualitative",
          videoQuality: "standard",
          audio: "on",
        },
        seed: 198809,
        note: "",
      },
      { lifeMode: "custom", eraPackId: "era-1978-2026" },
    );
    expect(customSession.state.eraPackId).toBe("era-1978-2026");
    expect(customSession.state.people.find((p) => p.id === "father")?.statusTag).toBe("中学教师");
    expect(customSession.state.people.find((p) => p.id === "mother")?.statusTag).toBe("医院护士");
    const customCode = encodeFateCode(customSession);
    const decodedCustom = decodeFateCode(customCode);
    expect(decodedCustom?.kind).toBe("custom");
    expect(decodedCustom?.locationId).toBe("chengdu");
    expect(decodedCustom?.seed).toBe(198809);
  });

  it("Phase 4：民国卷（era-1900-1948）与未来推演卷（era-2027-2060）严格时代隔离且均可走完完整人生", () => {
    const runIsolated = (params: {
      eraPackId: string;
      featuredStartId: string;
      birthYear: number;
      locationId: string;
      seed: number;
    }) => {
      const session = createLife(
        content,
        {
          gender: "female",
          birthYear: params.birthYear,
          birthMonth: 9,
          birthDay: 1,
          locationId: params.locationId,
          eraPackId: params.eraPackId,
          featuredStartId: params.featuredStartId,
        },
        params.seed,
      );
      let steps = 0;
      while (!session.state.ended && steps < 40) {
        const out = advanceToNextChoice(session, content);
        if (out.status === "ended") break;
        expect(session.currentSituation?.eraPackId).toBe(params.eraPackId);
        const choices = getCurrentChoices(session, content);
        const avail = choices.find((c) => c.available) ?? choices[0]!;
        choose(session, content, avail.action.id);
        steps += 1;
      }
      expect(session.state.ended).toBe(true);
      expect(steps).toBeGreaterThanOrEqual(5);
      expect(session.lifeCard?.portrait?.archetypeTitle).toBeTruthy();
      return session;
    };

    const repSession = runIsolated({
      eraPackId: "era-1900-1948",
      featuredStartId: "start_1912_shanghai",
      birthYear: 1912,
      locationId: "shanghai",
      seed: 191209,
    });
    expect(repSession.initialInput.eraPackId).toBe("era-1900-1948");

    const futureSession = runIsolated({
      eraPackId: "era-2027-2060",
      featuredStartId: "start_2027_shanghai",
      birthYear: 2027,
      locationId: "shanghai",
      seed: 202709,
    });
    expect(futureSession.initialInput.eraPackId).toBe("era-2027-2060");
  });
});
