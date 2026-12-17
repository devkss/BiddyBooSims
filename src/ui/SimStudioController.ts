import type { SeasonMode } from '../config/season';
import {
  applySimPreset,
  clearSimTraceLog,
  exportSimConfigJson,
  getSimConfig,
  getSimTraceLog,
  importSimConfigJson,
  resetSimConfig,
  SIM_PRESETS,
  subscribeSimConfig,
  updateSimConfig,
  type CharacterSpeedId,
  type InterruptionRulesConfig,
  type RoutineDurationConfig,
  type RoutineKey,
  type RoutineProbabilityConfig,
  type SimConfig,
} from '../config/simConfig';
import type { AffectionPetId } from '../dialogue/petAffectionAndTug';
import type { WeatherKind } from '../dialogue/types';
import type { HouseholdCharacterId } from '../render/CharacterRig';
import type { FloorViewMode } from '../render/DollhouseScene';
import { HAMMER_SCENES } from '../sim/scenes/hammerScenes';
import {
  HARNESS_SCENARIOS,
  type HarnessRoomKey,
  type HarnessScenarioId,
  type HarnessTimeMode,
  type TestHarnessDeps,
  type TestHarnessRunner,
} from '../app/TestHarnessRunner';
import type { SimStudioTab } from './AdminModalController';

interface RoutineControlMeta {
  key: RoutineKey;
  emoji: string;
  label: string;
  who: string;
  cooldownKey?: string;
}

const ROUTINE_CONTROL_LIST: readonly RoutineControlMeta[] = [
  { key: 'toilet', emoji: '🚽', label: 'Kandy 50/50 Toilet', who: 'Kandy', cooldownKey: 'toilet' },
  { key: 'smoke', emoji: '🚬', label: 'Kandy Smoke Break', who: 'Kandy', cooldownKey: 'smoke' },
  { key: 'coffee', emoji: '☕', label: 'Kandy Full Coffee', who: 'Kandy', cooldownKey: 'coffee' },
  { key: 'raniDoor', emoji: '👑', label: 'Rani Royal Door Service', who: 'Rani & Kandy', cooldownKey: 'door' },
  { key: 'raniMirror', emoji: '🪞', label: 'Rani Magic Mirror', who: 'Queen Rani', cooldownKey: 'raniMirror' },
  { key: 'catFlap', emoji: '🚪', label: 'Cat Flap Garden Trips', who: 'Raja / Billie / Milo', cooldownKey: 'catFlap' },
  { key: 'gingerRaid', emoji: '🚨', label: 'Ginger Intruder Raid', who: 'Ginger & Billie', cooldownKey: 'ginger' },
  { key: 'bellyRoll', emoji: '🐾', label: 'Belly-Up Rolls & Rubs', who: 'All Pets & Kandy', cooldownKey: 'belly' },
  { key: 'tugRope', emoji: '🌈', label: 'Milo Rainbow Tug-of-War', who: 'Milo & Cats', cooldownKey: 'tug' },
  { key: 'miloTeddy', emoji: '🧸', label: 'Milo 2× Teddy Routine', who: 'Milo & Kandy', cooldownKey: 'teddy' },
  { key: 'rajaTp', emoji: '🧻', label: 'Raja Bathroom TP Prank', who: 'Raja & Kandy', cooldownKey: 'rajaTp' },
  { key: 'laser', emoji: '🔴', label: 'Red Laser Frenzy', who: 'Kandy & Raja', cooldownKey: 'laser' },
  { key: 'miloBlanket', emoji: '🛏️', label: 'Milo Night/Morning Blanket', who: 'Milo' },
  { key: 'miloGuard', emoji: '🛡️', label: 'Milo Toy Pinch Guard', who: 'Milo & Thief', cooldownKey: 'guard' },
  { key: 'catKnockOff', emoji: '💥', label: 'Cat Surface BAP Knock-Offs', who: 'Raja & Billie' },
  { key: 'kandyTidy', emoji: '🧹', label: 'Kandy Tabletop Tidy-Up', who: 'Kandy', cooldownKey: 'tidy' },
  { key: 'bowlGuard', emoji: '🥣', label: 'Billie Bowl Guardian', who: 'Billie & Milo', cooldownKey: 'bowlGuard' },
  { key: 'playChase', emoji: '⚡', label: 'Raja + Milo Tag Zoomies', who: 'Raja & Milo', cooldownKey: 'playChase' },
  { key: 'billieSecurityWalk', emoji: '🛡️', label: 'Billie Security Walk', who: 'Billie', cooldownKey: 'billieSecurityWalk' },
  { key: 'arcadeGame', emoji: '🕹️', label: 'Arcade Machine Play', who: 'Kandy / Humans', cooldownKey: 'arcadeGame' },
  { key: 'readingBook', emoji: '📚', label: 'Bookshelf Resumable Read', who: 'Kandy / Humans', cooldownKey: 'readingBook' },
  { key: 'breakfast', emoji: '🍳', label: 'Kandy Breakfast (8–11 AM)', who: 'Kandy', cooldownKey: 'breakfast' },
  { key: 'lunch', emoji: '🥪', label: 'Kandy Lunch (1–3 PM)', who: 'Kandy', cooldownKey: 'lunch' },
  { key: 'dinner', emoji: '🍗', label: 'Kandy Dinner (6–9 PM)', who: 'Kandy', cooldownKey: 'dinner' },
  { key: 'sinkWashUp', emoji: '🫧', label: 'Kitchen Sink Wash-Up', who: 'Kandy', cooldownKey: 'sinkWashUp' },
  { key: 'gardenSmoke', emoji: '🌿', label: 'Kandy Garden Smoke (Patio)', who: 'Kandy', cooldownKey: 'gardenSmoke' },
  { key: 'gardenChase', emoji: '💨', label: 'Raja + Milo Garden Chase', who: 'Raja & Milo', cooldownKey: 'gardenChase' },
  { key: 'phoneDoomScroll', emoji: '📱', label: 'Kandy Phone Doom-Scroll', who: 'Kandy', cooldownKey: 'phoneDoomScroll' },
  { key: 'vrGameplay', emoji: '🥽', label: 'Kandy Meta Quest VR Play', who: 'Kandy', cooldownKey: 'vrGameplay' },
  { key: 'raniSwatMilo', emoji: '👑', label: 'Rani Swats Milo & Rescue (8am–10pm)', who: 'Rani, Milo & Rescuers', cooldownKey: 'raniSwatMilo' },
  { key: 'featherWand', emoji: '🪶', label: 'Cat Feather Stick Tease & Pounce', who: 'Kandy/Milo + Cats', cooldownKey: 'featherWand' },
  { key: 'tvWatch', emoji: '📺', label: 'Living Room TV Watching (5 Channels)', who: 'Kandy / Humans', cooldownKey: 'tvWatch' },
  { key: 'sofaGaming', emoji: '🎮', label: 'Sofa Console Gaming (1P / 2P)', who: 'Kandy / Humans', cooldownKey: 'sofaGaming' },
  { key: 'humanQuirks', emoji: '🧔', label: 'Human Micro-Idle Quirks (Beard/Glasses/Cough)', who: 'Kandy / Humans', cooldownKey: 'humanQuirks' },
  { key: 'clothesChange', emoji: '👕', label: 'Wardrobe Clothes Change & Hamper Toss', who: 'Kandy / Humans', cooldownKey: 'clothesChange' },
  { key: 'bedSheetChange', emoji: '🛏️', label: 'Change Bed Sheets (+Rani Cameo)', who: 'Kandy & Rani', cooldownKey: 'bedSheetChange' },
  { key: 'washingMachine', emoji: '🫧', label: 'Washing Machine Laundry Loop', who: 'Kandy (+Raja/Billie)', cooldownKey: 'washingMachine' },
  { key: 'bathroomSinkHygiene', emoji: '🪥', label: 'Wash Face & Brush Teeth (Vanity Sink)', who: 'Kandy / Humans', cooldownKey: 'bathroomSinkHygiene' },
  { key: 'showerRoutine', emoji: '🚿', label: 'Over-Bath Hot Shower (Pixel Blur)', who: 'Kandy / Humans', cooldownKey: 'showerRoutine' },
  { key: 'gymRoutine', emoji: '🏋️', label: 'Spare Room Gym → Post-Workout Shower', who: 'Kandy / Humans (+Pets)', cooldownKey: 'gymRoutine' },
  { key: 'lacyParcel', emoji: '📦', label: 'Collect Lacey’s Package (Stack 0–3)', who: 'Kandy (+Billie)', cooldownKey: 'lacyParcel' },
  { key: 'setScenes', emoji: '🔨', label: 'Auto Hammer Set Scenes', who: 'All 5 Cast', cooldownKey: 'setScenes' },
  { key: 'ambientChat', emoji: '💬', label: 'Ambient Bio Banter', who: 'Co-Located Cast', cooldownKey: 'ambientChat' },
];

