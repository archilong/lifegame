import { z } from "zod";

export const AttrKeySchema = z.enum([
  "health",
  "knowledge",
  "network",
  "spirit",
  "wealth",
  "family",
]);
export type AttrKey = z.infer<typeof AttrKeySchema>;
export const ATTR_KEYS: readonly AttrKey[] = [
  "health",
  "knowledge",
  "network",
  "spirit",
  "wealth",
  "family",
];
export const ATTR_LABELS: Record<AttrKey, string> = {
  health: "健康",
  knowledge: "学识",
  network: "人脉",
  spirit: "心气",
  wealth: "家底",
  family: "亲情",
};

export const GenderSchema = z.enum(["male", "female"]);
export type Gender = z.infer<typeof GenderSchema>;

export const FamilyClassSchema = z.enum(["poor", "modest", "middle", "well_off"]);
export type FamilyClass = z.infer<typeof FamilyClassSchema>;
export const FAMILY_CLASS_LABELS: Record<FamilyClass, string> = {
  poor: "贫寒",
  modest: "清苦温饱",
  middle: "殷实小康",
  well_off: "优渥宽裕",
};

export type Condition =
  | { op: "all"; args: Condition[] }
  | { op: "any"; args: Condition[] }
  | { op: "not"; arg: Condition }
  | { op: "attrGte" | "attrLte"; attr: AttrKey; value: number }
  | { op: "ageGte" | "ageLte" | "yearGte" | "yearLte"; value: number }
  | { op: "hasTag" | "notTag"; tag: string }
  | { op: "hasAnyTag"; tags: string[] }
  | { op: "flagSet" | "flagNotSet"; flag: string }
  | { op: "genderIs"; value: Gender }
  | { op: "locationIn"; values: string[] }
  | { op: "familyClassIn"; values: FamilyClass[] }
  | { op: "eraTagIn"; values: string[] }
  | { op: "causeOfDeathIs"; value: "natural" | "health" }
  | { op: "personAlive"; personId: string; alive?: boolean }
  | { op: "personBondGte"; personId: string; value: number }
  | { op: "personHasStatus"; personId: string; status: string }
  | { op: "eraPackIs"; value: string }
  | { op: "hasRelic"; relicId: string }
  | { op: "relicCountGte"; value: number }
  | { op: "allAttrsGte"; value: number }
  | { op: "delayedTriggeredGte"; value: number }
  | { op: "topAttributionIn"; categories: ("era" | "region" | "family" | "accumulation" | "luck")[] };

const LeafConditionSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("attrGte"), attr: AttrKeySchema, value: z.number() }),
  z.object({ op: z.literal("attrLte"), attr: AttrKeySchema, value: z.number() }),
  z.object({ op: z.literal("ageGte"), value: z.number() }),
  z.object({ op: z.literal("ageLte"), value: z.number() }),
  z.object({ op: z.literal("yearGte"), value: z.number().int().min(1900).max(2100) }),
  z.object({ op: z.literal("yearLte"), value: z.number().int().min(1900).max(2100) }),
  z.object({ op: z.literal("hasTag"), tag: z.string().min(1) }),
  z.object({ op: z.literal("notTag"), tag: z.string().min(1) }),
  z.object({ op: z.literal("hasAnyTag"), tags: z.array(z.string().min(1)).min(1) }),
  z.object({ op: z.literal("flagSet"), flag: z.string().min(1) }),
  z.object({ op: z.literal("flagNotSet"), flag: z.string().min(1) }),
  z.object({ op: z.literal("genderIs"), value: GenderSchema }),
  z.object({ op: z.literal("locationIn"), values: z.array(z.string().min(1)).min(1) }),
  z.object({ op: z.literal("familyClassIn"), values: z.array(FamilyClassSchema).min(1) }),
  z.object({ op: z.literal("eraTagIn"), values: z.array(z.string().min(1)).min(1) }),
  z.object({ op: z.literal("causeOfDeathIs"), value: z.enum(["natural", "health"]) }),
  z.object({ op: z.literal("personAlive"), personId: z.string().min(1), alive: z.boolean().optional() }),
  z.object({ op: z.literal("personBondGte"), personId: z.string().min(1), value: z.number() }),
  z.object({ op: z.literal("personHasStatus"), personId: z.string().min(1), status: z.string().min(1) }),
  z.object({ op: z.literal("eraPackIs"), value: z.string().min(1) }),
  z.object({ op: z.literal("hasRelic"), relicId: z.string().min(1) }),
  z.object({ op: z.literal("relicCountGte"), value: z.number().int().min(0) }),
  z.object({ op: z.literal("allAttrsGte"), value: z.number() }),
  z.object({ op: z.literal("delayedTriggeredGte"), value: z.number().int().min(0) }),
  z.object({
    op: z.literal("topAttributionIn"),
    categories: z.array(z.enum(["era", "region", "family", "accumulation", "luck"])).min(1),
  }),
]);

