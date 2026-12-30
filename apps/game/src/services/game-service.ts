import { contentBundle } from "@lifegame/content/browser";
import type { LifeInput, LifeSession, ResolutionResult } from "@lifegame/schema";
import {
  advanceToNextChoice,
  choose as engineChoose,
  createLife,
  getCurrentChoices,
  replay as engineReplay,
} from "@lifegame/engine";
import type { ChoiceOptionView } from "@lifegame/engine";
import { saveSession, recordFinishedLife, StorageAdapter, clearSession } from "./storage.js";
export const content = contentBundle;
export function startNewLife(
  storage: StorageAdapter,
  input: LifeInput,
  seed = Date.now() % 2147483647,
): LifeSession {
  const session = createLife(content, input, seed);
  saveSession(storage, session);
  return session;
}
export function advance(session: LifeSession): { fateCards: ResolutionResult[]; ended: boolean } {
  const out = advanceToNextChoice(session, content);
  return { fateCards: out.fateCards, ended: out.status === "ended" };
}
export function getChoices(session: LifeSession): ChoiceOptionView[] {
  return getCurrentChoices(session, content);
}
export function chooseAndAdvance(
  storage: StorageAdapter,
  session: LifeSession,
  actionId: string,
): { result: ResolutionResult; ended: boolean; nextFateCards: ResolutionResult[] } {
  const result = engineChoose(session, content, actionId);
  saveSession(storage, session);
  if (session.state.ended) {
    recordFinishedLife(storage, session);
    saveSession(storage, session);
    return { result, ended: true, nextFateCards: [] };
  }
  return { result, ended: false, nextFateCards: [] };
}
export function proceedNextChoice(
  storage: StorageAdapter,
  session: LifeSession,
): { fateCards: ResolutionResult[]; ended: boolean } {
  const out = advance(session);
  saveSession(storage, session);
  if (out.ended) {
    recordFinishedLife(storage, session);
    saveSession(storage, session);
  }
  return out;
}
export function verifyReplay(session: LifeSession): boolean {
  const r = engineReplay(content, session);
  return r.lifeCard?.endingId === session.lifeCard?.endingId;
}
