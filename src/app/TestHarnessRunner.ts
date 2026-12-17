import type { FloorIndex, TileCoord } from '../config/houseLayout';
import type { SeasonKind, SeasonMode } from '../config/season';
import {
  getSimConfig,
  getSimTraceLog,
  recordSimTrace,
  type RoutineKey,
} from '../config/simConfig';
import { APP_VERSION } from '../config/version';
import type { AffectionPetId } from '../dialogue/petAffectionAndTug';
import type { TimeOfDay, WeatherKind } from '../dialogue/types';
import type { HouseholdCharacterId } from '../render/CharacterRig';
import type { FloorViewMode } from '../render/DollhouseScene';
import type { CharacterAgent } from '../sim/CharacterAgent';
import type {
  ActivityAgents,
  ActivityCallbacks,
  HouseholdActivityDirector,
} from '../sim/HouseholdActivityDirector';
import type { NavGrid } from '../sim/NavGrid';
import type { PetBehaviorDirector } from '../sim/PetBehaviorDirector';
import type { SetSceneDirector } from '../sim/SetSceneDirector';
import type { TabletopPropManager } from '../sim/TabletopPropManager';
import type { WorldRegistry } from '../sim/WorldRegistry';
import type { ManualActionQueue } from './ManualActionQueue';

export type HarnessRoomKey =
  | 'living_room'
  | 'kitchen'
  | 'bathroom'
  | 'bedroom_1'
  | 'bedroom_2'
  | 'landing';

export type HarnessTimeMode = 'auto' | 'morning' | 'afternoon' | 'evening' | 'night';

export type HarnessScenarioId =
  | 'gather_living_room'
  | 'bath_contention_triple'
  | 'rani_door_vs_toilet'
  | 'rani_stairs_door_timing'
  | 'rani_rain_refusal'
  | 'milo_teddy_kandy_catch'
  | 'milo_teddy_undisturbed'
  | 'tug_best_of_3'
  | 'tug_rani_drag'
  | 'tug_all_refuse_sulk'
  | 'belly_kandy_rubs'
  | 'belly_rani_mocks'
  | 'kitchen_ginger_raid'
  | 'lunch_routine'
  | 'dinner_routine'
  | 'phone_scroll_routine'
  | 'vr_gameplay_routine'
  | 'rani_swat_milo_rescue'
  | 'kandy_feather_wand_play'
  | 'milo_feather_wand_play'
  | 'bed_sheets_change'
  | 'washing_machine_loop'
  | 'bathroom_freshen_up'
  | 'over_bath_shower'
  | 'spare_room_gym_routine'
  | 'collect_lacy_package';

export interface HarnessScenarioMeta {
  id: HarnessScenarioId;
  emoji: string;
  title: string;
  tag: string;
  description: string;
}

