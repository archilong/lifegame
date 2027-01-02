import { useState } from "react";
import type { LifeSession } from "@lifegame/schema";
import { ATTR_KEYS, ATTR_LABELS, PERSON_BOND_LABELS } from "@lifegame/schema";
import { getAllRelics, getRelicById, getTrialSnapshot } from "../services/game-service";
import { resolvePortraitAsset } from "./portraits";

export type JournalTabKey = "people" | "relics" | "status" | "log" | "trial";

interface ArchiveJournalModalProps {
  session: LifeSession;
  initialTab?: JournalTabKey;
  onClose: () => void;
  onRewindToMonth?: (monthStr: string) => void;
  canRewind?: boolean;
  rewindRemainingText?: string;
}

export function ArchiveJournalModal({
  session,
  initialTab,
  onClose,
  onRewindToMonth,
  canRewind = true,
  rewindRemainingText,
}: ArchiveJournalModalProps) {
  const trialSnap = getTrialSnapshot(session);
  const [tab, setTab] = useState<JournalTabKey>(
    initialTab ?? (trialSnap ? "trial" : "people"),
  );
  const state = session.state;
  const people = state.people ?? [];
  const relicIds = state.relicIds ?? [];
  const recentLogs = [...session.history].slice(-24).reverse();
  const totalRelicCatalog = getAllRelics().length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="journal-book" onClick={(e) => e.stopPropagation()}>
        <div className="journal-page">
          <div className="journal-title">
            <span>岁月手账 · {state.age}岁</span>
            <button type="button" className="journal-close" onClick={onClose}>
              合上手账
            </button>
          </div>

          <div className={`journal-tabs ${trialSnap ? "journal-tabs--4" : "journal-tabs--4"}`}>
            {trialSnap && (
              <button
                type="button"
                className={`journal-tab ${tab === "trial" ? "journal-tab--active" : ""}`}
                onClick={() => setTab("trial")}
              >
                ★ 试炼 ({trialSnap.starsEarned}/3)
              </button>
            )}
            <button
              type="button"
              className={`journal-tab ${tab === "relics" ? "journal-tab--active" : ""}`}
              onClick={() => setTab("relics")}
            >
              信物 ({relicIds.length})
            </button>
            <button
              type="button"
              className={`journal-tab ${tab === "people" ? "journal-tab--active" : ""}`}
              onClick={() => setTab("people")}
            >
              亲友 ({people.length})
            </button>
            <button
              type="button"
              className={`journal-tab ${tab === "status" ? "journal-tab--active" : ""}`}
              onClick={() => setTab("status")}
            >
              底色
            </button>
            {!trialSnap && (
              <button
                type="button"
                className={`journal-tab ${tab === "log" ? "journal-tab--active" : ""}`}
                onClick={() => setTab("log")}
              >
                回看
              </button>
            )}
          </div>

          {trialSnap && (
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className={`rewind-pill ${tab === "log" ? "rewind-pill--active" : ""}`}
                onClick={() => setTab(tab === "log" ? "trial" : "log")}
              >
                {tab === "log" ? "返回试炼目标" : "↺ 分岔口回看与时光回溯"}
              </button>
            </div>
          )}

          {tab === "trial" && trialSnap && (
            <>
              <div className="person-row">
                <div className="person-row__top">
                  <span>
                    {trialSnap.trial.code} · {trialSnap.trial.title}
                  </span>
                  <span className="person-bond-pill">
                    ★ {trialSnap.starsEarned} / 3
                  </span>
                </div>
                <div className="person-row__note">
                  通关底线：{trialSnap.trial.clearLabel}
                  {rewindRemainingText ? ` · ${rewindRemainingText}` : ""}
                </div>
              </div>

              {trialSnap.starResults.map(({ target, achieved }) => (
                <div
                  key={target.id}
                  className={`person-row ${achieved ? "star-row--lit" : ""}`}
                >
                  <div className="person-row__top">
                    <span>
                      {achieved ? "★ " : "☆ "}
                      {target.title}
                    </span>
                    <span className="person-bond-pill">
                      {achieved ? "已达成 ✓" : target.tier === "hidden" ? "隐藏线索" : "进行中"}
                    </span>
                  </div>
                  <div className="person-row__note">
                    {!achieved && target.tier === "hidden"
                      ? `线索：${target.hint}`
                      : target.description}
                  </div>
                </div>
              ))}
            </>
          )}

          {tab === "relics" && (
            <>
              <div className="person-row">
                <div className="person-row__top">
                  <span>命运行囊与破局筹码</span>
                  <span className="person-bond-pill">
                    筹码 ◆ {state.resolveChips ?? 2} / {state.maxResolveChips ?? 3}
                  </span>
                </div>
                <div className="person-row__note">
                  本局已凝聚 {relicIds.length} 枚人生信物（全库共 {totalRelicCatalog} 枚）。信物在后续抉择中会自动加持天平势能与结算收益。
                </div>
              </div>

              {relicIds.length === 0 ? (
                <div className="person-row">
                  <div className="person-row__note">
                    行囊尚空。读书、谋生、重情义、或是在关键路口「咬牙押注」破局大成，都会凝聚属于你的人生信物。
                  </div>
                </div>
              ) : (
                relicIds.map((rid) => {
                  const relic = getRelicById(rid);
                  if (!relic) return null;
                  return (
                    <div className="person-row person-row--with-avatar" key={rid}>
                      <div className="relic-seal-lg">{relic.seal}</div>
                      <div className="person-row__body">
                        <div className="person-row__top">
                          <span>{relic.name}</span>
                          <span className="person-bond-pill">
                            {relic.rarity === "legend"
                              ? "传世信物"
                              : relic.rarity === "rare"
                                ? "珍藏信物"
                                : "岁月信物"}
                          </span>
                        </div>
                        <div className="person-row__note" style={{ color: "#9e2d1e", fontWeight: 600 }}>
                          {relic.effectSummary}
                        </div>
                        <div className="person-row__note">{relic.flavor}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === "people" && (
            <>
              <div className="person-row">
                <div className="person-row__top">
                  <span>原生家庭</span>
                  <span className="person-bond-pill">{state.family.residenceName}</span>
                </div>
                <div className="person-row__note">
                  父：{state.family.fatherJob} · 母：{state.family.motherJob}
                  {state.family.siblings > 0 ? ` · 家中另有 ${state.family.siblings} 个手足` : ""}
                </div>
              </div>

              {people.length === 0 ? (
                <div className="person-row__note">这一路尚在独自前行，留意身边结识的故人。</div>
              ) : (
                people.map((p) => {
                  const portrait = resolvePortraitAsset({ person: p });
                  return (
                    <div className="person-row person-row--with-avatar" key={p.id}>
                      {portrait ? (
                        <img
                          className="person-avatar"
                          src={portrait}
                          alt={`${p.role} ${p.name}`}
                        />
                      ) : (
                        <div className="person-avatar person-avatar--char">
                          {p.role.slice(0, 1)}
                        </div>
                      )}
                      <div className="person-row__body">
                        <div className="person-row__top">
                          <span>
                            {p.role} · {p.name}（{p.alive ? `${p.age}岁` : "已故"}）
                          </span>
                          <span className="person-bond-pill">
                            {PERSON_BOND_LABELS[p.bond]} ({p.bondScore})
                          </span>
                        </div>
                        <div className="person-row__note">
                          近况：{p.statusTag}
                          {p.note ? ` — ${p.note}` : ""}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === "status" && (
            <>
              <div className="person-row">
                <div className="person-row__top">
                  <span>{state.archiveName}</span>
                  <span className="person-bond-pill">已历 {state.choiceCount} 幕抉择</span>
                </div>
                <div className="person-row__note">
                  当前年份：{state.currentMonth} · 破局筹码：◆ {state.resolveChips ?? 2}/
                  {state.maxResolveChips ?? 3}
                </div>
              </div>

              <div className="person-row" style={{ gap: 8 }}>
                {ATTR_KEYS.map((key) => {
                  const val = Math.round(state.attrs[key] ?? 50);
                  return (
                    <div className="attr-meter" key={key}>
                      <span style={{ width: 42, color: "#5c4e43" }}>{ATTR_LABELS[key]}</span>
                      <div className="attr-meter__bar">
                        <div
                          className="attr-meter__fill"
                          style={{ width: `${Math.min(100, Math.max(4, val))}%` }}
                        />
                      </div>
                      <span style={{ width: 32, textAlign: "right", fontSize: 13 }}>{val}</span>
                    </div>
                  );
                })}
              </div>

              <div className="person-row">
                <div className="person-row__top">
                  <span>五类命运权重累计</span>
                </div>
                <div className="person-row__note">
                  时代 {state.attributionTotals.era} · 地方 {state.attributionTotals.region} · 家庭{" "}
                  {state.attributionTotals.family} · 积累 {state.attributionTotals.accumulation} · 时运{" "}
                  {state.attributionTotals.luck}
                </div>
              </div>
            </>
          )}

          {tab === "log" && (
            <>
              {rewindRemainingText && (
                <div className="person-row__note" style={{ color: "#9e2d1e" }}>
                  {rewindRemainingText}
                </div>
              )}
              {recentLogs.length === 0 ? (
                <div className="person-row__note">推开这扇门，故事才刚刚落笔。</div>
              ) : (
                recentLogs.map((item, idx) => (
                  <div className="person-row" key={`${item.monthIndex}-${idx}`}>
                    <div className="person-row__top">
                      <span>{item.title}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ fontSize: 12, color: "#5c4e43" }}>
                          {item.month} · {item.age}岁
                        </span>
                        {onRewindToMonth && item.kind === "choice" && (
                          <button
                            type="button"
                            disabled={!canRewind}
                            className="rewind-pill"
                            onClick={() => onRewindToMonth(item.month)}
                          >
                            {canRewind ? "↺ 重选" : "次数已用尽"}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="person-row__note">{item.text}</div>
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