export const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    LeafConditionSchema,
    z.object({ op: z.literal("all"), args: z.array(ConditionSchema).min(1) }),
    z.object({ op: z.literal("any"), args: z.array(ConditionSchema).min(1) }),
    z.object({ op: z.literal("not"), arg: ConditionSchema }),
  ]),
) as z.ZodType<Condition>;

export const AttrDeltaSchema = z.object({
  health: z.number().optional(),
  knowledge: z.number().optional(),
  network: z.number().optional(),
  spirit: z.number().optional(),
  wealth: z.number().optional(),
  family: z.number().optional(),
});

export const PersonBondTierSchema = z.enum([
  "estranged",
  "distant",
  "warm",
  "indebted",
  "devoted",
]);
export type PersonBondTier = z.infer<typeof PersonBondTierSchema>;
export const PERSON_BOND_LABELS: Record<PersonBondTier, string> = {
  estranged: "疏离",
  distant: "平淡",
  warm: "亲厚",
  indebted: "亏欠",
  devoted: "彼此托底",
};

export const KeyPersonSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string().min(1),
  birthYear: z.number().int(),
  age: z.number().int(),
  alive: z.boolean().default(true),
  statusTag: z.string().min(1),
  bondScore: z.number().min(-100).max(100).default(40),
  bond: PersonBondTierSchema.default("warm"),
  portraitKey: z.string().min(1),
  note: z.string().default(""),
});
export type KeyPerson = z.infer<typeof KeyPersonSchema>;

export const PersonUpdateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).optional(),
  role: z.string().min(1).optional(),
  ageOffset: z.number().int().optional(),
  statusTag: z.string().min(1).optional(),
  bondDelta: z.number().optional(),
  bondOverride: PersonBondTierSchema.optional(),
  alive: z.boolean().optional(),
  portraitKey: z.string().min(1).optional(),
  note: z.string().optional(),
});
export type PersonUpdate = z.infer<typeof PersonUpdateSchema>;

export const StageVisualSchema = z.object({
  mode: z.enum(["card_stage", "realistic_video"]).default("card_stage"),
  bgAsset: z.string().min(1),
  actorAsset: z.string().optional(),
  emotion: z.enum(["calm", "warm", "tense", "sad", "hopeful", "solemn"]).default("calm"),
  cameraMotion: z.enum(["none", "slow_in", "slow_out", "pan_left", "pan_right"]).default("slow_in"),
  videoUrl: z.string().optional(),
  loop: z.boolean().optional(),
  posterUrl: z.string().optional(),
});
export type StageVisual = z.infer<typeof StageVisualSchema>;

export const StageBeatSchema = z.object({
  id: z.string().min(1),
  speaker: z.string().optional(),
  speakerRole: z.string().optional(),
  text: z.string().min(1),
  visual: StageVisualSchema.optional(),
  audioUrl: z.string().optional(),
  sfx: z.enum(["none", "paper", "stamp", "chime", "rain", "bell"]).optional(),
  autoAdvance: z.boolean().optional(),
  durationMs: z.number().int().min(400).max(12000).optional(),
});
export type StageBeat = z.infer<typeof StageBeatSchema>;

export const EraForbiddenTermSchema = z.object({
  term: z.string().min(1),
  minYear: z.number().int().min(1900).max(2100),
  reason: z.string().min(1),
});
export type EraForbiddenTerm = z.infer<typeof EraForbiddenTermSchema>;

export const EraFeaturedStartSchema = z.object({
  id: z.string().min(1),
  birthYear: z.number().int(),
  birthMonth: z.number().int().min(1).max(12).default(6),
  locationId: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  eraLabel: z.string().min(1),
  atmosphere: z.string().min(1),
  bgAsset: z.string().min(1),
  contrastPartnerId: z.string().optional(),
  openingBeats: z.array(StageBeatSchema).default([]),
});
export type EraFeaturedStart = z.infer<typeof EraFeaturedStartSchema>;

export const EraPackSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  subtitle: z.string().min(1),
  yearStart: z.number().int(),
  yearEnd: z.number().int(),
  themePalette: z.object({
    primary: z.string(),
    accent: z.string(),
    surface: z.string(),
  }),
  featuredStarts: z.array(EraFeaturedStartSchema).default([]),
  forbiddenTerms: z.array(EraForbiddenTermSchema).default([]),
});
export type EraPack = z.infer<typeof EraPackSchema>;

export const PortraitEndingSchema = z.object({
  archetypeId: z.string().min(1),
  archetypeTitle: z.string().min(1),
  archetypeSummary: z.string().min(1),
  relationTone: z.enum(["warm_hearth", "partings", "indebted", "devoted_pair", "solitary"]),
  relationToneLabel: z.string().min(1),
  eraEpitaph: z.string().min(1),
  topAttributions: z.array(
    z.object({
      category: z.enum(["era", "region", "family", "accumulation", "luck"]),
      label: z.string(),
      percent: z.number(),
    }),
  ),
  keyPersonSummary: z.string().default(""),
});
export type PortraitEnding = z.infer<typeof PortraitEndingSchema>;

