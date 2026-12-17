import type {
  AffectionHelperId,
  AffectionPetId,
  TugCatId,
} from '../dialogue/petAffectionAndTug';
import {
  INTRUDER_WITNESS_META,
  pickBilliePraiseLine,
  type IntruderWitnessId,
  type MirrorGiggleWitnessId,
} from '../dialogue/routineComments';
import type { TimeOfDay, WeatherKind } from '../dialogue/types';
import { AgentLeaseManager } from './AgentLeaseManager';
import { ArcadeAndReadingModule } from './activities/ArcadeAndReadingModule';
import { BathroomHygieneModule } from './activities/BathroomHygieneModule';
import { BellyAndTugModule } from './activities/BellyAndTugModule';
import { BillieSecurityWalkModule } from './activities/BillieSecurityWalkModule';
import { DoorAndIntruderModule } from './activities/DoorAndIntruderModule';
import { FeatherWandModule } from './activities/FeatherWandModule';
import { GardenLivingModule } from './activities/GardenLivingModule';
import { GymRoutineModule } from './activities/GymRoutineModule';
import { LacyParcelModule } from './activities/LacyParcelModule';
import { KandyRoutinesModule } from './activities/KandyRoutinesModule';
import { MealAndKitchenModule } from './activities/MealAndKitchenModule';
import { MiloAndTidyModule } from './activities/MiloAndTidyModule';
import { OutdoorActivityHelper } from './activities/OutdoorNavigationHelper';
import { PetPranksAndMirrorModule } from './activities/PetPranksAndMirrorModule';
import { PhoneAndVrModule } from './activities/PhoneAndVrModule';
import { RaniSwatMiloModule } from './activities/RaniSwatMiloModule';
import { TvGamingAndQuirksModule } from './activities/TvGamingAndQuirksModule';
import { WardrobeAndLaundryModule } from './activities/WardrobeAndLaundryModule';
import type { HumanOutfitId } from '../config/outfits';
import type { BedSheetPaletteId } from '../render/models/bedroomSuite';
import type { WasherVisualState } from '../render/models/fittedKitchen';
import type {
  ArcadeScreenMode,
  SofaGameKind,
  TvChannelKind,
  TvScreenMode,
} from '../render/screens/AnimatedScreenController';
import type { OutdoorSeatId } from './activities/OutdoorWorldGraph';
import {
  ActivityState,
  MILO_PROTECTED_DEFS,
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityHost,
  type ArcadeGameOptions,
  type ArcadeGamePhase,
  type BedSheetChangePhase,
  type BellyRubPhase,
  type BillieSecurityWalkPhase,
  type BookGenre,
  type CatFlapPetId,
  type CatWasherCameoPhase,
  type DirtyLaundryItem,
  type DirtySinkItem,
  type DirtySinkVfxState,
  type DoorServicePhase,
  type ExteriorDoorKind,
  type FeatherWandCatId,
  type FeatherWandHolderId,
  type FeatherWandOptions,
  type FeatherWandPhase,
  type GardenFlowerKind,
  type GingerIntruderPhase,
  type HumanQuirkKind,
  type HumanQuirkPhase,
  type KandyCoffeeLocation,
  type KandyCoffeePhase,
  type KandyGardenSmokePhase,
  type KandyToiletMode,
  type KandyToiletPhase,
  type KitchenMealVfxState,
  type KitchenPropItem,
  type KitchenRefugeeState,
  type LaundryRunPhase,
  type MealKind,
  type MealPhase,
  type MiloGuardPhase,
  type MiloTeddyPhase,
  type MiloTugOptions,
  type MiloTugPhase,
  type OutdoorCatActivity,
  type OutdoorGardenChasePhase,
  type PhoneScrollMode,
  type PhoneScrollPhase,
  type PhoneScrollTopic,
  type RajaLaserPhase,
  type RajaTPPhase,
  type RaniMirrorPhase,
  type RaniSheetCameoPhase,
  type RaniSwatMiloOptions,
  type RaniSwatMiloPhase,
  type WasherCyclePhase,
  type ReadingBookPhase,
  type SinkWashPhase,
  type SmokeBreakPhase,
  type SofaGamingPhase,
  type StoredItemHome,
  type TvWatchPhase,
  type VrGameplayPhase,
  type WardrobeChangePhase,
  type BathroomSinkHygieneMode,
  type BathroomSinkHygienePhase,
  type ShowerRoutinePhase,
  type GymRoutinePhase,
  type GymPetCameoPhase,
  type LacyParcelPhase,
  type LacyBillieCameoPhase,
} from './activities/types';
import type { CharacterAgent } from './CharacterAgent';
import type { NavGrid } from './NavGrid';
import type { SceneParticipantId } from './SetSceneDirector';
import { THOR_INSCRIPTION_QUOTE } from './scenes/hammerScenes';
import type { TabletopPropManager } from './TabletopPropManager';
import type { WorldRegistry } from './WorldRegistry';

export { THOR_INSCRIPTION_QUOTE };
export type {
  ActivityAgents,
  ActivityCallbacks,
  ArcadeGameOptions,
  ArcadeGamePhase,
  BellyRubPhase,
  BillieSecurityWalkPhase,
  BookGenre,
  DirtySinkItem,
  DirtySinkVfxState,
  ExteriorDoorKind,
  FeatherWandCatId,
  FeatherWandHolderId,
  FeatherWandOptions,
  FeatherWandPhase,
  GardenFlowerKind,
  GingerIntruderPhase,
  HumanQuirkKind,
  HumanQuirkPhase,
  KandyCoffeeLocation,
  KandyCoffeePhase,
  KandyGardenSmokePhase,
  KandyToiletMode,
  KandyToiletPhase,
  KitchenMealVfxState,
  KitchenPropItem,
  KitchenRefugeeState,
  MealKind,
  MealPhase,
  MiloTeddyPhase,
  MiloTugOptions,
  MiloTugPhase,
  OutdoorCatActivity,
  OutdoorGardenChasePhase,
  OutdoorSeatId,
  PhoneScrollMode,
  PhoneScrollPhase,
  PhoneScrollTopic,
  RajaLaserPhase,
  RajaTPPhase,
  RaniMirrorPhase,
  RaniSwatMiloOptions,
  RaniSwatMiloPhase,
  ReadingBookPhase,
  SinkWashPhase,
  SofaGamingPhase,
  TvWatchPhase,
  VrGameplayPhase,
  WardrobeChangePhase,
  DirtyLaundryItem,
  BathroomSinkHygieneMode,
  BathroomSinkHygienePhase,
  ShowerRoutinePhase,
  GymRoutinePhase,
  GymPetCameoPhase,
  LacyParcelPhase,
  LacyBillieCameoPhase,
};

/**
 * Facade coordinating all household routines & object-linked actions via modular domain controllers:
 * - `DoorAndIntruderModule`: Rani Royal Door Service, Back Door Cat Flap trips, Ginger Intruder & Billie Police Halo
 * - `KandyRoutinesModule`: Smoke Break, 50/50 Toilet Routine, Full Coffee Routine & Brew
 * - `MiloAndTidyModule`: Milo Night/Morning Blanket, Milo Toy/Blanket Guard, Cat Surface Knock-Offs & Tidy-Up
 * - `PetPranksAndMirrorModule`: Milo Cheeky Teddy, Raja TP Unravel, Red Laser Frenzy & Rani Magic Mirror
 */
export class HouseholdActivityDirector {
  private readonly state: ActivityState;
  private readonly outdoor: OutdoorActivityHelper;
  private readonly doors: DoorAndIntruderModule;
  private readonly kandy: KandyRoutinesModule;
  private readonly miloAndTidy: MiloAndTidyModule;
  private readonly pranks: PetPranksAndMirrorModule;
  private readonly bellyAndTug: BellyAndTugModule;
  private readonly billieSecurity: BillieSecurityWalkModule;
  private readonly arcadeAndReading: ArcadeAndReadingModule;
  private readonly mealAndKitchen: MealAndKitchenModule;
  private readonly gardenLiving: GardenLivingModule;
  private readonly phoneAndVr: PhoneAndVrModule;
  private readonly raniSwatMilo: RaniSwatMiloModule;
  private readonly featherWand: FeatherWandModule;
  private readonly tvGamingAndQuirks: TvGamingAndQuirksModule;
  private readonly wardrobeAndLaundry: WardrobeAndLaundryModule;
  private readonly bathroomHygiene: BathroomHygieneModule;
  private readonly gymRoutine: GymRoutineModule;
  private readonly lacyParcel: LacyParcelModule;
  private lastRegistry: WorldRegistry | null = null;

