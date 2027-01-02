import { describe, expect, it } from "vitest";
import { createMemoryStorage, loadCollection } from "./storage";
import {
  advance,
  chooseAndAdvance,
  commitLifeFocus,
  content,
  getChoices,
  getEraForecast,
  getTrialProgress,
  getTrialSettlementForSession,
  proceedNextChoice,
  startTrialLife,
} from "./game-service";

describe("v4 service loop (Era Trials, Stances, Life Focus, Relics persistence)", () => {
  it("completes an Era Trial end-to-end, unlocks next trial, and persists earned relics to collection", () => {
    const storage = createMemoryStorage();
    const initialProgress = getTrialProgress(storage);
    // 每章首关默认解锁
    expect(initialProgress.unlockedTrialIds.length).toBe(3);

    const trial1 = content.eraTrials[0]!;
    const trial2 = content.eraTrials[1]!;
    const session = startTrialLife(storage, trial1.id);
    expect(session.state.trialId).toBe(trial1.id);

    advance(session);
    let focusCount = 0;
    let guard = 0;
    while (!session.state.ended && guard++ < 80) {
      if (session.currentSituation) {
        const opts = getChoices(session, session.state.resolveChips > 0 && guard === 2 ? "all_in" : "steady");
        const avail = opts.find((o) => o.available)!;
        const stance = session.state.resolveChips > 0 && guard === 2 ? "all_in" : "steady";
        const res = chooseAndAdvance(storage, session, avail.action.id, stance);
        if (!res.ended && res.offerFocus) {
          const forecast = getEraForecast(session);
          expect(Array.isArray(forecast)).toBe(true);
          commitLifeFocus(storage, session, focusCount % 2 === 0 ? "study" : "rest");
          focusCount += 1;
        }
      }
      if (!session.state.ended) {
        proceedNextChoice(storage, session);
      }
    }

    expect(session.state.ended).toBe(true);
    expect(focusCount).toBeGreaterThanOrEqual(2);

    const settlement = getTrialSettlementForSession(storage, session);
    expect(settlement).not.toBeNull();
    expect(settlement!.trialId).toBe(trial1.id);

    const updatedProgress = getTrialProgress(storage);
    expect(updatedProgress.records[trial1.id]?.attempts).toBe(1);
    if (settlement!.cleared) {
      expect(updatedProgress.records[trial1.id]?.cleared).toBe(true);
      expect(updatedProgress.unlockedTrialIds).toContain(trial2.id);
    }

    const col = loadCollection(storage);
    expect(col.records.length).toBe(1);
    expect(col.unlockedRelicIds.length).toBeGreaterThanOrEqual(1);
  });
});
