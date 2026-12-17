/**
 * Reactive, localStorage-persisted Simulation Configuration Store for BiddyBooSims.
 * Powers the unified Admin SIM Studio (Tab 1: SIM Controls, Tab 2: Test Harness)
 * so frequencies, durations, probabilities, speeds, and interruption rules can be
 * tuned live with zero page reloads — while defaulting cleanly to canonical timings.
 */

export const SIM_CONFIG_STORAGE_KEY = 'biddyboo_sim_config_v1';

export type CharacterSpeedId = 'kandy' | 'rani' | 'raja' | 'billie' | 'milo' | 'ginger';

export type RoutineKey =
  | 'toilet'
  | 'smoke'
  | 'coffee'
  | 'raniDoor'
  | 'catFlap'
  | 'gingerRaid'
  | 'bellyRoll'
  | 'tugRope'
  | 'miloTeddy'
  | 'rajaTp'
  | 'laser'
  | 'raniMirror'
  | 'miloBlanket'
  | 'miloGuard'
  | 'catKnockOff'
  | 'kandyTidy'
  | 'bowlGuard'
  | 'playChase'
  | 'billieSecurityWalk'
  | 'arcadeGame'
  | 'readingBook'
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'sinkWashUp'
  | 'gardenSmoke'
  | 'gardenChase'
  | 'phoneDoomScroll'
  | 'vrGameplay'
  | 'raniSwatMilo'
  | 'featherWand'
  | 'tvWatch'
  | 'sofaGaming'
  | 'humanQuirks'
  | 'clothesChange'
  | 'bedSheetChange'
  | 'washingMachine'
  | 'bathroomSinkHygiene'
  | 'showerRoutine'
  | 'gymRoutine'
  | 'lacyParcel'
  | 'setScenes'
  | 'ambientChat';

export interface RoutineControlConfig {
  /** Enables autonomous triggering for this behavior (manual clicks & Test Harness always work). */
  enabled: boolean;
  /** Target repeat cooldown in seconds (lower = happens more often). */
  cooldownSec: number;
}

export interface GlobalSimControls {
  /** Global simulation clock multiplier (`0.25` slow-mo .. `4.0` fast-forward; camera stays 1x). */
  timeScale: number;
  /** Soft-pauses simulation ticks while keeping camera orbit & inspection live. */
  paused: boolean;
  /** Scales routine action durations (`>1` snappier, `<1` more leisurely). */
  actionTempo: number;
  /** Global multiplier on all autonomous cooldown intervals (`<1` busier, `>1` calmer). */
  globalCooldownScale: number;
  /** Enables idle wandering & random furniture sitting between scripts. */
  freeRoamingEnabled: boolean;
  /** Enables floating Zzz / dream bubbles when pets or Kandy nap. */
  sleepBubblesEnabled: boolean;
}

export interface RoutineDurationConfig {
  smokeSec: number;
  toiletSitSec: number;
  toiletWipeSec: number;
  toiletPeeSec: number;
  toiletWashSec: number;
  coffeeSipSec: number;
  coffeeFillSec: number;
  outdoorChaseMinSec: number;
  raniRainRefusalSec: number;
  teddyHumpSec: number;
  teddySpraySec: number;
  rajaTpRipSec: number;
  rajaTpPounceSec: number;
  kandyTpCleanSec: number;
  bellyWaitSec: number;
  bellyRubSec: number;
  tugRoundSec: number;
  tugRaniDragSec: number;
  tugSulkSec: number;
  playChaseSec: number;
  arcadePlaySec: number;
  readingSec: number;
  breakfastCookSec: number;
  breakfastEatSec: number;
  lunchEatSec: number;
  dinnerCookSec: number;
  dinnerEatSec: number;
  sinkWashSec: number;
  patioSnoozeSec: number;
  lawnRollSec: number;
  phoneScrollSec: number;
  vrPlaySec: number;
  miloCowerSec: number;
  featherPlaySec: number;
  tvWatchSec: number;
  sofaGamingSec: number;
  washerCycleSec: number;
  showerSec: number;
  gymPilatesSec: number;
  gymWeightsSec: number;
  lacyParcelAwaySec: number;
}