export const EffectsSchema = z.object({
  add: AttrDeltaSchema.default({}),
  setTags: z.array(z.string().min(1)).default([]),
  removeTags: z.array(z.string().min(1)).default([]),
  setFlags: z.array(z.string().min(1)).default([]),
  clearFlags: z.array(z.string().min(1)).default([]),
  updatePeople: z.array(PersonUpdateSchema).optional(),
});
export type Effects = z.infer<typeof EffectsSchema>;
export type EffectsInput = z.input<typeof EffectsSchema>;

export const DelayedEffectSpecSchema = z.object({
  id: z.string().optional(),
  delayMonths: z.number().int().min(1).max(1200),
  conditions: z.array(ConditionSchema).default([]),
  effects: EffectsSchema,
  note: z.string().min(1),
  triggerSituationId: z.string().min(1).optional(),
});
export type DelayedEffectSpec = z.infer<typeof DelayedEffectSpecSchema>;

export const TextVariantSchema = z.object({
  text: z.string().min(1),
  conditions: z.array(ConditionSchema).optional(),
});
export type TextVariant = z.infer<typeof TextVariantSchema>;

export const TimePrecisionSchema = z.enum(["year", "month", "day"]);
const StartDateSchema = z
  .string()
  .regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/, "日期必须为 YYYY 或 YYYY-MM");

export const WorldEventSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  start: StartDateSchema,
  end: StartDateSchema.optional(),
  precision: TimePrecisionSchema,
  scope: z.union([z.literal("national"), z.array(z.string().min(1)).min(1)]),
  eraTags: z.array(z.string().min(1)).default([]),
  environment: z
    .object({
      mods: AttrDeltaSchema.default({}),
      riskBias: z.number().min(-20).max(20).default(0),
    })
    .default({ mods: {}, riskBias: 0 }),
  isProjection: z.boolean(),
  sources: z.array(z.string().min(4)).default([]),
  text: z.string().min(1),
});
export type WorldEvent = z.infer<typeof WorldEventSchema>;

export const SituationKindSchema = z.enum(["fate", "choice"]);
export type SituationKind = z.infer<typeof SituationKindSchema>;

export const SituationSchema = z.object({
  id: z.string().min(1),
  kind: SituationKindSchema,
  title: z.string().min(1),
  conditions: z.array(ConditionSchema).default([]),
  weight: z.number().positive().default(10),
  cooldownMonths: z.number().int().min(0).default(24),
  maxPerLife: z.number().int().min(1).default(1),
  minGapMonths: z.number().int().min(0).default(12),
  bypassGap: z.boolean().default(false),
  textVariants: z.array(TextVariantSchema).min(1),
  actionIds: z.array(z.string().min(1)).min(2).max(4),
  eraPackId: z.string().min(1).optional(),
  arcId: z.string().min(1).optional(),
  arcStep: z.enum(["setup", "build", "twist", "resolve"]).optional(),
  sceneKey: z.string().min(1).optional(),
  speakerId: z.string().min(1).optional(),
  beats: z.array(StageBeatSchema).optional(),
});
export type Situation = z.infer<typeof SituationSchema>;

export const HintTypeSchema = z.enum(["safe", "confident", "chance", "costly", "risky"]);
export type HintType = z.infer<typeof HintTypeSchema>;
export const HINT_LABELS: Record<HintType, string> = {
  safe: "稳妥",
  confident: "有把握",
  chance: "看运气",
  costly: "代价高",
  risky: "风险很大",
};

export const ActionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  hintType: HintTypeSchema,
  costs: AttrDeltaSchema.default({}),
  requirements: z.array(ConditionSchema).default([]),
  unavailableReason: z.string().optional(),
  riskJitter: z.number().int().min(0).max(15).default(3),
  outcomeIds: z.array(z.string().min(1)).min(1),
  transitionVideoId: z.string().min(1).optional(),
  unlockBadge: z.string().optional(),
  valueTag: z.string().optional(),
});
export type Action = z.infer<typeof ActionSchema>;

export const OutcomeTierSchema = z.enum(["triumph", "smooth", "scraping", "costly", "twist"]);
export type OutcomeTier = z.infer<typeof OutcomeTierSchema>;

export const OutcomeSchema = z.object({
  id: z.string().min(1),
  weight: z.number().positive().default(1),
  conditions: z.array(ConditionSchema).default([]),
  effects: EffectsSchema.default({
    add: {},
    setTags: [],
    removeTags: [],
    setFlags: [],
    clearFlags: [],
  }),
  delayed: z.array(DelayedEffectSpecSchema).default([]),
  textVariants: z.array(TextVariantSchema).min(1),
  attributionNote: z.string().default(""),
  milestoneScore: z.number().min(0).default(0),
  transitionVideoId: z.string().min(1).optional(),
  tier: OutcomeTierSchema.optional(),
  beats: z.array(StageBeatSchema).optional(),
});
export type Outcome = z.infer<typeof OutcomeSchema>;