  constructor(leases: AgentLeaseManager = new AgentLeaseManager()) {
    this.state = new ActivityState(leases);
    this.outdoor = new OutdoorActivityHelper(this.state);
    const host: ActivityHost = {
      isKandyOwnedByDoorService: () => this.doors.isKandyOwnedByDoorService(),
      isKandyBusyWithDoor: () => this.doors.isKandyBusyWithDoor(),
      triggerRaniDoorService: (grid, agents, allAgents, callbacks, door, act, seatId) =>
        this.doors.triggerRaniDoorService(grid, agents, allAgents, callbacks, door, act, seatId),
      summonKandyToLetRaniIn: (grid, agents, allAgents, callbacks) =>
        this.doors.summonKandyToLetRaniIn(grid, agents, allAgents, callbacks),
      finishCatFlapTrip: (cat, callbacks) => this.doors.finishCatFlapTrip(cat, callbacks),
      teardownBlanketRoutine: (agents, registry, callbacks, grid) =>
        this.miloAndTidy.teardownBlanketRoutine(agents, registry, callbacks, grid),
      teardownMiloGuard: (agents, registry, callbacks, grid) =>
        this.miloAndTidy.teardownMiloGuard(agents, registry, callbacks, grid),
      teardownMiloTeddyRoutine: (agents, registry, callbacks, grid) =>
        this.pranks.teardownMiloTeddyRoutine(agents, registry, callbacks, grid),
      teardownSmokeBreak: (agents) => this.kandy.teardownSmokeBreak(agents),
      teardownKandyCoffee: (agents, callbacks) => this.kandy.teardownKandyCoffee(agents, callbacks),
      teardownRajaLaserFrenzy: (agents, callbacks) =>
        this.pranks.teardownRajaLaserFrenzy(agents, callbacks),
      pauseTpCleanupKeepMess: (agents, callbacks) =>
        this.pranks.pauseTpCleanupKeepMess(agents, callbacks),
      teardownBellyRoll: (agents) => this.bellyAndTug.teardownBellyRoll(agents),
      teardownMiloTugRope: (agents, registry, callbacks, grid) =>
        this.bellyAndTug.teardownMiloTugRope(agents, registry, callbacks, grid),
      teardownBillieSecurityWalk: (agents, callbacks, grid) =>
        this.billieSecurity.teardownSecurityWalk(agents, callbacks, grid),
      teardownArcadeGame: (grid, allAgents) =>
        this.arcadeAndReading.teardownArcadeGame(grid, allAgents),
      pauseReadingForInterruption: (callbacks, grid, allAgents) =>
        this.arcadeAndReading.pauseReadingForInterruption(callbacks, grid, allAgents),
      teardownReading: (callbacks, clearPaused, grid, allAgents) =>
        this.arcadeAndReading.teardownReading(callbacks, clearPaused, grid, allAgents),
      pauseMealForInterruption: (preferSurface, callbacks, grid, allAgents) =>
        this.mealAndKitchen.pauseMealForInterruption(preferSurface, callbacks, grid, allAgents),
      teardownMeal: (callbacks, clearPaused, grid, allAgents) =>
        this.mealAndKitchen.teardownMeal(callbacks, clearPaused, grid, allAgents),
      teardownSinkWashUp: (callbacks, grid, allAgents) =>
        this.mealAndKitchen.teardownSinkWashUp(callbacks, grid, allAgents),
      teardownKandyGardenSmoke: (agents, callbacks, grid) =>
        this.gardenLiving.teardownKandyGardenSmoke(agents, callbacks, grid),
      teardownOutdoorRajaMiloChase: (agents, callbacks) =>
        this.gardenLiving.teardownOutdoorRajaMiloChase(agents, callbacks),
      teardownPhoneScroll: (agents) => this.phoneAndVr.teardownPhoneScroll(agents),
      teardownVrGameplay: (agents) => this.phoneAndVr.teardownVrGameplay(agents),
      teardownRaniSwatMilo: (agents, grid) => this.raniSwatMilo.teardownRaniSwatMilo(agents, grid),
      releaseRaniSwatRescuer: (rescuer, agents) =>
        this.raniSwatMilo.releaseSingleRescuer(rescuer, agents),
      teardownFeatherWand: (agents, registry, callbacks, grid) =>
        this.featherWand.teardownFeatherWand(
          agents,
          registry ?? this.lastRegistry ?? undefined,
          callbacks,
          grid
        ),
      teardownTvWatch: (grid, allAgents, vacateSeat) =>
        this.tvGamingAndQuirks.teardownTvWatch(grid, allAgents, vacateSeat),
      teardownSofaGaming: (grid, allAgents, vacateSeat) =>
        this.tvGamingAndQuirks.teardownSofaGaming(grid, allAgents, vacateSeat),
      teardownHumanQuirk: () => this.tvGamingAndQuirks.teardownHumanQuirk(),
      teardownClothesChange: (grid, allAgents) =>
        this.wardrobeAndLaundry.teardownClothesChange(grid, allAgents),
      teardownBedSheetChange: (callbacks, grid, allAgents) =>
        this.wardrobeAndLaundry.teardownBedSheetChange(callbacks, grid, allAgents),
      teardownLaundryRun: (callbacks, grid, allAgents) =>
        this.wardrobeAndLaundry.teardownLaundryRun(callbacks, grid, allAgents),
      teardownLaundryCameos: (agents, grid, allAgents) =>
        this.wardrobeAndLaundry.teardownLaundryCameos(agents, grid, allAgents),
      teardownSinkHygiene: (callbacks, grid, allAgents) =>
        this.bathroomHygiene.teardownSinkHygiene(callbacks, grid, allAgents),
      teardownShowerRoutine: (callbacks, grid, allAgents) =>
        this.bathroomHygiene.teardownShowerRoutine(callbacks, grid, allAgents),
      teardownGymRoutine: (agents, callbacks, grid, allAgents) =>
        this.gymRoutine.teardownGymRoutine(agents, callbacks, grid, allAgents, true),
      teardownLacyParcel: (agents, callbacks, grid, allAgents) =>
        this.lacyParcel.teardownLacyParcel(agents, callbacks, grid, allAgents),
      triggerShowerRoutine: (grid, registry, agents, allAgents, callbacks, opts) =>
        this.bathroomHygiene.triggerShowerRoutine(grid, registry, agents, allAgents, callbacks, opts),
      triggerClothesChange: (grid, registry, agents, allAgents, callbacks, targetOutfit, actor, timeOfDay) =>
        this.wardrobeAndLaundry.triggerClothesChange(
          grid,
          registry,
          agents,
          allAgents,
          callbacks,
          targetOutfit,
          actor,
          timeOfDay
        ),
      addDirtyLaundryItem: (item, callbacks) =>
        this.wardrobeAndLaundry.addDirtyLaundryItem(item, callbacks),
    };

    this.doors = new DoorAndIntruderModule(this.state, this.outdoor, host);
    this.kandy = new KandyRoutinesModule(this.state, host);
    this.miloAndTidy = new MiloAndTidyModule(this.state);
    this.pranks = new PetPranksAndMirrorModule(this.state, this.outdoor, host);
    this.bellyAndTug = new BellyAndTugModule(this.state);
    this.billieSecurity = new BillieSecurityWalkModule(this.state);
    this.arcadeAndReading = new ArcadeAndReadingModule(this.state);
    this.mealAndKitchen = new MealAndKitchenModule(this.state);
    this.gardenLiving = new GardenLivingModule(this.state, this.outdoor, host);
    this.phoneAndVr = new PhoneAndVrModule(this.state);
    this.raniSwatMilo = new RaniSwatMiloModule(this.state);
    this.featherWand = new FeatherWandModule(this.state);
    this.tvGamingAndQuirks = new TvGamingAndQuirksModule(this.state);
    this.wardrobeAndLaundry = new WardrobeAndLaundryModule(this.state);
    this.bathroomHygiene = new BathroomHygieneModule(this.state, host);
    this.gymRoutine = new GymRoutineModule(this.state, host);
    this.lacyParcel = new LacyParcelModule(this.state);
  }

  get leases(): AgentLeaseManager {
    return this.state.leases;
  }

  // ==================== STATUS & DIAGNOSTIC GETTERS ====================
  get isDoorServiceActive(): boolean {
    return this.state.doorPhase !== 'idle';
  }

  get occupiedOutdoorSeatCount(): number {
    return this.state.outdoorSeatOccupancy.size;
  }

  get isKandyGardenSmoking(): boolean {
    return this.state.gardenSmokePhase !== 'idle';
  }

  get kandyGardenSmokePhase(): KandyGardenSmokePhase {
    return this.state.gardenSmokePhase;
  }

  get isOutdoorGardenChaseActive(): boolean {
    return this.state.gardenChasePhase !== 'idle';
  }

  get outdoorGardenChasePhase(): OutdoorGardenChasePhase {
    return this.state.gardenChasePhase;
  }

  get isKandyPhoneScrolling(): boolean {
    return this.state.phoneScrollPhase !== 'idle';
  }

  get phoneScrollPhase(): PhoneScrollPhase {
    return this.state.phoneScrollPhase;
  }

  get isKandyPlayingVr(): boolean {
    return this.state.vrPhase !== 'idle';
  }

  get vrGameplayPhase(): VrGameplayPhase {
    return this.state.vrPhase;
  }

  get isFeatherWandActive(): boolean {
    return this.state.featherWandPhase !== 'idle';
  }

  get tvPowerMode(): TvScreenMode {
    return this.state.tvPowerMode;
  }

  get isTvTwoPlayerActive(): boolean {
    return this.state.sofaGamingPhase === 'playing' && this.state.sofaGamingPlayer2 !== null;
  }

  get tvWatchPhase(): TvWatchPhase {
    return this.state.tvWatchPhase;
  }

  get sofaGamingPhase(): SofaGamingPhase {
    return this.state.sofaGamingPhase;
  }

  get humanQuirkPhase(): HumanQuirkPhase {
    return this.state.humanQuirkPhase;
  }

  get activeHumanQuirkKind(): HumanQuirkKind | null {
    return this.state.humanQuirkKind;
  }

  get wardrobeChangePhase(): WardrobeChangePhase {
    return this.state.wardrobeChangePhase;
  }

  get dirtyHamperItems(): readonly DirtyLaundryItem[] {
    return this.state.dirtyHamperItems;
  }

  isAgentInWardrobeOrLaundry(agentId: string): boolean {
    return (
      (this.state.wardrobeChangePhase !== 'idle' &&
        this.state.wardrobeChangeAgent?.id === agentId) ||
      (this.state.bedSheetPhase !== 'idle' && this.state.bedSheetAgent?.id === agentId) ||
      (this.state.laundryRunPhase !== 'idle' && this.state.laundryRunAgent?.id === agentId) ||
      (this.state.bedSheetRaniCameoPhase !== 'idle' && agentId === 'rani') ||
      (this.state.washerCatCameoPhase !== 'idle' && this.state.washerCatCameoId === agentId)
    );
  }

  get bedSheetPhase(): BedSheetChangePhase {
    return this.state.bedSheetPhase;
  }