export interface RoutineProbabilityConfig {
  /** Chance Kandy sits for Poo vs stands to Pee (`0..1`, default `0.50`). */
  toiletPooChance: number;
  /** Chance Kandy drinks coffee in Kitchen vs Living Room sofa/chair (`0..1`, default `0.50`). */
  coffeeKitchenChance: number;
  /** Chance Raja accepts Milo's Rainbow Tug-of-War invite (`0..1`, default `0.72`). */
  tugAcceptRaja: number;
  /** Chance Billie accepts Milo's Rainbow Tug-of-War invite (`0..1`, default `0.58`). */
  tugAcceptBillie: number;
  /** Chance Queen Rani accepts & drags upside-down Milo (`0..1`, default `0.44`). */
  tugAcceptRani: number;
  /** Chance Milo wins each Tug-of-War round vs Raja/Billie (`0..1`, default `0.50`). */
  tugMiloWinChance: number;
  /** Chance Queen Rani chooses Back Door vs Front Door when not in Kitchen (`0..1`, default `0.50`). */
  raniBackDoorChance: number;
  /** Chance selective Queen Rani indulges Kandy's Cat Feather Stick teasing (`0..1`, default `0.45`; Milo is ALWAYS refused with regal disdain!). */
  featherRaniAcceptKandy: number;
}

export interface InterruptionRulesConfig {
  /** Kandy Toilet cannot be interrupted by Queen Rani door demands (default `true`). */
  toiletUninterruptible: boolean;
  /** Queen Rani door return calls preempt Kandy's Smoke/Coffee breaks (default `true`). */
  raniPreemptsKandyCasual: boolean;
  /** Kandy only runs to the door AFTER Queen Rani arrives & waits there (default `true`). */
  raniDoorWaitBeforeKandyRuns: boolean;
  /** Kandy cleans Raja's Bathroom TP mess first whenever entering the Bathroom (default `true`). */
  kandyCleansTpOnBathroomEntry: boolean;
  /** Kandy waits politely if Queen Rani or another pet is on the Bathroom Sink (default `true`). */
  kandyWaitsForOccupiedSink: boolean;
  /** Kandy catches & water-sprays Milo if he walks into Living Room mid-Teddy hump (default `true`). */
  kandyCatchesMiloTeddy: boolean;
  /** Kitchen residents flee to behind Sofa / Front Door during a Ginger Intruder raid (default `true`). */
  kitchenEvacuatesOnGingerRaid: boolean;
  /** Queen Rani ignores/mocks other pets rolling belly-up instead of obliging (default `true`). */
  raniMocksOtherBellyRolls: boolean;
  /** Full-cast Hammer Set Scenes cleanly cancel active Tier 4 routines (default `true`). */
  setScenesPreemptRoutines: boolean;
  /** Ambient bio-driven chats can trigger their linked follow-up physical actions (default `true`). */
  chatTriggersActions: boolean;
}

export interface SimConfig {
  version: 2;
  activePreset: SimPresetId | 'custom';
  global: GlobalSimControls;
  characterSpeeds: Record<CharacterSpeedId, number>;
  interruptions: InterruptionRulesConfig;
  routines: Record<RoutineKey, RoutineControlConfig>;
  durations: RoutineDurationConfig;
  probabilities: RoutineProbabilityConfig;
}

export type SimPresetId = 'default' | 'comedy_chaos' | 'chill_evening' | 'rapid_qa' | 'no_locks';

export interface SimPresetMeta {
  id: SimPresetId;
  emoji: string;
  label: string;
  description: string;
  apply: (base: SimConfig) => SimConfig;
}