const CHARACTER_SPEED_LIST: ReadonlyArray<{ id: CharacterSpeedId; label: string }> = [
  { id: 'kandy', label: '👓 Kandy' },
  { id: 'rani', label: '👑 Queen Rani' },
  { id: 'raja', label: '👼 Raja' },
  { id: 'billie', label: '👼 Billie' },
  { id: 'milo', label: '🎀 Milo' },
  { id: 'ginger', label: '🐱 Ginger' },
];

const INTERRUPTION_TOGGLES: ReadonlyArray<{
  key: keyof InterruptionRulesConfig;
  label: string;
  desc: string;
}> = [
  {
    key: 'toiletUninterruptible',
    label: '🔒 Kandy Toilet Uninterruptible',
    desc: 'Rani door calls wait in queue until Kandy flushes & washes hands.',
  },
  {
    key: 'raniPreemptsKandyCasual',
    label: '👑 Rani Preempts Smoke / Coffee',
    desc: 'Rani waiting to come back inside interrupts Kandy’s smoke/coffee break.',
  },
  {
    key: 'raniDoorWaitBeforeKandyRuns',
    label: '🚪 Kandy Waits Until Rani Reaches Door',
    desc: 'OFF lets Kandy start walking to the door while Rani is still coming downstairs.',
  },
  {
    key: 'kandyCleansTpOnBathroomEntry',
    label: '🧻 Kandy Auto-Cleans TP Mess First',
    desc: 'Whenever Kandy enters the Bathroom, he sweeps Raja’s TP mess first.',
  },
  {
    key: 'kandyWaitsForOccupiedSink',
    label: '🧼 Kandy Waits If Bathroom Sink Occupied',
    desc: 'Kandy politely waits if Rani is doing Magic Mirror on the sink.',
  },
  {
    key: 'kandyCatchesMiloTeddy',
    label: '💦 Kandy Catches & Sprays Milo w/ Teddy',
    desc: 'Entering Living Room mid-hump triggers Kandy’s water spray bottle scold.',
  },
  {
    key: 'kitchenEvacuatesOnGingerRaid',
    label: '🚨 Kitchen Panic Evacuation on Raid',
    desc: 'Residents bolt behind the sofa / front door when Ginger enters Kitchen.',
  },
  {
    key: 'raniMocksOtherBellyRolls',
    label: '💅 Queen Rani Mocks Other Belly Rolls',
    desc: 'OFF stops Rani from scoffing at other pets asking for tummy rubs.',
  },
  {
    key: 'setScenesPreemptRoutines',
    label: '⚡ Set Scenes Preempt Active Routines',
    desc: 'Hammer Set Scenes cleanly cancel Tier 4 routines before gathering cast.',
  },
  {
    key: 'chatTriggersActions',
    label: '💬 Chats Can Trigger Follow-Up Actions',
    desc: 'Allows bio-driven banter beats to spark linked door/brew/smoke routines.',
  },
];

const DURATION_SLIDERS: ReadonlyArray<{
  key: keyof RoutineDurationConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'smokeSec', label: '🚬 Kandy Smoke Duration', min: 2, max: 45, step: 0.5 },
  { key: 'toiletSitSec', label: '🚽 Toilet Poo Sit Wait', min: 0.5, max: 8, step: 0.25 },
  { key: 'toiletWipeSec', label: '🧻 Toilet Wipe Length', min: 0.5, max: 5, step: 0.15 },
  { key: 'toiletPeeSec', label: '🚽 Toilet Stand-Pee Stream', min: 1, max: 8, step: 0.25 },
  { key: 'toiletWashSec', label: '🧼 Bathroom Hand Wash', min: 0.8, max: 8, step: 0.2 },
  { key: 'coffeeSipSec', label: '☕ Coffee Sip Break', min: 1.5, max: 30, step: 0.5 },
  { key: 'coffeeFillSec', label: '🫖 Kettle Sink Fill', min: 0.8, max: 6, step: 0.2 },
  { key: 'outdoorChaseMinSec', label: '🐦 Outdoor Chase Min', min: 2, max: 20, step: 0.5 },
  { key: 'raniRainRefusalSec', label: '🌧️ Rani Rain Turn-Back', min: 0.5, max: 6, step: 0.25 },
  { key: 'teddyHumpSec', label: '🧸 Milo 2× Teddy Hump', min: 1.5, max: 15, step: 0.5 },
  { key: 'teddySpraySec', label: '💦 Kandy Spray Scold', min: 0.8, max: 5, step: 0.2 },
  { key: 'rajaTpRipSec', label: '🧻 Raja TP Unravel', min: 1, max: 10, step: 0.2 },
  { key: 'rajaTpPounceSec', label: '🧻 Raja TP Pile Pounce', min: 0.8, max: 8, step: 0.2 },
  { key: 'kandyTpCleanSec', label: '🧹 Kandy TP Cleanup', min: 0.8, max: 6, step: 0.2 },
  { key: 'bellyWaitSec', label: '🐾 Belly Roll Wait Window', min: 2, max: 15, step: 0.5 },
  { key: 'bellyRubSec', label: '❤️ Belly Rub Bliss Length', min: 1.5, max: 12, step: 0.5 },
  { key: 'tugRoundSec', label: '🌈 Tug Round Pull Length', min: 0.8, max: 5, step: 0.2 },
  { key: 'tugRaniDragSec', label: '👑 Rani Upside-Down Drag', min: 1.2, max: 8, step: 0.2 },
  { key: 'tugSulkSec', label: '🥺 Milo All-Refuse Sulk', min: 1, max: 12, step: 0.5 },
  { key: 'playChaseSec', label: '⚡ Raja + Milo Zoomies', min: 4, max: 25, step: 0.5 },
  { key: 'arcadePlaySec', label: '🕹️ Arcade Session Length', min: 4, max: 35, step: 0.5 },
  { key: 'readingSec', label: '📚 Book Reading Length', min: 6, max: 45, step: 1.0 },
  { key: 'breakfastCookSec', label: '🍳 Hob Sizzle Cook Length', min: 2.5, max: 20, step: 0.5 },
  { key: 'breakfastEatSec', label: '🥣 Breakfast Eat Length', min: 4, max: 30, step: 0.5 },
  { key: 'lunchEatSec', label: '🥪 Lunch Oak Table Eat', min: 4, max: 30, step: 0.5 },
  { key: 'dinnerCookSec', label: '🔥 Oven Roast Cook Length', min: 3, max: 25, step: 0.5 },
  { key: 'dinnerEatSec', label: '🍗 Dinner Sofa Eat Length', min: 4, max: 30, step: 0.5 },
  { key: 'sinkWashSec', label: '🫧 Kitchen Sink Wash Length', min: 2.5, max: 20, step: 0.5 },
  { key: 'patioSnoozeSec', label: '🛋️ Patio Furniture Pet Snooze', min: 4, max: 30, step: 0.5 },
  { key: 'lawnRollSec', label: '🌿 Sunlit Lawn Pet Roll', min: 3, max: 20, step: 0.5 },
  { key: 'phoneScrollSec', label: '📱 Kandy Phone Doom-Scroll', min: 6, max: 40, step: 1.0 },
  { key: 'vrPlaySec', label: '🥽 Kandy Meta Quest VR Play', min: 6, max: 40, step: 1.0 },
  { key: 'miloCowerSec', label: '🛏️ Milo Under-Blanket Cower', min: 4, max: 30, step: 0.5 },
  { key: 'featherPlaySec', label: '🪶 Cat Feather Stick Play Length', min: 3.6, max: 28.8, step: 1.8 },
  { key: 'tvWatchSec', label: '📺 Living Room TV Watch Length', min: 6, max: 45, step: 1.0 },
  { key: 'sofaGamingSec', label: '🎮 Sofa Console Gaming Length', min: 6, max: 45, step: 1.0 },
  { key: 'washerCycleSec', label: '🫧 Washing Machine Spin Cycle', min: 6, max: 45, step: 1.0 },
  { key: 'showerSec', label: '🚿 Over-Bath Hot Shower Length', min: 3, max: 25, step: 0.5 },
  { key: 'gymPilatesSec', label: '🧘 Spare Room Pilates Mat Flow', min: 1.5, max: 25, step: 0.5 },
  { key: 'gymWeightsSec', label: '🏋️ Dumbbells & Kettlebell Set', min: 1.5, max: 25, step: 0.5 },
  { key: 'lacyParcelAwaySec', label: '📦 Lacey Off-Street Pickup Wait', min: 0.8, max: 12, step: 0.2 },
];