export const TransitionVideoSchema = z.object({
  id: z.string().min(1),
  tier: z.enum(["choice_echo", "stage_enter", "level_intro", "level_outro"]),
  durationMs: z.number().int().min(1800).max(2400),
  videoUrl: z.string().min(1),
  audioUrl: z.string().min(1),
  posterUrl: z.string().min(1),
  subtitleUrl: z.string().optional(),
  narrationText: z.string().min(4).max(14),
  subtitleText: z.string().min(1),
  tags: z.array(z.string().min(1)).default([]),
  priority: z.number().int().default(10),
  cooldown: z.number().int().min(0).default(2),
  version: z.string().min(1),
  contentVersion: z.string().optional(),
  sourceNote: z.string().min(1),
  lowVideoUrl: z.string().min(1).optional(),
  levelId: z.string().optional(),
});
export type TransitionVideo = z.infer<typeof TransitionVideoSchema>;

export const StageTransitionRuleSchema = z.object({
  id: z.string().min(1),
  fromStage: z.string().min(1).optional(),
  toStage: z.string().min(1),
  conditions: z.array(ConditionSchema).default([]),
  videoId: z.string().min(1),
});
export type StageTransitionRule = z.infer<typeof StageTransitionRuleSchema>;

export const NarrativeBeatSchema = z.object({
  actionId: z.string().min(1),
  outcomeId: z.string().min(1),
  stageBefore: z.string().min(1),
  stageAfter: z.string().min(1),
  resultSummary: z.string().min(1),
  age: z.number(),
  locationId: z.string().min(1),
  isEnded: z.boolean().default(false),
  levelId: z.string().optional(),
});
export type NarrativeBeat = z.infer<typeof NarrativeBeatSchema>;

export const PlaybackPlanSchema = z.object({
  videoId: z.string().min(1),
  tier: z.enum(["choice_echo", "stage_enter", "level_intro", "level_outro"]),
  videoUrl: z.string().min(1),
  lowVideoUrl: z.string().min(1).optional(),
  audioUrl: z.string().min(1),
  posterUrl: z.string().min(1),
  subtitleText: z.string().min(1),
  durationMs: z.number().int().min(1800).max(2400),
  canSkip: z.boolean().default(true),
  fallbackPoster: z.string().min(1),
  fallbackText: z.string().min(1),
  resultSummary: z.string().min(1),
  levelId: z.string().optional(),
});
export type PlaybackPlan = z.infer<typeof PlaybackPlanSchema>;
export type PlaybackState =
  | "idle"
  | "resolving"
  | "blackout"
  | "playing"
  | "waitingAudio"
  | "revealing"
  | "skipped"
  | "error";

export const CustomLocationSchema = z.object({
  displayName: z.string().min(1).max(40),
  baseLocationId: z.string().min(1),
  settlement: z.enum(["city", "county", "village"]),
  tags: z.array(z.string().min(1)).max(12).default([]),
  narrativeNote: z.string().max(200).default(""),
});
export type CustomLocation = z.infer<typeof CustomLocationSchema>;

export const CustomFamilyMemberSchema = z.object({
  relation: z.string().min(1),
  job: z.string().default(""),
  education: z.string().default(""),
  health: z.number().min(0).max(100).default(60),
  alive: z.boolean().default(true),
  livingTogether: z.boolean().default(true),
  closeness: z.number().min(0).max(100).default(60),
  support: z.number().min(0).max(100).default(60),
  careBurden: z.enum(["none", "care", "long_care"]).default("none"),
  familyClass: FamilyClassSchema.default("modest"),
  educationAttitude: z.enum(["oppose", "neutral", "support"]).default("neutral"),
  migrationAttitude: z.enum(["oppose", "neutral", "support"]).default("neutral"),
});
export type CustomFamilyMember = z.infer<typeof CustomFamilyMemberSchema>;

export const WorldRulesSchema = z.object({
  historyMode: z.enum(["on", "off"]).default("on"),
  projectionsEnabled: z.boolean().default(true),
  eventDensity: z.enum(["sparse", "standard", "dense"]).default("standard"),
  luckBias: z.enum(["hardship", "standard", "smooth"]).default("standard"),
  resultTransparency: z.enum(["qualitative", "numeric"]).default("qualitative"),
  videoQuality: z.enum(["standard", "data_saver"]).default("standard"),
  audio: z.enum(["on", "muted"]).default("on"),
});
export type WorldRules = z.infer<typeof WorldRulesSchema>;

export const CustomProfileSchema = z.object({
  customLocation: CustomLocationSchema.optional(),
  members: z.array(CustomFamilyMemberSchema).default([]),
  personality: z.array(z.string().min(1)).max(6).default([]),
  priorLifeSummary: z.string().default(""),
  note: z.string().max(300).default(""),
});
export type CustomProfile = z.infer<typeof CustomProfileSchema>;