export const HARNESS_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 'gather_living_room',
    emoji: '🛋️',
    title: 'Gather All in Living Room',
    tag: 'Staging',
    description: 'Resets locks and places all 5 residents on clear Living Room tiles.',
  },
  {
    id: 'bath_contention_triple',
    emoji: '🛁',
    title: 'Bathroom Contention Triple-Test',
    tag: 'Bathroom',
    description:
      'Spawns Raja TP mess + puts Rani on Bath Sink (Magic Mirror) + triggers Kandy Sit-for-Poo to verify TP-clean-first, 2s sit, knee wipe & sink wait.',
  },
  {
    id: 'rani_door_vs_toilet',
    emoji: '🔒',
    title: 'Rani Door vs. Kandy Toilet Lock',
    tag: 'Priority',
    description:
      'Starts Kandy on the Toilet, then fires Queen Rani Front Door call to test Tier 1 lock & pendingRaniDoorOut queueing.',
  },
  {
    id: 'rani_stairs_door_timing',
    emoji: '🪜',
    title: 'Rani Upstairs → Door Sprint Timing',
    tag: 'Door',
    description:
      'Places Rani upstairs in Bedroom 1 and triggers Front Door — verifies Kandy waits until Rani actually reaches the door.',
  },
  {
    id: 'rani_rain_refusal',
    emoji: '🌧️',
    title: 'Rani Rainy Door Turn-Back',
    tag: 'Weather',
    description:
      'Sets UK Weather to Rain, stages Kandy & Rani at Front Door, and verifies Rani refuses wet paws & turns back.',
  },
  {
    id: 'milo_teddy_kandy_catch',
    emoji: '💦',
    title: 'Milo 2× Teddy + Kandy Spray Catch',
    tag: 'Teddy',
    description:
      'Starts Milo with Mr. Teddy while Kandy is in Kitchen, then sends Kandy into Living Room to catch & spray Milo.',
  },
  {
    id: 'milo_teddy_undisturbed',
    emoji: '🧸',
    title: 'Milo 2× Teddy Undisturbed + Disgusted Cats',
    tag: 'Teddy',
    description:
      'Sends Kandy upstairs, lines up all 3 cats in Living Room, and triggers Milo 2× Teddy for full 5s + happy prance.',
  },
  {
    id: 'tug_best_of_3',
    emoji: '🌈',
    title: 'Tug-of-War: Best-of-3 (Raja / Billie)',
    tag: 'Tug Rope',
    description:
      'Stages Milo, Raja & Billie in Living Room and forces accept to test 3 quick 50/50 center-room tug rounds.',
  },
  {
    id: 'tug_rani_drag',
    emoji: '👑',
    title: 'Tug-of-War: Queen Rani Upside-Down Drag',
    tag: 'Tug Rope',
    description:
      'Places Rani nearest to Milo and forces Rani accept so she drags upside-down Milo across the floor laughing.',
  },
  {
    id: 'tug_all_refuse_sulk',
    emoji: '🥺',
    title: 'Tug-of-War: All 3 Refuse → Milo Sulks',
    tag: 'Tug Rope',
    description:
      'Forces Raja, Billie & Rani to all refuse so Milo visits nearest-first, returns the rope under TV, and sulks.',
  },
  {
    id: 'belly_kandy_rubs',
    emoji: '❤️',
    title: 'Belly Roll + Kandy Extra-Affectionate Rubs',
    tag: 'Belly Rubs',
    description:
      'Stages Kandy beside the selected pet in Living Room and triggers Belly Roll with Kandy as helper.',
  },
  {
    id: 'belly_rani_mocks',
    emoji: '💅',
    title: 'Belly Roll + Queen Rani Mocks Nearby Pet',
    tag: 'Belly Rubs',
    description:
      'Stages Queen Rani beside Milo & Raja in Living Room (Kandy in Kitchen) to test Rani mockery vs. pet oblige.',
  },
  {
    id: 'kitchen_ginger_raid',
    emoji: '🚨',
    title: 'Kitchen Ginger Raid & Officer Billie',
    tag: 'Intruder',
    description:
      'Stages Kandy, Rani, Raja & Milo in Kitchen, Billie in Living Room, and launches Ginger Raid + Police Halo ejection.',
  },
  {
    id: 'lunch_routine',
    emoji: '🥪',
    title: 'Kandy 50/50 Lunch (Oak Table)',
    tag: 'Meals',
    description:
      'Sets Afternoon, stages Kandy in Kitchen, and starts the full 50/50 Ham or Cheese Sandwich & Coffee Lunch at the Round Oak Pedestal Table.',
  },
  {
    id: 'dinner_routine',
    emoji: '🍗',
    title: 'Kandy Roast Chicken & Veg Dinner',
    tag: 'Meals',
    description:
      'Sets Evening, stages Kandy in Kitchen, and starts the Oven Roast Chicken & Veg Dinner with glowing oven window and sofa dining.',
  },
  {
    id: 'phone_scroll_routine',
    emoji: '📱',
    title: 'Kandy Mobile Phone Doom-Scroll',
    tag: 'Leisure',
    description:
      'Stages Kandy in the Living Room and triggers pocket pull-out, strolling doom-scroll (AI news / Man Utd / England cricket & football / new tech) & pocket put-away.',
  },
  {
    id: 'vr_gameplay_routine',
    emoji: '🥽',
    title: 'Kandy Meta Quest VR Session',
    tag: 'Leisure',
    description:
      'Stages Kandy & pets in Living Room, resets Baker’s Rack VR gear, and launches full VR pickup -> center-room Beat-Slash/Scan/Duck play -> rack return!',
  },
  {
    id: 'rani_swat_milo_rescue',
    emoji: '👑',
    title: 'Rani Swats Milo & Household Rescue',
    tag: 'Pet Drama',
    description:
      'Stages Rani, Milo, Raja, Billie & Kandy in Living Room (Afternoon) and launches Rani’s double-swat, Milo’s organic blanket cowering & nearby rescues!',
  },
  {
    id: 'kandy_feather_wand_play',
    emoji: '🪶',
    title: 'Kandy Teases Raja w/ Feather Stick',
    tag: 'Pet Play',
    description:
      'Stages Kandy & Raja in Living Room: Kandy picks up the Cat Feather Stick, waves it while Raja stalks, butt-wiggles & pounces — always whipped away at the last instant!',
  },
  {
    id: 'milo_feather_wand_play',
    emoji: '🐶',
    title: 'Milo Feather Stick (Rani Snub → Billie)',
    tag: 'Pet Play',
    description:
      'Stages Milo, Queen Rani & Billie in Living Room: Milo waves the feather stick in his mouth — Rani snubs him with 65° regal disdain, then Billie happily pounces!',
  },
  {
    id: 'bed_sheets_change',
    emoji: '🛏️',
    title: 'Change Bed Sheets (+Rani Inspection)',
    tag: 'Chores',
    description:
      'Stages Kandy & Queen Rani upstairs in Bedroom 1 and launches the full Bed Sheet Change (strip → Washing Basket → Wardrobe → Sage Botanical duvet) + Rani’s Fresh-Sheet Inspection!',
  },
  {
    id: 'washing_machine_loop',
    emoji: '🫧',
    title: 'Washing Machine Loop (+Cat Hypnosis)',
    tag: 'Chores',
    description:
      'Drops dirty laundry in Bedroom 1 Washing Basket, stages Raja & Billie in the Kitchen, and launches Kandy’s full Washing Machine spin cycle + cat porthole hypnosis + dresser put-away!',
  },
  {
    id: 'bathroom_freshen_up',
    emoji: '🪥',
    title: 'Bathroom Wash Face & Brush Teeth',
    tag: 'Bathroom',
    description:
      'Stages Kandy upstairs in the Bathroom at the Oak Vanity Sink for the full Wash Face (running tap + splashes) & Brush Teeth (held sculpted toothbrush + scrub) freshen-up!',
  },
  {
    id: 'over_bath_shower',
    emoji: '🚿',
    title: 'Over-Bath Hot Shower (Pixel Blur)',
    tag: 'Bathroom',
    description:
      'Stages Kandy upstairs in the Bathroom to step inside the tub beneath the 2.16m shower head with dense 36-tile Sims Pixel Blur, sparkling spray, warm rising steam, shower singing & fresh clothes!',
  },
  {
    id: 'spare_room_gym_routine',
    emoji: '🏋️',
    title: 'Spare Room Gym → Post-Workout Shower',
    tag: 'Bedroom 2',
    description:
      'Stages Kandy upstairs with Milo & Raja in Bedroom 2: spin-changes into Gym Shorts, hits the Pilates Mat (with pet mat cameo!), lifts Dumbbells & Kettlebell, then auto-chains straight into an Over-Bath Hot Shower!',
  },
  {
    id: 'collect_lacy_package',
    emoji: '📦',
    title: 'Collect Lacey’s Package (+ Billie Scan)',
    tag: 'Door',
    description:
      'Stages Kandy & Billie downstairs by the Front Door: Lacey texts Kandy, he replies, walks South down the British pavement, vanishes off-street briefly, returns cradling a 3D cardboard courier box, stacks it inside the door, and triggers Officer Billie’s security inspection!',
  },
];

const ROOM_ANCHOR_TILES: Record<HarnessRoomKey, TileCoord[]> = {
  living_room: [
    { floor: 0, x: 16, z: 5 },
    { floor: 0, x: 18, z: 5 },
    { floor: 0, x: 15, z: 6 },
    { floor: 0, x: 18, z: 7 },
    { floor: 0, x: 14, z: 4 },
  ],
  kitchen: [
    { floor: 0, x: 5, z: 4 },
    { floor: 0, x: 6, z: 5 },
    { floor: 0, x: 4, z: 5 },
    { floor: 0, x: 6, z: 3 },
    { floor: 0, x: 5, z: 6 },
  ],
  bathroom: [
    { floor: 1, x: 3, z: 5 },
    { floor: 1, x: 3, z: 7 },
    { floor: 1, x: 4, z: 6 },
    { floor: 1, x: 2, z: 6 },
    { floor: 1, x: 4, z: 8 },
  ],
  bedroom_1: [
    { floor: 1, x: 19, z: 5 },
    { floor: 1, x: 20, z: 6 },
    { floor: 1, x: 18, z: 6 },
    { floor: 1, x: 20, z: 4 },
    { floor: 1, x: 17, z: 5 },
  ],
  bedroom_2: [
    { floor: 1, x: 14, z: 9 },
    { floor: 1, x: 16, z: 9 },
    { floor: 1, x: 15, z: 10 },
    { floor: 1, x: 13, z: 10 },
    { floor: 1, x: 12, z: 11 },
  ],
  landing: [
    { floor: 1, x: 12, z: 4 },
    { floor: 1, x: 14, z: 4 },
    { floor: 1, x: 11, z: 4 },
    { floor: 1, x: 15, z: 4 },
    { floor: 1, x: 13, z: 3 },
  ],
};

