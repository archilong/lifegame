import type {
  FamilyBackground,
  KeyPerson,
  LifeState,
  PersonBondTier,
  PersonUpdate,
} from "@lifegame/schema";
import { nextInt } from "./rng.js";

export function bondScoreToTier(score: number, override?: PersonBondTier): PersonBondTier {
  if (override) return override;
  if (score <= -25) return "estranged";
  if (score < 15) return "distant";
  if (score < 55) return "warm";
  return "devoted";
}

const WUHAN_FATHER_NAMES = ["陈建国", "周国强", "刘志刚", "胡海生"];
const WUHAN_MOTHER_NAMES = ["张桂兰", "李秀英", "王淑芬", "赵梅芳"];
const SUZHOU_FATHER_NAMES = ["沈卫东", "顾明远", "陆建平", "徐永康"];
const SUZHOU_MOTHER_NAMES = ["周静文", "吴晓芳", "朱慧珍", "钱素琴"];

export function createInitialKeyPeople(
  rng: { rngState: number },
  birthYear: number,
  locationId: string,
  family: FamilyBackground,
): KeyPerson[] {
  const isSuzhou = locationId === "suzhou";
  const fatherPool = isSuzhou ? SUZHOU_FATHER_NAMES : WUHAN_FATHER_NAMES;
  const motherPool = isSuzhou ? SUZHOU_MOTHER_NAMES : WUHAN_MOTHER_NAMES;
  const fatherName = fatherPool[nextInt(rng, 0, fatherPool.length - 1)]!;
  const motherName = motherPool[nextInt(rng, 0, motherPool.length - 1)]!;

  const fatherAge = nextInt(rng, 25, 31);
  const motherAge = nextInt(rng, 23, 29);
  const baseBond = Math.max(-10, Math.min(70, Math.round((family.relationship - 45) * 1.1 + 35)));

  const fatherStatus =
    locationId === "wuhan" && birthYear <= 1985
      ? "武钢/老厂在岗"
      : locationId === "suzhou" && birthYear >= 1995
        ? "乡镇厂/园区谋生"
        : family.fatherJob;
  const motherStatus =
    locationId === "wuhan" && birthYear <= 1985
      ? "棉纺车间操持家务"
      : locationId === "suzhou" && birthYear >= 1995
        ? "丝织与顾家两头忙"
        : family.motherJob;

  return [
    {
      id: "father",
      name: fatherName,
      role: "父亲",
      birthYear: birthYear - fatherAge,
      age: fatherAge,
      alive: true,
      statusTag: fatherStatus,
      bondScore: baseBond,
      bond: bondScoreToTier(baseBond),
      portraitKey: "father",
      note: `${family.fatherJob}，话不多，却总把家里的事扛在肩上。`,
    },
    {
      id: "mother",
      name: motherName,
      role: "母亲",
      birthYear: birthYear - motherAge,
      age: motherAge,
      alive: true,
      statusTag: motherStatus,
      bondScore: Math.min(85, baseBond + 8),
      bond: bondScoreToTier(Math.min(85, baseBond + 8)),
      portraitKey: "mother",
      note: `${family.motherJob}，省吃俭用，最惦记你的冷暖和前程。`,
    },
  ];
}

export function ageKeyPeopleOneYear(
  rng: { rngState: number },
  state: LifeState,
): { events: string[] } {
  const events: string[] = [];
  if (!state.people || state.people.length === 0) return { events };
  const year = Math.floor(state.currentMonthIndex / 12);

  for (const person of state.people) {
    if (!person.alive) continue;
    person.age = Math.max(0, year - person.birthYear);

    // 退休与衰老状态自然演进
    if (
      (person.id === "father" || person.id === "mother") &&
      person.age >= 58 &&
      !person.statusTag.includes("退休") &&
      !person.statusTag.includes("体弱") &&
      !person.statusTag.includes("病")
    ) {
      person.statusTag = "退休居家";
    }
    if (person.age >= 72 && person.statusTag === "退休居家" && nextInt(rng, 0, 99) < 18) {
      person.statusTag = "年迈体弱";
    }
    // 高龄自然离世判定
    if (person.age >= 78) {
      const passProb = person.age >= 90 ? 28 : person.age >= 84 ? 14 : 6;
      if (nextInt(rng, 0, 99) < passProb) {
        person.alive = false;
        person.statusTag = "已故";
        events.push(`${person.role}${person.name}在 ${person.age} 岁这一年安详离世，留下满屋旧物与长久回响。`);
      }
    }
  }
  return { events };
}

export function applyPersonUpdates(
  state: LifeState,
  updates: PersonUpdate[] | undefined,
): void {
  if (!updates || updates.length === 0) return;
  if (!state.people) state.people = [];
  const currentYear = Math.floor(state.currentMonthIndex / 12);

  for (const upd of updates) {
    let existing = state.people.find((p) => p.id === upd.id);
    if (!existing) {
      // 最多维护 4 位关键人物，避免信息过载
      if (state.people.length >= 4) {
        // 若已有已故非父母或最早的非核心人物，不强行撑爆列表
        continue;
      }
      const age = Math.max(12, state.age + (upd.ageOffset ?? 0));
      const initialScore = Math.max(-100, Math.min(100, 35 + (upd.bondDelta ?? 0)));
      existing = {
        id: upd.id,
        name: upd.name ?? upd.id,
        role: upd.role ?? "故交",
        birthYear: currentYear - age,
        age,
        alive: upd.alive ?? true,
        statusTag: upd.statusTag ?? "相识",
        bondScore: initialScore,
        bond: bondScoreToTier(initialScore, upd.bondOverride),
        portraitKey: upd.portraitKey ?? upd.id,
        note: upd.note ?? "",
      };
      state.people.push(existing);
      continue;
    }

    if (upd.name) existing.name = upd.name;
    if (upd.role) existing.role = upd.role;
    if (upd.statusTag) existing.statusTag = upd.statusTag;
    if (upd.alive !== undefined) {
      existing.alive = upd.alive;
      if (!upd.alive) existing.statusTag = "已故";
    }
    if (upd.bondDelta !== undefined) {
      existing.bondScore = Math.max(-100, Math.min(100, existing.bondScore + upd.bondDelta));
      existing.bond = bondScoreToTier(existing.bondScore, upd.bondOverride);
    } else if (upd.bondOverride) {
      existing.bond = upd.bondOverride;
    }
    if (upd.portraitKey) existing.portraitKey = upd.portraitKey;
    if (upd.note) existing.note = upd.note;
  }
}