export const CustomStartConfigSchema = z.object({
  birthYear: z.number().int().min(1500).max(2300),
  birthMonth: z.number().int().min(1).max(12),
  birthDay: z.number().int().min(1).max(31),
  gender: GenderSchema,
  locationId: z.string().min(1),
  startingAge: z.number().int().min(0).max(80).default(0),
  familyClass: FamilyClassSchema.default("modest"),
  attrs: z
    .object({
      health: z.number().min(0).max(100),
      knowledge: z.number().min(0).max(100),
      network: z.number().min(0).max(100),
      spirit: z.number().min(0).max(100),
      wealth: z.number().min(0).max(100),
      family: z.number().min(0).max(100),
    })
    .optional(),
  tags: z.array(z.string().min(1)).max(30).default([]),
  flags: z.array(z.string().min(1)).max(40).default([]),
  members: z.array(CustomFamilyMemberSchema).default([]),
  customLocation: CustomLocationSchema.optional(),
  personality: z.array(z.string().min(1)).max(6).default([]),
  note: z.string().max(300).default(""),
  seed: z.number().int(),
  worldRules: WorldRulesSchema.default({
    historyMode: "on",
    projectionsEnabled: true,
    eventDensity: "standard",
    luckBias: "standard",
    resultTransparency: "qualitative",
    videoQuality: "standard",
    audio: "on",
  }),
});
export type CustomStartConfig = z.infer<typeof CustomStartConfigSchema>;

export const ObjectiveSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  conditions: z.array(ConditionSchema).min(1),
});
export type Objective = z.infer<typeof ObjectiveSchema>;

export const AchievementSchema = z.object({
  id: z.string().min(1),
  scope: z.enum(["level", "chapter", "global"]).default("level"),
  levelId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  hint: z.string().min(1),
  conditions: z.array(ConditionSchema).min(1),
  isHidden: z.boolean().default(false),
  type: z.enum(["clear", "objective", "contrast"]).default("clear"),
  shareText: z.string().min(1),
});
export type Achievement = z.infer<typeof AchievementSchema>;

export const CareerLevelSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().min(1),
  chapterId: z.string().min(1),
  yearLabel: z.string().min(1),
  locationLabel: z.string().min(1),
  title: z.string().min(1),
  introText: z.string().min(1),
  coreQuestion: z.string().min(1),
  start: CustomStartConfigSchema,
  objectives: z.array(ObjectiveSchema).length(3),
  achievements: z.array(AchievementSchema).length(3),
  historyNotes: z.array(z.string().min(1)).min(1),
  sources: z.array(z.string().min(4)).min(1),
  introVideoId: z.string().min(1),
  outroVideoId: z.string().min(1),
});
export type CareerLevel = z.infer<typeof CareerLevelSchema>;

export const ChapterSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  theme: z.string().min(1),
  levelIds: z.array(z.string().min(1)).min(1),
});
export type Chapter = z.infer<typeof ChapterSchema>;

export const LifeModeSchema = z.enum(["career", "custom"]);
export type LifeMode = z.infer<typeof LifeModeSchema>;

export const EndingSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  priority: z.number().int(),
  conditions: z.array(ConditionSchema).default([]),
  summary: z.string().min(1),
  epitaph: z.string().min(1),
});
export type Ending = z.infer<typeof EndingSchema>;

export const LocationEraProfileSchema = z.object({
  eraStart: z.number().int().min(1900).max(2100),
  eraEnd: z.number().int().min(1900).max(2100),
  archiveName: z.string().min(1),
  tier: z.enum(["urban", "county", "rural"]),
  costIndex: z.number().positive(),
  regionMods: AttrDeltaSchema.default({}),
  familyWeights: z
    .object({
      poor: z.number().nonnegative(),
      modest: z.number().nonnegative(),
      middle: z.number().nonnegative(),
      well_off: z.number().nonnegative(),
    })
    .default({ poor: 30, modest: 40, middle: 25, well_off: 5 }),
});
export type LocationEraProfile = z.infer<typeof LocationEraProfileSchema>;

export const LocationCardSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  province: z.string().min(1),
  description: z.string().min(1),
  profiles: z.array(LocationEraProfileSchema).min(1),
});
export type LocationCard = z.infer<typeof LocationCardSchema>;

export const FamilyBackgroundSchema = z.object({
  class: FamilyClassSchema,
  hukou: z.enum(["urban", "rural"]),
  structure: z.enum(["core", "extended", "single_parent"]),
  fatherJob: z.string(),
  motherJob: z.string(),
  parentEducation: z.enum(["low", "medium", "high"]),
  siblings: z.number().int().min(0).max(12),
  economicBuffer: z.number().min(0).max(100),
  careBurden: z.number().min(0).max(100),
  relationship: z.number().min(0).max(100),
  residenceName: z.string(),
});
export type FamilyBackground = z.infer<typeof FamilyBackgroundSchema>;

export const DelayedEffectInstanceSchema = z.object({
  id: z.string(),
  dueMonthIndex: z.number().int(),
  sourceSituationId: z.string(),
  sourceSituationTitle: z.string(),
  sourceActionLabel: z.string(),
  conditions: z.array(ConditionSchema).default([]),
  effects: EffectsSchema,
  note: z.string(),
  triggerSituationId: z.string().optional(),
});
export type DelayedEffectInstance = z.infer<typeof DelayedEffectInstanceSchema>;