  get bedSheetCurrentPalette(): BedSheetPaletteId {
    return this.state.bedSheetCurrentPalette;
  }

  get bedSheetsStripped(): boolean {
    return this.state.bedSheetsStripped;
  }

  get bedSheetRaniCameoPhase(): RaniSheetCameoPhase {
    return this.state.bedSheetRaniCameoPhase;
  }

  get laundryRunPhase(): LaundryRunPhase {
    return this.state.laundryRunPhase;
  }

  get washerCyclePhase(): WasherCyclePhase {
    return this.state.washerCyclePhase;
  }

  get washerDoorOpen(): boolean {
    return this.state.washerDoorOpen;
  }

  get washerHasClothes(): boolean {
    return this.state.washerHasClothes;
  }

  get washerDrumAngle(): number {
    return this.state.washerDrumAngle;
  }

  get washerCatCameoPhase(): CatWasherCameoPhase {
    return this.state.washerCatCameoPhase;
  }

  get washerVisualState(): WasherVisualState {
    return this.wardrobeAndLaundry.getWasherVisualState();
  }

  // ==================== V2.63 UPSTAIRS BATHROOM HYGIENE & OVER-BATH SHOWER ====================

  get sinkHygienePhase(): BathroomSinkHygienePhase {
    return this.state.sinkHygienePhase;
  }

  get showerPhase(): ShowerRoutinePhase {
    return this.state.showerPhase;
  }

  isAgentInBathroomHygiene(agentId: string): boolean {
    return this.bathroomHygiene.isAgentInBathroomHygiene(agentId);
  }

  isAgentInShowerPrivacy(agentId: string): boolean {
    return this.bathroomHygiene.isAgentInShowerPrivacy(agentId);
  }

  triggerBathroomSinkHygiene(
    mode: BathroomSinkHygieneMode,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    actor?: CharacterAgent
  ): boolean {
    return this.bathroomHygiene.triggerBathroomSinkHygiene(
      mode,
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      actor
    );
  }

  triggerShowerRoutine(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    opts?: { actor?: CharacterAgent; postGym?: boolean }
  ): boolean {
    return this.bathroomHygiene.triggerShowerRoutine(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      opts
    );
  }

  // ==================== V2.64 BEDROOM 2 SPARE ROOM HOME GYM ROUTINE ====================

  get gymPhase(): GymRoutinePhase {
    return this.state.gymPhase;
  }

  get gymRackDumbbellsOn(): boolean {
    return this.state.gymRackDumbbellsOn;
  }

  get gymRackKettlebellOn(): boolean {
    return this.state.gymRackKettlebellOn;
  }

  isAgentInGymRoutine(agentId: string): boolean {
    return this.gymRoutine.isAgentInGymRoutine(agentId);
  }

  triggerGymRoutine(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    opts?: { actor?: CharacterAgent; force?: boolean }
  ): boolean {
    return this.gymRoutine.triggerGymRoutine(grid, registry, agents, allAgents, callbacks, opts);
  }

  get lacyParcelPhase(): LacyParcelPhase {
    return this.state.lacyParcelPhase;
  }

  get lacyParcelCount(): number {
    return this.state.lacyParcelCount;
  }

  get lacyBillieCameoPhase(): LacyBillieCameoPhase {
    return this.state.lacyBillieCameoPhase;
  }

  isAgentInLacyParcel(agentId: string): boolean {
    return this.lacyParcel.isAgentInLacyParcel(agentId);
  }

  triggerLacyParcelCollection(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    opts?: { actor?: CharacterAgent; force?: boolean }
  ): boolean {
    return this.lacyParcel.triggerLacyParcelCollection(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      opts
    );
  }

  clearLacyParcelStack(callbacks?: ActivityCallbacks, silent = false): number {
    return this.lacyParcel.clearLacyParcelStack(callbacks, silent);
  }

  triggerChangeBedSheets(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    targetPalette?: BedSheetPaletteId,
    actor?: CharacterAgent
  ): boolean {
    return this.wardrobeAndLaundry.triggerChangeBedSheets(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      targetPalette,
      actor
    );
  }

  triggerWashingMachineRun(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    actor?: CharacterAgent,
    allowEmptyManual = true
  ): boolean {
    return this.wardrobeAndLaundry.triggerWashingMachineRun(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      actor,
      allowEmptyManual
    );
  }

  resetWasherAndBedVisuals(callbacks?: ActivityCallbacks): void {
    this.wardrobeAndLaundry.resetWasherAndBedVisuals(callbacks);
  }

  triggerClothesChange(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    targetOutfit?: HumanOutfitId,
    actor?: CharacterAgent,
    timeOfDay: TimeOfDay = 'afternoon'
  ): boolean {
    return this.wardrobeAndLaundry.triggerClothesChange(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      targetOutfit,
      actor,
      timeOfDay
    );
  }

  clearDirtyHamper(callbacks?: ActivityCallbacks): void {
    this.wardrobeAndLaundry.clearDirtyHamper(callbacks);
  }

  get liveArcadeScreenMode(): ArcadeScreenMode {
    const s = this.state;
    if (s.arcadePhase === 'playing') return 'playing';
    if (s.arcadePhase === 'reacting') {
      return s.arcadePlayer1?.kandyAction === 'arcade_cheer' ? 'highscore' : 'gameover';
    }
    return 'attract';
  }

  setWallTvMode(mode: TvScreenMode, callbacks?: ActivityCallbacks): void {
    this.tvGamingAndQuirks.setWallTvMode(mode, callbacks);
  }

  triggerWatchTv(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    channel?: TvChannelKind,
    watcher?: CharacterAgent
  ): boolean {
    return this.tvGamingAndQuirks.triggerWatchTv(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      channel,
      watcher
    );
  }

  triggerSofaGaming(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    gameKind?: SofaGameKind,
    player1?: CharacterAgent,
    secondPlayer?: CharacterAgent
  ): boolean {
    return this.tvGamingAndQuirks.triggerSofaGaming(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      gameKind,
      player1,
      secondPlayer
    );
  }

  triggerHumanQuirk(
    registry: WorldRegistry,
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    preferredKind?: HumanQuirkKind,
    actor?: CharacterAgent
  ): boolean {
    return this.tvGamingAndQuirks.triggerHumanQuirk(
      registry,
      agents,
      callbacks,
      preferredKind,
      actor
    );
  }

  get featherWandPhase(): FeatherWandPhase {
    return this.state.featherWandPhase;
  }

  get featherWandHolderId(): FeatherWandHolderId | null {
    return this.state.featherWandHolderId;
  }

  get featherWandCatId(): FeatherWandCatId | null {
    return this.state.featherWandCatId;
  }

  isAgentInPhoneOrVr(agentId: string): boolean {
    if (agentId !== 'kandy') return false;
    return this.state.phoneScrollPhase !== 'idle' || this.state.vrPhase !== 'idle';
  }

  get isRaniSwatMiloActive(): boolean {
    return this.state.raniSwatPhase !== 'idle';
  }

  get raniSwatMiloPhase(): RaniSwatMiloPhase {
    return this.state.raniSwatPhase;
  }

  get isMiloCoweringUnderBlanket(): boolean {
    return this.state.raniSwatMiloUnderBlanket;
  }

  get isMiloCowerComforted(): boolean {
    return this.state.raniSwatRajaArrived || this.state.raniSwatKandyArrived;
  }

  get miloCowerElapsedSec(): number {
    return this.state.raniSwatCowerElapsed;
  }

  applyPostSceneGrace(baseSec = 3.5): void {
    this.state.applyPostSceneGrace(baseSec);
  }

  getAutoCooldownSnapshot(): Record<string, number> {
    return this.state.getAutoCooldownSnapshot();
  }

  zeroAllAutoCooldowns(): void {
    this.state.zeroAllAutoCooldowns();
  }

  getActivePhasesSnapshot(): Record<string, string> {
    return this.state.getActivePhasesSnapshot();
  }

  spawnBathroomTpMessNow(callbacks: ActivityCallbacks): void {
    this.pranks.spawnBathroomTpMessNow(callbacks);
  }

  get isRajaTpPrankActive(): boolean {
    return this.state.rajaTpPhase !== 'idle';
  }

  get rajaToiletPaperPhase(): RajaTPPhase {
    return this.state.rajaTpPhase;
  }

  get bathroomTpMessAmount(): number {
    return this.state.rajaTpMessAmount;
  }

  get isRajaLaserFrenzyActive(): boolean {
    return this.state.laserPhase !== 'idle';
  }

  get rajaLaserPhase(): RajaLaserPhase {
    return this.state.laserPhase;
  }

  get didRaniSecretlySwipeLaser(): boolean {
    return this.state.laserRaniSwiped;
  }

  get isRaniMagicMirrorActive(): boolean {
    return this.state.raniMirrorPhase !== 'idle';
  }

  get raniMagicMirrorPhase(): RaniMirrorPhase {
    return this.state.raniMirrorPhase;
  }

  get raniMirrorWitnessGiggleIds(): MirrorGiggleWitnessId[] {
    return [...this.state.raniMirrorGiggledIds];
  }

  get isMiloTeddyRoutineActive(): boolean {
    return this.state.teddyPhase !== 'idle';
  }

  get miloTeddyPhase(): MiloTeddyPhase {
    return this.state.teddyPhase;
  }

  get wasMiloTeddyCaughtByKandy(): boolean {
    return this.state.teddyCaughtByKandy;
  }

  get isKandyOnToilet(): boolean {
    return this.state.toiletPhase !== 'idle';
  }

  get kandyToiletPhase(): KandyToiletPhase {
    return this.state.toiletPhase;
  }

  get kandyToiletMode(): KandyToiletMode {
    return this.state.toiletMode;
  }

  get isKandyMakingCoffee(): boolean {
    return this.state.coffeePhase !== 'idle';
  }

  get kandyCoffeePhase(): KandyCoffeePhase {
    return this.state.coffeePhase;
  }