export function createDefaultSimConfig(): SimConfig {
  return {
    version: 2,
    activePreset: 'default',
    global: {
      timeScale: 1.0,
      paused: false,
      actionTempo: 1.0,
      globalCooldownScale: 1.0,
      freeRoamingEnabled: true,
      sleepBubblesEnabled: true,
    },
    characterSpeeds: {
      kandy: 1.0,
      rani: 1.0,
      raja: 1.0,
      billie: 1.0,
      milo: 1.0,
      ginger: 1.0,
    },
    interruptions: {
      toiletUninterruptible: true,
      raniPreemptsKandyCasual: true,
      raniDoorWaitBeforeKandyRuns: true,
      kandyCleansTpOnBathroomEntry: true,
      kandyWaitsForOccupiedSink: true,
      kandyCatchesMiloTeddy: true,
      kitchenEvacuatesOnGingerRaid: true,
      raniMocksOtherBellyRolls: true,
      setScenesPreemptRoutines: true,
      chatTriggersActions: true,
    },
    routines: {
      toilet: { enabled: true, cooldownSec: 68 },
      smoke: { enabled: true, cooldownSec: 55 },
      coffee: { enabled: true, cooldownSec: 56 },
      raniDoor: { enabled: true, cooldownSec: 44 },
      catFlap: { enabled: true, cooldownSec: 44 },
      gingerRaid: { enabled: true, cooldownSec: 60 },
      bellyRoll: { enabled: true, cooldownSec: 46 },
      tugRope: { enabled: true, cooldownSec: 58 },
      miloTeddy: { enabled: true, cooldownSec: 62 },
      rajaTp: { enabled: true, cooldownSec: 72 },
      laser: { enabled: true, cooldownSec: 64 },
      raniMirror: { enabled: true, cooldownSec: 78 },
      miloBlanket: { enabled: true, cooldownSec: 12 },
      miloGuard: { enabled: true, cooldownSec: 36 },
      catKnockOff: { enabled: true, cooldownSec: 14 },
      kandyTidy: { enabled: true, cooldownSec: 10 },
      bowlGuard: { enabled: true, cooldownSec: 8 },
      playChase: { enabled: true, cooldownSec: 22 },
      billieSecurityWalk: { enabled: true, cooldownSec: 68 },
      arcadeGame: { enabled: true, cooldownSec: 64 },
      readingBook: { enabled: true, cooldownSec: 72 },
      breakfast: { enabled: true, cooldownSec: 210 },
      lunch: { enabled: true, cooldownSec: 210 },
      dinner: { enabled: true, cooldownSec: 210 },
      sinkWashUp: { enabled: true, cooldownSec: 18 },
      gardenSmoke: { enabled: true, cooldownSec: 75 },
      gardenChase: { enabled: true, cooldownSec: 68 },
      phoneDoomScroll: { enabled: true, cooldownSec: 95 },
      vrGameplay: { enabled: true, cooldownSec: 145 },
      raniSwatMilo: { enabled: true, cooldownSec: 84 },
      featherWand: { enabled: true, cooldownSec: 72 },
      tvWatch: { enabled: true, cooldownSec: 68 },
      sofaGaming: { enabled: true, cooldownSec: 86 },
      humanQuirks: { enabled: true, cooldownSec: 28 },
      clothesChange: { enabled: true, cooldownSec: 165 },
      bedSheetChange: { enabled: true, cooldownSec: 215 },
      washingMachine: { enabled: true, cooldownSec: 95 },
      bathroomSinkHygiene: { enabled: true, cooldownSec: 155 },
      showerRoutine: { enabled: true, cooldownSec: 220 },
      gymRoutine: { enabled: true, cooldownSec: 240 },
      lacyParcel: { enabled: true, cooldownSec: 210 },
      setScenes: { enabled: true, cooldownSec: 115 },
      ambientChat: { enabled: true, cooldownSec: 20 },
    },
    durations: {
      smokeSec: 18.0,
      toiletSitSec: 2.0,
      toiletWipeSec: 1.65,
      toiletPeeSec: 3.0,
      toiletWashSec: 2.6,
      coffeeSipSec: 12.0,
      coffeeFillSec: 2.2,
      outdoorChaseMinSec: 5.5,
      raniRainRefusalSec: 2.0,
      teddyHumpSec: 5.0,
      teddySpraySec: 1.9,
      rajaTpRipSec: 3.4,
      rajaTpPounceSec: 2.1,
      kandyTpCleanSec: 2.2,
      bellyWaitSec: 6.2,
      bellyRubSec: 4.2,
      tugRoundSec: 2.0,
      tugRaniDragSec: 3.4,
      tugSulkSec: 4.2,
      playChaseSec: 11.5,
      arcadePlaySec: 14.0,
      readingSec: 22.0,
      breakfastCookSec: 6.5,
      breakfastEatSec: 12.0,
      lunchEatSec: 13.0,
      dinnerCookSec: 9.0,
      dinnerEatSec: 14.0,
      sinkWashSec: 7.5,
      patioSnoozeSec: 10.0,
      lawnRollSec: 6.5,
      phoneScrollSec: 14.0,
      vrPlaySec: 16.0,
      miloCowerSec: 11.5,
      featherPlaySec: 10.8,
      tvWatchSec: 18.0,
      sofaGamingSec: 18.0,
      washerCycleSec: 18.0,
      showerSec: 7.5,
      gymPilatesSec: 6.0,
      gymWeightsSec: 5.5,
      lacyParcelAwaySec: 2.4,
    },
    probabilities: {
      toiletPooChance: 0.5,
      coffeeKitchenChance: 0.5,
      tugAcceptRaja: 0.72,
      tugAcceptBillie: 0.58,
      tugAcceptRani: 0.44,
      tugMiloWinChance: 0.5,
      raniBackDoorChance: 0.5,
      featherRaniAcceptKandy: 0.45,
    },
  };
}