export const ResolveStanceSchema = z.enum(["steady", "all_in", "hedge"]);
export type ResolveStance = z.infer<typeof ResolveStanceSchema>;

export const LifeFocusIdSchema = z.enum(["study", "hustle", "bonds", "rest"]);
export type LifeFocusId = z.infer<typeof LifeFocusIdSchema>;

export const FocusRecordSchema = z.object({
  monthIndex: z.number().int(),
  age: z.number(),
  focusId: LifeFocusIdSchema,
  afterChoiceCount: z.number().int().min(0),
});
export type FocusRecord = z.infer<typeof FocusRecordSchema>;

export const StarTargetSchema = z.object({
  id: z.string().min(1),
  tier: z.enum(["core", "balance", "hidden"]),
  title: z.string().min(1),
  description: z.string().min(1),
  hint: z.string().min(1),
  failureTip: z.string().min(1),
  conditions: z.array(ConditionSchema).min(1),
});
export type StarTarget = z.infer<typeof StarTargetSchema>;

export const EraTrialSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().min(1),
  chapterId: z.string().min(1),
  eraPackId: z.string().min(1),
  featuredStartId: z.string().min(1),
  code: z.string().min(1),
  yearLabel: z.string().min(1),
  locationLabel: z.string().min(1),
  title: z.string().min(1),
  proposition: z.string().min(1),
  introText: z.string().min(1),
  bgAsset: z.string().min(1),
  difficulty: z.enum(["standard", "hardship"]).default("standard"),
  rewindLimit: z.number().int().min(0).max(10).default(2),
  isProjection: z.boolean().default(false),
  start: CustomStartConfigSchema,
  clearConditions: z.array(ConditionSchema).default([]),
  clearLabel: z.string().min(1),
  starTargets: z.array(StarTargetSchema).length(3),
});
export type EraTrial = z.infer<typeof EraTrialSchema>;

export const TrialChapterSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().min(1),
  eraPackId: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  eraRangeLabel: z.string().min(1),
  badgeSeal: z.string().min(1),
  trialIds: z.array(z.string().min(1)).min(1),
});
export type TrialChapter = z.infer<typeof TrialChapterSchema>;

export const ChallengeLevelRecordSchema = z.object({
  trialId: z.string().min(1),
  cleared: z.boolean().default(false),
  bestStars: z.number().int().min(0).max(3).default(0),
  unlockedStarIds: z.array(z.string()).default([]),
  bestEndingTitle: z.string().optional(),
  attempts: z.number().int().min(0).default(0),
  clearedAt: z.string().optional(),
});
export type ChallengeLevelRecord = z.infer<typeof ChallengeLevelRecordSchema>;

export const ChallengeProgressDataSchema = z.object({
  version: z.literal(1).default(1),
  unlockedTrialIds: z.array(z.string()).default([]),
  records: z.record(z.string(), ChallengeLevelRecordSchema).default({}),
});
export type ChallengeProgressData = z.infer<typeof ChallengeProgressDataSchema>;

export const PendingSituationSchema = z.object({
  situationId: z.string().min(1),
  dueMonthIndex: z.number().int(),
  sourceTitle: z.string(),
});
export type PendingSituation = z.infer<typeof PendingSituationSchema>;

export const LifeStateSchema = z.object({
  contentVersion: z.string(),
  birthYear: z.number().int(),
  birthMonth: z.number().int().min(1).max(12),
  birthDay: z.number().int().min(1).max(31),
  birthMonthIndex: z.number().int(),
  currentMonth: z.string(),
  currentMonthIndex: z.number().int(),
  age: z.number(),
  locationId: z.string(),
  gender: GenderSchema,
  family: FamilyBackgroundSchema,
  attrs: z.object({
    health: z.number(),
    knowledge: z.number(),
    network: z.number(),
    spirit: z.number(),
    wealth: z.number(),
    family: z.number(),
  }),
  tags: z.array(z.string()),
  flags: z.array(z.string()),
  delayedEffects: z.array(DelayedEffectInstanceSchema),
  triggeredCounts: z.record(z.string(), z.number()),
  lastTriggeredMonth: z.record(z.string(), z.number()),
  lastChoiceMonthIndex: z.number().int(),
  nextChoiceAfterMonthIndex: z.number().int(),
  choiceCount: z.number().int().min(0),
  fateTargetCount: z.number().int().min(0).max(5),
  fateCardCount: z.number().int().min(0),
  nextFateMonthOffset: z.number().int().min(0),
  alive: z.boolean(),
  ended: z.boolean(),
  causeOfDeath: z.string().optional(),
  activeEventIds: z.array(z.string()),
  eraTags: z.array(z.string()),
  archiveName: z.string(),
  costIndex: z.number(),
  regionMods: AttrDeltaSchema,
  attributionTotals: z.object({
    era: z.number(),
    region: z.number(),
    family: z.number(),
    accumulation: z.number(),
    luck: z.number(),
  }),
  historyModeOff: z.boolean().optional(),
  projectionsEnabled: z.boolean().optional(),
  eventDensity: z.enum(["sparse", "standard", "dense"]).optional(),
  luckBias: z.enum(["hardship", "standard", "smooth"]).optional(),
  careerMilestones: z.array(z.string()).default([]),
  displayLocationName: z.string().optional(),
  baseLocationId: z.string().optional(),
  customRegionMods: z.record(z.string(), z.number()).optional(),
  worldRules: WorldRulesSchema.optional(),
  eraPackId: z.string().optional(),
  featuredStartId: z.string().optional(),
  people: z.array(KeyPersonSchema).default([]),
  pendingSituationQueue: z.array(PendingSituationSchema).default([]),
  arcProgress: z.record(z.string(), z.number()).default({}),
  resolveChips: z.number().int().min(0).max(6).default(2),
  maxResolveChips: z.number().int().min(1).max(6).default(3),
  relicIds: z.array(z.string()).default([]),
  relicOneShotUsed: z.array(z.string()).default([]),
  delayedTriggeredCount: z.number().int().min(0).default(0),
  trialId: z.string().optional(),
  trialRewindsUsed: z.number().int().min(0).default(0),
  trialUnlockedStarIds: z.array(z.string()).default([]),
});
export type LifeState = z.infer<typeof LifeStateSchema>;