  get kandyCoffeeLocation(): KandyCoffeeLocation {
    return this.state.coffeeLocation;
  }

  get activeRaniDoor(): ExteriorDoorKind {
    return this.state.activeDoor;
  }

  get isRaniWaitingOutside(): boolean {
    return this.state.doorPhase === 'rani_outside' || this.state.doorPhase === 'rani_waiting_return';
  }

  isCatUsingCatFlap(petId: string): boolean {
    return this.state.catFlapTrips.has(petId as CatFlapPetId);
  }

  get isGingerIntruderActive(): boolean {
    return this.state.gingerIntruderPhase !== 'idle';
  }

  get isGingerVisible(): boolean {
    return this.state.gingerVisible;
  }

  get gingerPhase(): GingerIntruderPhase {
    return this.state.gingerIntruderPhase;
  }

  get didBillieSmellIntruderFromOtherRoom(): boolean {
    return this.state.billieDetectedFromOutsideKitchen;
  }

  get fleeingKitchenResidentIds(): IntruderWitnessId[] {
    return [...this.state.kitchenRefugees.keys()];
  }

  getKitchenRefugeeState(id: IntruderWitnessId): KitchenRefugeeState | undefined {
    return this.state.kitchenRefugees.get(id);
  }

  get isMiloBlanketRoutineActive(): boolean {
    return this.state.blanketPhase !== 'idle';
  }

  get isMiloGuardActive(): boolean {
    return this.state.guardPhase !== 'idle';
  }

  get isKandySmoking(): boolean {
    return this.state.smokePhase !== 'idle';
  }

  get smokeBreakPhase(): SmokeBreakPhase {
    return this.state.smokePhase;
  }

  get doorServicePhase(): DoorServicePhase {
    return this.state.doorPhase;
  }

  get miloGuardPhase(): MiloGuardPhase {
    return this.state.guardPhase;
  }

  get isBellyRollActive(): boolean {
    return this.state.bellyPhase !== 'idle';
  }

  get bellyRollPhase(): BellyRubPhase {
    return this.state.bellyPhase;
  }

  get bellyRollPetId(): AffectionPetId | null {
    return this.state.bellyPetId;
  }

  get bellyRollHelperId(): AffectionHelperId | null {
    return this.state.bellyHelperId;
  }

  get didRaniMockBelly(): boolean {
    return this.state.bellyRaniMocked;
  }

  get isMiloTugActive(): boolean {
    return this.state.tugPhase !== 'idle';
  }

  get miloTugPhase(): MiloTugPhase {
    return this.state.tugPhase;
  }

  get miloTugPartnerId(): TugCatId | null {
    return this.state.tugPartnerId;
  }

  get miloTugCandidates(): readonly TugCatId[] {
    return this.state.tugCandidates;
  }

  get miloTugScore(): { milo: number; cat: number; round: number } {
    return {
      milo: this.state.tugMiloWins,
      cat: this.state.tugCatWins,
      round: this.state.tugRound,
    };
  }

  get isBillieSecurityWalkActive(): boolean {
    return this.state.billieSecurityPhase !== 'idle';
  }

  get billieSecurityWalkPhase(): BillieSecurityWalkPhase {
    return this.state.billieSecurityPhase;
  }

  get isArcadeGameActive(): boolean {
    return this.state.arcadePhase !== 'idle';
  }

  get arcadeGamePhase(): ArcadeGamePhase {
    return this.state.arcadePhase;
  }

  get isReadingBookActive(): boolean {
    return this.state.readingPhase !== 'idle';
  }

  get readingBookPhase(): ReadingBookPhase {
    return this.state.readingPhase;
  }

  get hasPausedReading(): boolean {
    return this.state.pausedReading !== null;
  }

  get readingBookGenre(): BookGenre | null {
    if (this.state.readingPhase !== 'idle') return this.state.readingGenre;
    return this.state.pausedReading?.genre ?? null;
  }

  /** True when `agentId` is currently Watching TV, playing Sofa Video Games, or performing a Human Quirk (Tier 4 interruptible). */
  isAgentInTvOrGamingOrQuirk(agentId: string): boolean {
    const s = this.state;
    if (s.tvWatchPhase !== 'idle' && s.tvWatchAgent?.id === agentId) return true;
    if (
      s.sofaGamingPhase !== 'idle' &&
      (s.sofaGamingPlayer1?.id === agentId || s.sofaGamingPlayer2?.id === agentId)
    ) {
      return true;
    }
    if (s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent?.id === agentId) return true;
    return false;
  }

  /** True when `agentId` is currently playing the Arcade Machine or actively reading a book (Tier 4 interruptible). */
  isAgentInArcadeOrReading(agentId: string): boolean {
    const s = this.state;
    if (
      s.arcadePhase !== 'idle' &&
      (s.arcadePlayer1?.id === agentId || s.arcadePlayer2?.id === agentId)
    ) {
      return true;
    }
    if (s.readingPhase !== 'idle' && s.readingAgent?.id === agentId) {
      return true;
    }
    return false;
  }

  /** Clears a parked paused-reading book or paused breakfast for `agentId` when an explicit manual command takes over. */
  clearPausedReadingForAgent(agentId: string, callbacks: ActivityCallbacks): void {
    this.arcadeAndReading.clearPausedReadingForAgent(agentId, callbacks);
    if (agentId === 'kandy') {
      this.mealAndKitchen.clearPausedMeal(callbacks);
    }
  }

  get isMealActive(): boolean {
    return this.state.mealPhase !== 'idle';
  }

  get activeMealKind(): MealKind | null {
    return this.state.mealKind ?? this.state.pausedMeal?.mealKind ?? null;
  }

  get activeMealStepId(): string | null {
    return this.state.mealStepId;
  }

  get mealPhase(): MealPhase {
    return this.state.mealPhase;
  }

  get hasPausedMeal(): boolean {
    return this.state.pausedMeal !== null;
  }

  get dirtySinkItems(): readonly DirtySinkItem[] {
    return this.state.dirtySinkItems;
  }

  get isSinkWashActive(): boolean {
    return this.state.sinkWashPhase !== 'idle';
  }

  get sinkWashPhase(): SinkWashPhase {
    return this.state.sinkWashPhase;
  }

  isAgentInMealOrWash(agentId: string): boolean {
    if (agentId !== 'kandy') return false;
    return this.state.mealPhase !== 'idle' || this.state.sinkWashPhase !== 'idle';
  }

  /** Returns true when `agentId` is participating in Kandy's Garden Smoke or Raja+Milo's Outdoor Garden Chase. */
  isAgentInGardenRoutine(agentId: string): boolean {
    if (agentId === 'kandy') return this.state.gardenSmokePhase !== 'idle';
    if (agentId === 'raja' || agentId === 'milo') return this.state.gardenChasePhase !== 'idle';
    return false;
  }

  /**
   * Returns true when `agentId` is still indoors walking toward the door/cat-flap for a garden routine
   * (Tier-4 interruptible approach before stepping outside).
   */
  isAgentInInterruptibleGardenApproach(agentId: string): boolean {
    if (agentId === 'kandy') {
      return (
        this.state.gardenSmokePhase === 'to_cigs' ||
        this.state.gardenSmokePhase === 'to_back_door_out'
      );
    }
    if (agentId === 'raja' || agentId === 'milo') {
      return (
        this.state.gardenChasePhase === 'to_flap_out' &&
        !this.state.gardenChaseRajaOut &&
        !this.state.gardenChaseMiloOut
      );
    }
    return false;
  }

  /** Clears all persistent dirty Kitchen Sink dishes & VFX (Test Harness Reset All & Reset Layout). */
  clearDirtySink(callbacks: ActivityCallbacks): void {
    this.mealAndKitchen.clearDirtySink(callbacks);
  }

  // ==================== HOME POSITIONS, TEARDOWNS & SET SCENE COORDINATION ====================
  syncHomePositions(registry: WorldRegistry): void {
    this.lastRegistry = registry;
    for (const obj of registry.getAll()) {
      if (MILO_PROTECTED_DEFS.has(obj.def.defId)) {
        const existing = this.state.miloItemHomes.get(obj.instanceId);
        if (obj.def.defId === 'milo_blanket' && obj.floor === 1 && existing) {
          continue;
        }
        this.state.miloItemHomes.set(obj.instanceId, {
          instanceId: obj.instanceId,
          defId: obj.def.defId as StoredItemHome['defId'],
          floor: obj.floor,
          x: obj.x,
          z: obj.z,
          rotation: obj.rotation,
        });
      }
    }
  }

  getHomePosition(instanceId: string): StoredItemHome | undefined {
    return this.state.miloItemHomes.get(instanceId);
  }

  /**
   * Returns true if a movable pet toy currently exists in `WorldRegistry` OR is transiently
   * being carried by an active routine (so queued commands wait instead of dropping mid-carry).
   */
  hasToyInWorldOrActiveRoutine(
    defId: 'milo_tug_rope' | 'milo_teddy' | 'milo_blanket' | 'milo_ball' | 'cat_feather_wand',
    registry: WorldRegistry
  ): boolean {
    if (registry.getAll().some((o) => o.def.defId === defId)) return true;
    const s = this.state;
    if (s.tugPhase !== 'idle' && s.tugHome?.defId === defId) return true;
    if (s.teddyPhase !== 'idle' && s.teddyHome?.defId === defId) return true;
    if (s.guardPhase !== 'idle' && s.guardItem?.defId === defId) return true;
    if (s.blanketPhase !== 'idle' && defId === 'milo_blanket') return true;
    if (s.featherWandPhase !== 'idle' && defId === 'cat_feather_wand') return true;
    return false;
  }

