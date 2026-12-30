import { describe, expect, it } from "vitest";
import { contentBundle } from "@lifegame/content/browser";
import { createNarrativeDirector, deriveLifeStage } from "../src/index.js";

describe("NarrativeDirector", () => {
  it("prefers stage_enter on stage change, uses action video otherwise, and avoids 3x same video", () => {
    const dir = createNarrativeDirector(contentBundle);
    const action = contentBundle.actions.find((a) => a.id === "act_customs_embrace_new") ?? contentBundle.actions[0]!;
    const outcome = contentBundle.outcomes.find((o) => o.id === action.outcomeIds[0])!;
    const stagePlan = dir.planBeat({
      actionId: action.id,
      outcomeId: outcome.id,
      stageBefore: deriveLifeStage(13),
      stageAfter: deriveLifeStage(15),
      resultSummary: "进入青春阶段",
      age: 15,
      locationId: "shanghai",
      isEnded: false,
    });
    expect(stagePlan.tier).toBe("stage_enter");
    expect(stagePlan.durationMs).toBe(2000);
    expect(stagePlan.subtitleText.length).toBeGreaterThan(0);

    const seen: string[] = [];
    for (let i = 0; i < 20; i++) {
      const p = dir.planBeat({
        actionId: action.id,
        outcomeId: outcome.id,
        stageBefore: "childhood",
        stageAfter: "childhood",
        resultSummary: "日常选择",
        age: 8,
        locationId: "shanghai",
        isEnded: false,
      });
      seen.push(p.videoId);
      const n = seen.length;
      expect(!(n >= 3 && seen[n - 1] === seen[n - 2] && seen[n - 2] === seen[n - 3])).toBe(true);
    }
  });

  it("returns level intro/outro plans from career level data", () => {
    const dir = createNarrativeDirector(contentBundle);
    const lv = contentBundle.careerLevels[1]!;
    expect(dir.planLevelIntro(lv.id).videoId).toBe(lv.introVideoId);
    expect(dir.planLevelOutro(lv.id, "关卡结算").videoId).toBe(lv.outroVideoId);
  });
});