export const SIM_PRESETS: readonly SimPresetMeta[] = [
  {
    id: 'default',
    emoji: '🏡',
    label: 'Default House',
    description: 'Canonical V2.50 calm pacing, longer cat/Milo naps & balanced routines.',
    apply: () => createDefaultSimConfig(),
  },
  {
    id: 'comedy_chaos',
    emoji: '🎭',
    label: 'Comedy Chaos',
    description: 'Half cooldowns, snappy walks, high prank/tug accept rates & non-stop antics!',
    apply: (base) => {
      const cfg = cloneSimConfig(base);
      cfg.activePreset = 'comedy_chaos';
      cfg.global.globalCooldownScale = 0.45;
      cfg.global.actionTempo = 1.15;
      cfg.characterSpeeds = { kandy: 1.15, rani: 1.15, raja: 1.3, billie: 1.15, milo: 1.3, ginger: 1.25 };
      cfg.probabilities.tugAcceptRaja = 0.9;
      cfg.probabilities.tugAcceptBillie = 0.85;
      cfg.probabilities.tugAcceptRani = 0.75;
      cfg.routines.ambientChat.cooldownSec = 10;
      cfg.routines.playChase.cooldownSec = 9;
      return cfg;
    },
  },
  {
    id: 'chill_evening',
    emoji: '☕',
    label: 'Chill Evening',
    description: 'Longer coffee, smokes & belly rubs; calmer pacing; raids & pranks rarer.',
    apply: (base) => {
      const cfg = cloneSimConfig(base);
      cfg.activePreset = 'chill_evening';
      cfg.global.globalCooldownScale = 1.6;
      cfg.global.actionTempo = 0.85;
      cfg.characterSpeeds = { kandy: 0.9, rani: 0.88, raja: 0.95, billie: 0.85, milo: 0.95, ginger: 0.95 };
      cfg.durations.smokeSec = 24.0;
      cfg.durations.coffeeSipSec = 16.0;
      cfg.durations.bellyRubSec = 6.5;
      cfg.routines.gingerRaid.cooldownSec = 140;
      cfg.routines.rajaTp.cooldownSec = 130;
      return cfg;
    },
  },
  {
    id: 'rapid_qa',
    emoji: '⚡',
    label: 'Rapid QA (2×)',
    description: '2× sim speed, 0.35× cooldowns & crisp actions to soak-test flow fast.',
    apply: (base) => {
      const cfg = cloneSimConfig(base);
      cfg.activePreset = 'rapid_qa';
      cfg.global.timeScale = 2.0;
      cfg.global.globalCooldownScale = 0.35;
      cfg.global.actionTempo = 1.35;
      cfg.routines.setScenes.cooldownSec = 70;
      return cfg;
    },
  },
  {
    id: 'no_locks',
    emoji: '🔓',
    label: 'Lax Rules Test',
    description: 'Relaxes interruption guards (e.g., Rani obliges belly rolls, no kitchen panic) for flow testing.',
    apply: (base) => {
      const cfg = cloneSimConfig(base);
      cfg.activePreset = 'no_locks';
      cfg.interruptions.raniMocksOtherBellyRolls = false;
      cfg.interruptions.kitchenEvacuatesOnGingerRaid = false;
      cfg.interruptions.kandyCatchesMiloTeddy = false;
      cfg.interruptions.kandyWaitsForOccupiedSink = false;
      return cfg;
    },
  },
];

