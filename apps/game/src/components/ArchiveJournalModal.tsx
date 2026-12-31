import { useState } from "react";
import type { LifeSession } from "@lifegame/schema";
import { ATTR_KEYS, ATTR_LABELS, PERSON_BOND_LABELS } from "@lifegame/schema";
import { resolvePortraitAsset } from "./portraits";

interface ArchiveJournalModalProps {
  session: LifeSession;
  onClose: () => void;
  onRewindToMonth?: (monthStr: string) => void;
}

export function ArchiveJournalModal({
  session,
  onClose,
  onRewindToMonth,
}: ArchiveJournalModalProps) {
  const [tab, setTab] = useState<"people" | "status" | "log">("people");
  const state = session.state;
  const people = state.people ?? [];
  const recentLogs = [...session.history].slice(-20).reverse();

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

          <div className="journal-tabs">
            <button
              type="button"
              className={`journal-tab ${tab === "people" ? "journal-tab--active" : ""}`}
              onClick={() => setTab("people")}
            >
              关键人物 ({people.length})
            </button>
            <button
              type="button"
              className={`journal-tab ${tab === "status" ? "journal-tab--active" : ""}`}
              onClick={() => setTab("status")}
            >
              个人底色
            </button>
            <button
              type="button"
              className={`journal-tab ${tab === "log" ? "journal-tab--active" : ""}`}
              onClick={() => setTab("log")}
            >
              前情回看
            </button>
          </div>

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
                          <span className="person-bond-pill">{PERSON_BOND_LABELS[p.bond]}</span>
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
                  <span className="person-bond-pill">已历 {state.choiceCount} 次抉择</span>
                </div>
                <div className="person-row__note">
                  当前年份：{state.currentMonth} · 时代印记：
                  {state.eraTags.length > 0 ? state.eraTags.slice(0, 4).join(" / ") : "岁月静流"}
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
                            className="rewind-pill"
                            onClick={() => onRewindToMonth(item.month)}
                          >
                            ↺ 重选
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
