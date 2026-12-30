import { describe, expect, it } from "vitest";
import { createMemoryStorage, loadCampaignProgress, loadCollection } from "./storage";
import { createDefaultCustomConfig } from "./custom-presets";
import {
  content,
  startCustomLife,
  startCareerLevel,
  advance,
  chooseAndAdvance,
  proceedNextChoice,
  getChoices,
} from "./game-service";

function playOut(storage: ReturnType<typeof createMemoryStorage>, session: ReturnType<typeof startCustomLife>) {
  advance(session);
  let guard = 0;
  while (!session.state.ended && guard++ < 160) {
    if (session.currentSituation) {
      const v = getChoices(session).find((x) => x.available)!;
      chooseAndAdvance(storage, session, v.action.id);
    }
    if (!session.state.ended) proceedNextChoice(storage, session);
  }
  if (!session.state.ended) proceedNextChoice(storage, session);
}

describe("custom and career mode service isolation", () => {
  it("custom life never writes career progress or achievements", () => {
    const storage = createMemoryStorage();
    const cfg = createDefaultCustomConfig(77777);
    const s = startCustomLife(storage, cfg, { lifeMode: "custom" });
    playOut(storage, s);
    expect(s.lifeCard?.lifeMode).toBe("custom");
    const progress = loadCampaignProgress(storage, content.careerLevels[0]!.id);
    expect(progress.completedLevelIds).toEqual([]);
    expect(progress.unlockedLevelIds).toEqual([content.careerLevels[0]!.id]);
    expect(progress.unlockedAchievementIds).toEqual([]);
    expect(loadCollection(storage).records[0]!.card.lifeMode).toBe("custom");
  });

  it("any ending of level 1 unlocks level 2 and keeps achievements on replay", () => {
    const storage = createMemoryStorage();
    const lv1 = content.careerLevels[0]!;
    const { session } = startCareerLevel(storage, lv1.id);
    playOut(storage, session);
    const p1 = loadCampaignProgress(storage, lv1.id);
    expect(p1.completedLevelIds).toContain(lv1.id);
    expect(p1.unlockedLevelIds).toContain(content.careerLevels[1]!.id);
    const achCount = p1.unlockedAchievementIds.length;
    expect(achCount).toBeGreaterThanOrEqual(1);
    const { session: replayed } = startCareerLevel(storage, lv1.id);
    playOut(storage, replayed);
    const p2 = loadCampaignProgress(storage, lv1.id);
    expect(p2.unlockedAchievementIds.length).toBeGreaterThanOrEqual(achCount);
  });
});