export interface TestHarnessDeps {
  navGrid: NavGrid;
  worldRegistry: WorldRegistry;
  propManager: TabletopPropManager;
  agents: readonly CharacterAgent[];
  agentById: Record<HouseholdCharacterId, CharacterAgent>;
  activityAgents: ActivityAgents;
  activityDirector: HouseholdActivityDirector;
  petDirector: PetBehaviorDirector;
  setSceneDirector: SetSceneDirector;
  manualActionQueue: ManualActionQueue;
  activityCallbacks: ActivityCallbacks;
  triggerSetScene: (sceneId: string) => boolean;
  cancelSetScene: () => void;
  triggerChat: () => boolean;
  clearPendingChatAction: () => void;
  getWeather: () => WeatherKind;
  setWeather: (weather: WeatherKind) => void;
  getTimeMode: () => HarnessTimeMode;
  getResolvedTime: () => TimeOfDay;
  setTimeMode: (mode: HarnessTimeMode) => void;
  getSeasonMode?: () => SeasonMode;
  getResolvedSeason?: () => SeasonKind;
  setSeasonMode?: (mode: SeasonMode) => void;
  getFloorMode: () => FloorViewMode;
  setFloorMode: (mode: FloorViewMode) => void;
  getAutonomy: () => boolean;
  setAutonomy: (enabled: boolean) => void;
  getAmbientChatCooldown: () => number;
  setAmbientChatCooldown: (sec: number) => void;
  focusCharacter: (id: HouseholdCharacterId) => void;
  stepSimulationSeconds: (totalSec: number) => void;
  showToast: (msg: string) => void;
  showBubble: (
    speakerId: string,
    label: string,
    color: string,
    text: string,
    durationSec?: number
  ) => void;
}

export interface CastDiagnosticRow {
  id: HouseholdCharacterId;
  displayName: string;
  floor: FloorIndex;
  room: string;
  state: string;
  locked: boolean;
  onStairs: boolean;
  isOutdoors: boolean;
  queuedCount: number;
  statusLabel: string;
}

export interface LiveDiagnosticsSnapshot {
  version: string;
  timestamp: string;
  weather: WeatherKind;
  timeMode: HarnessTimeMode;
  resolvedTime: TimeOfDay;
  autonomy: boolean;
  activeSetScene: string | null;
  cast: CastDiagnosticRow[];
  activePhases: Record<string, string>;
  cooldowns: Record<string, number>;
  manualQueue: Array<{
    channel: string;
    label: string;
    agentIds: readonly HouseholdCharacterId[];
    remainingTtl: number;
  }>;
  traceCount: number;
}

/**
 * Pure simulation Test Harness engine — stages deterministic edge cases, teleports cast members
 * cleanly to valid walkable tiles, launches any routine or Set Scene with forced outcomes,
 * fast-forwards fixed simulation ticks, and exports live diagnostic snapshots.
 */
export class TestHarnessRunner {
  private scheduledTimers: number[] = [];

  constructor(private readonly deps: TestHarnessDeps) {}

  clearScheduledActions(): void {
    for (const id of this.scheduledTimers) {
      if (typeof window !== 'undefined') {
        window.clearTimeout(id);
      }
    }
    this.scheduledTimers = [];
  }

  private schedule(ms: number, fn: () => void): void {
    if (typeof window === 'undefined') {
      fn();
      return;
    }
    const id = window.setTimeout(() => {
      this.scheduledTimers = this.scheduledTimers.filter((t) => t !== id);
      fn();
    }, ms);
    this.scheduledTimers.push(id);
  }

  /**
   * Cleanly resets all active scenes, household routines, pet scripts, queued clicks,
   * and knocked tabletop props so the next test starts from a pristine state.
   */
  resetAllRoutines(): void {
    const d = this.deps;
    this.clearScheduledActions();
    d.clearPendingChatAction();
    d.manualActionQueue.clear();
    d.cancelSetScene();
    d.petDirector.cancelAll(d.agentById.billie, d.agentById.milo, d.agentById.raja);
    d.activityDirector.cancelAll(
      d.activityAgents,
      d.worldRegistry,
      d.activityCallbacks,
      d.navGrid
    );
    d.activityDirector.clearDirtySink(d.activityCallbacks);
    d.activityDirector.clearDirtyHamper(d.activityCallbacks);
    d.activityDirector.clearLacyParcelStack(d.activityCallbacks, true);
    d.activityDirector.resetWasherAndBedVisuals(d.activityCallbacks);
    d.activityCallbacks.setBathroomTPMessVFX?.(0, false);
    d.propManager.clearAllSuppressed();
    for (const knocked of d.propManager.getKnocked()) {
      d.propManager.resetProp(knocked.id);
    }
    for (const a of d.agents) {
      a.clearScriptOverride();
      a.stopWalking(true);
      a.state = 'idle';
      a.statusLabel = 'Ready for test';
    }
    recordSimTrace('harness', '🧹 Reset all active routines, queues & props');
  }

  /**
   * Zeroes every autonomous routine cooldown across all directors so the next autonomous wave fires immediately.
   */
  zeroAllCooldowns(): void {
    const d = this.deps;
    d.activityDirector.zeroAllAutoCooldowns();
    d.petDirector.zeroCooldowns();
    d.setSceneDirector.zeroAutoCooldown();
    d.setAmbientChatCooldown(0);
    recordSimTrace('harness', '⏭️ Zeroed all autonomous cooldown timers');
    d.showToast('⏭️ All routine cooldowns zeroed!');
  }