export const ChoiceRecordSchema = z.object({
  monthIndex: z.number().int(),
  age: z.number(),
  situationId: z.string(),
  actionId: z.string(),
  outcomeId: z.string(),
  isFateCard: z.boolean().default(false),
  stance: ResolveStanceSchema.optional(),
});
export type ChoiceRecord = z.infer<typeof ChoiceRecordSchema>;

export const AttributionCategorySchema = z.enum([
  "era",
  "region",
  "family",
  "accumulation",
  "luck",
]);
export type AttributionCategory = z.infer<typeof AttributionCategorySchema>;

export const AttributionItemSchema = z.object({
  value: z.number().int(),
  note: z.string(),
});
export type AttributionItem = z.infer<typeof AttributionItemSchema>;

export const FiveAttributionSchema = z.object({
  era: AttributionItemSchema,
  region: AttributionItemSchema,
  family: AttributionItemSchema,
  accumulation: AttributionItemSchema,
  luck: AttributionItemSchema,
});
export type FiveAttribution = z.infer<typeof FiveAttributionSchema>;

export const AttrDeltaMapSchema = z.record(z.string(), z.number()).transform((val) => {
  const out: Partial<Record<AttrKey, number>> = {};
  for (const key of ATTR_KEYS) {
    if (typeof val[key] === "number") out[key] = val[key];
  }
  return out;
});

export const ResolutionResultSchema = z.object({
  situationId: z.string(),
  situationTitle: z.string(),
  situationText: z.string(),
  actionId: z.string(),
  actionLabel: z.string(),
  outcomeId: z.string(),
  month: z.string(),
  age: z.number(),
  isFateCard: z.boolean(),
  baseDelta: z.record(z.string(), z.number()),
  finalDelta: z.record(z.string(), z.number()),
  attribution: FiveAttributionSchema,
  delayedTriggered: z.array(
    z.object({
      note: z.string(),
      sourceSituationTitle: z.string(),
      delta: z.record(z.string(), z.number()),
    }),
  ),
  scheduledDelayedCount: z.number().int(),
  text: z.string(),
  attributionNote: z.string(),
  milestoneScore: z.number(),
  newTags: z.array(z.string()),
  newFlags: z.array(z.string()),
  outcomeTier: OutcomeTierSchema.optional(),
  outcomeBeats: z.array(StageBeatSchema).optional(),
  topStamps: z
    .array(
      z.object({
        category: AttributionCategorySchema,
        label: z.string(),
        direction: z.enum(["up", "down", "neutral"]),
        shortTag: z.string(),
        explanation: z.string(),
      }),
    )
    .optional(),
  stance: ResolveStanceSchema.optional(),
  triggeredRelics: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        seal: z.string(),
        effectNote: z.string(),
      }),
    )
    .optional(),
  newlyEarnedRelicIds: z.array(z.string()).optional(),
  newlyUnlockedStarIds: z.array(z.string()).optional(),
  peopleDelta: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        role: z.string(),
        bondDelta: z.number(),
      }),
    )
    .optional(),
});
export type ResolutionResult = z.infer<typeof ResolutionResultSchema>;

export const HistoryEntrySchema = z.object({
  monthIndex: z.number().int(),
  month: z.string(),
  age: z.number(),
  kind: z.enum(["fate", "choice", "delayed", "world", "focus"]),
  title: z.string(),
  text: z.string(),
  score: z.number().default(0),
  delta: z.record(z.string(), z.number()).default({}),
});
export type HistoryEntry = z.infer<typeof HistoryEntrySchema>;

