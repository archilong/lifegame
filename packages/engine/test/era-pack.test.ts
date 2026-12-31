import { describe, expect, it } from "vitest";
import type { ContentBundle } from "@lifegame/schema";
import {
  advanceToNextChoice,
  choose,
  createLife,
  getCurrentChoices,
  replay,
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
});