const PROBABILITY_SLIDERS: ReadonlyArray<{
  key: keyof RoutineProbabilityConfig;
  label: string;
}> = [
  { key: 'toiletPooChance', label: '🚽 Kandy Sit-for-Poo Chance (vs. Pee)' },
  { key: 'coffeeKitchenChance', label: '☕ Coffee in Kitchen Chance (vs. Sofa)' },
  { key: 'tugAcceptRaja', label: '🌈 Raja Accepts Tug-of-War Chance' },
  { key: 'tugAcceptBillie', label: '🌈 Billie Accepts Tug-of-War Chance' },
  { key: 'tugAcceptRani', label: '👑 Rani Accepts (Drags Milo!) Chance' },
  { key: 'tugMiloWinChance', label: '🏆 Milo Wins Each Tug Round Chance' },
  { key: 'raniBackDoorChance', label: '🚪 Rani Picks Back Door (vs. Front)' },
  { key: 'featherRaniAcceptKandy', label: '🪶 Selective Rani Accepts Kandy’s Feather Stick' },
];

const TELEPORT_ROOMS: ReadonlyArray<{ key: HarnessRoomKey; label: string }> = [
  { key: 'living_room', label: '🛋️ Living Rm' },
  { key: 'kitchen', label: '🍳 Kitchen' },
  { key: 'bathroom', label: '🛁 Bathroom' },
  { key: 'bedroom_1', label: '🛏️ Master Bed' },
  { key: 'bedroom_2', label: '🛏️ Bed 2' },
  { key: 'landing', label: '🪜 Landing' },
];

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface SimStudioControllerOptions {
  harness: TestHarnessRunner;
  deps: TestHarnessDeps;
  onVisibilityChanged?: () => void;
}

/**
 * Unified 2-Tab Live Side Drawer right inside the 3D Dollhouse:
 * - Tab 1 (`🎛️ SIM Controls`): Presets, live clock/speeds, 10 interruption switches, 33 routine cooldowns & on/off toggles, 34 durations, 8 probabilities & JSON export/import.
 * - Tab 2 (`🧪 Test Harness`): Environment controls, 20 edge-case scenarios, 5 Set Scenes, Cast Teleporter, live cast/cooldown/queue diagnostics & scrolling event trace log.
 */
export class SimStudioController {
  private readonly drawer = document.getElementById('sim-studio-drawer') as HTMLElement | null;
  private readonly bodyEl = document.getElementById('sim-studio-body') as HTMLDivElement | null;
  private readonly clockPill = document.getElementById('sim-studio-clock-pill') as HTMLSpanElement | null;
  private readonly pauseBtn = document.getElementById('btn-studio-pause') as HTMLButtonElement | null;
  private readonly stepBtn = document.getElementById('btn-studio-step') as HTMLButtonElement | null;
  private readonly minimizeBtn = document.getElementById('btn-studio-minimize') as HTMLButtonElement | null;
  private readonly closeBtn = document.getElementById('btn-studio-close') as HTMLButtonElement | null;
  private readonly minimizedPill = document.getElementById('sim-studio-minimized-pill') as HTMLButtonElement | null;
  private readonly tabBtns = document.querySelectorAll<HTMLButtonElement>('[data-studio-tab]');

  private activeTab: SimStudioTab = 'controls';
  private openState = false;
  private minimizedState = false;
  private controlsSearchQuery = '';
  private selectedScenarioTag = 'All';
  private selectedBellyPet: AffectionPetId = 'milo';
  private selectedTeleportChar: HouseholdCharacterId = 'kandy';
  private diagRefreshInterval: number | null = null;

  constructor(private readonly opts: SimStudioControllerOptions) {
    this.bindShellEvents();
    this.syncClockHeader(getSimConfig());
    subscribeSimConfig((cfg) => {
      this.syncClockHeader(cfg);
    });
  }

  get isOpen(): boolean {
    return this.openState && !this.minimizedState;
  }

  get isActiveOrMinimized(): boolean {
    return this.openState;
  }

  open(tab?: SimStudioTab): void {
    if (!this.drawer) return;
    if (tab) this.activeTab = tab;
    this.openState = true;
    this.minimizedState = false;
    this.drawer.classList.remove('hidden');
    this.minimizedPill?.classList.add('hidden');
    this.syncTabButtons();
    this.renderActiveTab();
    this.startDiagPollingIfNeeded();
    this.opts.onVisibilityChanged?.();
  }

  minimize(): void {
    if (!this.drawer || !this.openState) return;
    this.minimizedState = true;
    this.drawer.classList.add('hidden');
    this.minimizedPill?.classList.remove('hidden');
    this.stopDiagPolling();
    this.opts.onVisibilityChanged?.();
  }

  close(): void {
    if (!this.drawer) return;
    this.openState = false;
    this.minimizedState = false;
    this.drawer.classList.add('hidden');
    this.minimizedPill?.classList.add('hidden');
    this.stopDiagPolling();
    this.opts.onVisibilityChanged?.();
  }