export function cloneSimConfig(cfg: SimConfig): SimConfig {
  return {
    version: 2,
    activePreset: cfg.activePreset,
    global: { ...cfg.global },
    characterSpeeds: { ...cfg.characterSpeeds },
    interruptions: { ...cfg.interruptions },
    routines: Object.fromEntries(
      Object.entries(cfg.routines).map(([k, v]) => [k, { ...v }])
    ) as Record<RoutineKey, RoutineControlConfig>,
    durations: { ...cfg.durations },
    probabilities: { ...cfg.probabilities },
  };
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function readNum(obj: Record<string, unknown> | undefined, key: string, fallback: number, min: number, max: number): number {
  const raw = obj?.[key];
  return typeof raw === 'number' && Number.isFinite(raw) ? clamp(raw, min, max) : fallback;
}

function readBool(obj: Record<string, unknown> | undefined, key: string, fallback: boolean): boolean {
  const raw = obj?.[key];
  return typeof raw === 'boolean' ? raw : fallback;
}

/**
 * Safely merges partial/imported JSON into a complete, clamped SimConfig.
 */
export function sanitizeSimConfig(raw: unknown): SimConfig {
  const def = createDefaultSimConfig();
  if (!raw || typeof raw !== 'object') return def;
  const src = raw as Record<string, unknown>;
  const g = (src.global && typeof src.global === 'object' ? src.global : undefined) as
    | Record<string, unknown>
    | undefined;
  const sp = (src.characterSpeeds && typeof src.characterSpeeds === 'object'
    ? src.characterSpeeds
    : undefined) as Record<string, unknown> | undefined;
  const intr = (src.interruptions && typeof src.interruptions === 'object'
    ? src.interruptions
    : undefined) as Record<string, unknown> | undefined;
  const dur = (src.durations && typeof src.durations === 'object'
    ? src.durations
    : undefined) as Record<string, unknown> | undefined;
  const prob = (src.probabilities && typeof src.probabilities === 'object'
    ? src.probabilities
    : undefined) as Record<string, unknown> | undefined;
  const rts = (src.routines && typeof src.routines === 'object'
    ? src.routines
    : undefined) as Record<string, unknown> | undefined;

  const presetRaw = src.activePreset;
  const validPreset =
    presetRaw === 'custom' || SIM_PRESETS.some((p) => p.id === presetRaw)
      ? (presetRaw as SimConfig['activePreset'])
      : 'custom';

  const hasExplicitVersion = typeof src.version === 'number';
  const savedVersion: number = typeof src.version === 'number' ? src.version : def.version;
  // Returning users on unmodified v1 named presets ('default', 'chill_evening', etc.) auto-upgrade to V2.50!
  if (hasExplicitVersion && savedVersion < 2 && validPreset !== 'custom') {
    const presetMeta = SIM_PRESETS.find((p) => p.id === validPreset);
    return presetMeta ? presetMeta.apply(createDefaultSimConfig()) : createDefaultSimConfig();
  }

  const cfg = createDefaultSimConfig();
  cfg.activePreset = validPreset;

  cfg.global = {
    timeScale: readNum(g, 'timeScale', def.global.timeScale, 0.25, 4.0),
    paused: readBool(g, 'paused', def.global.paused),
    actionTempo: readNum(g, 'actionTempo', def.global.actionTempo, 0.4, 2.5),
    globalCooldownScale: readNum(g, 'globalCooldownScale', def.global.globalCooldownScale, 0.2, 3.0),
    freeRoamingEnabled: readBool(g, 'freeRoamingEnabled', def.global.freeRoamingEnabled),
    sleepBubblesEnabled: readBool(g, 'sleepBubblesEnabled', def.global.sleepBubblesEnabled),
  };

  for (const id of Object.keys(def.characterSpeeds) as CharacterSpeedId[]) {
    cfg.characterSpeeds[id] = readNum(sp, id, def.characterSpeeds[id], 0.35, 2.5);
  }

  for (const key of Object.keys(def.interruptions) as Array<keyof InterruptionRulesConfig>) {
    cfg.interruptions[key] = readBool(intr, key, def.interruptions[key]);
  }

  for (const key of Object.keys(def.routines) as RoutineKey[]) {
    const r = rts?.[key] as Record<string, unknown> | undefined;
    cfg.routines[key] = {
      enabled: readBool(r, 'enabled', def.routines[key].enabled),
      cooldownSec: readNum(r, 'cooldownSec', def.routines[key].cooldownSec, 4, 240),
    };
  }

  cfg.durations = {
    smokeSec: readNum(dur, 'smokeSec', def.durations.smokeSec, 2.0, 45.0),
    toiletSitSec: readNum(dur, 'toiletSitSec', def.durations.toiletSitSec, 0.5, 8.0),
    toiletWipeSec: readNum(dur, 'toiletWipeSec', def.durations.toiletWipeSec, 0.5, 5.0),
    toiletPeeSec: readNum(dur, 'toiletPeeSec', def.durations.toiletPeeSec, 1.0, 8.0),
    toiletWashSec: readNum(dur, 'toiletWashSec', def.durations.toiletWashSec, 0.8, 8.0),
    coffeeSipSec: readNum(dur, 'coffeeSipSec', def.durations.coffeeSipSec, 1.5, 30.0),
    coffeeFillSec: readNum(dur, 'coffeeFillSec', def.durations.coffeeFillSec, 0.8, 6.0),
    outdoorChaseMinSec: readNum(dur, 'outdoorChaseMinSec', def.durations.outdoorChaseMinSec, 2.0, 20.0),
    raniRainRefusalSec: readNum(dur, 'raniRainRefusalSec', def.durations.raniRainRefusalSec, 0.5, 6.0),
    teddyHumpSec: readNum(dur, 'teddyHumpSec', def.durations.teddyHumpSec, 1.5, 15.0),
    teddySpraySec: readNum(dur, 'teddySpraySec', def.durations.teddySpraySec, 0.8, 5.0),
    rajaTpRipSec: readNum(dur, 'rajaTpRipSec', def.durations.rajaTpRipSec, 1.0, 10.0),
    rajaTpPounceSec: readNum(dur, 'rajaTpPounceSec', def.durations.rajaTpPounceSec, 0.8, 8.0),
    kandyTpCleanSec: readNum(dur, 'kandyTpCleanSec', def.durations.kandyTpCleanSec, 0.8, 6.0),
    bellyWaitSec: readNum(dur, 'bellyWaitSec', def.durations.bellyWaitSec, 2.0, 15.0),
    bellyRubSec: readNum(dur, 'bellyRubSec', def.durations.bellyRubSec, 1.5, 12.0),
    tugRoundSec: readNum(dur, 'tugRoundSec', def.durations.tugRoundSec, 0.8, 5.0),
    tugRaniDragSec: readNum(dur, 'tugRaniDragSec', def.durations.tugRaniDragSec, 1.2, 8.0),
    tugSulkSec: readNum(dur, 'tugSulkSec', def.durations.tugSulkSec, 1.0, 12.0),
    playChaseSec: readNum(dur, 'playChaseSec', def.durations.playChaseSec, 4.0, 25.0),
    arcadePlaySec: readNum(dur, 'arcadePlaySec', def.durations.arcadePlaySec, 4.0, 35.0),
    readingSec: readNum(dur, 'readingSec', def.durations.readingSec, 6.0, 45.0),
    breakfastCookSec: readNum(dur, 'breakfastCookSec', def.durations.breakfastCookSec, 2.5, 20.0),
    breakfastEatSec: readNum(dur, 'breakfastEatSec', def.durations.breakfastEatSec, 4.0, 30.0),
    lunchEatSec: readNum(dur, 'lunchEatSec', def.durations.lunchEatSec, 4.0, 30.0),
    dinnerCookSec: readNum(dur, 'dinnerCookSec', def.durations.dinnerCookSec, 3.0, 25.0),
    dinnerEatSec: readNum(dur, 'dinnerEatSec', def.durations.dinnerEatSec, 4.0, 30.0),
    sinkWashSec: readNum(dur, 'sinkWashSec', def.durations.sinkWashSec, 2.5, 20.0),
    patioSnoozeSec: readNum(dur, 'patioSnoozeSec', def.durations.patioSnoozeSec, 4.0, 30.0),
    lawnRollSec: readNum(dur, 'lawnRollSec', def.durations.lawnRollSec, 3.0, 20.0),
    phoneScrollSec: readNum(dur, 'phoneScrollSec', def.durations.phoneScrollSec, 6.0, 40.0),
    vrPlaySec: readNum(dur, 'vrPlaySec', def.durations.vrPlaySec, 6.0, 40.0),
    miloCowerSec: readNum(dur, 'miloCowerSec', def.durations.miloCowerSec, 4.0, 30.0),
    featherPlaySec: readNum(dur, 'featherPlaySec', def.durations.featherPlaySec, 3.6, 28.8),
    tvWatchSec: readNum(dur, 'tvWatchSec', def.durations.tvWatchSec, 6.0, 45.0),
    sofaGamingSec: readNum(dur, 'sofaGamingSec', def.durations.sofaGamingSec, 6.0, 45.0),
    washerCycleSec: readNum(dur, 'washerCycleSec', def.durations.washerCycleSec, 6.0, 45.0),
    showerSec: readNum(dur, 'showerSec', def.durations.showerSec, 3.0, 25.0),
    gymPilatesSec: readNum(dur, 'gymPilatesSec', def.durations.gymPilatesSec, 1.5, 25.0),
    gymWeightsSec: readNum(dur, 'gymWeightsSec', def.durations.gymWeightsSec, 1.5, 25.0),
    lacyParcelAwaySec: readNum(dur, 'lacyParcelAwaySec', def.durations.lacyParcelAwaySec, 0.8, 12.0),
  };

  cfg.probabilities = {
    toiletPooChance: readNum(prob, 'toiletPooChance', def.probabilities.toiletPooChance, 0, 1),
    coffeeKitchenChance: readNum(prob, 'coffeeKitchenChance', def.probabilities.coffeeKitchenChance, 0, 1),
    tugAcceptRaja: readNum(prob, 'tugAcceptRaja', def.probabilities.tugAcceptRaja, 0, 1),
    tugAcceptBillie: readNum(prob, 'tugAcceptBillie', def.probabilities.tugAcceptBillie, 0, 1),
    tugAcceptRani: readNum(prob, 'tugAcceptRani', def.probabilities.tugAcceptRani, 0, 1),
    tugMiloWinChance: readNum(prob, 'tugMiloWinChance', def.probabilities.tugMiloWinChance, 0, 1),
    raniBackDoorChance: readNum(prob, 'raniBackDoorChance', def.probabilities.raniBackDoorChance, 0, 1),
    featherRaniAcceptKandy: readNum(
      prob,
      'featherRaniAcceptKandy',
      def.probabilities.featherRaniAcceptKandy,
      0,
      1
    ),
  };

  return cfg;
}

// ==================== LIVE SINGLETON STORE ====================

type SimConfigListener = (cfg: SimConfig) => void;

let currentSimConfig: SimConfig = loadSimConfigFromStorage();
const listeners = new Set<SimConfigListener>();

function getBrowserLocalStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadSimConfigFromStorage(storage?: Storage | null): SimConfig {
  try {
    const s = getBrowserLocalStorage(storage);
    const raw = s?.getItem(SIM_CONFIG_STORAGE_KEY);
    if (!raw) return createDefaultSimConfig();
    return sanitizeSimConfig(JSON.parse(raw));
  } catch {
    return createDefaultSimConfig();
  }
}

export function saveSimConfigToStorage(cfg: SimConfig, storage?: Storage | null): void {
  try {
    const s = getBrowserLocalStorage(storage);
    s?.setItem(SIM_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function getSimConfig(): SimConfig {
  return currentSimConfig;
}

export function subscribeSimConfig(listener: SimConfigListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emitSimConfig(): void {
  saveSimConfigToStorage(currentSimConfig);
  for (const fn of listeners) {
    fn(currentSimConfig);
  }
}

export function updateSimConfig(mutator: (draft: SimConfig) => void, markCustom = true): SimConfig {
  const next = cloneSimConfig(currentSimConfig);
  mutator(next);
  if (markCustom) {
    next.activePreset = 'custom';
  }
  currentSimConfig = sanitizeSimConfig(next);
  emitSimConfig();
  return currentSimConfig;
}

export function applySimPreset(presetId: SimPresetId): SimConfig {
  const preset = SIM_PRESETS.find((p) => p.id === presetId);
  const next = preset ? preset.apply(createDefaultSimConfig()) : createDefaultSimConfig();
  currentSimConfig = sanitizeSimConfig(next);
  emitSimConfig();
  return currentSimConfig;
}

export function resetSimConfig(): SimConfig {
  currentSimConfig = createDefaultSimConfig();
  emitSimConfig();
  return currentSimConfig;
}

export function importSimConfigJson(jsonText: string): { ok: true; config: SimConfig } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'JSON root must be an object.' };
    }
    currentSimConfig = sanitizeSimConfig(parsed);
    emitSimConfig();
    return { ok: true, config: currentSimConfig };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON syntax.' };
  }
}

export function exportSimConfigJson(cfg: SimConfig = currentSimConfig): string {
  return JSON.stringify(cfg, null, 2);
}

// ==================== CONVENIENCE HELPERS FOR DIRECTORS ====================

/** Returns true if autonomous triggers are allowed for a specific routine key. */
export function isRoutineAutoEnabled(key: RoutineKey): boolean {
  return currentSimConfig.routines[key].enabled;
}

/**
 * Computes the next randomized repeat cooldown in seconds for `key`, respecting both
 * the per-routine cooldown slider and the global frequency scale.
 */
export function sampleRoutineCooldown(key: RoutineKey, jitterFraction = 0.35): number {
  const base = currentSimConfig.routines[key].cooldownSec * currentSimConfig.global.globalCooldownScale;
  const clampedBase = Math.max(3.0, base);
  return clampedBase + Math.random() * clampedBase * Math.max(0, jitterFraction);
}

/**
 * Scales a configured active duration by the inverse of `actionTempo` so raising
 * Action Tempo (>1x) makes routines snappier and lowering (<1x) makes them slower.
 */
export function scaledDuration(baseSeconds: number, minSeconds = 0.25): number {
  const tempo = Math.max(0.4, currentSimConfig.global.actionTempo);
  return Math.max(minSeconds, baseSeconds / tempo);
}

// ==================== LIVE DIAGNOSTICS EVENT TRACE RING BUFFER ====================

export type SimTraceCategory = 'routine' | 'interrupt' | 'scene' | 'queue' | 'harness' | 'rule';

export interface SimTraceEntry {
  id: number;
  timeStr: string;
  category: SimTraceCategory;
  message: string;
}

const MAX_TRACE_ENTRIES = 60;
let traceSeq = 1;
const traceLog: SimTraceEntry[] = [];

export function recordSimTrace(category: SimTraceCategory, message: string): void {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  traceLog.unshift({
    id: traceSeq++,
    timeStr: `${hh}:${mm}:${ss}`,
    category,
    message,
  });
  if (traceLog.length > MAX_TRACE_ENTRIES) {
    traceLog.length = MAX_TRACE_ENTRIES;
  }
}

export function getSimTraceLog(): readonly SimTraceEntry[] {
  return traceLog;
}

export function clearSimTraceLog(): void {
  traceLog.length = 0;
}