  cancelAll(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    this.doors.teardownDoorService(agents, callbacks, grid);
    this.doors.teardownCatFlapTrips(agents, callbacks);
    this.doors.teardownGingerIntruder(agents, callbacks, true);
    this.miloAndTidy.teardownBlanketRoutine(agents, registry, callbacks, grid);
    this.miloAndTidy.teardownMiloGuard(agents, registry, callbacks, grid);
    this.pranks.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
    this.pranks.teardownRajaToiletPaper(agents, callbacks);
    this.pranks.teardownRajaLaserFrenzy(agents, callbacks);
    this.pranks.teardownRaniMagicMirror(agents, registry, callbacks, grid);
    this.kandy.teardownSmokeBreak(agents);
    this.kandy.teardownKandyToilet(agents, callbacks, registry, grid);
    this.kandy.teardownKandyCoffee(agents, callbacks);
    this.bellyAndTug.teardownBellyRoll(agents);
    this.bellyAndTug.teardownMiloTugRope(agents, registry, callbacks, grid);
    this.billieSecurity.teardownSecurityWalk(agents, callbacks, grid);
    const allAgents = Object.values(agents).filter((a): a is CharacterAgent => Boolean(a));
    this.arcadeAndReading.teardownArcadeGame(grid, allAgents);
    this.arcadeAndReading.teardownReading(callbacks, true, grid, allAgents);
    this.mealAndKitchen.teardownMeal(callbacks, true, grid, allAgents);
    this.mealAndKitchen.teardownSinkWashUp(callbacks, grid, allAgents);
    this.gardenLiving.teardownKandyGardenSmoke(agents, callbacks, grid);
    this.gardenLiving.teardownOutdoorRajaMiloChase(agents, callbacks);
    this.phoneAndVr.teardownPhoneScroll(agents);
    this.phoneAndVr.teardownVrGameplay(agents);
    this.raniSwatMilo.teardownRaniSwatMilo(agents, grid);
    this.featherWand.teardownFeatherWand(agents, registry, callbacks, grid);
    this.tvGamingAndQuirks.teardownTvWatch(grid, allAgents, true);
    this.tvGamingAndQuirks.teardownSofaGaming(grid, allAgents, true);
    this.tvGamingAndQuirks.teardownHumanQuirk();
    this.wardrobeAndLaundry.teardownClothesChange(grid, allAgents);
    this.wardrobeAndLaundry.teardownBedSheetChange(callbacks, grid, allAgents);
    this.wardrobeAndLaundry.teardownLaundryRun(callbacks, grid, allAgents);
    this.wardrobeAndLaundry.teardownLaundryCameos(agents, grid, allAgents);
    this.bathroomHygiene.teardownSinkHygiene(callbacks, grid, allAgents);
    this.bathroomHygiene.teardownShowerRoutine(callbacks, grid, allAgents);
    this.gymRoutine.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
    this.lacyParcel.teardownLacyParcel(agents, callbacks, grid, allAgents);
    this.state.tvPowerMode = 'sports';
    this.state.pendingRaniDoorOut = null;
    this.state.pendingBilliePraises = [];
    this.state.outdoorSeatOccupancy.clear();
    this.state.kandyTidyingPropId = null;
    this.state.kandyTidyTimeout = 0;
  }

  getUninterruptibleRoutineReason(agentId: SceneParticipantId): string | null {
    if (agentId === 'kandy' && this.state.toiletPhase !== 'idle') {
      return '🚽 Kandy is in the middle of his bathroom routine!';
    }
    if (this.bathroomHygiene.isAgentInShowerPrivacy(agentId)) {
      return '🚿 In the middle of a hot shower — privacy please!';
    }
    if (this.lacyParcel.isRunnerOutdoors() && this.state.lacyParcelAgent?.id === agentId) {
      return '📦 Collecting Lacey’s parcel from down the street!';
    }
    if (agentId !== 'billie' && this.state.kitchenRefugees.has(agentId)) {
      return '🙀 Too spooked by the Ginger Intruder right now!';
    }
    if (
      agentId === 'billie' &&
      this.state.gingerIntruderPhase !== 'idle' &&
      !this.state.billiePoliceDutyFinished
    ) {
      return '🚨 Officer Billie is on active Intruder Patrol!';
    }
    if (agentId === 'rani' && this.state.doorPhase !== 'idle') {
      return '👑 Queen Rani is busy with Royal Door Service!';
    }
    if (agentId === 'kandy' && this.doors.isKandyOwnedByDoorService()) {
      return '👑 Kandy is opening the door for Queen Rani!';
    }
    if (
      (agentId === 'raja' || agentId === 'billie' || agentId === 'milo') &&
      this.state.catFlapTrips.has(agentId)
    ) {
      return '🚪 Currently outside through the Back Door cat flap!';
    }
    if (
      agentId === 'kandy' &&
      this.state.gardenSmokePhase !== 'idle' &&
      this.state.gardenSmokePhase !== 'to_cigs' &&
      this.state.gardenSmokePhase !== 'to_back_door_out'
    ) {
      return '🌿🚬 Kandy is out on the West Patio smoking!';
    }
    if (
      (agentId === 'raja' || agentId === 'milo') &&
      this.state.gardenChasePhase !== 'idle' &&
      this.state.gardenChasePhase !== 'to_flap_out'
    ) {
      return '🌿⚡ Currently playing Outdoor Garden Chase on the West Lawn!';
    }
    return null;
  }

  cancelInterruptibleRoutinesForAgent(
    agentId: string,
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const allAgents = Object.values(agents).filter((a): a is CharacterAgent => Boolean(a));
    if (
      this.state.bellyPhase !== 'idle' &&
      (this.state.bellyPetId === agentId || this.state.bellyHelperId === agentId)
    ) {
      this.bellyAndTug.teardownBellyRoll(agents);
    }
    if (
      this.state.tugPhase !== 'idle' &&
      (agentId === 'milo' || this.state.tugPartnerId === agentId)
    ) {
      this.bellyAndTug.teardownMiloTugRope(agents, registry, callbacks, grid);
    }
    if (
      this.state.featherWandPhase !== 'idle' &&
      (this.state.featherWandHolderId === agentId || this.state.featherWandCatId === agentId)
    ) {
      this.featherWand.teardownFeatherWand(agents, registry, callbacks, grid);
    }

    // Handle 1P & 2P Arcade, Resumable Reading, Watch TV, Sofa Gaming & Human Quirks for ANY human (Kandy or visitors!)
    if (
      this.state.arcadePhase !== 'idle' &&
      (this.state.arcadePlayer1?.id === agentId || this.state.arcadePlayer2?.id === agentId)
    ) {
      this.arcadeAndReading.teardownArcadeGame(grid, allAgents);
    }
    if (
      (this.state.readingPhase !== 'idle' && this.state.readingAgent?.id === agentId) ||
      this.state.pausedReading?.readerId === agentId
    ) {
      this.arcadeAndReading.teardownReading(callbacks, true, grid, allAgents);
    }
    if (this.state.tvWatchPhase !== 'idle' && this.state.tvWatchAgent?.id === agentId) {
      this.tvGamingAndQuirks.teardownTvWatch(grid, allAgents, true);
    }
    if (
      this.state.sofaGamingPhase !== 'idle' &&
      (this.state.sofaGamingPlayer1?.id === agentId || this.state.sofaGamingPlayer2?.id === agentId)
    ) {
      this.tvGamingAndQuirks.teardownSofaGaming(grid, allAgents, true);
    }
    if (this.state.humanQuirkPhase !== 'idle' && this.state.humanQuirkAgent?.id === agentId) {
      this.tvGamingAndQuirks.teardownHumanQuirk();
    }
    if (
      this.state.wardrobeChangePhase !== 'idle' &&
      this.state.wardrobeChangeAgent?.id === agentId
    ) {
      this.wardrobeAndLaundry.teardownClothesChange(grid, allAgents);
    }
    if (
      this.state.bedSheetPhase !== 'idle' &&
      this.state.bedSheetAgent?.id === agentId
    ) {
      this.wardrobeAndLaundry.teardownBedSheetChange(callbacks, grid, allAgents);
    }
    if (
      this.state.laundryRunPhase !== 'idle' &&
      this.state.laundryRunAgent?.id === agentId
    ) {
      this.wardrobeAndLaundry.teardownLaundryRun(callbacks, grid, allAgents);
    }
    if (
      (agentId === 'rani' && this.state.bedSheetRaniCameoPhase !== 'idle') ||
      (this.state.washerCatCameoPhase !== 'idle' && this.state.washerCatCameoId === agentId)
    ) {
      this.wardrobeAndLaundry.teardownLaundryCameos(agents, grid, allAgents);
    }
    if (
      this.state.sinkHygienePhase !== 'idle' &&
      this.state.sinkHygieneAgent?.id === agentId
    ) {
      this.bathroomHygiene.teardownSinkHygiene(callbacks, grid, allAgents);
    }
    if (
      this.state.showerPhase !== 'idle' &&
      this.state.showerAgent?.id === agentId &&
      !this.bathroomHygiene.isAgentInShowerPrivacy(agentId)
    ) {
      this.bathroomHygiene.teardownShowerRoutine(callbacks, grid, allAgents);
    }
    if (this.state.gymPhase !== 'idle' && this.state.gymAgent?.id === agentId) {
      this.gymRoutine.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
    }
    if (this.state.gymPetCameoPhase !== 'idle' && this.state.gymPetCameoId === agentId) {
      this.gymRoutine.releasePetCameo(agents, grid, allAgents);
    }
    if (
      this.state.lacyParcelPhase !== 'idle' &&
      this.state.lacyParcelAgent?.id === agentId &&
      !this.lacyParcel.isRunnerOutdoors()
    ) {
      this.lacyParcel.teardownLacyParcel(agents, callbacks, grid, allAgents);
    }
    if (this.state.lacyBillieCameoPhase !== 'idle' && agentId === 'billie') {
      this.lacyParcel.releaseBillieCameo(agents, grid, allAgents);
    }

    if (agentId === 'kandy') {
      if (this.state.smokePhase !== 'idle') this.kandy.teardownSmokeBreak(agents);
      if (this.state.gardenSmokePhase !== 'idle') {
        this.gardenLiving.teardownKandyGardenSmoke(agents, callbacks, grid);
      }
      if (this.state.coffeePhase !== 'idle') this.kandy.teardownKandyCoffee(agents, callbacks);
      if (this.state.mealPhase !== 'idle' || this.state.pausedMeal) {
        this.mealAndKitchen.teardownMeal(callbacks, true, grid, allAgents);
      }
      if (this.state.sinkWashPhase !== 'idle') {
        this.mealAndKitchen.teardownSinkWashUp(callbacks, grid, allAgents);
      }
      if (this.state.phoneScrollPhase !== 'idle') {
        this.phoneAndVr.teardownPhoneScroll(agents);
      }
      if (this.state.vrPhase !== 'idle') {
        this.phoneAndVr.teardownVrGameplay(agents);
      }
      if (this.state.raniSwatKandyActive) {
        this.raniSwatMilo.releaseSingleRescuer('kandy', agents);
      }
      if (this.state.kandyTidyingPropId) {
        this.state.kandyTidyingPropId = null;
        this.state.kandyTidyTimeout = 0;
      }
      if (
        this.state.rajaTpPhase === 'kandy_to_mess' ||
        this.state.rajaTpPhase === 'kandy_cleaning'
      ) {
        this.pranks.pauseTpCleanupKeepMess(agents, callbacks);
      }
      if (this.state.laserPhase !== 'idle') this.pranks.teardownRajaLaserFrenzy(agents, callbacks);
      if (this.state.teddyPhase === 'caught_spray') {
        this.pranks.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
      }
      if (this.state.guardPhase !== 'idle' && this.state.guardThief?.id === 'kandy') {
        this.miloAndTidy.teardownMiloGuard(agents, registry, callbacks, grid);
      }
    } else if (agentId === 'rani') {
      if (this.state.raniMirrorPhase !== 'idle') {
        this.pranks.teardownRaniMagicMirror(agents, registry, callbacks, grid);
      }
      if (this.state.laserPhase === 'rani_tease') {
        agents.rani.catAction = 'none';
      }
      if (this.state.guardPhase !== 'idle' && this.state.guardThief?.id === 'rani') {
        this.miloAndTidy.teardownMiloGuard(agents, registry, callbacks, grid);
      }
      if (this.state.raniSwatPhase !== 'idle') {
        this.raniSwatMilo.teardownRaniSwatMilo(agents, grid);
      }
    } else if (agentId === 'raja') {
      if (this.state.raniSwatRajaActive) {
        this.raniSwatMilo.releaseSingleRescuer('raja', agents);
      }
      if (this.state.gardenChasePhase !== 'idle') {
        this.gardenLiving.teardownOutdoorRajaMiloChase(agents, callbacks);
      }
      if (
        this.state.rajaTpPhase === 'to_roll' ||
        this.state.rajaTpPhase === 'unraveling' ||
        this.state.rajaTpPhase === 'pouncing_pile'
      ) {
        this.pranks.pauseTpCleanupKeepMess(agents, callbacks);
      }
      if (this.state.laserPhase !== 'idle') this.pranks.teardownRajaLaserFrenzy(agents, callbacks);
      if (this.state.guardPhase !== 'idle' && this.state.guardThief?.id === 'raja') {
        this.miloAndTidy.teardownMiloGuard(agents, registry, callbacks, grid);
      }
    } else if (agentId === 'billie') {
      if (this.state.raniSwatBillieActive) {
        this.raniSwatMilo.releaseSingleRescuer('billie', agents);
      }
      if (this.state.billieSecurityPhase !== 'idle') {
        this.billieSecurity.teardownSecurityWalk(agents, callbacks, grid);
      }
      if (this.state.guardPhase !== 'idle' && this.state.guardThief?.id === 'billie') {
        this.miloAndTidy.teardownMiloGuard(agents, registry, callbacks, grid);
      }
    } else if (agentId === 'milo') {
      if (this.state.gardenChasePhase !== 'idle') {
        this.gardenLiving.teardownOutdoorRajaMiloChase(agents, callbacks);
      }
      if (this.state.blanketPhase !== 'idle') {
        this.miloAndTidy.teardownBlanketRoutine(agents, registry, callbacks, grid);
      }
      if (this.state.teddyPhase !== 'idle') {
        this.pranks.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
      }
      if (this.state.guardPhase !== 'idle') {
        this.miloAndTidy.teardownMiloGuard(agents, registry, callbacks, grid);
      }
      if (this.state.raniSwatPhase !== 'idle') {
        this.raniSwatMilo.teardownRaniSwatMilo(agents, grid);
      }
    }
  }