  /**
   * Teleports any cast member cleanly onto an unoccupied walkable tile inside `room`.
   */
  teleportToRoom(id: HouseholdCharacterId, room: HarnessRoomKey, focusCamera = true): boolean {
    const d = this.deps;
    const agent = d.agentById[id];
    const candidates = ROOM_ANCHOR_TILES[room];
    const idx = ['kandy', 'rani', 'raja', 'billie', 'milo'].indexOf(id);
    const tile = candidates[Math.max(0, idx) % candidates.length];
    const ok = agent.teleportToTile(d.navGrid, tile, d.agents);
    if (ok) {
      if (focusCamera) {
        d.setFloorMode(tile.floor === 1 ? 'upstairs' : 'both');
        d.focusCharacter(id);
      }
      recordSimTrace('harness', `📍 Teleported ${agent.displayName} → ${room}`);
    }
    return ok;
  }

  /**
   * Executes one of the 26 curated multi-character / edge-case QA scenarios.
   */
  runScenario(id: HarnessScenarioId, bellyPet: AffectionPetId = 'milo'): boolean {
    const d = this.deps;
    const { kandy, rani, raja, billie, milo } = d.agentById;
    this.resetAllRoutines();
    // Apply a clean grace window so unrelated expired autonomous cooldowns never hijack staged actors mid-scenario!
    d.activityDirector.applyPostSceneGrace(12.0);
    d.petDirector.applyPostSceneGrace(12.0);

    const place = (agent: CharacterAgent, tile: TileCoord, yaw?: number) => {
      agent.teleportToTile(d.navGrid, tile, d.agents, yaw);
    };

    switch (id) {
      case 'gather_living_room': {
        d.setFloorMode('downstairs');
        place(kandy, { floor: 0, x: 16, z: 5 });
        place(rani, { floor: 0, x: 18, z: 5 });
        place(raja, { floor: 0, x: 15, z: 6 });
        place(billie, { floor: 0, x: 19, z: 6 });
        place(milo, { floor: 0, x: 17, z: 4 });
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🛋️ Scenario: Gathered all 5 cast in Living Room');
        d.showToast('🛋️ Staged all 5 residents in the Living Room!');
        return true;
      }

      case 'bath_contention_triple': {
        d.setFloorMode('upstairs');
        // Stage Rani right by the Bathroom Sink, Kandy on Landing outside Bathroom, Raja observing!
        place(rani, { floor: 1, x: 2, z: 3 });
        place(kandy, { floor: 1, x: 10, z: 4 });
        place(raja, { floor: 1, x: 5, z: 6 });
        place(billie, { floor: 0, x: 18, z: 5 });
        place(milo, { floor: 0, x: 15, z: 5 });

        // 1. Spawn Raja's shredded TP mess on Bathroom floor
        d.activityDirector.spawnBathroomTpMessNow(d.activityCallbacks);
        // 2. Start Queen Rani's Enchanted Magic Mirror routine on the Bathroom Sink
        d.activityDirector.triggerRaniMagicMirror(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        // 3. Immediately dispatch Kandy's Sit-for-Poo routine so he cleans TP first, sits 2s, wipes, & waits for Rani on the sink!
        const ok = d.activityDirector.triggerKandyToilet(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          'poo'
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🛁 Scenario: Bathroom Contention Triple-Test started');
        d.showToast(
          '🛁 Triple-Test: TP mess spawned + Rani on Sink + Kandy Sit-for-Poo (watch TP clean → 2s sit → sink wait!)'
        );
        return ok;
      }

      case 'rani_door_vs_toilet': {
        d.setFloorMode('both');
        place(kandy, { floor: 1, x: 3, z: 7 });
        place(rani, { floor: 0, x: 22, z: 2 });
        place(raja, { floor: 0, x: 16, z: 6 });
        place(billie, { floor: 0, x: 18, z: 6 });
        place(milo, { floor: 0, x: 14, z: 5 });

        d.activityDirector.triggerKandyToilet(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          'pee'
        );
        // Trigger Rani Door Service while Kandy is locked in Toilet routine
        d.activityDirector.triggerRaniDoorService(
          d.navGrid,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          'front'
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🔒 Scenario: Rani Door vs. Kandy Toilet Lock');
        d.showToast(
          '🔒 Kandy is on the loo while Queen Rani demands the Front Door — watch the Tier 1 lock & queue!'
        );
        return true;
      }

      case 'rani_stairs_door_timing': {
        d.setFloorMode('both');
        d.setWeather('clear');
        place(rani, { floor: 1, x: 20, z: 5 });
        place(kandy, { floor: 0, x: 16, z: 5 });
        place(raja, { floor: 0, x: 18, z: 7 });
        place(billie, { floor: 0, x: 6, z: 5 });
        place(milo, { floor: 0, x: 14, z: 4 });

        const ok = d.activityDirector.triggerRaniDoorService(
          d.navGrid,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          'front'
        );
        d.focusCharacter('rani');
        recordSimTrace('harness', '🪜 Scenario: Rani Upstairs → Front Door sprint timing');
        d.showToast(
          '🪜 Rani is coming downstairs from Bedroom 1 — watch Kandy stay free until Rani reaches the door!'
        );
        return ok;
      }

      case 'rani_rain_refusal': {
        d.setFloorMode('downstairs');
        d.setWeather('rain');
        place(rani, { floor: 0, x: 23, z: 2 });
        place(kandy, { floor: 0, x: 21, z: 3 });
        place(raja, { floor: 0, x: 16, z: 5 });
        place(billie, { floor: 0, x: 17, z: 6 });
        place(milo, { floor: 0, x: 14, z: 5 });

        const ok = d.activityDirector.triggerRaniDoorService(
          d.navGrid,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          'front'
        );
        d.focusCharacter('rani');
        recordSimTrace('harness', '🌧️ Scenario: Queen Rani Rainy Door Turn-Back');
        d.showToast('🌧️ Rainy Door Test: Watch Queen Rani peer into the rain and turn right back!');
        return ok;
      }

      case 'milo_teddy_kandy_catch': {
        d.setFloorMode('downstairs');
        // Kandy starts in Kitchen so Milo is allowed to start his Teddy routine!
        place(kandy, { floor: 0, x: 6, z: 5 });
        place(milo, { floor: 0, x: 15, z: 2 });
        place(rani, { floor: 0, x: 18, z: 5 });
        place(raja, { floor: 0, x: 19, z: 6 });
        place(billie, { floor: 0, x: 14, z: 6 });

        const ok = d.activityDirector.triggerMiloTeddyRoutine(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        // After Milo carries Teddy to Living Room center (~3.2s), walk Kandy into Living Room to catch & spray him!
        this.schedule(3200, () => {
          if (d.activityDirector.isMiloTeddyRoutineActive && !kandy.inScriptOverride) {
            kandy.walkToTile(
              d.navGrid,
              { floor: 0, x: 15, z: 5 },
              'Walking into Living Room…',
              d.agents
            );
          }
        });
        d.focusCharacter('milo');
        recordSimTrace('harness', '💦 Scenario: Milo 2× Teddy + Kandy Spray Catch');
        d.showToast('💦 Milo grabs Mr. Teddy — Kandy will walk in from Kitchen shortly to spray him!');
        return ok;
      }

      case 'milo_teddy_undisturbed': {
        d.setFloorMode('downstairs');
        place(kandy, { floor: 1, x: 20, z: 5 });
        place(milo, { floor: 0, x: 15, z: 2 });
        place(rani, { floor: 0, x: 18, z: 5 });
        place(raja, { floor: 0, x: 19, z: 6 });
        place(billie, { floor: 0, x: 14, z: 6 });

        const ok = d.activityDirector.triggerMiloTeddyRoutine(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        d.focusCharacter('milo');
        recordSimTrace('harness', '🧸 Scenario: Milo 2× Teddy undisturbed with 3 cat witnesses');
        d.showToast('🧸 Kandy is upstairs — watch Milo’s full 2× Teddy routine & cat disgust!');
        return ok;
      }

      case 'tug_best_of_3': {
        d.setFloorMode('downstairs');
        place(milo, { floor: 0, x: 15, z: 2 });
        place(raja, { floor: 0, x: 16, z: 4 });
        place(billie, { floor: 0, x: 19, z: 5 });
        place(rani, { floor: 0, x: 5, z: 4 });
        place(kandy, { floor: 0, x: 20, z: 7 });

        const ok = d.activityDirector.triggerMiloTugRope(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { forcedDecisions: { raja: true, billie: true, rani: false } }
        );
        d.focusCharacter('milo');
        recordSimTrace('harness', '🌈 Scenario: Tug-of-War Best-of-3 vs Raja');
        d.showToast('🌈 Rainbow Tug-of-War Best-of-3: Milo vs. Raja in Living Room center!');
        return ok;
      }

      case 'tug_rani_drag': {
        d.setFloorMode('downstairs');
        place(milo, { floor: 0, x: 15, z: 2 });
        place(rani, { floor: 0, x: 16, z: 3 });
        place(raja, { floor: 0, x: 5, z: 4 });
        place(billie, { floor: 0, x: 6, z: 5 });
        place(kandy, { floor: 0, x: 20, z: 7 });

        const ok = d.activityDirector.triggerMiloTugRope(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { forcedDecisions: { rani: true, raja: false, billie: false } }
        );
        d.focusCharacter('milo');
        recordSimTrace('harness', '👑 Scenario: Tug-of-War Queen Rani Upside-Down Drag');
        d.showToast('👑 Forced Rani Accept: Watch Queen Rani drag upside-down Milo across the floor!');
        return ok;
      }

      case 'tug_all_refuse_sulk': {
        d.setFloorMode('downstairs');
        place(milo, { floor: 0, x: 15, z: 2 });
        place(raja, { floor: 0, x: 16, z: 4 });
        place(billie, { floor: 0, x: 18, z: 5 });
        place(rani, { floor: 0, x: 14, z: 5 });
        place(kandy, { floor: 0, x: 20, z: 7 });

        const ok = d.activityDirector.triggerMiloTugRope(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { forcedDecisions: { raja: false, billie: false, rani: false } }
        );
        d.focusCharacter('milo');
        recordSimTrace('harness', '🥺 Scenario: Tug-of-War All 3 Refuse → Sulk');
        d.showToast('🥺 Forced All-Refuse: Milo tries nearest-first, returns rope under TV & sulks!');
        return ok;
      }

      case 'belly_kandy_rubs': {
        d.setFloorMode('downstairs');
        const pet = d.agentById[bellyPet];
        place(kandy, { floor: 0, x: 16, z: 5 });
        place(pet, { floor: 0, x: 17, z: 5 });
        for (const otherId of ['rani', 'raja', 'billie', 'milo'] as AffectionPetId[]) {
          if (otherId !== bellyPet) {
            place(d.agentById[otherId], { floor: 0, x: 5, z: 5 });
          }
        }
        const ok = d.activityDirector.triggerPetBellyRoll(
          bellyPet,
          d.navGrid,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          'kandy'
        );
        d.focusCharacter(bellyPet);
        recordSimTrace('harness', `❤️ Scenario: ${pet.displayName} Belly Roll + Kandy Rubs`);
        d.showToast(`❤️ ${pet.displayName} rolled belly-up — Kandy kneeling for extra-affectionate rubs!`);
        return ok;
      }

      case 'belly_rani_mocks': {
        d.setFloorMode('downstairs');
        const roller: AffectionPetId = bellyPet === 'rani' ? 'milo' : bellyPet;
        const helperId: AffectionPetId = roller === 'milo' ? 'raja' : 'milo';
        place(d.agentById[roller], { floor: 0, x: 16, z: 5 });
        place(rani, { floor: 0, x: 18, z: 5 });
        place(d.agentById[helperId], { floor: 0, x: 14, z: 6 });
        place(kandy, { floor: 0, x: 5, z: 5 });
        place(billie, { floor: 1, x: 19, z: 5 });

        const ok = d.activityDirector.triggerPetBellyRoll(
          roller,
          d.navGrid,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        d.focusCharacter(roller);
        recordSimTrace('harness', `💅 Scenario: ${d.agentById[roller].displayName} Belly Roll beside Queen Rani`);
        d.showToast(
          `💅 ${d.agentById[roller].displayName} rolled belly-up right next to Queen Rani!`
        );
        return ok;
      }

      case 'kitchen_ginger_raid': {
        d.setFloorMode('downstairs');
        place(kandy, { floor: 0, x: 5, z: 4 });
        place(rani, { floor: 0, x: 6, z: 5 });
        place(raja, { floor: 0, x: 4, z: 5 });
        place(milo, { floor: 0, x: 5, z: 6 });
        place(billie, { floor: 0, x: 16, z: 5 });

        const ok = d.activityDirector.triggerGingerIntruder(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        d.focusCharacter('billie');
        recordSimTrace('harness', '🚨 Scenario: Kitchen Ginger Raid + Officer Billie Police Halo');
        d.showToast('🚨 Ginger Intruder Raid: Watch Kitchen residents panic & Officer Billie respond!');
        return ok;
      }

      case 'lunch_routine': {
        d.setFloorMode('downstairs');
        d.setTimeMode('afternoon');
        place(kandy, { floor: 0, x: 5, z: 4 });
        const ok = d.activityDirector.triggerKandyLunch(
          undefined,
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🥪 Scenario: Kandy 50/50 Sandwich & Coffee Lunch (Oak Pedestal Table)');
        d.showToast('🥪 Kandy Lunch: Ham or Cheese Sandwich + Coffee at the Round Oak Table!');
        return ok;
      }

      case 'dinner_routine': {
        d.setFloorMode('downstairs');
        d.setTimeMode('evening');
        place(kandy, { floor: 0, x: 5, z: 4 });
        const ok = d.activityDirector.triggerKandyDinner(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🍗 Scenario: Kandy Oven Roast Chicken & Veg Dinner');
        d.showToast('🍗 Kandy Dinner: Oven Roast Chicken & Vegetables + Sofa Dining!');
        return ok;
      }

      case 'phone_scroll_routine': {
        d.setFloorMode('downstairs');
        d.setTimeMode('afternoon');
        place(kandy, { floor: 0, x: 16, z: 6 });
        const ok = d.activityDirector.triggerKandyPhoneScroll(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          'stroll'
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '📱 Scenario: Kandy Mobile Phone Doom-Scroll');
        d.showToast('📱 Kandy pulled out his phone to scroll AI news, Man Utd & England scores!');
        return ok;
      }

      case 'vr_gameplay_routine': {
        d.setFloorMode('downstairs');
        d.setTimeMode('afternoon');
        place(kandy, { floor: 0, x: 17, z: 5 });
        place(raja, { floor: 0, x: 14, z: 5 });
        place(milo, { floor: 0, x: 15, z: 3 });
        const ok = d.activityDirector.triggerKandyVrGameplay(
          d.navGrid,
          d.worldRegistry,
          d.propManager,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🥽 Scenario: Kandy Meta Quest VR Headset Gameplay');
        d.showToast('🥽 Kandy is grabbing the Meta Quest VR kit from Shelf 2 to play in the Living Room!');
        return ok;
      }

      case 'rani_swat_milo_rescue': {
        d.setFloorMode('downstairs');
        d.setTimeMode('afternoon');
        place(rani, { floor: 0, x: 14, z: 5 });
        place(milo, { floor: 0, x: 16, z: 5 });
        place(raja, { floor: 0, x: 17, z: 5 });
        place(billie, { floor: 0, x: 13, z: 6 });
        place(kandy, { floor: 0, x: 18, z: 7 });
        const ok = d.activityDirector.triggerRaniSwatMilo(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { forceManual: true }
        );
        d.focusCharacter('milo');
        recordSimTrace('harness', '👑 Scenario: Rani Swats Milo & Household Rescue');
        d.showToast('👑 Queen Rani is swatting noisy Milo — watch him bolt under his plaid blanket!');
        return ok;
      }

      case 'kandy_feather_wand_play': {
        d.setFloorMode('downstairs');
        d.setTimeMode('afternoon');
        place(kandy, { floor: 0, x: 14, z: 4 });
        place(raja, { floor: 0, x: 16, z: 4 });
        place(rani, { floor: 0, x: 20, z: 6 });
        place(billie, { floor: 0, x: 21, z: 7 });
        const ok = d.activityDirector.triggerFeatherWandPlay(
          'kandy',
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { preferredCatId: 'raja', allowNapping: true }
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🪶 Scenario: Kandy Cat Feather Stick Play (with Raja)');
        d.showToast('🪶 Kandy is grabbing the Cat Feather Stick to tease Raja — watch the last-second whip-away!');
        return ok;
      }

      case 'milo_feather_wand_play': {
        d.setFloorMode('downstairs');
        d.setTimeMode('afternoon');
        place(milo, { floor: 0, x: 15, z: 3 });
        place(rani, { floor: 0, x: 16, z: 4 });
        place(billie, { floor: 0, x: 18, z: 5 });
        place(raja, { floor: 0, x: 21, z: 7 });
        const ok = d.activityDirector.triggerFeatherWandPlay(
          'milo',
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { preferredCatId: 'rani', allowNapping: true }
        );
        d.focusCharacter('milo');
        recordSimTrace('harness', '🐶 Scenario: Milo Cat Feather Stick (Rani Disdain -> Billie Pounce)');
        d.showToast('🪶 Milo is grabbing the feather stick in his mouth — watch Queen Rani snub him before Billie plays!');
        return ok;
      }

      case 'bed_sheets_change': {
        d.setFloorMode('upstairs');
        d.setTimeMode('morning');
        place(kandy, { floor: 1, x: 19, z: 5 });
        place(rani, { floor: 1, x: 15, z: 5 });
        const ok = d.activityDirector.triggerChangeBedSheets(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          'sage'
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🛏️ Scenario: Change Bed Sheets (Sage Botanical + Rani Inspection)');
        d.showToast('🛏️ Kandy is stripping & changing the Master Double Bed to Sage Botanical & Cream!');
        return ok;
      }

      case 'washing_machine_loop': {
        d.setFloorMode('downstairs');
        d.setTimeMode('afternoon');
        d.activityDirector.resetWasherAndBedVisuals(d.activityCallbacks);
        place(kandy, { floor: 1, x: 18, z: 5 });
        place(raja, { floor: 0, x: 6, z: 5 });
        place(billie, { floor: 0, x: 5, z: 6 });
        const ok = d.activityDirector.triggerWashingMachineRun(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          kandy,
          true
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🫧 Scenario: Full Washing Machine Laundry Loop (+Cat Hypnosis)');
        d.showToast('🫧 Kandy is collecting laundry for the Kitchen Washing Machine — watch Raja & Billie get hypnotized!');
        return ok;
      }

      case 'bathroom_freshen_up': {
        d.setFloorMode('upstairs');
        d.setTimeMode('morning');
        place(kandy, { floor: 1, x: 3, z: 5 });
        const ok = d.activityDirector.triggerBathroomSinkHygiene(
          'both',
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          kandy
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🪥 Scenario: Bathroom Wash Face & Brush Teeth');
        d.showToast('🪥 Kandy is washing his face & brushing his teeth at the Oak Vanity Sink!');
        return ok;
      }

      case 'over_bath_shower': {
        d.setFloorMode('upstairs');
        d.setTimeMode('morning');
        place(kandy, { floor: 1, x: 4, z: 5 });
        place(raja, { floor: 1, x: 11, z: 4 });
        const ok = d.activityDirector.triggerShowerRoutine(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { actor: kandy }
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🚿 Scenario: Over-Bath Hot Shower (Pixel Blur + Steam)');
        d.showToast('🚿 Kandy is stepping into the over-bath shower — watch the spray, steam & Sims pixel blur!');
        return ok;
      }

      case 'spare_room_gym_routine': {
        d.setFloorMode('upstairs');
        d.setTimeMode('morning');
        place(kandy, { floor: 1, x: 18, z: 5 });
        place(milo, { floor: 1, x: 12, z: 11 });
        place(raja, { floor: 1, x: 15, z: 8 });
        const ok = d.activityDirector.triggerGymRoutine(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { actor: kandy, force: true }
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '🏋️ Scenario: Spare Room Gym Routine → Post-Workout Shower');
        d.showToast(
          '🏋️ Kandy is changing into gym shorts for Pilates (with Milo!), Dumbbells, Kettlebell & a Post-Workout Shower!'
        );
        return ok;
      }

      case 'collect_lacy_package': {
        d.setFloorMode('downstairs');
        d.setTimeMode('afternoon');
        if (d.activityDirector.lacyParcelCount >= 3) {
          d.activityDirector.clearLacyParcelStack(d.activityCallbacks, true);
        }
        place(kandy, { floor: 0, x: 21, z: 3 });
        place(billie, { floor: 0, x: 18, z: 4 });
        const ok = d.activityDirector.triggerLacyParcelCollection(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { actor: kandy, force: true }
        );
        d.focusCharacter('kandy');
        recordSimTrace('harness', '📦 Scenario: Collect Lacey’s Package (+ Officer Billie Inspection)');
        d.showToast(
          '📱 Lacey texted Kandy! Watch him stroll South down the pavement & stack her parcel by the Front Door!'
        );
        return ok;
      }
    }
  }

  /**
   * Fires any single routine key directly on demand (used by both SIM Controls `▶` buttons and Test Harness).
   */
  triggerRoutineNow(key: RoutineKey, extra?: { bellyPet?: AffectionPetId; toiletMode?: 'poo' | 'pee' }): boolean {
    const d = this.deps;
    const { kandy, rani, raja, billie, milo } = d.agentById;
    let ok = false;

    switch (key) {
      case 'toilet':
        ok = d.activityDirector.triggerKandyToilet(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          extra?.toiletMode ?? 'random'
        );
        break;
      case 'smoke':
        ok = d.activityDirector.triggerKandySmokeBreak(
          d.navGrid,
          d.worldRegistry,
          d.propManager,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'coffee':
        ok = d.activityDirector.triggerKandyCoffeeRoutine(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'raniDoor':
        ok = d.activityDirector.triggerRaniDoorService(
          d.navGrid,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'catFlap':
        ok =
          d.activityDirector.triggerCatFlapTrip(
            raja,
            d.navGrid,
            d.activityAgents,
            d.agents,
            d.activityCallbacks
          ) ||
          d.activityDirector.triggerCatFlapTrip(
            milo,
            d.navGrid,
            d.activityAgents,
            d.agents,
            d.activityCallbacks
          );
        break;
      case 'gingerRaid':
        ok = d.activityDirector.triggerGingerIntruder(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'bellyRoll':
        ok = d.activityDirector.triggerPetBellyRoll(
          extra?.bellyPet ?? 'milo',
          d.navGrid,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'tugRope':
        ok = d.activityDirector.triggerMiloTugRope(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'miloTeddy':
        ok = d.activityDirector.triggerMiloTeddyRoutine(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'rajaTp':
        ok = d.activityDirector.triggerRajaToiletPaper(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'laser':
        ok = d.activityDirector.triggerRajaLaserFrenzy(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          true
        );
        break;
      case 'raniMirror':
        ok = d.activityDirector.triggerRaniMagicMirror(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'miloBlanket':
        d.setTimeMode(d.getResolvedTime() === 'night' ? 'morning' : 'night');
        ok = true;
        break;
      case 'miloGuard': {
        const toy = d.worldRegistry
          .getAll()
          .find((o) => o.def.defId === 'milo_ball' || o.def.defId === 'milo_tug_rope');
        if (toy) {
          const thief = !raja.inScriptOverride ? raja : !kandy.inScriptOverride ? kandy : rani;
          ok = d.activityDirector.triggerItemPickup(
            thief,
            toy.instanceId,
            d.navGrid,
            d.worldRegistry,
            d.activityAgents,
            d.agents,
            d.activityCallbacks
          );
        }
        break;
      }
      case 'catKnockOff':
        ok =
          d.activityDirector.triggerRajaJumpAndBap(
            d.navGrid,
            d.worldRegistry,
            d.propManager,
            d.activityAgents,
            d.agents
          ) ||
          d.activityDirector.triggerCatBatBakersRack(
            'billie',
            d.navGrid,
            d.worldRegistry,
            d.propManager,
            d.activityAgents,
            d.agents
          );
        break;
      case 'kandyTidy':
        if (d.propManager.getKnocked().length === 0) {
          const intact = d.propManager.getKnockableOnSurface('rustic_iron_coffee_table', 'raja');
          if (intact[0]) d.propManager.knockProp(intact[0].id, 'raja');
        }
        d.activityDirector.zeroAllAutoCooldowns();
        ok = true;
        break;
      case 'bowlGuard': {
        const bowls = d.worldRegistry.getAll().find((o) => o.def.defId === 'pet_bowls');
        if (bowls) {
          const slot = d.worldRegistry.resolveSlots(bowls, 'dog')[0];
          if (slot) {
            if (billie.floor !== 0) billie.teleportToTile(d.navGrid, { floor: 0, x: 5, z: 5 }, d.agents);
            ok = milo.goToSlot(d.navGrid, slot, d.agents);
            d.petDirector.zeroCooldowns();
          }
        }
        break;
      }
      case 'playChase':
        if (raja.floor !== milo.floor) {
          raja.teleportToTile(d.navGrid, { floor: 0, x: 16, z: 5 }, d.agents);
          milo.teleportToTile(d.navGrid, { floor: 0, x: 18, z: 5 }, d.agents);
        }
        ok = d.petDirector.triggerPlayChase(
          d.navGrid,
          raja,
          milo,
          d.showBubble,
          d.agents
        );
        break;
      case 'billieSecurityWalk': {
        const tm = d.getTimeMode();
        ok = d.activityDirector.triggerBillieSecurityWalk(
          d.navGrid,
          d.worldRegistry,
          d.propManager,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          d.getWeather(),
          tm === 'auto' ? 'afternoon' : tm,
          true
        );
        break;
      }
      case 'arcadeGame':
        ok = d.activityDirector.triggerArcadeGame(
          kandy,
          null,
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'readingBook':
        ok = d.activityDirector.triggerReadingBook(
          kandy,
          undefined,
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'breakfast':
        ok = d.activityDirector.triggerKandyBreakfast(
          undefined,
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'lunch':
        ok = d.activityDirector.triggerKandyLunch(
          undefined,
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'dinner':
        ok = d.activityDirector.triggerKandyDinner(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'sinkWashUp':
        ok = d.activityDirector.triggerKandySinkWashUp(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'gardenSmoke': {
        const tm = d.getTimeMode();
        ok = d.activityDirector.triggerKandyGardenSmoke(
          d.navGrid,
          d.worldRegistry,
          d.propManager,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          d.getWeather(),
          tm === 'auto' ? 'afternoon' : tm
        );
        break;
      }
      case 'gardenChase': {
        const tm = d.getTimeMode();
        if (raja.floor !== 0) raja.teleportToTile(d.navGrid, { floor: 0, x: 6, z: 7 }, d.agents);
        if (milo.floor !== 0) milo.teleportToTile(d.navGrid, { floor: 0, x: 7, z: 7 }, d.agents);
        ok = d.activityDirector.triggerOutdoorRajaMiloChase(
          d.navGrid,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          d.getWeather(),
          tm === 'auto' ? 'afternoon' : tm,
          true
        );
        break;
      }
      case 'setScenes':
        ok = d.triggerSetScene('kandy_thor');
        break;
      case 'phoneDoomScroll':
        ok = d.activityDirector.triggerKandyPhoneScroll(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          'auto'
        );
        break;
      case 'vrGameplay':
        ok = d.activityDirector.triggerKandyVrGameplay(
          d.navGrid,
          d.worldRegistry,
          d.propManager,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'raniSwatMilo':
        ok = d.activityDirector.triggerRaniSwatMilo(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { forceManual: true }
        );
        break;
      case 'featherWand':
        ok =
          d.activityDirector.triggerFeatherWandPlay(
            'kandy',
            d.navGrid,
            d.worldRegistry,
            d.activityAgents,
            d.agents,
            d.activityCallbacks,
            { allowNapping: true }
          ) ||
          d.activityDirector.triggerFeatherWandPlay(
            'milo',
            d.navGrid,
            d.worldRegistry,
            d.activityAgents,
            d.agents,
            d.activityCallbacks,
            { allowNapping: true }
          );
        break;
      case 'tvWatch':
        ok = d.activityDirector.triggerWatchTv(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'sofaGaming':
        ok = d.activityDirector.triggerSofaGaming(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'humanQuirks':
        ok = d.activityDirector.triggerHumanQuirk(
          d.worldRegistry,
          d.activityAgents,
          d.activityCallbacks
        );
        break;
      case 'clothesChange':
        ok = d.activityDirector.triggerClothesChange(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'bedSheetChange':
        ok = d.activityDirector.triggerChangeBedSheets(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'washingMachine':
        ok = d.activityDirector.triggerWashingMachineRun(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'bathroomSinkHygiene':
        ok = d.activityDirector.triggerBathroomSinkHygiene(
          'both',
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'showerRoutine':
        ok = d.activityDirector.triggerShowerRoutine(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks
        );
        break;
      case 'gymRoutine':
        ok = d.activityDirector.triggerGymRoutine(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { actor: kandy, force: true }
        );
        break;
      case 'lacyParcel':
        ok = d.activityDirector.triggerLacyParcelCollection(
          d.navGrid,
          d.worldRegistry,
          d.activityAgents,
          d.agents,
          d.activityCallbacks,
          { actor: kandy, force: true }
        );
        break;
      case 'ambientChat':
        ok = d.triggerChat();
        break;
    }

    if (ok) {
      d.showToast(`▶ Launched: ${key}`);
    } else {
      d.showToast(
        `⚠️ Couldn't start "${key}" right now (character busy/locked) — try 🧹 Reset All first!`
      );
    }
    return ok;
  }

  /**
   * Builds a rich structured live diagnostics snapshot for UI display & JSON clipboard export.
   */
  getDiagnosticsSnapshot(): LiveDiagnosticsSnapshot {
    const d = this.deps;
    const actCooldowns = d.activityDirector.getAutoCooldownSnapshot();
    const petCooldowns = d.petDirector.getCooldownSnapshot();

    const cast: CastDiagnosticRow[] = (['kandy', 'rani', 'raja', 'billie', 'milo'] as HouseholdCharacterId[]).map(
      (id) => {
        const a = d.agentById[id];
        return {
          id,
          displayName: a.displayName,
          floor: a.floor,
          room: a.currentRoom,
          state: a.state,
          locked: a.inScriptOverride || a.inFreeformMotion,
          onStairs: a.onStairs,
          isOutdoors: a.isOutdoors,
          queuedCount: d.manualActionQueue.getPendingCount(id),
          statusLabel: a.statusLabel,
        };
      }
    );

    return {
      version: APP_VERSION,
      timestamp: new Date().toISOString(),
      weather: d.getWeather(),
      timeMode: d.getTimeMode(),
      resolvedTime: d.getResolvedTime(),
      autonomy: d.getAutonomy(),
      activeSetScene: d.setSceneDirector.getActiveSceneTitle(),
      cast,
      activePhases: {
        ...d.activityDirector.getActivePhasesSnapshot(),
        bowlGuard: d.petDirector.isBowlGuardActive ? 'active' : 'idle',
        playChase: d.petDirector.isPlayChaseActive ? 'active' : 'idle',
      },
      cooldowns: {
        ...actCooldowns,
        bowlGuard: petCooldowns.bowlGuard,
        playChase: petCooldowns.play,
        setScenes: d.setSceneDirector.getAutoCooldown(),
        ambientChat: d.getAmbientChatCooldown(),
      },
      manualQueue: d.manualActionQueue.getPendingSnapshot(),
      traceCount: getSimTraceLog().length,
    };
  }

  exportDiagnosticsJson(): string {
    return JSON.stringify(
      {
        diagnostics: this.getDiagnosticsSnapshot(),
        simConfig: getSimConfig(),
        traceLog: getSimTraceLog(),
      },
      null,
      2
    );
  }
}
