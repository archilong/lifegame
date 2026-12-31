import type { KeyPerson } from "@lifegame/schema";

export function resolvePortraitAsset(input?: {
  person?: KeyPerson | null;
  actorAsset?: string;
  speaker?: string;
}): string | null {
  const keys = [
    input?.person?.portraitKey,
    input?.person?.id,
    input?.person?.role,
    input?.person?.name,
    input?.actorAsset,
    input?.speaker,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (!keys) return null;
  if (keys.includes("father") || keys.includes("父") || keys.includes("爸")) {
    return "./stage/portrait-father.jpg";
  }
  if (keys.includes("mother") || keys.includes("母") || keys.includes("妈")) {
    return "./stage/portrait-mother.jpg";
  }
  if (
    keys.includes("partner") ||
    keys.includes("伴侣") ||
    keys.includes("林敏") ||
    keys.includes("爱人") ||
    keys.includes("妻")
  ) {
    return "./stage/portrait-partner.jpg";
  }
  if (
    keys.includes("mentor") ||
    keys.includes("师父") ||
    keys.includes("师傅") ||
    keys.includes("老周") ||
    keys.includes("前辈")
  ) {
    return "./stage/portrait-mentor.jpg";
  }
  if (
    keys.includes("friend") ||
    keys.includes("发小") ||
    keys.includes("阿强") ||
    keys.includes("老友") ||
    keys.includes("同学")
  ) {
    return "./stage/portrait-friend.jpg";
  }
  return null;
}