  tidyForSetScene(
    participants: readonly SceneParticipantId[],
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    props?: TabletopPropManager
  ): void {
    const involved = new Set<SceneParticipantId>(participants);
    const allAgents = Object.values(agents).filter((a): a is CharacterAgent => Boolean(a));

    if (
      this.state.arcadePhase !== 'idle' &&
      ((this.state.arcadePlayer1 && involved.has(this.state.arcadePlayer1.id as SceneParticipantId)) ||
        (this.state.arcadePlayer2 && involved.has(this.state.arcadePlayer2.id as SceneParticipantId)))
    ) {
      this.arcadeAndReading.teardownArcadeGame(grid, allAgents);
    }
    if (
      this.state.readingPhase !== 'idle' &&
      this.state.readingAgent &&
      involved.has(this.state.readingAgent.id as SceneParticipantId)
    ) {
      this.arcadeAndReading.pauseReadingForInterruption(callbacks, grid, allAgents);
    }
    if (
      this.state.tvWatchPhase !== 'idle' &&
      this.state.tvWatchAgent &&
      involved.has(this.state.tvWatchAgent.id as SceneParticipantId)
    ) {
      this.tvGamingAndQuirks.teardownTvWatch(grid, allAgents, true);
    }
    if (
      this.state.sofaGamingPhase !== 'idle' &&
      ((this.state.sofaGamingPlayer1 &&
        involved.has(this.state.sofaGamingPlayer1.id as SceneParticipantId)) ||
        (this.state.sofaGamingPlayer2 &&
          involved.has(this.state.sofaGamingPlayer2.id as SceneParticipantId)))
    ) {
      this.tvGamingAndQuirks.teardownSofaGaming(grid, allAgents, true);
    }
    if (
      this.state.humanQuirkPhase !== 'idle' &&
      this.state.humanQuirkAgent &&
      involved.has(this.state.humanQuirkAgent.id as SceneParticipantId)
    ) {
      this.tvGamingAndQuirks.teardownHumanQuirk();
    }
    if (
      this.state.wardrobeChangePhase !== 'idle' &&
      this.state.wardrobeChangeAgent &&
      involved.has(this.state.wardrobeChangeAgent.id as SceneParticipantId)
    ) {
      this.wardrobeAndLaundry.teardownClothesChange(grid, allAgents);
    }
    if (
      this.state.bedSheetPhase !== 'idle' &&
      this.state.bedSheetAgent &&
      involved.has(this.state.bedSheetAgent.id as SceneParticipantId)
    ) {
      this.wardrobeAndLaundry.teardownBedSheetChange(callbacks, grid, allAgents);
    }
    if (
      this.state.laundryRunPhase !== 'idle' &&
      this.state.laundryRunAgent &&
      involved.has(this.state.laundryRunAgent.id as SceneParticipantId)
    ) {
      this.wardrobeAndLaundry.teardownLaundryRun(callbacks, grid, allAgents);
    }
    if (
      (this.state.bedSheetRaniCameoPhase !== 'idle' && involved.has('rani')) ||
      (this.state.washerCatCameoPhase !== 'idle' &&
        this.state.washerCatCameoId &&
        involved.has(this.state.washerCatCameoId))
    ) {
      this.wardrobeAndLaundry.teardownLaundryCameos(agents, grid, allAgents);
    }
    if (
      this.state.sinkHygienePhase !== 'idle' &&
      this.state.sinkHygieneAgent &&
      involved.has(this.state.sinkHygieneAgent.id as SceneParticipantId)
    ) {
      this.bathroomHygiene.teardownSinkHygiene(callbacks, grid, allAgents);
    }
    if (
      this.state.showerPhase !== 'idle' &&
      this.state.showerAgent &&
      involved.has(this.state.showerAgent.id as SceneParticipantId)
    ) {
      this.bathroomHygiene.teardownShowerRoutine(callbacks, grid, allAgents);
    }
    if (
      this.state.gymPhase !== 'idle' &&
      this.state.gymAgent &&
      involved.has(this.state.gymAgent.id as SceneParticipantId)
    ) {
      this.gymRoutine.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
    }
    if (
      this.state.gymPetCameoPhase !== 'idle' &&
      this.state.gymPetCameoId &&
      involved.has(this.state.gymPetCameoId)
    ) {
      this.gymRoutine.releasePetCameo(agents, grid, allAgents);
    }
    if (
      this.state.lacyParcelPhase !== 'idle' &&
      this.state.lacyParcelAgent &&
      involved.has(this.state.lacyParcelAgent.id as SceneParticipantId)
    ) {
      this.lacyParcel.teardownLacyParcel(agents, callbacks, grid, allAgents);
    }
    if (this.state.lacyBillieCameoPhase !== 'idle' && involved.has('billie')) {
      this.lacyParcel.releaseBillieCameo(agents, grid, allAgents);
    }

    if (involved.has('kandy')) {
      this.kandy.teardownSmokeBreak(agents);
      if (this.state.gardenSmokePhase !== 'idle') {
        this.gardenLiving.teardownKandyGardenSmoke(agents, callbacks, grid);
      }
      this.kandy.teardownKandyToilet(agents, callbacks, registry, grid);
      this.kandy.teardownKandyCoffee(agents, callbacks);
      if (this.state.mealPhase !== 'idle') {
        this.mealAndKitchen.pauseMealForInterruption('nearest', callbacks, grid, allAgents);
      }
      if (this.state.sinkWashPhase !== 'idle') {
        this.mealAndKitchen.teardownSinkWashUp(callbacks, grid, allAgents);
      }
      if (this.state.phoneScrollPhase !== 'idle') {
        this.phoneAndVr.teardownPhoneScroll(agents);
      }
      if (this.state.vrPhase !== 'idle') {
        this.phoneAndVr.teardownVrGameplay(agents, props);
      }
      this.state.pendingRaniDoorOut = null;
      this.state.kandyTidyingPropId = null;
      this.state.kandyTidyTimeout = 0;
      if (agents.kandy.carriedItem === 'coffee_mug' || agents.kandy.carriedItem === 'kettle') {
        agents.kandy.carriedItem = 'none';
      }
      agents.kandy.speedMultiplier = 1.0;
    }

    if (involved.has('rani') || involved.has('kandy')) {
      if (this.state.doorPhase !== 'idle') {
        this.doors.teardownDoorService(agents, callbacks, grid);
      }
    }

    if (involved.has('raja') && this.state.catFlapTrips.has('raja')) {
      this.doors.finishCatFlapTrip(agents.raja, callbacks);
    }
    if ((involved.has('raja') || involved.has('milo')) && this.state.gardenChasePhase !== 'idle') {
      this.gardenLiving.teardownOutdoorRajaMiloChase(agents, callbacks);
    }
    if ((involved.has('raja') || involved.has('kandy')) && this.state.rajaTpPhase !== 'idle') {
      this.pranks.teardownRajaToiletPaper(agents, callbacks);
    }
    if (
      (involved.has('raja') || involved.has('kandy') || involved.has('rani')) &&
      this.state.laserPhase !== 'idle'
    ) {
      this.pranks.teardownRajaLaserFrenzy(agents, callbacks);
    }
    if (involved.has('rani') && this.state.raniMirrorPhase !== 'idle') {
      this.pranks.teardownRaniMagicMirror(agents, registry, callbacks, grid);
    }
    if (this.state.raniSwatPhase !== 'idle') {
      if (involved.has('rani') || involved.has('milo')) {
        this.raniSwatMilo.teardownRaniSwatMilo(agents, grid);
      } else {
        if (involved.has('raja') && this.state.raniSwatRajaActive) {
          this.raniSwatMilo.releaseSingleRescuer('raja', agents);
        }
        if (involved.has('billie') && this.state.raniSwatBillieActive) {
          this.raniSwatMilo.releaseSingleRescuer('billie', agents);
        }
        if (involved.has('kandy') && this.state.raniSwatKandyActive) {
          this.raniSwatMilo.releaseSingleRescuer('kandy', agents);
        }
      }
    }
    if (
      this.state.featherWandPhase !== 'idle' &&
      ((this.state.featherWandHolderId && involved.has(this.state.featherWandHolderId)) ||
        (this.state.featherWandCatId && involved.has(this.state.featherWandCatId)))
    ) {
      this.featherWand.teardownFeatherWand(agents, registry, callbacks, grid);
    }
    if (involved.has('billie') && this.state.catFlapTrips.has('billie')) {
      this.doors.finishCatFlapTrip(agents.billie, callbacks);
    }
    if (involved.has('billie') && this.state.billieSecurityPhase !== 'idle') {
      this.billieSecurity.teardownSecurityWalk(agents, callbacks, grid);
    }
    if (involved.has('milo') && this.state.catFlapTrips.has('milo')) {
      this.doors.finishCatFlapTrip(agents.milo, callbacks);
    }

    const involvesRefugee = [...this.state.kitchenRefugees.keys()].some((id) => involved.has(id));
    if (involved.has('billie') || involvesRefugee || participants.length >= 4) {
      if (this.state.gingerIntruderPhase !== 'idle' || this.state.kitchenRefugees.size > 0) {
        this.doors.teardownGingerIntruder(agents, callbacks, true);
      }
      this.state.pendingBilliePraises = [];
    } else if (this.state.pendingBilliePraises.length > 0) {
      this.state.pendingBilliePraises = this.state.pendingBilliePraises.filter(
        (p) => !involved.has(p.id)
      );
    }

    if (involved.has('milo')) {
      if (this.state.blanketPhase !== 'idle') {
        this.miloAndTidy.teardownBlanketRoutine(agents, registry, callbacks, grid);
      }
      if (this.state.teddyPhase !== 'idle') {
        this.pranks.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
      }
    } else if (involved.has('kandy') && this.state.teddyPhase === 'caught_spray') {
      this.pranks.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
    }

    if (
      this.state.guardPhase !== 'idle' &&
      (involved.has('milo') ||
        (this.state.guardThief && involved.has(this.state.guardThief.id as SceneParticipantId)))
    ) {
      this.miloAndTidy.teardownMiloGuard(agents, registry, callbacks, grid);
    }

    if (
      this.state.bellyPhase !== 'idle' &&
      ((this.state.bellyPetId && involved.has(this.state.bellyPetId)) ||
        (this.state.bellyHelperId && involved.has(this.state.bellyHelperId)))
    ) {
      this.bellyAndTug.teardownBellyRoll(agents);
    }

    if (
      this.state.tugPhase !== 'idle' &&
      (involved.has('milo') ||
        (this.state.tugPartnerId && involved.has(this.state.tugPartnerId)))
    ) {
      this.bellyAndTug.teardownMiloTugRope(agents, registry, callbacks, grid);
    }
  }