  private bindShellEvents(): void {
    // Stop wheel & pointer events inside drawer from orbiting the 3D camera behind it
    this.drawer?.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.drawer?.addEventListener('wheel', (e) => e.stopPropagation());

    this.tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = (btn.dataset.studioTab as SimStudioTab) ?? 'controls';
        if (next === this.activeTab) return;
        this.activeTab = next;
        this.syncTabButtons();
        this.renderActiveTab();
        this.startDiagPollingIfNeeded();
      });
    });

    this.pauseBtn?.addEventListener('click', () => {
      const next = updateSimConfig((d) => {
        d.global.paused = !d.global.paused;
      }, false);
      this.opts.deps.showToast(
        next.global.paused ? '⏸️ Simulation paused (camera still free!)' : '▶️ Simulation resumed!'
      );
      if (this.activeTab === 'controls') this.syncControlsValuesOnly();
    });

    this.stepBtn?.addEventListener('click', () => {
      this.opts.deps.stepSimulationSeconds(5);
      this.opts.deps.showToast('⏩ Stepped simulation forward +5s!');
      if (this.activeTab === 'harness') this.refreshLiveDiagnosticsDom();
    });

    this.minimizeBtn?.addEventListener('click', () => this.minimize());
    this.minimizedPill?.addEventListener('click', () => this.open());
    this.closeBtn?.addEventListener('click', () => this.close());
  }

  private syncTabButtons(): void {
    this.tabBtns.forEach((btn) => {
      const active = btn.dataset.studioTab === this.activeTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  private syncClockHeader(cfg: SimConfig): void {
    if (this.clockPill) {
      if (cfg.global.paused) {
        this.clockPill.textContent = '⏸️ PAUSED';
        this.clockPill.classList.add('paused');
        this.clockPill.classList.remove('fast');
      } else {
        this.clockPill.textContent = `${cfg.global.timeScale.toFixed(2).replace(/\.00$/, '.0')}× Live`;
        this.clockPill.classList.remove('paused');
        this.clockPill.classList.toggle('fast', cfg.global.timeScale > 1.05);
      }
    }
    if (this.pauseBtn) {
      this.pauseBtn.textContent = cfg.global.paused ? '▶️' : '⏸️';
      this.pauseBtn.title = cfg.global.paused ? 'Resume Simulation' : 'Pause Simulation';
    }
  }

  private startDiagPollingIfNeeded(): void {
    this.stopDiagPolling();
    if (this.isOpen && this.activeTab === 'harness') {
      this.refreshLiveDiagnosticsDom();
      this.diagRefreshInterval = window.setInterval(() => {
        if (this.isOpen && this.activeTab === 'harness') {
          this.refreshLiveDiagnosticsDom();
        }
      }, 300);
    }
  }

  private stopDiagPolling(): void {
    if (this.diagRefreshInterval !== null) {
      window.clearInterval(this.diagRefreshInterval);
      this.diagRefreshInterval = null;
    }
  }

  private renderActiveTab(): void {
    if (!this.bodyEl) return;
    if (this.activeTab === 'controls') {
      this.renderControlsTab();
    } else {
      this.renderHarnessTab();
    }
  }

  // ==================== TAB 1: SIM CONTROLS ====================

  private renderControlsTab(): void {
    if (!this.bodyEl) return;
    const cfg = getSimConfig();

    const presetButtons = SIM_PRESETS.map(
      (p) => `
      <button type="button" class="studio-preset-btn ${cfg.activePreset === p.id ? 'active' : ''}" data-preset-id="${p.id}" title="${escHtml(p.description)}">
        ${p.emoji} ${escHtml(p.label)}
      </button>`
    ).join('');

    const charSpeedRows = CHARACTER_SPEED_LIST.map((c) => {
      const val = cfg.characterSpeeds[c.id];
      return `
        <div class="studio-slider-row" data-search="${escHtml((c.label + ' speed walk run').toLowerCase())}">
          <div class="studio-row-top">
            <span class="studio-row-label">${c.label} Speed</span>
            <span class="studio-val-badge" data-val-badge="speed:${c.id}">${val.toFixed(2)}×</span>
          </div>
          <input type="range" class="studio-range" min="0.35" max="2.5" step="0.05" value="${val}" data-speed-id="${c.id}" />
        </div>`;
    }).join('');

    const interruptionRows = INTERRUPTION_TOGGLES.map((t) => {
      const checked = cfg.interruptions[t.key];
      return `
        <label class="studio-toggle-row" data-search="${escHtml((t.label + ' ' + t.desc + ' interruption rule priority').toLowerCase())}">
          <div class="studio-toggle-info">
            <span class="studio-row-label">${t.label}</span>
            <span class="studio-row-desc">${escHtml(t.desc)}</span>
          </div>
          <input type="checkbox" class="studio-switch" ${checked ? 'checked' : ''} data-intr-key="${t.key}" />
        </label>`;
    }).join('');

    const routineRows = ROUTINE_CONTROL_LIST.map((r) => {
      const rc = cfg.routines[r.key];
      return `
        <div class="studio-routine-card ${rc.enabled ? '' : 'is-off'}" data-routine-card="${r.key}" data-search="${escHtml((r.label + ' ' + r.who + ' ' + r.key + ' frequency cooldown').toLowerCase())}">
          <div class="studio-routine-head">
            <label class="studio-routine-title-wrap">
              <input type="checkbox" class="studio-switch compact" ${rc.enabled ? 'checked' : ''} data-routine-enabled="${r.key}" />
              <span class="studio-row-label">${r.emoji} ${escHtml(r.label)}</span>
            </label>
            <div class="studio-routine-right">
              <span class="studio-val-badge" data-val-badge="cd:${r.key}">${Math.round(rc.cooldownSec)}s</span>
              <button type="button" class="studio-run-mini" data-trigger-routine="${r.key}" title="Trigger ${escHtml(r.label)} right now">▶</button>
            </div>
          </div>
          <div class="studio-routine-slider-line">
            <span class="studio-tiny-meta">${escHtml(r.who)} • Auto Cooldown</span>
            <input type="range" class="studio-range compact" min="4" max="240" step="2" value="${rc.cooldownSec}" data-routine-cd="${r.key}" />
          </div>
        </div>`;
    }).join('');

    const durationRows = DURATION_SLIDERS.map((d) => {
      const val = cfg.durations[d.key];
      return `
        <div class="studio-slider-row" data-search="${escHtml((d.label + ' duration length seconds').toLowerCase())}">
          <div class="studio-row-top">
            <span class="studio-row-label">${d.label}</span>
            <span class="studio-val-badge" data-val-badge="dur:${d.key}">${val.toFixed(d.step < 0.5 ? 2 : 1)}s</span>
          </div>
          <input type="range" class="studio-range" min="${d.min}" max="${d.max}" step="${d.step}" value="${val}" data-dur-key="${d.key}" />
        </div>`;
    }).join('');

    const probabilityRows = PROBABILITY_SLIDERS.map((p) => {
      const pct = Math.round(cfg.probabilities[p.key] * 100);
      return `
        <div class="studio-slider-row" data-search="${escHtml((p.label + ' probability chance percent').toLowerCase())}">
          <div class="studio-row-top">
            <span class="studio-row-label">${p.label}</span>
            <span class="studio-val-badge" data-val-badge="prob:${p.key}">${pct}%</span>
          </div>
          <input type="range" class="studio-range" min="0" max="100" step="5" value="${pct}" data-prob-key="${p.key}" />
        </div>`;
    }).join('');

    this.bodyEl.innerHTML = `
      <div class="studio-top-strip">
        <input id="studio-controls-search" type="search" class="studio-search" placeholder="🔍 Filter knobs (e.g. toilet, rani, smoke, tug, speed)…" value="${escHtml(this.controlsSearchQuery)}" />
        <button id="btn-studio-reset-cfg" type="button" class="studio-chip-btn danger" title="Reset all SIM Controls to canonical defaults">↺ Reset</button>
      </div>

      <section class="studio-section">
        <div class="studio-section-title">⚡ Quick Tuning Presets</div>
        <div class="studio-preset-grid">${presetButtons}</div>
      </section>

      <details class="studio-accordion" open>
        <summary>⏱️ Global Pace &amp; Character Speeds</summary>
        <div class="studio-accordion-body">
          <div class="studio-slider-row" data-search="global sim time scale speed fast forward slow mo">
            <div class="studio-row-top">
              <span class="studio-row-label">⏩ Sim Clock Speed</span>
              <span class="studio-val-badge" data-val-badge="global:timeScale">${cfg.global.timeScale.toFixed(2)}×</span>
            </div>
            <input type="range" class="studio-range" min="0.25" max="4.0" step="0.05" value="${cfg.global.timeScale}" data-global-num="timeScale" />
            <div class="studio-speed-chips">
              <button type="button" class="studio-micro-chip" data-set-timescale="0.5">0.5×</button>
              <button type="button" class="studio-micro-chip" data-set-timescale="1">1.0×</button>
              <button type="button" class="studio-micro-chip" data-set-timescale="1.5">1.5×</button>
              <button type="button" class="studio-micro-chip" data-set-timescale="2">2.0×</button>
              <button type="button" class="studio-micro-chip" data-set-timescale="3">3.0×</button>
              <button type="button" class="studio-micro-chip" data-set-timescale="4">4.0×</button>
            </div>
          </div>

          <div class="studio-slider-row" data-search="action tempo duration speed faster slower">
            <div class="studio-row-top">
              <span class="studio-row-label">🎬 Action Duration Tempo</span>
              <span class="studio-val-badge" data-val-badge="global:actionTempo">${cfg.global.actionTempo.toFixed(2)}×</span>
            </div>
            <input type="range" class="studio-range" min="0.4" max="2.5" step="0.05" value="${cfg.global.actionTempo}" data-global-num="actionTempo" />
          </div>

          <div class="studio-slider-row" data-search="global frequency cooldown multiplier rate">
            <div class="studio-row-top">
              <span class="studio-row-label">🔄 Global Cooldown Scale <small>(lower = busier)</small></span>
              <span class="studio-val-badge" data-val-badge="global:globalCooldownScale">${cfg.global.globalCooldownScale.toFixed(2)}×</span>
            </div>
            <input type="range" class="studio-range" min="0.2" max="3.0" step="0.05" value="${cfg.global.globalCooldownScale}" data-global-num="globalCooldownScale" />
          </div>

          <label class="studio-toggle-row" data-search="free roaming idle wandering autonomy">
            <div class="studio-toggle-info">
              <span class="studio-row-label">🚶 Autonomous Free Roaming</span>
              <span class="studio-row-desc">Allow random walking/napping between scripted routines.</span>
            </div>
            <input type="checkbox" class="studio-switch" ${cfg.global.freeRoamingEnabled ? 'checked' : ''} data-global-bool="freeRoamingEnabled" />
          </label>

          <label class="studio-toggle-row" data-search="sleep zzz dream bubbles">
            <div class="studio-toggle-info">
              <span class="studio-row-label">💤 Floating Sleep &amp; Dream Bubbles</span>
              <span class="studio-row-desc">Show cozy Zzz &amp; nighttime dream bubbles while napping.</span>
            </div>
            <input type="checkbox" class="studio-switch" ${cfg.global.sleepBubblesEnabled ? 'checked' : ''} data-global-bool="sleepBubblesEnabled" />
          </label>

          <div class="studio-divider">Per-Character Walk / Run Speed</div>
          ${charSpeedRows}
        </div>
      </details>

      <details class="studio-accordion" open>
        <summary>⚖️ Interruption &amp; Priority Rules (${INTERRUPTION_TOGGLES.length})</summary>
        <div class="studio-accordion-body">
          ${interruptionRows}
        </div>
      </details>

      <details class="studio-accordion" open>
        <summary>🔄 Routine Frequencies &amp; On/Off (${ROUTINE_CONTROL_LIST.length})</summary>
        <div class="studio-accordion-body">
          <div class="studio-bulk-row">
            <button type="button" class="studio-micro-chip" id="btn-routines-all-on">✅ Enable All</button>
            <button type="button" class="studio-micro-chip" id="btn-routines-all-off">⛔ Disable All Auto</button>
            <button type="button" class="studio-micro-chip" id="btn-routines-zero-cd">⏭️ Zero Cooldowns</button>
          </div>
          ${routineRows}
        </div>
      </details>

      <details class="studio-accordion">
        <summary>⏳ Active Action Durations (${DURATION_SLIDERS.length})</summary>
        <div class="studio-accordion-body">
          ${durationRows}
        </div>
      </details>

      <details class="studio-accordion">
        <summary>🎲 Probabilities &amp; Random Odds (${PROBABILITY_SLIDERS.length})</summary>
        <div class="studio-accordion-body">
          ${probabilityRows}
        </div>
      </details>

      <details class="studio-accordion">
        <summary>💾 Export / Import Config JSON</summary>
        <div class="studio-accordion-body">
          <div class="studio-bulk-row">
            <button type="button" class="studio-chip-btn" id="btn-cfg-copy">📋 Copy JSON</button>
            <button type="button" class="studio-chip-btn" id="btn-cfg-load-box">🔄 Refresh Box</button>
            <button type="button" class="studio-chip-btn primary" id="btn-cfg-apply">📥 Apply JSON</button>
          </div>
          <textarea id="studio-cfg-json" class="studio-json-area" rows="6" spellcheck="false">${escHtml(exportSimConfigJson(cfg))}</textarea>
        </div>
      </details>
    `;

    this.bindControlsTabEvents();
    this.applyControlsSearchFilter();
  }

  private bindControlsTabEvents(): void {
    if (!this.bodyEl) return;

    const searchInput = this.bodyEl.querySelector<HTMLInputElement>('#studio-controls-search');
    searchInput?.addEventListener('input', () => {
      this.controlsSearchQuery = searchInput.value;
      this.applyControlsSearchFilter();
    });

    this.bodyEl.querySelector('#btn-studio-reset-cfg')?.addEventListener('click', () => {
      resetSimConfig();
      this.renderControlsTab();
      this.opts.deps.showToast('↺ Restored all SIM Controls to canonical defaults!');
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-preset-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.presetId as (typeof SIM_PRESETS)[number]['id'];
        applySimPreset(id);
        this.renderControlsTab();
        this.opts.deps.showToast(`⚡ Applied SIM preset: ${btn.textContent?.trim()}`);
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-set-timescale]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const scale = Number(btn.dataset.setTimescale);
        updateSimConfig((d) => {
          d.global.timeScale = scale;
          d.global.paused = false;
        });
        this.syncControlsValuesOnly();
      });
    });

    this.bodyEl.querySelectorAll<HTMLInputElement>('[data-global-num]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.globalNum as 'timeScale' | 'actionTempo' | 'globalCooldownScale';
        const val = Number(input.value);
        updateSimConfig((d) => {
          d.global[key] = val;
        });
        const badge = this.bodyEl?.querySelector(`[data-val-badge="global:${key}"]`);
        if (badge) badge.textContent = `${val.toFixed(2)}×`;
      });
    });

    this.bodyEl.querySelectorAll<HTMLInputElement>('[data-global-bool]').forEach((input) => {
      input.addEventListener('change', () => {
        const key = input.dataset.globalBool as 'freeRoamingEnabled' | 'sleepBubblesEnabled';
        updateSimConfig((d) => {
          d.global[key] = input.checked;
        });
      });
    });

    this.bodyEl.querySelectorAll<HTMLInputElement>('[data-speed-id]').forEach((input) => {
      input.addEventListener('input', () => {
        const id = input.dataset.speedId as CharacterSpeedId;
        const val = Number(input.value);
        updateSimConfig((d) => {
          d.characterSpeeds[id] = val;
        });
        const badge = this.bodyEl?.querySelector(`[data-val-badge="speed:${id}"]`);
        if (badge) badge.textContent = `${val.toFixed(2)}×`;
      });
    });

    this.bodyEl.querySelectorAll<HTMLInputElement>('[data-intr-key]').forEach((input) => {
      input.addEventListener('change', () => {
        const key = input.dataset.intrKey as keyof InterruptionRulesConfig;
        updateSimConfig((d) => {
          d.interruptions[key] = input.checked;
        });
      });
    });

    this.bodyEl.querySelectorAll<HTMLInputElement>('[data-routine-enabled]').forEach((input) => {
      input.addEventListener('change', () => {
        const key = input.dataset.routineEnabled as RoutineKey;
        updateSimConfig((d) => {
          d.routines[key].enabled = input.checked;
        });
        const card = this.bodyEl?.querySelector(`[data-routine-card="${key}"]`);
        card?.classList.toggle('is-off', !input.checked);
      });
    });

    this.bodyEl.querySelectorAll<HTMLInputElement>('[data-routine-cd]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.routineCd as RoutineKey;
        const val = Number(input.value);
        updateSimConfig((d) => {
          d.routines[key].cooldownSec = val;
        });
        const badge = this.bodyEl?.querySelector(`[data-val-badge="cd:${key}"]`);
        if (badge) badge.textContent = `${Math.round(val)}s`;
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-trigger-routine]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.triggerRoutine as RoutineKey;
        this.opts.harness.triggerRoutineNow(key, { bellyPet: this.selectedBellyPet });
      });
    });

    this.bodyEl.querySelector('#btn-routines-all-on')?.addEventListener('click', () => {
      updateSimConfig((d) => {
        for (const r of ROUTINE_CONTROL_LIST) d.routines[r.key].enabled = true;
      });
      this.renderControlsTab();
      this.opts.deps.showToast('✅ Enabled all autonomous routines!');
    });

    this.bodyEl.querySelector('#btn-routines-all-off')?.addEventListener('click', () => {
      updateSimConfig((d) => {
        for (const r of ROUTINE_CONTROL_LIST) d.routines[r.key].enabled = false;
      });
      this.renderControlsTab();
      this.opts.deps.showToast('⛔ Disabled all autonomous routine triggers (manual clicks still work!)');
    });

    this.bodyEl.querySelector('#btn-routines-zero-cd')?.addEventListener('click', () => {
      this.opts.harness.zeroAllCooldowns();
    });

    this.bodyEl.querySelectorAll<HTMLInputElement>('[data-dur-key]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.durKey as keyof RoutineDurationConfig;
        const val = Number(input.value);
        const step = Number(input.step || '0.5');
        updateSimConfig((d) => {
          d.durations[key] = val;
        });
        const badge = this.bodyEl?.querySelector(`[data-val-badge="dur:${key}"]`);
        if (badge) badge.textContent = `${val.toFixed(step < 0.5 ? 2 : 1)}s`;
      });
    });

    this.bodyEl.querySelectorAll<HTMLInputElement>('[data-prob-key]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.probKey as keyof RoutineProbabilityConfig;
        const pct = Number(input.value);
        updateSimConfig((d) => {
          d.probabilities[key] = pct / 100;
        });
        const badge = this.bodyEl?.querySelector(`[data-val-badge="prob:${key}"]`);
        if (badge) badge.textContent = `${Math.round(pct)}%`;
      });
    });

    const jsonArea = this.bodyEl.querySelector<HTMLTextAreaElement>('#studio-cfg-json');
    this.bodyEl.querySelector('#btn-cfg-copy')?.addEventListener('click', async () => {
      const text = exportSimConfigJson();
      if (jsonArea) jsonArea.value = text;
      try {
        await navigator.clipboard.writeText(text);
        this.opts.deps.showToast('📋 Copied SIM Controls JSON to clipboard!');
      } catch {
        jsonArea?.select();
        this.opts.deps.showToast('📋 Selected JSON — press Ctrl+C to copy!');
      }
    });

    this.bodyEl.querySelector('#btn-cfg-load-box')?.addEventListener('click', () => {
      if (jsonArea) jsonArea.value = exportSimConfigJson();
    });

    this.bodyEl.querySelector('#btn-cfg-apply')?.addEventListener('click', () => {
      if (!jsonArea) return;
      const res = importSimConfigJson(jsonArea.value);
      if (res.ok) {
        this.renderControlsTab();
        this.opts.deps.showToast('📥 Imported & applied SIM Controls JSON!');
      } else {
        this.opts.deps.showToast(`❌ Invalid JSON: ${res.error}`);
      }
    });
  }

  private syncControlsValuesOnly(): void {
    if (!this.bodyEl) return;
    const cfg = getSimConfig();
    const tsInput = this.bodyEl.querySelector<HTMLInputElement>('[data-global-num="timeScale"]');
    if (tsInput) tsInput.value = String(cfg.global.timeScale);
    const tsBadge = this.bodyEl.querySelector('[data-val-badge="global:timeScale"]');
    if (tsBadge) tsBadge.textContent = `${cfg.global.timeScale.toFixed(2)}×`;
  }

  private applyControlsSearchFilter(): void {
    if (!this.bodyEl) return;
    const q = this.controlsSearchQuery.trim().toLowerCase();
    const items = this.bodyEl.querySelectorAll<HTMLElement>('[data-search]');
    items.forEach((el) => {
      const text = el.dataset.search ?? '';
      el.classList.toggle('hidden', q.length > 0 && !text.includes(q));
    });
    if (q.length > 0) {
      this.bodyEl.querySelectorAll<HTMLDetailsElement>('.studio-accordion').forEach((det) => {
        det.open = true;
      });
    }
  }

  // ==================== TAB 2: TEST HARNESS ====================

  private renderHarnessTab(): void {
    if (!this.bodyEl) return;
    const d = this.opts.deps;
    const curWeather = d.getWeather();
    const curTime = d.getTimeMode();
    const curSeason: SeasonMode = d.getSeasonMode?.() ?? 'auto';
    const curFloor = d.getFloorMode();
    const curAuto = d.getAutonomy();

    const tags = ['All', ...Array.from(new Set(HARNESS_SCENARIOS.map((s) => s.tag)))];
    const tagChips = tags
      .map(
        (tag) => `
      <button type="button" class="studio-micro-chip ${this.selectedScenarioTag === tag ? 'active' : ''}" data-scen-tag="${escHtml(tag)}">${escHtml(tag)}</button>`
      )
      .join('');

    const visibleScenarios =
      this.selectedScenarioTag === 'All'
        ? HARNESS_SCENARIOS
        : HARNESS_SCENARIOS.filter((s) => s.tag === this.selectedScenarioTag);

    const scenarioCards = visibleScenarios
      .map(
        (s) => `
      <button type="button" class="studio-scenario-card" data-run-scenario="${s.id}">
        <div class="studio-scenario-top">
          <span class="studio-scenario-title">${s.emoji} ${escHtml(s.title)}</span>
          <span class="studio-scenario-tag">${escHtml(s.tag)}</span>
        </div>
        <div class="studio-scenario-desc">${escHtml(s.description)}</div>
      </button>`
      )
      .join('');

    const setSceneBtns = HAMMER_SCENES.map(
      (sc) => `
      <button type="button" class="studio-scene-chip" data-run-scene="${sc.id}">
        ${sc.icon} ${escHtml(sc.title)}
      </button>`
    ).join('');

    const teleportChars: ReadonlyArray<{ id: HouseholdCharacterId; label: string }> = [
      { id: 'kandy', label: '👓 Kandy' },
      { id: 'rani', label: '👑 Rani' },
      { id: 'raja', label: '👼 Raja' },
      { id: 'billie', label: '👼 Billie' },
      { id: 'milo', label: '🎀 Milo' },
    ];

    const charChips = teleportChars
      .map(
        (c) => `
      <button type="button" class="studio-micro-chip ${this.selectedTeleportChar === c.id ? 'active' : ''}" data-tp-char="${c.id}">${c.label}</button>`
      )
      .join('');

    const roomChips = TELEPORT_ROOMS.map(
      (r) => `
      <button type="button" class="studio-micro-chip" data-tp-room="${r.key}">${r.label}</button>`
    ).join('');

    const bellyPetChips = (['rani', 'raja', 'billie', 'milo'] as AffectionPetId[])
      .map(
        (id) => `
      <button type="button" class="studio-micro-chip ${this.selectedBellyPet === id ? 'active' : ''}" data-belly-pet="${id}">
        ${id === 'rani' ? '👑 Rani' : id === 'raja' ? '👼 Raja' : id === 'billie' ? '👼 Billie' : '🎀 Milo'}
      </button>`
      )
      .join('');

    this.bodyEl.innerHTML = `
      <section class="studio-section">
        <div class="studio-section-title">🧰 Master QA Actions</div>
        <div class="studio-qa-actions-grid">
          <button type="button" class="studio-chip-btn danger" id="btn-h-reset">🧹 Reset All</button>
          <button type="button" class="studio-chip-btn" id="btn-h-zero-cd">⏭️ Zero Cooldowns</button>
          <button type="button" class="studio-chip-btn primary" id="btn-h-step-15">⏩ Step +15s</button>
          <button type="button" class="studio-chip-btn" id="btn-h-snapshot">📸 Copy Snapshot</button>
        </div>

        <div class="studio-env-strip">
          <div class="studio-env-group">
            <span class="studio-tiny-meta">Weather</span>
            <div class="studio-speed-chips">
              ${(['clear', 'rain', 'snow'] as WeatherKind[])
                .map(
                  (w) =>
                    `<button type="button" class="studio-micro-chip ${curWeather === w ? 'active' : ''}" data-h-weather="${w}">${w === 'clear' ? '☀️' : w === 'rain' ? '🌧️' : '❄️'}</button>`
                )
                .join('')}
            </div>
          </div>
          <div class="studio-env-group">
            <span class="studio-tiny-meta">Time</span>
            <div class="studio-speed-chips">
              ${(['morning', 'afternoon', 'evening', 'night', 'auto'] as HarnessTimeMode[])
                .map(
                  (t) =>
                    `<button type="button" class="studio-micro-chip ${curTime === t ? 'active' : ''}" data-h-time="${t}">${t === 'morning' ? '🌅' : t === 'afternoon' ? '☀️' : t === 'evening' ? '🌆' : t === 'night' ? '🌙' : '🕒'}</button>`
                )
                .join('')}
            </div>
          </div>
          <div class="studio-env-group">
            <span class="studio-tiny-meta">Season (Plum Tree &amp; Garden)</span>
            <div class="studio-speed-chips">
              ${(['spring', 'summer', 'autumn', 'winter', 'auto'] as SeasonMode[])
                .map(
                  (s) =>
                    `<button type="button" class="studio-micro-chip ${curSeason === s ? 'active' : ''}" data-h-season="${s}" title="${s}">${s === 'spring' ? '🌸 Spr' : s === 'summer' ? '☀️ Sum' : s === 'autumn' ? '🍂 Aut' : s === 'winter' ? '❄️ Win' : '🕒 Auto'}</button>`
                )
                .join('')}
            </div>
          </div>
          <div class="studio-env-group">
            <span class="studio-tiny-meta">Floor</span>
            <div class="studio-speed-chips">
              ${(['downstairs', 'upstairs', 'both'] as FloorViewMode[])
                .map(
                  (f) =>
                    `<button type="button" class="studio-micro-chip ${curFloor === f ? 'active' : ''}" data-h-floor="${f}">${f === 'downstairs' ? '1F' : f === 'upstairs' ? '2F' : 'All'}</button>`
                )
                .join('')}
            </div>
          </div>
          <div class="studio-env-group">
            <span class="studio-tiny-meta">Autonomy</span>
            <button type="button" class="studio-micro-chip ${curAuto ? 'active' : ''}" id="btn-h-autonomy">${curAuto ? '✨ ON' : '✋ OFF'}</button>
          </div>
        </div>
      </section>

      <details class="studio-accordion" open>
        <summary>🎬 1-Click Contention &amp; Edge-Case Scenarios (${HARNESS_SCENARIOS.length})</summary>
        <div class="studio-accordion-body">
          <div class="studio-belly-picker">
            <span class="studio-tiny-meta">Belly-Rub Test Pet:</span>
            <div class="studio-speed-chips">${bellyPetChips}</div>
          </div>
          <div class="studio-speed-chips studio-tag-filter">${tagChips}</div>
          <div class="studio-scenario-list">${scenarioCards}</div>
        </div>
      </details>

      <details class="studio-accordion" open>
        <summary>⚡ 5 Thor’s Hammer Set Scenes (Instant Launch)</summary>
        <div class="studio-accordion-body">
          <div class="studio-scene-grid">${setSceneBtns}</div>
        </div>
      </details>

      <details class="studio-accordion">
        <summary>📍 Quick Cast Teleporter</summary>
        <div class="studio-accordion-body">
          <div class="studio-tiny-meta">1. Pick Character</div>
          <div class="studio-speed-chips" style="margin-bottom:8px;">${charChips}</div>
          <div class="studio-tiny-meta">2. Click Destination Room</div>
          <div class="studio-speed-chips">${roomChips}</div>
        </div>
      </details>

      <details class="studio-accordion" open>
        <summary>📡 Live Cast, Cooldowns &amp; Queue Monitor</summary>
        <div class="studio-accordion-body">
          <div id="studio-diag-cast" class="studio-diag-cast"></div>
          <div class="studio-divider">Active Locks &amp; Manual Queue</div>
          <div id="studio-diag-queue" class="studio-diag-queue"></div>
          <div class="studio-divider">Ticking Cooldowns (Click ▶ to Fire)</div>
          <div id="studio-diag-cooldowns" class="studio-diag-cooldowns"></div>
        </div>
      </details>

      <details class="studio-accordion" open>
        <summary>📜 Live Event &amp; Interruption Trace</summary>
        <div class="studio-accordion-body">
          <div class="studio-bulk-row">
            <span class="studio-tiny-meta">Latest routine starts, queues &amp; rule triggers</span>
            <button type="button" class="studio-micro-chip" id="btn-h-clear-trace">🗑️ Clear</button>
          </div>
          <div id="studio-diag-trace" class="studio-diag-trace"></div>
        </div>
      </details>
    `;

    this.bindHarnessTabEvents();
    this.refreshLiveDiagnosticsDom();
  }

  private bindHarnessTabEvents(): void {
    if (!this.bodyEl) return;
    const d = this.opts.deps;

    this.bodyEl.querySelector('#btn-h-reset')?.addEventListener('click', () => {
      this.opts.harness.resetAllRoutines();
      d.showToast('🧹 Reset all routines, queues & knocked props!');
      this.refreshLiveDiagnosticsDom();
    });

    this.bodyEl.querySelector('#btn-h-zero-cd')?.addEventListener('click', () => {
      this.opts.harness.zeroAllCooldowns();
      this.refreshLiveDiagnosticsDom();
    });

    this.bodyEl.querySelector('#btn-h-step-15')?.addEventListener('click', () => {
      d.stepSimulationSeconds(15);
      d.showToast('⏩ Stepped simulation forward +15s!');
      this.refreshLiveDiagnosticsDom();
    });

    this.bodyEl.querySelector('#btn-h-snapshot')?.addEventListener('click', async () => {
      const json = this.opts.harness.exportDiagnosticsJson();
      try {
        await navigator.clipboard.writeText(json);
        d.showToast('📸 Copied full Diagnostics + Config Snapshot JSON to clipboard!');
      } catch {
        console.log('[BiddyBooSims Diagnostics Snapshot]', json);
        d.showToast('📸 Logged Diagnostics Snapshot to browser console!');
      }
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-h-weather]').forEach((btn) => {
      btn.addEventListener('click', () => {
        d.setWeather(btn.dataset.hWeather as WeatherKind);
        this.renderHarnessTab();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-h-time]').forEach((btn) => {
      btn.addEventListener('click', () => {
        d.setTimeMode(btn.dataset.hTime as HarnessTimeMode);
        this.renderHarnessTab();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-h-season]').forEach((btn) => {
      btn.addEventListener('click', () => {
        d.setSeasonMode?.(btn.dataset.hSeason as SeasonMode);
        this.renderHarnessTab();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-h-floor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        d.setFloorMode(btn.dataset.hFloor as FloorViewMode);
        this.renderHarnessTab();
      });
    });

    this.bodyEl.querySelector('#btn-h-autonomy')?.addEventListener('click', () => {
      d.setAutonomy(!d.getAutonomy());
      this.renderHarnessTab();
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-belly-pet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedBellyPet = btn.dataset.bellyPet as AffectionPetId;
        this.renderHarnessTab();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-scen-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedScenarioTag = btn.dataset.scenTag ?? 'All';
        this.renderHarnessTab();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-run-scenario]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.runScenario as HarnessScenarioId;
        this.opts.harness.runScenario(id, this.selectedBellyPet);
        this.refreshLiveDiagnosticsDom();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-run-scene]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sceneId = btn.dataset.runScene!;
        this.opts.harness.resetAllRoutines();
        d.triggerSetScene(sceneId);
        this.refreshLiveDiagnosticsDom();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-tp-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedTeleportChar = btn.dataset.tpChar as HouseholdCharacterId;
        this.bodyEl?.querySelectorAll('[data-tp-char]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-tp-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const room = btn.dataset.tpRoom as HarnessRoomKey;
        const ok = this.opts.harness.teleportToRoom(this.selectedTeleportChar, room, true);
        if (ok) {
          d.showToast(`📍 Teleported ${this.selectedTeleportChar} → ${room.replace('_', ' ')}`);
        }
        this.refreshLiveDiagnosticsDom();
      });
    });

    this.bodyEl.querySelector('#btn-h-clear-trace')?.addEventListener('click', () => {
      clearSimTraceLog();
      this.refreshLiveDiagnosticsDom();
    });

    // Event delegation for dynamically rendered live cooldown ▶ buttons
    this.bodyEl.querySelector('#studio-diag-cooldowns')?.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cd-fire]');
      if (!btn) return;
      const key = btn.dataset.cdFire as RoutineKey;
      this.opts.harness.triggerRoutineNow(key, { bellyPet: this.selectedBellyPet });
      this.refreshLiveDiagnosticsDom();
    });
  }

  private refreshLiveDiagnosticsDom(): void {
    if (!this.bodyEl || this.activeTab !== 'harness') return;
    const d = this.opts.deps;
    const snap = this.opts.harness.getDiagnosticsSnapshot();

    // Keep Environment strip active badges synced if a scenario changed Weather / Time / Floor / Autonomy!
    const curFloor = d.getFloorMode();
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-h-weather]').forEach((b) => {
      b.classList.toggle('active', b.dataset.hWeather === snap.weather);
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-h-time]').forEach((b) => {
      b.classList.toggle('active', b.dataset.hTime === snap.timeMode);
    });
    const curSeasonMode = d.getSeasonMode?.() ?? 'auto';
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-h-season]').forEach((b) => {
      b.classList.toggle('active', b.dataset.hSeason === curSeasonMode);
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-h-floor]').forEach((b) => {
      b.classList.toggle('active', b.dataset.hFloor === curFloor);
    });
    const autoBtn = this.bodyEl.querySelector<HTMLButtonElement>('#btn-h-autonomy');
    if (autoBtn) {
      autoBtn.classList.toggle('active', snap.autonomy);
      autoBtn.textContent = snap.autonomy ? '✨ ON' : '✋ OFF';
    }

    const castEl = this.bodyEl.querySelector('#studio-diag-cast');
    if (castEl) {
      castEl.innerHTML = snap.cast
        .map(
          (row) => `
        <div class="diag-cast-row">
          <div class="diag-cast-main">
            <strong>${escHtml(row.displayName)}</strong>
            <span class="diag-pill">F${row.floor + 1} · ${escHtml(row.room.replace('_', ' '))}</span>
            ${row.locked ? '<span class="diag-pill lock">🔒 Lock</span>' : ''}
            ${row.onStairs ? '<span class="diag-pill warn">🪜 Stairs</span>' : ''}
            ${row.isOutdoors ? '<span class="diag-pill sky">🌿 Out</span>' : ''}
            ${row.queuedCount > 0 ? `<span class="diag-pill sky">⏳ Q:${row.queuedCount}</span>` : ''}
          </div>
          <div class="diag-cast-sub">${escHtml(row.state)} — ${escHtml(row.statusLabel)}</div>
        </div>`
        )
        .join('');
    }

    const queueEl = this.bodyEl.querySelector('#studio-diag-queue');
    if (queueEl) {
      const activeEntries = Object.entries(snap.activePhases).filter(([, ph]) => ph !== 'idle');
      const parts: string[] = [];
      if (snap.activeSetScene) {
        parts.push(`<span class="diag-pill purple">🎬 ${escHtml(snap.activeSetScene)}</span>`);
      }
      for (const [k, ph] of activeEntries) {
        parts.push(`<span class="diag-pill active">${escHtml(k)}: ${escHtml(ph)}</span>`);
      }
      for (const q of snap.manualQueue) {
        parts.push(
          `<span class="diag-pill sky">⏳ [${escHtml(q.channel)}] ${escHtml(q.label)} (${Math.ceil(q.remainingTtl)}s)</span>`
        );
      }
      queueEl.innerHTML =
        parts.length > 0 ? parts.join('') : '<span class="studio-tiny-meta">All routines idle &amp; queue empty</span>';
    }

    const cdEl = this.bodyEl.querySelector('#studio-diag-cooldowns');
    if (cdEl) {
      const cfg = getSimConfig();
      const rows = ROUTINE_CONTROL_LIST.filter((r) => r.cooldownKey).map((r) => {
        const sec = Math.max(0, snap.cooldowns[r.cooldownKey!] ?? 0);
        const autoOn = cfg.routines[r.key].enabled;
        return `
          <div class="diag-cd-chip ${autoOn ? '' : 'off'}">
            <span class="diag-cd-name">${r.emoji} ${escHtml(r.key)}</span>
            <span class="diag-cd-time">${autoOn ? `${sec.toFixed(0)}s` : 'OFF'}</span>
            <button type="button" class="studio-run-mini" data-cd-fire="${r.key}" title="Fire ${escHtml(r.label)} now">▶</button>
          </div>`;
      });
      cdEl.innerHTML = rows.join('');
    }

    const traceEl = this.bodyEl.querySelector('#studio-diag-trace');
    if (traceEl) {
      const entries = getSimTraceLog().slice(0, 28);
      traceEl.innerHTML =
        entries.length > 0
          ? entries
              .map(
                (t) => `
            <div class="diag-trace-row cat-${t.category}">
              <span class="diag-trace-time">${t.timeStr}</span>
              <span class="diag-trace-cat">${t.category}</span>
              <span class="diag-trace-msg">${escHtml(t.message)}</span>
            </div>`
              )
              .join('')
          : '<div class="studio-tiny-meta">No trace events yet — trigger a scenario or routine above!</div>';
    }
  }
}
