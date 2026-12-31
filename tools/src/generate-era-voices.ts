import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ContentBundle } from "@lifegame/schema";
import { contentBundle } from "../../packages/content/src/generated-content.js";

const COMPILED_CONTENT = contentBundle as unknown as ContentBundle;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, "../../apps/game/public/voice");
const jobsPath = path.resolve(__dirname, "../reports/voice-jobs.json");

function sanitizeForSpeech(text: string): string {
  return text
    .replace(/[“”"「」『』]/g, "")
    .replace(/——/g, "，")
    .replace(/\s+/g, " ")
    .trim();
}

// 与前端 narration-service.ts 完全一致的同步双 FNV-1a 64-bit hex 哈希
function hashSpeechText(text: string): string {
  const clean = sanitizeForSpeech(text);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

function pickVoiceProfile(speaker?: string): { voice: string; rate: string } {
  const sp = speaker ?? "";
  if (sp.includes("父亲") || sp.includes("师傅") || sp.includes("前辈")) {
    return { voice: "zh-CN-YunjianNeural", rate: "-5%" };
  }
  if (sp.includes("母亲")) {
    return { voice: "zh-CN-XiaoxiaoNeural", rate: "-3%" };
  }
  if (sp.includes("伴侣") || sp.includes("林敏")) {
    return { voice: "zh-CN-XiaoyiNeural", rate: "-2%" };
  }
  if (sp.includes("发小") || sp.includes("阿强")) {
    return { voice: "zh-CN-YunxiNeural", rate: "+0%" };
  }
  // 旁白 / 时代旁白 / 岁月回响：纪录片级沉稳叙事男声
  return { voice: "zh-CN-YunyangNeural", rate: "-4%" };
}

interface VoiceJob {
  key: string;
  text: string;
  speaker: string;
  voice: string;
  rate: string;
}

const jobMap = new Map<string, VoiceJob>();

function addLine(rawText: string | undefined, speaker?: string) {
  if (!rawText) return;
  const clean = sanitizeForSpeech(rawText);
  if (!clean) return;
  const key = hashSpeechText(clean);
  if (jobMap.has(key)) return;
  const profile = pickVoiceProfile(speaker);
  jobMap.set(key, {
    key,
    text: clean,
    speaker: speaker ?? "旁白",
    voice: profile.voice,
    rate: profile.rate,
  });
}

// 1. 收集所有 Era Pack 开篇动画节拍
for (const ep of COMPILED_CONTENT.eraPacks) {
  for (const fs of ep.featuredStarts) {
    for (const beat of fs.openingBeats) {
      addLine(beat.text, beat.speaker);
    }
  }
}

// 2. 收集所有 Era Pack 处境及其关联行动、结果、归因旁白和延迟回响
const eraSituations = COMPILED_CONTENT.situations.filter((s) => Boolean(s.eraPackId));
const actionMap = new Map(COMPILED_CONTENT.actions.map((a) => [a.id, a]));
const outcomeMap = new Map(COMPILED_CONTENT.outcomes.map((o) => [o.id, o]));

for (const sit of eraSituations) {
  if (sit.beats && sit.beats.length > 0) {
    for (const beat of sit.beats) {
      addLine(beat.text, beat.speaker);
    }
  }
  for (const tv of sit.textVariants) {
    addLine(tv.text, sit.speakerId);
  }
  for (const actId of sit.actionIds) {
    const act = actionMap.get(actId);
    if (!act) continue;
    for (const outId of act.outcomeIds) {
      const out = outcomeMap.get(outId);
      if (!out) continue;
      for (const tv of out.textVariants) {
        addLine(tv.text, "旁白");
      }
      if (out.attributionNote) {
        addLine(out.attributionNote, "时代旁白");
      }
      for (const d of out.delayed ?? []) {
        addLine(d.note, "岁月回响");
      }
    }
  }
}

const jobs = [...jobMap.values()];
mkdirSync(path.dirname(jobsPath), { recursive: true });
mkdirSync(outDir, { recursive: true });
writeFileSync(jobsPath, JSON.stringify(jobs, null, 2), "utf-8");

console.log(`Prepared ${jobs.length} neural voiceover lines. Calling edge-tts...`);
const pyScript = path.resolve(__dirname, "./edge-tts-batch.py");
const stdout = execFileSync("python", [pyScript, jobsPath, outDir], {
  encoding: "utf-8",
  stdio: ["ignore", "pipe", "inherit"],
});
console.log(stdout.trim());

// 写入前端映射表 manifest.json
const manifest: Record<string, string> = {};
let totalBytes = 0;
for (const file of readdirSync(outDir)) {
  if (!file.endsWith(".mp3")) continue;
  const key = file.slice(0, -4);
  manifest[key] = `./voice/${file}`;
  totalBytes += statSync(path.join(outDir, file)).size;
}
writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest), "utf-8");
console.log(
  `Voiceover manifest ready: ${Object.keys(manifest).length} MP3 files, ${(totalBytes / 1024 / 1024).toFixed(2)} MB total.`,
);
