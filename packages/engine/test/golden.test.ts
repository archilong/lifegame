import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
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

describe("golden replay with vertical slice content", () => {
  const cases = [
    { gender: "male" as const, birthYear: 1978, birthMonth: 9, birthDay: 15, locationId: "shanghai", seed: 1001 },
    { gender: "female" as const, birthYear: 1978, birthMonth: 2, birthDay: 3, locationId: "lanzhou", seed: 2002 },
    { gender: "male" as const, birthYear: 2008, birthMonth: 11, birthDay: 22, locationId: "shanghai", seed: 3003 },
    { gender: "female" as const, birthYear: 2008, birthMonth: 7, birthDay: 30, locationId: "lanzhou", seed: 4004 },
  ];

  it("all 4 slice combos finish a full life and match golden snapshots + replay", () => {
    const summaries: Record<string, unknown> = {};
    for (const c of cases) {
      const { seed, ...input } = c;
      const s = createLife(content, input, seed);
      while (!s.state.ended) {
        const out = advanceToNextChoice(s, content);
        if (out.status === "ended") break;
        const views = getCurrentChoices(s, content).filter((v) => v.available);
        expect(views.length).toBeGreaterThan(0);
        const idx = (s.state.choiceCount * 7 + seed) % views.length;
        choose(s, content, views[idx]!.action.id);
      }
      expect(s.lifeCard).not.toBeNull();
      summaries[`${input.birthYear}-${input.locationId}-${input.gender}`] = {
        seed,
        birthDate: s.lifeCard!.birthDate,
        deathDate: s.lifeCard!.deathDate,
        age: s.state.age,
        choiceCount: s.state.choiceCount,
        fateCardCount: s.state.fateCardCount,
        endingId: s.lifeCard!.endingId,
        finalAttrs: s.state.attrs,
      };
      const replayed = replay(content, s);
      expect(replayed.lifeCard).toEqual(s.lifeCard);
      expect(replayed.choices).toEqual(s.choices);
      expect(JSON.parse(serializeSession(replayed))).toEqual(JSON.parse(serializeSession(s)));
    }
    const goldenPath = path.resolve(__dirname, "golden-snapshot.json");
    if (!existsSync(goldenPath)) {
      mkdirSync(path.dirname(goldenPath), { recursive: true });
      writeFileSync(goldenPath, JSON.stringify(summaries, null, 2) + "\n", "utf-8");
    }
    const golden = JSON.parse(readFileSync(goldenPath, "utf-8"));
    expect(summaries).toEqual(golden);
  });
});
