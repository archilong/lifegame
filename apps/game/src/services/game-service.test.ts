import { describe, expect, it } from "vitest";
import { createMemoryStorage, loadSession, loadCollection, saveSession } from "./storage";
import {
  startNewLife,
  advance,
  chooseAndAdvance,
  proceedNextChoice,
  content,
} from "./game-service";
describe("game service offline loop (open -> save -> choose -> settle -> collection -> replay)", () => {
  it("completes full loop for all 4 slice start combinations with local persistence", () => {
    for (const birthYear of [1978, 2008]) {
      for (const locationId of ["shanghai", "lanzhou"]) {
        for (const gender of ["male", "female"] as const) {
          const storage = createMemoryStorage();
          const s = startNewLife(
            storage,
            { gender, birthYear, birthMonth: 7, birthDay: 10, locationId },
            8888 + birthYear,
          );
          const init = advance(s);
          saveSession(storage, s);
          expect(init.fateCards.length).toBeGreaterThanOrEqual(3);
          expect(init.fateCards.length).toBeLessThanOrEqual(5);
          expect(s.state.age).toBeGreaterThanOrEqual(6);
          const restored = loadSession(storage)!;
          expect(restored.state.currentMonth).toBe(s.state.currentMonth);
          let steps = 0;
          while (!s.state.ended && steps < 120) {
            steps++;
            if (s.currentSituation) {
              chooseAndAdvance(storage, s, s.currentSituation.actionIds[0]!);
            }
            if (s.state.ended) break;
            proceedNextChoice(storage, s);
          }
          expect(s.lifeCard).not.toBeNull();
          const col = loadCollection(storage);
          expect(col.records.length).toBe(1);
          expect(col.unlockedEndingIds).toContain(s.lifeCard!.endingId);
          expect(col.startCards[0]!.played).toBe(1);
          // 人生卡含三个转折点与归因摘要
          expect(s.lifeCard!.turningPoints.length).toBe(3);
          expect(Object.keys(s.lifeCard!.attributionSummary).length).toBe(5);
          // 重复结局再次记录也不覆盖旧记录
          const second = startNewLife(
            storage,
            { gender, birthYear, birthMonth: 7, birthDay: 10, locationId },
            8888 + birthYear,
          );
          advance(second);
          while (!second.state.ended) {
            if (second.currentSituation)
              chooseAndAdvance(storage, second, second.currentSituation.actionIds[0]!);
            if (!second.state.ended) proceedNextChoice(storage, second);
          }
          expect(loadCollection(storage).records.length).toBe(2);
          expect(content.birthYears.length).toBe(10);
        }
      }
    }
  });
});