  // ==================== DELEGATED PUBLIC TRIGGERS ====================
  triggerRaniDoorService(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredDoor?: ExteriorDoorKind,
    preferredActivity?: OutdoorCatActivity,
    preferredSeatId?: OutdoorSeatId
  ): boolean {
    return this.doors.triggerRaniDoorService(
      grid,
      agents,
      allAgents,
      callbacks,
      preferredDoor,
      preferredActivity,
      preferredSeatId
    );
  }

  summonKandyToLetRaniIn(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    return this.doors.summonKandyToLetRaniIn(grid, agents, allAgents, callbacks);
  }

  triggerCatFlapTrip(
    pet: CharacterAgent,
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredActivity?: OutdoorCatActivity,
    weather: WeatherKind = 'clear',
    timeOfDay: TimeOfDay = 'afternoon',
    preferredSeatId?: OutdoorSeatId
  ): boolean {
    return this.doors.triggerCatFlapTrip(
      pet,
      grid,
      agents,
      allAgents,
      callbacks,
      preferredActivity,
      weather,
      timeOfDay,
      preferredSeatId
    );
  }

  triggerGingerIntruder(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    return this.doors.triggerGingerIntruder(grid, registry, agents, allAgents, callbacks);
  }

  triggerKandySmokeBreak(
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    return this.kandy.triggerKandySmokeBreak(grid, registry, props, agents, allAgents, callbacks);
  }

  triggerKandyToilet(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    mode: 'random' | KandyToiletMode = 'random'
  ): boolean {
    return this.kandy.triggerKandyToilet(grid, registry, agents, allAgents, callbacks, mode);
  }

  triggerKandyCoffeeRoutine(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredLocation?: KandyCoffeeLocation
  ): boolean {
    return this.kandy.triggerKandyCoffeeRoutine(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      preferredLocation
    );
  }

  triggerKandyBrew(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredLocation?: KandyCoffeeLocation
  ): boolean {
    return this.kandy.triggerKandyBrew(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      preferredLocation
    );
  }

  triggerRaniUpstairsBed(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    return this.miloAndTidy.triggerRaniUpstairsBed(grid, registry, agents, allAgents);
  }

  triggerRaniGlareMiloSofa(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    return this.miloAndTidy.triggerRaniGlareMiloSofa(grid, registry, agents, allAgents);
  }

  triggerRajaJumpAndBap(
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    return this.miloAndTidy.triggerRajaJumpAndBap(grid, registry, props, agents, allAgents);
  }

  triggerCatBatBakersRack(
    catId: 'raja' | 'billie',
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    return this.miloAndTidy.triggerCatBatBakersRack(catId, grid, registry, props, agents, allAgents);
  }

  triggerItemPickup(
    thief: CharacterAgent,
    itemInstanceId: string,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    return this.miloAndTidy.triggerItemPickup(
      thief,
      itemInstanceId,
      grid,
      registry,
      agents,
      allAgents,
      callbacks
    );
  }

  triggerMiloTeddyRoutine(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    allowNapping = false
  ): boolean {
    return this.pranks.triggerMiloTeddyRoutine(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      allowNapping
    );
  }

  triggerRajaToiletPaper(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    allowNapping = false
  ): boolean {
    return this.pranks.triggerRajaToiletPaper(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      allowNapping
    );
  }

  getRajaLaserBlockReason(agents: ActivityAgents): string | null {
    return this.pranks.getRajaLaserBlockReason(agents);
  }

  triggerRajaLaserFrenzy(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    forceManual = false
  ): boolean {
    return this.pranks.triggerRajaLaserFrenzy(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      forceManual
    );
  }

  triggerRaniMagicMirror(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    allowNapping = false
  ): boolean {
    return this.pranks.triggerRaniMagicMirror(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      allowNapping
    );
  }

  triggerPetBellyRoll(
    petId: AffectionPetId,
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredHelperId?: AffectionHelperId,
    allowNapping = false
  ): boolean {
    return this.bellyAndTug.triggerPetBellyRoll(
      petId,
      grid,
      agents,
      allAgents,
      callbacks,
      preferredHelperId,
      allowNapping
    );
  }

  triggerMiloTugRope(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    options?: MiloTugOptions
  ): boolean {
    return this.bellyAndTug.triggerMiloTugRope(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      options
    );
  }

