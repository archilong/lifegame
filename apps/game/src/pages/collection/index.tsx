import { useEffect, useMemo, useState } from "react";
import Taro from "@tarojs/taro";
import type { ChallengeProgressData, CollectionData } from "@lifegame/schema";
import { content, getAllRelics, getTrialProgress } from "../../services/game-service";
import { loadCollection } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
import { playSfx } from "../../services/sfx-service";

type SavedRunItem = CollectionData["records"][number];
type CityFilter = "all" | "wuhan" | "suzhou" | "shenyang" | "chengdu" | "shanghai" | "beijing";
type ViewMode = "archive" | "compare" | "relics" | "badges";

const CITY_TABS: Array<{ key: CityFilter; label: string; startId?: string }> = [
  { key: "all", label: "全部" },
  { key: "wuhan", label: "武汉", startId: "start_1978_wuhan" },
  { key: "suzhou", label: "苏州", startId: "start_1998_suzhou" },
  { key: "shenyang", label: "沈阳", startId: "start_1962_shenyang" },
  { key: "chengdu", label: "成都", startId: "start_1988_chengdu" },
  { key: "shanghai", label: "上海", startId: "start_1912_shanghai" },
  { key: "beijing", label: "北平", startId: "start_1926_beiping" },
];

const ATTR_ORDER: Array<{ key: string; label: string }> = [
  { key: "era", label: "时代" },
  { key: "region", label: "地方" },
  { key: "family", label: "家庭" },
  { key: "accumulation", label: "积累" },
  { key: "luck", label: "时运" },
];

interface EraBadgeItem {
  id: string;
  seal: string;
  title: string;
  desc: string;
  unlocked: boolean;
  progressText: string;
}

function getAttrPercent(run: SavedRunItem, category: string): number {
  const found = run.card.portrait?.topAttributions?.find((a) => a.category === category);
  return found ? found.percent : 20;
}

function computeEraBadges(
  runs: SavedRunItem[],
  trialProgress: ChallengeProgressData | null,
  unlockedRelicCount: number,
): EraBadgeItem[] {
  const uniqueCities = new Set(runs.map((r) => r.record.initialInput.locationId));
  const eraKinds = new Set(
    runs.map((r) => {
      const y = r.record.initialInput.birthYear;
      if (y <= 1948) return "republic";
      if (y >= 2027) return "future";
      return "reform";
    }),
  );
  const clearedTrials = trialProgress
    ? Object.values(trialProgress.records).filter((r) => r.cleared).length
    : 0;
  const totalTrialStars = trialProgress
    ? Object.values(trialProgress.records).reduce((s, r) => s + r.bestStars, 0)
    : 0;
  const anyFullStarChapter = trialProgress
    ? content.trialChapters.some((ch) =>
        ch.trialIds.every((tid) => (trialProgress.records[tid]?.bestStars ?? 0) >= 3),
      )
    : false;

  return [
    {
      id: "first_door",
      seal: "启",
      title: "初推时代门",
      desc: "完整走完第一段时代人生并收入档案",
      unlocked: runs.length >= 1,
      progressText: `${Math.min(runs.length, 1)}/1`,
    },
    {
      id: "trial_first_clear",
      seal: "试",
      title: "试炼初捷",
      desc: "在「时代闯关 · 命运试炼」中通关任意一关",
      unlocked: clearedTrials >= 1,
      progressText: `${Math.min(clearedTrials, 1)}/1 关`,
    },
    {
      id: "trial_chapter_master",
      seal: "印",
      title: "一章满星",
      desc: "在任意一个时代试炼章节中点亮全部朱砂星印",
      unlocked: anyFullStarChapter,
      progressText: anyFullStarChapter ? "已点亮" : `★ ${totalTrialStars}/27`,
    },
    {
      id: "trial_all_clear",
      seal: "破",
      title: "全卷破局",
      desc: "通关全部 9 大时代试炼关卡",
      unlocked: clearedTrials >= content.eraTrials.length,
      progressText: `${clearedTrials}/${content.eraTrials.length} 关`,
    },
    {
      id: "relic_collector",
      seal: "物",
      title: "岁月行囊",
      desc: "累计收集至少 6 枚不同的人生信物",
      unlocked: unlockedRelicCount >= 6,
      progressText: `${Math.min(unlockedRelicCount, 6)}/6 枚`,
    },
    {
      id: "dual_cities",
      seal: "照",
      title: "双城对照者",
      desc: "在至少两座不同城市留下人生印记",
      unlocked: uniqueCities.size >= 2,
      progressText: `${Math.min(uniqueCities.size, 2)}/2 城`,
    },
    {
      id: "cross_era",
      seal: "纪",
      title: "跨代见证人",
      desc: "亲历两个及以上不同时代卷的命运脉络",
      unlocked: eraKinds.size >= 2,
      progressText: `${Math.min(eraKinds.size, 2)}/2 卷`,
    },
    {
      id: "era_future",
      seal: "智",
      title: "智纪行者",
      desc: "走完一段 2027+ 未来推演卷人生",
      unlocked: eraKinds.has("future"),
      progressText: eraKinds.has("future") ? "已点亮" : "未点亮",
    },
  ];
}

