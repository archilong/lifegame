import { describe, expect, it } from "vitest";
import type { ContentBundle, Situation } from "@lifegame/schema";
import { ContentBundleSchema } from "@lifegame/schema";
import {
  advanceToNextChoice,
  choose,
  createLife,
  deserializeSession,
  getCurrentChoices,
  replay,
  serializeSession,
  settleChoiceInternal,
} from "../src/index.js";
import { evaluateCondition } from "../src/conditions.js";
import { applyTagChanges } from "../src/tags.js";

function buildMiniContent(): ContentBundle {
  const raw = {
    contentVersion: "test-1",
    birthYears: [1978, 2008],
    locations: [
      {
        id: "shanghai",
        name: "上海",
        province: "上海",
        description: "沪上人家",
        profiles: [
          {
            eraStart: 1900,
            eraEnd: 2100,
            archiveName: "上海里弄",
            tier: "urban",
            costIndex: 80,
            regionMods: { knowledge: 1, wealth: 1 },
            familyWeights: { poor: 20, modest: 40, middle: 30, well_off: 10 },
          },
        ],
      },
      {
        id: "lanzhou",
        name: "兰州",
        province: "甘肃",
        description: "黄河岸",
        profiles: [
          {
            eraStart: 1900,
            eraEnd: 2100,
            archiveName: "兰州河谷",
            tier: "urban",
            costIndex: 50,
            regionMods: { health: 1, knowledge: -1 },
            familyWeights: { poor: 35, modest: 40, middle: 20, well_off: 5 },
          },
        ],
      },
    ],
    worldEvents: [
      {
        id: "reform",
        name: "改革开放",
        start: "1978",
        end: "1991",
        precision: "year",
        scope: "national",
        eraTags: ["reform"],
        environment: { mods: { spirit: 1 }, riskBias: 0 },
        isProjection: false,
        sources: ["中共中央关于经济体制改革的决定"],
        text: "改革春风吹遍城乡。",
      },
    ],
    situations: [
      {
        id: "fate1",
        kind: "fate",
        title: "幼年启蒙",
        conditions: [{ op: "ageLte", value: 6 }],
        weight: 10,
        cooldownMonths: 6,
        maxPerLife: 3,
        minGapMonths: 6,
        textVariants: [{ text: "童年的小事影响深远。" }],
        actionIds: ["fa1", "fa2"],
      },
      {
        id: "school",
        kind: "choice",
        title: "求学分岔",
        conditions: [{ op: "ageGte", value: 6 }],
        weight: 10,
        cooldownMonths: 20,
        maxPerLife: 6,
        minGapMonths: 14,
        textVariants: [{ text: "到了继续求学还是早些谋生的关口。" }],
        actionIds: ["study", "work", "gated"],
      },
    ] satisfies Situation[],
    actions: [
      {
        id: "fa1",
        label: "读书认字",
        hintType: "safe",
        costs: {},
        requirements: [],
        riskJitter: 1,
        outcomeIds: ["o_fa1"],
      },
      {
        id: "fa2",
        label: "户外撒欢",
        hintType: "safe",
        costs: { health: 1 },
        requirements: [],
        riskJitter: 1,
        outcomeIds: ["o_fa2"],
      },
      {
        id: "study",
        label: "继续读书",
        hintType: "confident",
        costs: { wealth: -3 },
        requirements: [],
        riskJitter: 2,
        outcomeIds: ["o_study"],
      },
      {
        id: "work",
        label: "进厂做工",
        hintType: "costly",
        costs: { health: -4, wealth: 6 },
        requirements: [],
        riskJitter: 2,
        outcomeIds: ["o_work"],
      },
      {
        id: "gated",
        label: "出国留学",
        hintType: "risky",
        costs: { wealth: -20 },
        requirements: [{ op: "attrGte", attr: "knowledge", value: 80 }],
        unavailableReason: "需要学识 ≥ 80",
        riskJitter: 4,
        outcomeIds: ["o_study"],
      },
    ],
    outcomes: [
      {
        id: "o_fa1",
        weight: 1,
        conditions: [],
        effects: {
          add: { knowledge: 6 },
          setFlags: ["self_taught"],
          setTags: [],
          removeTags: [],
          clearFlags: [],
        },
        delayed: [
          {
            delayMonths: 24,
            conditions: [],
            effects: {
              add: { knowledge: 5 },
              setTags: [],
              removeTags: [],
              setFlags: [],
              clearFlags: [],
            },
            note: "早年认下的字让后来的学习顺了许多。",
          },
        ],
        textVariants: [{ text: "你早早认得了不少字。" }],
        attributionNote: "启蒙环境打下基础",
        milestoneScore: 20,
      },
      {
        id: "o_fa2",
        weight: 1,
        conditions: [],
        effects: {
          add: { health: 5, spirit: 3 },
          setTags: [],
          removeTags: [],
          setFlags: [],
          clearFlags: [],
        },
        delayed: [],
        textVariants: [{ text: "在弄堂和田埂间跑得满头大汗。" }],
        attributionNote: "童年天性",
        milestoneScore: 5,
      },
      {
        id: "o_study",
        weight: 1,
        conditions: [],
        effects: {
          add: { knowledge: 10, spirit: 2 },
          setTags: ["edu:senior"],
          removeTags: [],
          setFlags: [],
          clearFlags: [],
        },
        delayed: [],
        textVariants: [
          {
            text: "若在上海或时代支持下更有机会",
            conditions: [{ op: "locationIn", values: ["shanghai"] }],
          },
          { text: "寒窗数年终于有了收获。" },
        ],
        attributionNote: "学识积累",
        milestoneScore: 18,
      },
      {
        id: "o_work",
        weight: 1,
        conditions: [],
        effects: {
          add: { knowledge: 2 },
          setTags: ["job:factory"],
          removeTags: [],
          setFlags: ["early_worker"],
          clearFlags: [],
        },
        delayed: [],
        textVariants: [{ text: "机器轰鸣声中挣到了第一份工资。" }],
        attributionNote: "体力与时代",
        milestoneScore: 15,
      },
    ],
    endings: [
      {
        id: "early_death",
        title: "英年早逝",
        priority: 100,
        conditions: [{ op: "attrLte", attr: "health", value: 0 }],
        summary: "健康耗尽。",
        epitaph: "人生无常。",
      },
      {
        id: "scholar",
        title: "书香一生",
        priority: 10,
        conditions: [{ op: "attrGte", attr: "knowledge", value: 40 }],
        summary: "读书改变了命运。",
        epitaph: "腹有诗书气自华。",
      },
      {
        id: "ordinary",
        title: "平凡一生",
        priority: 0,
        conditions: [],
        summary: "平淡真实地过完了这一生。",
        epitaph: "人间烟火最动人。",
      },
    ],
  };
  return ContentBundleSchema.parse(raw);
}