  triggerBillieSecurityWalk(
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    weather: WeatherKind = 'clear',
    timeOfDay: TimeOfDay = 'afternoon',
    allowNapping = true
  ): boolean {
    return this.billieSecurity.triggerBillieSecurityWalk(
      grid,
      registry,
      props,
      agents,
      allAgents,
      callbacks,
      weather,
      timeOfDay,
      allowNapping
    );
  }

  triggerArcadeGame(
    player1: CharacterAgent,
    player2: CharacterAgent | null,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    options?: ArcadeGameOptions
  ): boolean {
    return this.arcadeAndReading.triggerArcadeGame(
      player1,
      player2,
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      options
    );
  }

  triggerReadingBook(
    reader: CharacterAgent,
    genre: BookGenre | undefined,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    return this.arcadeAndReading.triggerReadingBook(
      reader,
      genre,
      grid,
      registry,
      agents,
      allAgents,
      callbacks
    );
  }

  triggerKandyBreakfast(
    kind: MealKind | undefined,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    return this.mealAndKitchen.triggerKandyBreakfast(
      kind,
      grid,
      registry,
      agents,
      allAgents,
      callbacks
    );
  }

  triggerKandyLunch(
    kind: 'ham_sandwich_lunch' | 'cheese_sandwich_lunch' | undefined,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    return this.mealAndKitchen.triggerKandyLunch(
      kind,
      grid,
      registry,
      agents,
      allAgents,
      callbacks
    );
  }

  triggerKandyDinner(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    return this.mealAndKitchen.triggerKandyDinner(
      grid,
      registry,
      agents,
      allAgents,
      callbacks
    );
  }

  triggerKandySinkWashUp(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    return this.mealAndKitchen.triggerSinkWashUp(grid, registry, agents, allAgents, callbacks);
  }

  triggerKandyGardenSmoke(
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    weather: WeatherKind = 'clear',
    timeOfDay: TimeOfDay = 'afternoon',
    preferredSeatId?: OutdoorSeatId
  ): boolean {
    return this.gardenLiving.triggerKandyGardenSmoke(
      grid,
      registry,
      props,
      agents,
      allAgents,
      callbacks,
      weather,
      timeOfDay,
      preferredSeatId
    );
  }

  triggerOutdoorRajaMiloChase(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    weather: WeatherKind = 'clear',
    timeOfDay: TimeOfDay = 'afternoon',
    allowNapping = false
  ): boolean {
    return this.gardenLiving.triggerOutdoorRajaMiloChase(
      grid,
      agents,
      allAgents,
      callbacks,
      weather,
      timeOfDay,
      allowNapping
    );
  }

  triggerKandyPhoneScroll(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    mode: PhoneScrollMode = 'auto'
  ): boolean {
    return this.phoneAndVr.triggerKandyPhoneScroll(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      mode
    );
  }

  triggerKandyVrGameplay(
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    return this.phoneAndVr.triggerKandyVrGameplay(
      grid,
      registry,
      props,
      agents,
      allAgents,
      callbacks
    );
  }

  triggerRaniSwatMilo(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    options?: RaniSwatMiloOptions
  ): boolean {
    return this.raniSwatMilo.triggerRaniSwatMilo(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      options
    );
  }

  triggerFeatherWandPlay(
    holderId: FeatherWandHolderId,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    options?: FeatherWandOptions
  ): boolean {
    return this.featherWand.triggerFeatherWandPlay(
      holderId,
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      options
    );
  }

  // ==================== FIXED-STEP UPDATE ====================
  update(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    weather: WeatherKind,
    callbacks: ActivityCallbacks,
    suppressAutoTriggers = false,
    isAgentReservedForManual?: (agentId: string) => boolean,
    ukHour?: number
  ): void {
    const allowAuto = autonomyEnabled && !suppressAutoTriggers;
    const s = this.state;
    const prevReserved = s.isAgentReservedForManual;
    s.isAgentReservedForManual = isAgentReservedForManual ?? (() => false);
    try {

    if (s.doorCooldown > 0) s.doorCooldown -= dt;
    if (s.catFlapAutoCooldown > 0) s.catFlapAutoCooldown -= dt;
    if (s.gingerAutoCooldown > 0) s.gingerAutoCooldown -= dt;
    if (s.guardAutoCooldown > 0) s.guardAutoCooldown -= dt;
    if (s.smokeCooldown > 0) s.smokeCooldown -= dt;
    if (s.tidyCooldown > 0) s.tidyCooldown -= dt;
    if (s.toiletCooldown > 0) s.toiletCooldown -= dt;
    if (s.coffeeCooldown > 0) s.coffeeCooldown -= dt;
    if (s.teddyCooldown > 0) s.teddyCooldown -= dt;
    if (s.rajaTpCooldown > 0) s.rajaTpCooldown -= dt;
    if (s.laserCooldown > 0) s.laserCooldown -= dt;
    if (s.raniMirrorCooldown > 0) s.raniMirrorCooldown -= dt;
    if (s.bellyCooldown > 0) s.bellyCooldown -= dt;
    if (s.tugCooldown > 0) s.tugCooldown -= dt;
    if (s.billieSecurityCooldown > 0) s.billieSecurityCooldown -= dt;
    if (s.arcadeCooldown > 0) s.arcadeCooldown -= dt;
    if (s.readingCooldown > 0) s.readingCooldown -= dt;
    if (s.breakfastCooldown > 0) s.breakfastCooldown -= dt;
    if (s.lunchCooldown > 0) s.lunchCooldown -= dt;
    if (s.dinnerCooldown > 0) s.dinnerCooldown -= dt;
    if (s.sinkWashCooldown > 0) s.sinkWashCooldown -= dt;
    if (s.gardenSmokeCooldown > 0) s.gardenSmokeCooldown -= dt;
    if (s.gardenChaseCooldown > 0) s.gardenChaseCooldown -= dt;
    if (s.phoneScrollCooldown > 0) s.phoneScrollCooldown -= dt;
    if (s.vrCooldown > 0) s.vrCooldown -= dt;
    if (s.raniSwatCooldown > 0) s.raniSwatCooldown -= dt;
    if (s.featherWandCooldown > 0) s.featherWandCooldown -= dt;
    if (s.catFlapCloseTimer > 0) {
      s.catFlapCloseTimer -= dt;
      if (s.catFlapCloseTimer <= 0) {
        callbacks.setCatFlapOpen?.(0);
      }
    }

    if (!suppressAutoTriggers && s.pendingBilliePraises.length > 0) {
      const remaining: typeof s.pendingBilliePraises = [];
      for (const item of s.pendingBilliePraises) {
        item.delay -= dt;
        if (item.delay <= 0) {
          const meta = INTRUDER_WITNESS_META[item.id];
          const line = pickBilliePraiseLine(item.id, item.wasFleeingKitchen);
          callbacks.showBubble(item.id, meta.label, meta.color, line, 3.6);
          if (meta.sfx) callbacks.playSound?.(meta.sfx);
        } else {
          remaining.push(item);
        }
      }
      s.pendingBilliePraises = remaining;
    }

    this.lastRegistry = registry;
    this.doors.updateDoorService(
      dt,
      grid,
      agents,
      allAgents,
      allowAuto,
      weather,
      callbacks,
      timeOfDay,
      registry
    );
    this.doors.updateCatFlapTrips(
      dt,
      grid,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      weather,
      callbacks
    );
    this.doors.updateGingerIntruder(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );

    if (!suppressAutoTriggers || s.blanketPhase !== 'idle') {
      this.miloAndTidy.updateMiloBlanketRoutine(
        dt,
        grid,
        registry,
        agents,
        allAgents,
        timeOfDay,
        callbacks
      );
    }
    this.miloAndTidy.updateMiloItemGuard(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      callbacks
    );
    this.miloAndTidy.updateCatKnockOffsAndTidy(
      dt,
      grid,
      registry,
      props,
      agents,
      allAgents,
      allowAuto,
      callbacks
    );

    this.kandy.updateKandyToilet(dt, grid, registry, agents, allAgents, allowAuto, callbacks);
    this.mealAndKitchen.updateMealAndKitchen(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks,
      ukHour
    );
    this.kandy.updateKandyCoffee(dt, grid, registry, agents, allAgents, allowAuto, callbacks);
    this.kandy.updateKandySmokeBreak(
      dt,
      grid,
      registry,
      props,
      agents,
      allAgents,
      allowAuto,
      callbacks
    );

    this.pranks.updateMiloTeddyRoutine(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.pranks.updateRajaToiletPaper(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.pranks.updateRajaLaserFrenzy(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.pranks.updateRaniMagicMirror(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.bellyAndTug.updateBellyRoll(
      dt,
      grid,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.bellyAndTug.updateMiloTugRope(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.billieSecurity.updateBillieSecurityWalk(
      dt,
      grid,
      registry,
      props,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      weather,
      callbacks
    );
    this.arcadeAndReading.updateArcadeGame(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.arcadeAndReading.updateReadingBook(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.gardenLiving.updateKandyGardenSmoke(
      dt,
      grid,
      registry,
      props,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      weather,
      callbacks
    );
    this.gardenLiving.updateOutdoorRajaMiloChase(
      dt,
      grid,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      weather,
      callbacks
    );
    this.phoneAndVr.updatePhoneScroll(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.phoneAndVr.updateVrGameplay(
      dt,
      grid,
      registry,
      props,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.raniSwatMilo.updateRaniSwatMilo(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks,
      ukHour
    );
    this.featherWand.update(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.tvGamingAndQuirks.update(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      timeOfDay,
      allowAuto
    );
    this.wardrobeAndLaundry.update(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      timeOfDay,
      allowAuto
    );
    this.bathroomHygiene.update(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.gymRoutine.update(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    this.lacyParcel.update(
      dt,
      grid,
      registry,
      agents,
      allAgents,
      allowAuto,
      timeOfDay,
      callbacks
    );
    } finally {
      s.isAgentReservedForManual = prevReserved;
    }
  }
}