export default function CollectionPage() {
  const [data, setData] = useState<CollectionData | null>(null);
  const [trialProgress, setTrialProgress] = useState<ChallengeProgressData | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("archive");
  const [cityFilter, setCityFilter] = useState<CityFilter>("all");
  const [leftId, setLeftId] = useState<string>("");
  const [rightId, setRightId] = useState<string>("");

  useEffect(() => {
    const col = loadCollection(platformStorage);
    setData(col);
    setTrialProgress(getTrialProgress(platformStorage));
    if (col.records.length >= 2) {
      const first = col.records[0]!;
      const diffCity = col.records.find(
        (r) =>
          r.id !== first.id &&
          r.record.initialInput.locationId !== first.record.initialInput.locationId,
      );
      setLeftId(first.id);
      setRightId((diffCity ?? col.records[1]!).id);
    }
  }, []);

  const allRuns = data?.records ?? [];
  const unlockedRelics = useMemo(() => new Set(data?.unlockedRelicIds ?? []), [data]);
  const allRelics = useMemo(() => getAllRelics(), []);

  const filteredRuns = useMemo(() => {
    if (cityFilter === "all") return allRuns;
    return allRuns.filter((r) => r.record.initialInput.locationId === cityFilter);
  }, [allRuns, cityFilter]);

  const badges = useMemo(
    () => computeEraBadges(allRuns, trialProgress, unlockedRelics.size),
    [allRuns, trialProgress, unlockedRelics.size],
  );
  const unlockedBadgeCount = badges.filter((b) => b.unlocked).length;

  const leftRun = allRuns.find((r) => r.id === leftId) ?? allRuns[0] ?? null;
  const rightRun = allRuns.find((r) => r.id === rightId) ?? allRuns[1] ?? null;
  const activeTabMeta = CITY_TABS.find((t) => t.key === cityFilter);

  return (
    <div className="stage-shell">
      <div className="stage-frame">
        <div className="setup-layout">
          <div className="setup-header">
            <button
              type="button"
              className="hud-pill"
              onClick={() => {
                playSfx("tap");
                Taro.navigateBack().catch(() => Taro.reLaunch({ url: "/pages/index/index" }));
              }}
            >
              ← 返回
            </button>
            <div className="setup-header__title">岁月图鉴</div>
            <div style={{ fontSize: 13, color: "#d5ab63" }}>
              {viewMode === "relics"
                ? `信物 ${unlockedRelics.size}/${allRelics.length}`
                : viewMode === "badges"
                  ? `印记 ${unlockedBadgeCount}/${badges.length}`
                  : `共 ${allRuns.length} 段人生`}
            </div>
          </div>

          <div className="pair-switcher pair-switcher--4">
            <button
              type="button"
              className={`pair-tab ${viewMode === "archive" ? "pair-tab--active" : ""}`}
              onClick={() => {
                playSfx("tap");
                setViewMode("archive");
              }}
            >
              档案库
            </button>
            <button
              type="button"
              className={`pair-tab ${viewMode === "compare" ? "pair-tab--active" : ""}`}
              onClick={() => {
                playSfx("tap");
                setViewMode("compare");
              }}
            >
              双卷对照
            </button>
            <button
              type="button"
              className={`pair-tab ${viewMode === "relics" ? "pair-tab--active" : ""}`}
              onClick={() => {
                playSfx("tap");
                setViewMode("relics");
              }}
            >
              信物图鉴
            </button>
            <button
              type="button"
              className={`pair-tab ${viewMode === "badges" ? "pair-tab--active" : ""}`}
              onClick={() => {
                playSfx("tap");
                setViewMode("badges");
              }}
            >
              时代印记
            </button>
          </div>

          <div className="journal-book" style={{ maxWidth: "100%", maxHeight: "100%", flex: 1 }}>
            <div className="journal-page" style={{ flex: 1 }}>
              {viewMode === "archive" ? (
                <>
                  <div className="city-filter-row">
                    {CITY_TABS.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        className={`city-chip ${cityFilter === t.key ? "city-chip--active" : ""}`}
                        onClick={() => {
                          playSfx("tap");
                          setCityFilter(t.key);
                        }}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {filteredRuns.length === 0 ? (
                    <div className="person-row">
                      <div className="person-row__note">
                        {cityFilter === "all"
                          ? "你还没有走完第一段人生，推开一扇年代之门或开启时代试炼吧。"
                          : `尚未体验 ${activeTabMeta?.label ?? ""} 的时代人生档案。`}
                      </div>
                      <button
                        type="button"
                        className="btn-dossier-primary"
                        style={{ marginTop: 8 }}
                        onClick={() =>
                          Taro.navigateTo({
                            url: `/pages/setup/index${activeTabMeta?.startId ? `?startId=${activeTabMeta.startId}` : ""}`,
                          })
                        }
                      >
                        去推开{activeTabMeta?.startId ? ` ${activeTabMeta.label} ` : "新年代"}的门
                      </button>
                    </div>
                  ) : (
                    filteredRuns.slice(0, 20).map((r) => (
                      <div className="person-row" key={r.id}>
                        <div className="person-row__top">
                          <span>{r.card.portrait?.archetypeTitle ?? r.card.title}</span>
                          <span className="person-bond-pill">{r.card.locationName}</span>
                        </div>
                        <div style={{ fontSize: 12, color: "#7a6a5a" }}>
                          {r.card.birthDate} — {r.card.deathDate} · 共 {r.card.choiceCount} 幕
                          {(r.card.relicIds?.length ?? 0) > 0
                            ? ` · 凝聚 ${r.card.relicIds!.length} 枚信物`
                            : ""}
                        </div>
                        <div className="person-row__note">{r.card.epitaph}</div>
                      </div>
                    ))
                  )}
                </>
              ) : viewMode === "relics" ? (
                <>
                  <div className="person-row__note" style={{ marginBottom: 4 }}>
                    16 枚跨时代「人生信物」：单局达成条件自动凝聚，在后续抉择中真实改写天平势能与结算收益。
                  </div>
                  <div className="badge-grid">
                    {allRelics.map((relic) => {
                      const got = unlockedRelics.has(relic.id);
                      return (
                        <div
                          key={relic.id}
                          className={`era-badge-card ${got ? "era-badge-card--unlocked" : ""}`}
                        >
                          <div className="era-badge-card__top">
                            <div className="era-badge-seal">{relic.seal}</div>
                            <span className="era-badge-progress">
                              {got
                                ? relic.rarity === "legend"
                                  ? "传世"
                                  : "已收录"
                                : "未凝聚"}
                            </span>
                          </div>
                          <div className="era-badge-title">{relic.name}</div>
                          <div className="era-badge-desc">
                            {got ? relic.effectSummary : `线索：${relic.unlockHint}`}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : viewMode === "badges" ? (
                <>
                  <div className="person-row__note" style={{ marginBottom: 4 }}>
                    记录你在时代试炼、跨城对照与信物行囊中留下的岁月印记。
                  </div>
                  <div className="badge-grid">
                    {badges.map((b) => (
                      <div
                        key={b.id}
                        className={`era-badge-card ${b.unlocked ? "era-badge-card--unlocked" : ""}`}
                      >
                        <div className="era-badge-card__top">
                          <div className="era-badge-seal">{b.seal}</div>
                          <span className="era-badge-progress">{b.progressText}</span>
                        </div>
                        <div className="era-badge-title">{b.title}</div>
                        <div className="era-badge-desc">{b.desc}</div>
                      </div>
                    ))}
                  </div>
                </>
              ) : allRuns.length < 2 || !leftRun || !rightRun ? (
                <div className="person-row">
                  <div className="person-row__top">
                    <span>跨人生命运对照尚未解锁</span>
                  </div>
                  <div className="person-row__note">
                    至少走完 2 段人生后，即可在此并排对比不同年代、不同城市、不同抉择下的五类命运归因权重与人生归宿差异。
                  </div>
                  <button
                    type="button"
                    className="btn-dossier-primary"
                    style={{ marginTop: 8 }}
                    onClick={() => Taro.navigateTo({ url: "/pages/setup/index" })}
                  >
                    去开启一段新的对照人生
                  </button>
                </div>
              ) : (
                <>
                  <div className="compare-selectors">
                    <select
                      className="compare-select"
                      value={leftRun.id}
                      onChange={(e) => setLeftId(e.target.value)}
                    >
                      {allRuns.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.card.birthDate.slice(0, 4)} {r.card.locationName} ·{" "}
                          {r.card.portrait?.archetypeTitle ?? r.card.title}
                        </option>
                      ))}
                    </select>
                    <span className="compare-vs">VS</span>
                    <select
                      className="compare-select"
                      value={rightRun.id}
                      onChange={(e) => setRightId(e.target.value)}
                    >
                      {allRuns.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.card.birthDate.slice(0, 4)} {r.card.locationName} ·{" "}
                          {r.card.portrait?.archetypeTitle ?? r.card.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="compare-head-grid">
                    {[leftRun, rightRun].map((run, idx) => (
                      <div className="compare-col-card" key={`${run.id}-${idx}`}>
                        <div className="compare-col-tag">
                          {run.card.birthDate.slice(0, 4)} · {run.card.locationName}
                        </div>
                        <div className="compare-col-title">
                          {run.card.portrait?.archetypeTitle ?? run.card.title}
                        </div>
                        <div className="compare-col-sub">
                          {run.card.portrait?.relationToneLabel ?? "岁月留痕"} ·{" "}
                          {run.card.choiceCount} 幕
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="person-row" style={{ gap: 8 }}>
                    <div className="person-row__top">
                      <span>五类命运归因权重对比</span>
                    </div>
                    {ATTR_ORDER.map((attr) => {
                      const lv = getAttrPercent(leftRun, attr.key);
                      const rv = getAttrPercent(rightRun, attr.key);
                      return (
                        <div className="compare-bar-row" key={attr.key}>
                          <span className="compare-bar-num">{lv}%</span>
                          <div className="compare-bar-track compare-bar-track--left">
                            <div
                              className="compare-bar-fill compare-bar-fill--left"
                              style={{ width: `${Math.min(100, lv * 2)}%` }}
                            />
                          </div>
                          <span className="compare-bar-label">{attr.label}</span>
                          <div className="compare-bar-track">
                            <div
                              className="compare-bar-fill compare-bar-fill--right"
                              style={{ width: `${Math.min(100, rv * 2)}%` }}
                            />
                          </div>
                          <span className="compare-bar-num">{rv}%</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="compare-head-grid">
                    {[leftRun, rightRun].map((run, idx) => (
                      <div className="compare-col-card" key={`ep-${run.id}-${idx}`}>
                        <div className="compare-col-tag">时代注脚</div>
                        <div className="person-row__note" style={{ fontSize: 13 }}>
                          {run.card.epitaph}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
