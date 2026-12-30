import { describe, expect, it } from "vitest";
import { loadAndValidateContent } from "../src/content-loader.js";
import { deepValidateContent } from "../src/validator.js";
import type { ContentBundle } from "@lifegame/schema";
function baseBundle(): ContentBundle {
  return structuredClone(loadAndValidateContent().bundle);
}
describe("content validator catches invalid content", () => {
  it("accepts the real content bundle with 0 errors", () => {
    const b = baseBundle();
    const res = deepValidateContent(b);
    expect(res.errors).toEqual([]);
    expect(res.unreachableSituations).toEqual([]);
    expect(res.unreachableEndings).toEqual([]);
  });
  it("detects broken action/outcome references", () => {
    const b = baseBundle();
    b.situations[8]!.actionIds.push("non_existent_action");
    b.actions.find((a) => a.id === b.situations[8]!.actionIds[0])!.outcomeIds.push("missing_outcome");
    const res = deepValidateContent(b);
    expect(res.errors.some((e) => e.includes("non_existent_action"))).toBe(true);
    expect(res.errors.some((e) => e.includes("missing_outcome"))).toBe(true);
  });
  it("detects unmarked future events and unsourced history events", () => {
    const b = baseBundle();
    b.worldEvents.push({
      id: "future_bad",
      name: "未标记未来",
      start: "2035",
      precision: "year",
      scope: "national",
      eraTags: [],
      environment: { mods: {}, riskBias: 0 },
      isProjection: false,
      sources: [],
      text: "未来",
    });
    b.worldEvents.push({
      id: "history_bad",
      name: "无来源历史",
      start: "1950",
      precision: "year",
      scope: "national",
      eraTags: [],
      environment: { mods: {}, riskBias: 0 },
      isProjection: false,
      sources: [],
      text: "过去",
    });
    const res = deepValidateContent(b);
    expect(res.errors.some((e) => e.includes("未来事件未标记推演"))).toBe(true);
    expect(res.errors.some((e) => e.includes("历史事件无来源"))).toBe(true);
  });
  it("detects unreachable situation due to impossible year/age window", () => {
    const b = baseBundle();
    b.situations.push({
      id: "impossible_window",
      kind: "choice",
      title: "不可能窗口",
      conditions: [
        { op: "yearGte", value: 1950 },
        { op: "yearLte", value: 1955 },
        { op: "ageGte", value: 20 },
        { op: "ageLte", value: 25 },
      ],
      weight: 10,
      cooldownMonths: 12,
      maxPerLife: 1,
      minGapMonths: 24,
      bypassGap: false,
      textVariants: [{ text: "测试" }],
      actionIds: [b.actions[0]!.id, b.actions[1]!.id],
    });
    const res = deepValidateContent(b);
    expect(res.unreachableSituations.some((s) => s.includes("impossible_window"))).toBe(true);
  });
  it("detects unreachable endings referencing never-set flags", () => {
    const b = baseBundle();
    b.endings.push({
      id: "impossible_ending",
      title: "不可达结局",
      priority: 500,
      conditions: [{ op: "flagSet", flag: "flag_never_set_anywhere" }],
      summary: "x",
      epitaph: "x",
    });
    const res = deepValidateContent(b);
    expect(res.unreachableEndings).toContain("impossible_ending");
  });
  it("detects missing, dangling, over-length or wrong-narration transition videos", () => {
    const missing = baseBundle();
    delete missing.actions[0]!.transitionVideoId;
    expect(deepValidateContent(missing).errors.some((e) => e.includes("缺少 transitionVideoId"))).toBe(
      true,
    );

    const dangling = baseBundle();
    dangling.actions[0]!.transitionVideoId = "tv_missing";
    expect(
      deepValidateContent(dangling).errors.some((e) => e.includes("不存在的视频 tv_missing")),
    ).toBe(true);

    const badDuration = baseBundle();
    badDuration.transitionVideos[0]!.durationMs = 5000;
    expect(deepValidateContent(badDuration).errors.some((e) => e.includes("时长"))).toBe(true);

    const badNarration = baseBundle();
    badNarration.transitionVideos[0]!.narrationText = "短";
    expect(deepValidateContent(badNarration).errors.some((e) => e.includes("旁白汉字数"))).toBe(true);
  });
});