export const LifeCardSchema = z.object({
  endingId: z.string(),
  title: z.string(),
  birthDate: z.string(),
  deathDate: z.string(),
  deathLabel: z.string(),
  locationName: z.string(),
  archiveName: z.string(),
  summary: z.string(),
  epitaph: z.string(),
  turningPoints: z.array(
    z.object({
      month: z.string(),
      age: z.number(),
      title: z.string(),
      text: z.string(),
    }),
  ),
  attributionSummary: z.record(z.string(), z.object({ total: z.number(), note: z.string() })),
  finalAttrs: z.record(z.string(), z.number()),
  tags: z.array(z.string()),
  seed: z.number().int(),
  choiceCount: z.number().int(),
  causeOfDeath: z.string().optional(),
  lifeMode: LifeModeSchema.optional(),
  displayLocationName: z.string().optional(),
  priorLifeSummary: z.string().optional(),
  portrait: PortraitEndingSchema.optional(),
  eraPackId: z.string().optional(),
  featuredStartId: z.string().optional(),
  peopleSnapshot: z.array(KeyPersonSchema).optional(),
  relicIds: z.array(z.string()).optional(),
  trialId: z.string().optional(),
});
export type LifeCard = z.infer<typeof LifeCardSchema>;

export const LifeInputSchema = z.object({
  gender: GenderSchema,
  birthYear: z.number().int().min(1500).max(2300),
  birthMonth: z.number().int().min(1).max(12).default(6),
  birthDay: z.number().int().min(1).max(31).default(1),
  locationId: z.string().min(1),
  eraPackId: z.string().optional(),
  featuredStartId: z.string().optional(),
});
export type LifeInput = z.infer<typeof LifeInputSchema>;

export const LifeRecordSchema = z.object({
  contentVersion: z.string(),
  seed: z.number().int(),
  rngState: z.number().int().nonnegative(),
  initialInput: LifeInputSchema,
  currentMonth: z.string(),
  choices: z.array(ChoiceRecordSchema),
  lifeCard: LifeCardSchema.optional(),
  lifeMode: LifeModeSchema.optional(),
  careerLevelId: z.string().optional(),
  customConfig: CustomStartConfigSchema.optional(),
});
export type LifeRecord = z.infer<typeof LifeRecordSchema>;

export const LifeSessionSchema = z.object({
  schemaVersion: z.literal(1),
  seed: z.number().int(),
  rngState: z.number().int().nonnegative(),
  initialInput: LifeInputSchema,
  contentVersion: z.string(),
  state: LifeStateSchema,
  currentSituation: SituationSchema.nullable(),
  currentSituationText: z.string(),
  currentSituationTriggeredCount: z.number().int().default(0),
  lastResults: z.array(ResolutionResultSchema),
  pendingDelayedNotes: z.array(
    z.object({
      note: z.string(),
      sourceSituationTitle: z.string(),
      delta: z.record(z.string(), z.number()),
    }),
  ),
  history: z.array(HistoryEntrySchema),
  choices: z.array(ChoiceRecordSchema),
  lifeCard: LifeCardSchema.nullable(),
  seenWorldEventIds: z.array(z.string()),
  monthsAdvanced: z.number().int(),
  lifeMode: LifeModeSchema.optional(),
  careerLevelId: z.string().optional(),
  customConfig: CustomStartConfigSchema.optional(),
  focusRecords: z.array(FocusRecordSchema).default([]),
});
export type LifeSession = z.infer<typeof LifeSessionSchema>;

export const ContentBundleSchema = z.object({
  contentVersion: z.string(),
  birthYears: z.array(z.number().int()),
  locations: z.array(LocationCardSchema).min(1),
  worldEvents: z.array(WorldEventSchema),
  situations: z.array(SituationSchema),
  actions: z.array(ActionSchema),
  outcomes: z.array(OutcomeSchema),
  endings: z.array(EndingSchema).min(1),
  transitionVideos: z.array(TransitionVideoSchema).default([]),
  stageTransitionRules: z.array(StageTransitionRuleSchema).default([]),
  chapters: z.array(ChapterSchema).default([]),
  careerLevels: z.array(CareerLevelSchema).default([]),
  eraPacks: z.array(EraPackSchema).default([]),
  trialChapters: z.array(TrialChapterSchema).default([]),
  eraTrials: z.array(EraTrialSchema).default([]),
});
export type ContentBundle = z.infer<typeof ContentBundleSchema>;

export const StartCardProgressSchema = z.object({
  birthYear: z.number().int(),
  locationId: z.string(),
  played: z.number().int().min(0),
  unlockedEndingIds: z.array(z.string()),
  latestEndingId: z.string().optional(),
  latestTitle: z.string().optional(),
});
export type StartCardProgress = z.infer<typeof StartCardProgressSchema>;

export const CollectionDataSchema = z.object({
  records: z.array(
    z.object({
      id: z.string(),
      createdAt: z.string(),
      record: LifeRecordSchema,
      card: LifeCardSchema,
    }),
  ),
  startCards: z.array(StartCardProgressSchema),
  unlockedEndingIds: z.array(z.string()),
  unlockedRelicIds: z.array(z.string()).default([]),
});
export type CollectionData = z.infer<typeof CollectionDataSchema>;