describe("engine core", () => {
  it("creates life with deterministic family and 3-5 fate cards", () => {
    const content = buildMiniContent();
    const s1 = createLife(
      content,
      { gender: "female", birthYear: 1978, birthMonth: 5, birthDay: 12, locationId: "shanghai" },
      12345,
    );
    const s2 = createLife(
      content,
      { gender: "female", birthYear: 1978, birthMonth: 5, birthDay: 12, locationId: "shanghai" },
      12345,
    );
    expect(serializeSession(s1)).toBe(serializeSession(s2));
    expect(s1.state.fateTargetCount).toBeGreaterThanOrEqual(3);
    expect(s1.state.fateTargetCount).toBeLessThanOrEqual(5);
  });

  it("advances 0-6 automatically via fate cards and stops at age >= 6 choice", () => {
    const content = buildMiniContent();
    const s = createLife(
      content,
      { gender: "male", birthYear: 1978, birthMonth: 1, birthDay: 1, locationId: "shanghai" },
      7,
    );
    const out = advanceToNextChoice(s, content);
    expect(out.status).toBe("choice");
    expect(s.state.age).toBe(6);
    expect(s.state.fateCardCount).toBeGreaterThanOrEqual(3);
    expect(s.state.fateCardCount).toBeLessThanOrEqual(5);
    expect(s.currentSituation?.kind).toBe("choice");
  });

  it("reports unavailable reason for gated actions and rejects choosing them", () => {
    const content = buildMiniContent();
    const s = createLife(
      content,
      { gender: "male", birthYear: 1978, birthMonth: 1, birthDay: 1, locationId: "shanghai" },
      7,
    );
    advanceToNextChoice(s, content);
    const views = getCurrentChoices(s, content);
    const gated = views.find((v) => v.action.id === "gated")!;
    expect(gated.available).toBe(false);
    expect(gated.unavailableReason).toContain("80");
    expect(() => choose(s, content, "gated")).toThrow(/不可选/);
  });

  it("reproduces identical runs and save/resume mid-life matches continuous play", () => {
    const content = buildMiniContent();
    const input = {
      gender: "female" as const,
      birthYear: 1978,
      birthMonth: 3,
      birthDay: 8,
      locationId: "lanzhou",
    };
    const policy = (s: ReturnType<typeof createLife>, stepIndex: number) => {
      advanceToNextChoice(s, content);
      if (s.currentSituation) {
        const avail = getCurrentChoices(s, content).filter((v) => v.available);
        choose(s, content, avail[(stepIndex * 7 + 4242) % avail.length]!.action.id);
      }
    };
    const continuous = createLife(content, input, 4242);
    for (let step = 0; step < 14 && !continuous.state.ended; step++) policy(continuous, step);
    const checkpoint = deserializeSession(serializeSession(continuous));
    while (!continuous.state.ended) {
      policy(continuous, continuous.state.choiceCount);
    }
    const resumed = deserializeSession(serializeSession(checkpoint));
    while (!resumed.state.ended) {
      policy(resumed, resumed.state.choiceCount);
    }
    expect(serializeSession(resumed)).toBe(serializeSession(continuous));
    expect(continuous.lifeCard).not.toBeNull();

    const partial = createLife(content, input, 4242);
    for (let step = 0; step < 8; step++) policy(partial, step);
    const replayed = replay(content, partial);
    expect(replayed.state.currentMonthIndex).toBe(partial.state.currentMonthIndex);
    expect(replayed.state.attrs).toEqual(partial.state.attrs);
    expect(replayed.choices).toEqual(partial.choices);
  });

  it("same action in different locations produces different region attribution", () => {
    const content = buildMiniContent();
    const sh = createLife(
      content,
      { gender: "male", birthYear: 1978, birthMonth: 6, birthDay: 1, locationId: "shanghai" },
      99,
    );
    const lz = createLife(
      content,
      { gender: "male", birthYear: 1978, birthMonth: 6, birthDay: 1, locationId: "lanzhou" },
      99,
    );
    advanceToNextChoice(sh, content);
    advanceToNextChoice(lz, content);
    const school = content.situations.find((x) => x.id === "school")!;
    sh.currentSituation = school;
    lz.currentSituation = school;
    const rSh = choose(sh, content, "study");
    const rLz = choose(lz, content, "study");
    expect(rSh.attribution.region.value).toBeGreaterThan(rLz.attribution.region.value);
  });

  it("evaluates causeOfDeathIs natural vs health-depleted correctly", () => {
    const content = buildMiniContent();
    const s = createLife(
      content,
      { gender: "female", birthYear: 1937, birthMonth: 1, birthDay: 1, locationId: "lanzhou" },
      55,
    );
    s.state.alive = false;
    s.state.ended = true;
    s.state.attrs.health = 28;
    s.state.causeOfDeath = "寿终正寝";
    expect(evaluateCondition({ op: "causeOfDeathIs", value: "natural" }, s.state)).toBe(true);
    expect(evaluateCondition({ op: "causeOfDeathIs", value: "health" }, s.state)).toBe(false);

    s.state.attrs.health = 0;
    s.state.causeOfDeath = "健康耗尽，因病离世";
    expect(evaluateCondition({ op: "causeOfDeathIs", value: "natural" }, s.state)).toBe(false);
    expect(evaluateCondition({ op: "causeOfDeathIs", value: "health" }, s.state)).toBe(true);

    // 仍存活时不应被判定为已寿终或病逝
    s.state.alive = true;
    s.state.ended = false;
    s.state.attrs.health = 0;
    expect(evaluateCondition({ op: "causeOfDeathIs", value: "health" }, s.state)).toBe(false);
  });

  it("applies diminishing returns on positive attribute growth above 70 and 85", () => {
    const content = buildMiniContent();
    const school = content.situations.find((x) => x.id === "school")!;
    const study = content.actions.find((x) => x.id === "study")!;

    const low = createLife(
      content,
      { gender: "male", birthYear: 1978, birthMonth: 3, birthDay: 1, locationId: "lanzhou" },
      321,
    );
    const high = createLife(
      content,
      { gender: "male", birthYear: 1978, birthMonth: 3, birthDay: 1, locationId: "lanzhou" },
      321,
    );
    // 通过 study 加学识：固定同种子保持运气与修正项一致，比较 50 与 88 的起始学识增量
    low.state.attrs.knowledge = 50;
    high.state.attrs.knowledge = 88;
    const rLow = settleChoiceInternal(low, content, school, study, false);
    const rHigh = settleChoiceInternal(high, content, school, study, false);
    expect(rLow.finalDelta.knowledge!).toBeGreaterThan(rHigh.finalDelta.knowledge!);
    expect(high.state.attrs.knowledge).toBeLessThanOrEqual(100);
  });

  it("keeps career history tags when job tag changes to retired", () => {
    const first = applyTagChanges([], ["job:factory", "career:factory"], []);
    expect(first.tags).toContain("job:factory");
    expect(first.tags).toContain("career:factory");
    const retired = applyTagChanges(first.tags, ["job:retired"], []);
    expect(retired.tags).not.toContain("job:factory");
    expect(retired.tags).toContain("job:retired");
    expect(retired.tags).toContain("career:factory");
  });
});
