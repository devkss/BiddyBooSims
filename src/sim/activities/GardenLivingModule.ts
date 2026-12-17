import { tileToWorld, type TileCoord } from '../../config/houseLayout';
import {
  getSimConfig,
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
  scaledDuration,
} from '../../config/simConfig';
import type { TimeOfDay, WeatherKind } from '../../dialogue/types';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { findNearestUnoccupiedWalkableTile } from '../Occupancy';
import { simRandom } from '../rng';
import type { TabletopPropManager } from '../TabletopPropManager';
import type { WorldRegistry } from '../WorldRegistry';
import {
  glideAgentToward,
  glideOutdoorAroundHouse,
  type OutdoorActivityHelper,
} from './OutdoorNavigationHelper';
import { OUTDOOR_PATIO_SEATS, type OutdoorSeatId } from './OutdoorWorldGraph';
import {
  CAT_FLAP_IN_TILE,
  CAT_FLAP_INSIDE_POS,
  CAT_FLAP_OUTSIDE_POS,
  DOOR_SPECS,
  GRASS_Y,
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityHost,
  type ActivityState,
} from './types';

const KANDY_COLOR = '#d97706';
const RAJA_COLOR = '#ca8a04';
const MILO_COLOR = '#0d9488';

// Wide-open sunlit West Garden Lawn chase points — strictly clear of fences, walls, patio furniture & Summer House!
const WEST_LAWN_CHASE_WAYPOINTS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -3.55, z: 1.95 },
  { x: -5.85, z: 1.95 },
  { x: -8.05, z: 2.25 },
  { x: -8.05, z: 4.25 },
  { x: -5.55, z: 4.35 },
  { x: -3.55, z: 4.25 },
  { x: -5.85, z: 3.15 },
];

const MILO_FLAP_WAIT_TILE: TileCoord = { floor: 0, x: 6, z: 9 };

function normalizeAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Coordinates the Living Garden social routines (Milestone 4 / V2.53):
 * 1. Kandy's Back-Door Garden Smoke: walks out Kitchen Back Door (opening/closing safely),
 *    sits on an unoccupied West Patio chair/sofa cushion smoking while watching pets play,
 *    and returns cleanly indoors via the Back Door (with instant rain/interruption handling).
 * 2. Raja & Milo Outdoor Garden Chase: high-energy Best-Pals tag zoomies out through the
 *    Kitchen cat flap onto the enclosed West Garden Lawn, steered strictly obstacle-free
 *    via `OutdoorWorldGraph`, with safe mid-flap rain abort & teardown.
 */
export class GardenLivingModule {
  constructor(
    private readonly state: ActivityState,
    private readonly outdoor: OutdoorActivityHelper,
    private readonly host: ActivityHost
  ) {}

  private isBackDoorBusyWithRani(): boolean {
    const s = this.state;
    if (s.activeDoor !== 'back') return false;
    return (
      s.doorPhase === 'opening_out' ||
      s.doorPhase === 'rani_stepping_out' ||
      s.doorPhase === 'closing_after_refusal' ||
      s.doorPhase === 'opening_in' ||
      s.doorPhase === 'rani_stepping_in' ||
      s.doorPhase === 'closing_after_in'
    );
  }

  private isKandyBusyElsewhere(agents: ActivityAgents): boolean {
    const s = this.state;
    const { kandy } = agents;
    if (this.host.isKandyOwnedByDoorService() || this.host.isKandyBusyWithDoor()) return true;
    if (s.toiletPhase !== 'idle') return true;
    if (s.smokePhase !== 'idle') return true;
    if (s.coffeePhase !== 'idle') return true;
    if (s.mealPhase !== 'idle' || s.pausedMeal !== null) return true;
    if (s.sinkWashPhase !== 'idle') return true;
    if (s.laserPhase !== 'idle') return true;
    if (s.gingerIntruderPhase !== 'idle') return true;
    if (s.rajaTpPhase === 'kandy_to_mess' || s.rajaTpPhase === 'kandy_cleaning') return true;
    if (s.kandyTidyingPropId !== null) return true;
    if (s.bellyPhase !== 'idle' && s.bellyHelperId === 'kandy') return true;
    if (s.arcadePhase !== 'idle' && (s.arcadePlayer1 === kandy || s.arcadePlayer2 === kandy)) return true;
    if (s.readingPhase !== 'idle' && s.readingAgent === kandy) return true;
    if (s.pausedReading && s.pausedReading.readerId === 'kandy') return true;
    if (s.phoneScrollPhase !== 'idle' || s.vrPhase !== 'idle') return true;
    if (s.tvWatchPhase !== 'idle' && s.tvWatchAgent === kandy) return true;
    if (s.sofaGamingPhase !== 'idle' && (s.sofaGamingPlayer1 === kandy || s.sofaGamingPlayer2 === kandy)) return true;
    if (s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === kandy) return true;
    if (s.wardrobeChangePhase !== 'idle' && s.wardrobeChangeAgent === kandy) return true;
    if (s.raniSwatKandyActive || s.isAgentInFeatherWand('kandy')) return true;
    return false;
  }

  private isPetBusyElsewhere(petId: 'raja' | 'milo'): boolean {
    const s = this.state;
    if (s.gingerIntruderPhase !== 'idle') return true;
    if (s.catFlapTrips.has(petId)) return true;
    if (s.bellyPhase !== 'idle' && (s.bellyPetId === petId || s.bellyHelperId === petId)) return true;
    if (s.tugPhase !== 'idle' && (petId === 'milo' || s.tugPartnerId === petId)) return true;
    if (s.guardPhase !== 'idle' && (petId === 'milo' || s.guardThief?.id === petId)) return true;
    if (petId === 'milo' && (s.blanketPhase !== 'idle' || s.teddyPhase !== 'idle' || s.raniSwatPhase !== 'idle')) return true;
    if (petId === 'raja' && s.raniSwatRajaActive) return true;
    if (s.isAgentInFeatherWand(petId)) return true;
    if (
      petId === 'raja' &&
      (s.laserPhase !== 'idle' ||
        s.rajaTpPhase === 'to_roll' ||
        s.rajaTpPhase === 'unraveling' ||
        s.rajaTpPhase === 'pouncing_pile')
    ) {
      return true;
    }
    return false;
  }

  // ==================== 1. KANDY BACK-DOOR GARDEN SMOKE ====================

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
    const s = this.state;
    const { kandy } = agents;
    if (s.gardenSmokePhase !== 'idle') return false;
    if (weather !== 'clear' || timeOfDay === 'night') return false;
    if (
      kandy.isOutdoors ||
      kandy.onStairs ||
      kandy.inScriptOverride ||
      kandy.inFreeformMotion ||
      kandy.isJumping ||
      this.isKandyBusyElsewhere(agents)
    ) {
      return false;
    }
    if (!props.hasIntactOnSurface('rustic_iron_coffee_table', 'cigarettes')) return false;

    const coffeeTable = registry.getAll().find((o) => o.def.defId === 'rustic_iron_coffee_table');
    if (!coffeeTable) return false;
    const slots = registry.resolveSlots(coffeeTable, 'human');
    const smokeSlot = slots.find((sl) => sl.slotId === 'grab_smoke') ?? slots[0];
    if (!smokeSlot) return false;

    const seat = this.outdoor.reserveOutdoorSeat('kandy', preferredSeatId ?? 'patio_rattan_chair');
    if (!seat) return false;

    if (
      !s.leases.tryAcquire(kandy, {
        ownerId: 'kandy_garden_smoke',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownKandyGardenSmoke(agents, callbacks, grid),
      })
    ) {
      this.outdoor.releaseOutdoorSeatFor('kandy');
      return false;
    }

    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
    const cigsApproach =
      findNearestUnoccupiedWalkableTile(grid, smokeSlot.approachTile, allAgents, kandy.id, 2) ??
      smokeSlot.approachTile;
    if (!kandy.walkToTile(grid, cigsApproach, 'Grabbing cigarettes for a garden smoke 🌿🚬', allAgents)) {
      s.leases.release(kandy, 'kandy_garden_smoke');
      this.outdoor.releaseOutdoorSeatFor('kandy');
      return false;
    }

    const speedFactor = Math.max(0.35, getSimConfig().characterSpeeds.kandy);
    s.gardenSmokePhase = 'to_cigs';
    s.gardenSmokeSeatId = seat.id;
    s.gardenSmokeTimer = 0;
    s.gardenSmokeHardTimeout = Math.ceil(36 / speedFactor);
    s.gardenSmokeRepathRetries = 0;
    s.gardenSmokeWatchedPetSpoken = false;
    recordSimTrace('routine', `🌿🚬 Kandy Garden Smoke started (${seat.id})`);
    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      KANDY_COLOR,
      'Going to head out the back door for a quiet smoke in the garden! 🌿🚬',
      2.8
    );
    return true;
  }

  updateKandyGardenSmoke(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    weather: WeatherKind,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const { kandy } = agents;

    if (s.gardenSmokePhase === 'idle') {
      if (
        autonomyEnabled &&
        !s.isAgentReservedForManual('kandy') &&
        isRoutineAutoEnabled('gardenSmoke') &&
        isRoutineAutoEnabled('smoke') &&
        weather === 'clear' &&
        timeOfDay !== 'night' &&
        s.gardenSmokeCooldown <= 0 &&
        kandy.floor === 0 &&
        !kandy.isOutdoors &&
        !kandy.onStairs &&
        !kandy.inScriptOverride &&
        kandy.state !== 'napping'
      ) {
        const anyPetOutdoors = [agents.rani, agents.raja, agents.billie, agents.milo].some(
          (p) => p.isOutdoors
        );
        // Stronger lure to step outside when pets are actively enjoying the garden!
        if (anyPetOutdoors || simRandom() < 0.45) {
          if (
            this.triggerKandyGardenSmoke(
              grid,
              registry,
              props,
              agents,
              allAgents,
              callbacks,
              weather,
              timeOfDay
            )
          ) {
            s.gardenSmokeCooldown = sampleRoutineCooldown('gardenSmoke', 0.38);
          } else {
            s.gardenSmokeCooldown = 18;
          }
        } else {
          s.gardenSmokeCooldown = 16;
        }
      }
      return;
    }

    s.gardenSmokeHardTimeout -= dt;
    if (s.gardenSmokeHardTimeout <= 0) {
      this.teardownKandyGardenSmoke(agents, callbacks, grid);
      return;
    }

    const spec = DOOR_SPECS.back;
    const seat =
      OUTDOOR_PATIO_SEATS.find((st) => st.id === s.gardenSmokeSeatId) ?? OUTDOOR_PATIO_SEATS[0];
    const speedFactor = Math.max(0.35, getSimConfig().characterSpeeds.kandy);

    // If weather worsens BEFORE Kandy steps outside, cancel cleanly indoors!
    if (
      (weather !== 'clear' || timeOfDay === 'night') &&
      (s.gardenSmokePhase === 'to_cigs' || s.gardenSmokePhase === 'to_back_door_out')
    ) {
      this.teardownKandyGardenSmoke(agents, callbacks, grid);
      return;
    }

    if (s.gardenSmokePhase === 'to_cigs') {
      if (kandy.onStairs || kandy.path.length > 0) return;
      const doorApproach =
        findNearestUnoccupiedWalkableTile(grid, spec.kandyTile, allAgents, kandy.id, 2) ??
        spec.kandyTile;
      if (
        !kandy.walkToTile(grid, doorApproach, 'Heading to Kitchen Back Door for garden smoke 🌿🚬', allAgents)
      ) {
        this.teardownKandyGardenSmoke(agents, callbacks, grid);
        return;
      }
      s.gardenSmokePhase = 'to_back_door_out';
      s.gardenSmokeRepathRetries = 0;
      s.gardenSmokeHardTimeout = Math.ceil(32 / speedFactor);
      return;
    }

    if (s.gardenSmokePhase === 'to_back_door_out') {
      if (kandy.onStairs || kandy.path.length > 0) return;
      const doorTileWorld = tileToWorld(spec.kandyTile.x, spec.kandyTile.z, 0);
      const dist = Math.hypot(kandy.position.x - doorTileWorld.x, kandy.position.z - doorTileWorld.z);
      if (kandy.floor !== 0 || kandy.currentRoom !== 'kitchen' || dist > 1.35) {
        if (s.gardenSmokeRepathRetries < 3) {
          s.gardenSmokeRepathRetries++;
          const doorApproach =
            findNearestUnoccupiedWalkableTile(grid, spec.kandyTile, allAgents, kandy.id, 2) ??
            spec.kandyTile;
          if (kandy.walkToTile(grid, doorApproach, 'Heading to Kitchen Back Door 🌿🚬', allAgents)) {
            return;
          }
        }
        this.teardownKandyGardenSmoke(agents, callbacks, grid);
        return;
      }

      if (this.isBackDoorBusyWithRani()) {
        kandy.state = 'idle';
        kandy.statusLabel = 'Waiting for Queen Rani at the Back Door 👑';
        return;
      }

      kandy.stopWalking(true);
      kandy.inScriptOverride = true;
      kandy.faceToward(spec.thresholdOut);
      kandy.statusLabel = 'Opening Back Door to the garden 🚪';
      callbacks.setDoorOpen('back', true);
      callbacks.playSound?.('door_open');
      s.gardenSmokePhase = 'opening_out';
      s.gardenSmokeTimer = 0.55;
      s.gardenSmokeHardTimeout = Math.max(24, Math.ceil(24 / speedFactor));
      return;
    }

    if (s.gardenSmokePhase === 'opening_out') {
      s.gardenSmokeTimer -= dt;
      if (s.gardenSmokeTimer <= 0) {
        kandy.isOutdoors = true;
        kandy.state = 'walking';
        kandy.statusLabel = 'Stepping out onto the Back Patio 🌿';
        s.gardenSmokePhase = 'stepping_out';
      }
      return;
    }

    if (s.gardenSmokePhase === 'stepping_out') {
      const out = glideAgentToward(kandy, spec.thresholdOut, 1.45, dt);
      if (out) {
        if (!this.isBackDoorBusyWithRani()) {
          callbacks.setDoorOpen('back', false);
          callbacks.playSound?.('door_close');
        }
        kandy.state = 'idle';
        kandy.statusLabel = 'Closing Back Door behind him';
        s.gardenSmokePhase = 'closing_out';
        s.gardenSmokeTimer = 0.45;
      }
      return;
    }

    if (s.gardenSmokePhase === 'closing_out') {
      s.gardenSmokeTimer -= dt;
      if (s.gardenSmokeTimer <= 0) {
        kandy.state = 'walking';
        kandy.statusLabel = `Strolling over to ${seat.label} 🌿🚬`;
        s.gardenSmokePhase = 'to_patio_seat';
        s.gardenSmokeHardTimeout = Math.ceil(26 / speedFactor);
      }
      return;
    }

    if (s.gardenSmokePhase === 'to_patio_seat') {
      if (weather !== 'clear' || timeOfDay === 'night') {
        this.outdoor.releaseOutdoorSeatFor('kandy');
        kandy.statusLabel = 'Rain started — heading back inside 🌧️';
        s.gardenSmokePhase = 'returning_door';
        s.gardenSmokeHardTimeout = Math.ceil(28 / speedFactor);
        return;
      }
      const arrived = glideOutdoorAroundHouse(
        kandy,
        seat.approachPos,
        1.45,
        dt,
        'patio_seat',
        seat.obstacleId
      );
      if (arrived) {
        const smokeDur = scaledDuration(getSimConfig().durations.smokeSec, 3.0);
        kandy.position = { ...seat.anchorPos };
        kandy.yaw = seat.facingYaw;
        kandy.state = 'sitting';
        kandy.speed = 0;
        kandy.isSmoking = true;
        kandy.statusLabel = `Smoking on ${seat.label} (${Math.ceil(smokeDur)}s) 🌿🚬`;
        callbacks.playSound?.('smoke_lighter');
        const outdoorPet = [agents.raja, agents.milo, agents.billie, agents.rani].find(
          (p) => p.isOutdoors
        );
        if (outdoorPet) {
          s.gardenSmokeWatchedPetSpoken = true;
          callbacks.showBubble(
            'kandy',
            '👓 Kandy',
            KANDY_COLOR,
            `Nothing beats a quiet smoke in the garden watching ${outdoorPet.displayName} enjoy the patio & lawn! 🌿🚬`,
            3.4
          );
        } else {
          callbacks.showBubble(
            'kandy',
            '👓 Kandy',
            KANDY_COLOR,
            'Lovely fresh air out on the garden seat — proper peaceful smoke break! 🌿🚬',
            3.0
          );
        }
        s.gardenSmokePhase = 'smoking_watching';
        s.gardenSmokeTimer = smokeDur;
        s.gardenSmokeHardTimeout = smokeDur + 24;
      }
      return;
    }

    if (s.gardenSmokePhase === 'smoking_watching') {
      s.gardenSmokeTimer -= dt;
      kandy.position = { ...seat.anchorPos };
      kandy.state = 'sitting';
      kandy.speed = 0;
      kandy.isSmoking = true;
      kandy.statusLabel = `Smoking in the garden (${Math.max(1, Math.ceil(s.gardenSmokeTimer))}s) 🌿🚬`;

      // Gently turn Kandy's gaze toward any outdoor pet playing on the lawn/patio (clamped naturally in seat!)
      const outdoorPets = [agents.raja, agents.milo, agents.billie, agents.rani].filter(
        (p) => p.isOutdoors
      );
      if (outdoorPets.length > 0) {
        let nearest = outdoorPets[0];
        let bestD = Infinity;
        for (const p of outdoorPets) {
          const d = Math.hypot(p.position.x - kandy.position.x, p.position.z - kandy.position.z);
          if (d < bestD) {
            bestD = d;
            nearest = p;
          }
        }
        const desiredYaw = Math.atan2(
          nearest.position.x - kandy.position.x,
          nearest.position.z - kandy.position.z
        );
        const clampedDelta = Math.max(-0.52, Math.min(0.52, normalizeAngleDelta(desiredYaw - seat.facingYaw)));
        kandy.yaw = seat.facingYaw + clampedDelta;

        if (!s.gardenSmokeWatchedPetSpoken) {
          s.gardenSmokeWatchedPetSpoken = true;
          callbacks.showBubble(
            'kandy',
            '👓 Kandy',
            KANDY_COLOR,
            `Haha, look at ${nearest.displayName} having a blast in the garden! 🌿😄`,
            3.2
          );
        }
      } else {
        kandy.yaw = seat.facingYaw;
      }

      const badWeather = weather !== 'clear' || timeOfDay === 'night';
      if (badWeather || s.gardenSmokeTimer <= 0) {
        if (badWeather) {
          callbacks.showBubble(
            'kandy',
            '👓 Kandy',
            KANDY_COLOR,
            'Typical British weather — heading back inside out of the rain! 🌧️',
            2.8
          );
        }
        kandy.isSmoking = false;
        kandy.position = { ...seat.approachPos };
        kandy.state = 'walking';
        kandy.statusLabel = 'Heading back to the Back Door 🌿';
        this.outdoor.releaseOutdoorSeatFor('kandy');
        s.gardenSmokePhase = 'returning_door';
        s.gardenSmokeHardTimeout = Math.ceil(28 / speedFactor);
      }
      return;
    }

    if (s.gardenSmokePhase === 'returning_door') {
      kandy.state = 'walking';
      const atDoor = glideOutdoorAroundHouse(kandy, spec.thresholdOut, 1.5, dt, 'ground');
      if (atDoor) {
        if (this.isBackDoorBusyWithRani()) {
          kandy.state = 'idle';
          kandy.statusLabel = 'Waiting for Queen Rani at the Back Door 👑';
          return;
        }
        kandy.state = 'idle';
        kandy.speed = 0;
        kandy.faceToward(spec.insidePos);
        kandy.statusLabel = 'Opening Back Door to head inside 🚪';
        callbacks.setDoorOpen('back', true);
        callbacks.playSound?.('door_open');
        s.gardenSmokePhase = 'opening_in';
        s.gardenSmokeTimer = 0.5;
        s.gardenSmokeHardTimeout = Math.max(18, Math.ceil(18 / speedFactor));
      }
      return;
    }

    if (s.gardenSmokePhase === 'opening_in') {
      s.gardenSmokeTimer -= dt;
      if (s.gardenSmokeTimer <= 0) {
        kandy.state = 'walking';
        s.gardenSmokePhase = 'stepping_in';
      }
      return;
    }

    if (s.gardenSmokePhase === 'stepping_in') {
      const inside = glideAgentToward(kandy, spec.insidePos, 1.45, dt);
      if (inside) {
        kandy.isOutdoors = false;
        kandy.floor = 0;
        kandy.position = { ...spec.insidePos };
        kandy.state = 'idle';
        kandy.speed = 0;
        kandy.statusLabel = 'Back inside from garden smoke';
        if (!this.isBackDoorBusyWithRani()) {
          callbacks.setDoorOpen('back', false);
          callbacks.playSound?.('door_close');
        }
        s.gardenSmokePhase = 'closing_in';
        s.gardenSmokeTimer = 0.45;
      }
      return;
    }

    if (s.gardenSmokePhase === 'closing_in') {
      s.gardenSmokeTimer -= dt;
      if (s.gardenSmokeTimer <= 0) {
        s.gardenSmokeCooldown = sampleRoutineCooldown('gardenSmoke', 0.35);
        this.teardownKandyGardenSmoke(agents, callbacks, grid);
      }
    }
  }

  teardownKandyGardenSmoke(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const s = this.state;
    const { kandy } = agents;
    const wasActive = s.gardenSmokePhase !== 'idle';
    const spec = DOOR_SPECS.back;

    kandy.isSmoking = false;
    this.outdoor.releaseOutdoorSeatFor('kandy');

    if (kandy.isOutdoors) {
      kandy.isOutdoors = false;
      kandy.floor = 0;
      const safeTile =
        grid && !grid.isWalkable(0, spec.kandyTile.x, spec.kandyTile.z)
          ? findNearestUnoccupiedWalkableTile(grid, spec.kandyTile, [], kandy.id, 4)
          : null;
      kandy.position = safeTile
        ? tileToWorld(safeTile.x, safeTile.z, safeTile.floor)
        : { ...spec.insidePos };
      kandy.stopWalking(true);
      kandy.state = 'idle';
    }

    if (wasActive && !this.isBackDoorBusyWithRani()) {
      callbacks.setDoorOpen('back', false);
    }

    s.gardenSmokePhase = 'idle';
    s.gardenSmokeSeatId = null;
    s.gardenSmokeTimer = 0;
    s.gardenSmokeHardTimeout = 0;
    s.gardenSmokeRepathRetries = 0;
    s.gardenSmokeWatchedPetSpoken = false;

    if (wasActive) {
      if (!s.leases.release(kandy, 'kandy_garden_smoke') && !s.leases.hasLease(kandy)) {
        kandy.releaseScriptSafely();
      }
    }
  }

  // ==================== 2. OUTDOOR RAJA + MILO BEST-PALS GARDEN CHASE ====================

  triggerOutdoorRajaMiloChase(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    weather: WeatherKind = 'clear',
    timeOfDay: TimeOfDay = 'afternoon',
    allowNapping = false
  ): boolean {
    const s = this.state;
    const { raja, milo } = agents;
    if (s.gardenChasePhase !== 'idle') return false;
    if (weather !== 'clear' || timeOfDay === 'night') return false;
    if (
      raja.floor !== 0 ||
      milo.floor !== 0 ||
      raja.isOutdoors ||
      milo.isOutdoors ||
      raja.onStairs ||
      milo.onStairs ||
      raja.inScriptOverride ||
      milo.inScriptOverride ||
      raja.inFreeformMotion ||
      milo.inFreeformMotion ||
      raja.isJumping ||
      milo.isJumping ||
      (!allowNapping && (raja.state === 'napping' || milo.state === 'napping')) ||
      this.isPetBusyElsewhere('raja') ||
      this.isPetBusyElsewhere('milo')
    ) {
      return false;
    }

    const gotRaja = s.leases.tryAcquire(raja, {
      ownerId: 'garden_chase',
      priority: LOCK_PRIORITY.social,
      onPreempt: () => this.teardownOutdoorRajaMiloChase(agents, callbacks),
    });
    const gotMilo =
      gotRaja &&
      s.leases.tryAcquire(milo, {
        ownerId: 'garden_chase',
        priority: LOCK_PRIORITY.social,
        onPreempt: () => this.teardownOutdoorRajaMiloChase(agents, callbacks),
      });
    if (!gotMilo) {
      s.leases.release(raja, 'garden_chase');
      return false;
    }

    if (raja.getActiveSlot()) raja.vacateActiveSlot(grid, allAgents);
    if (milo.getActiveSlot()) milo.vacateActiveSlot(grid, allAgents);

    const rajaApproach =
      findNearestUnoccupiedWalkableTile(grid, CAT_FLAP_IN_TILE, allAgents, raja.id, 2) ??
      CAT_FLAP_IN_TILE;
    const miloApproach =
      findNearestUnoccupiedWalkableTile(grid, MILO_FLAP_WAIT_TILE, allAgents, milo.id, 2) ??
      MILO_FLAP_WAIT_TILE;

    const okRaja = raja.walkToTile(grid, rajaApproach, 'Zooming to cat flap for garden chase! 🌿⚡', allAgents);
    const okMilo = milo.walkToTile(grid, miloApproach, 'Racing to cat flap for garden chase! 🌿🎀', allAgents);
    if (!okRaja || !okMilo) {
      if (okRaja) raja.stopWalking(true);
      if (okMilo) milo.stopWalking(true);
      s.leases.release(raja, 'garden_chase');
      s.leases.release(milo, 'garden_chase');
      return false;
    }

    const cfg = getSimConfig();
    const minSpeedFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.raja, cfg.characterSpeeds.milo));
    s.gardenChasePhase = 'to_flap_out';
    s.gardenChaseTimer = scaledDuration(cfg.durations.playChaseSec, 4.0);
    s.gardenChaseHardTimeout = Math.max(46, Math.ceil(46 / minSpeedFactor));
    s.gardenChaseLeaderId = simRandom() < 0.5 ? 'raja' : 'milo';
    s.gardenChaseWaypointIdx = Math.floor(simRandom() * WEST_LAWN_CHASE_WAYPOINTS.length);
    s.gardenChaseTagCooldown = 1.6;
    s.gardenChaseLeapTimer = 0.7;
    s.gardenChaseRajaScore = 0;
    s.gardenChaseMiloScore = 0;
    s.gardenChaseRajaOut = false;
    s.gardenChaseMiloOut = false;
    s.gardenChaseRajaIn = false;
    s.gardenChaseMiloIn = false;
    s.gardenChaseFlapReturnOwner = null;

    recordSimTrace('routine', '🌿⚡ Raja + Milo Outdoor Garden Chase started');
    callbacks.showBubble(
      'raja',
      '👼 Raja',
      RAJA_COLOR,
      'Last one through the cat flap onto the West Lawn is a sleepy moggy!! 🌿⚡👼',
      2.8
    );
    callbacks.showBubble(
      'milo',
      '🎀 Milo',
      MILO_COLOR,
      'YIP!! GARDEN CHASE!! RACE YOU TO THE SUMMER HOUSE, RAJA!! 🌿🎀💨',
      2.8
    );
    callbacks.playSound?.('meow_raja');
    callbacks.playSound?.('bark_milo');
    return true;
  }

  updateOutdoorRajaMiloChase(
    dt: number,
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    weather: WeatherKind,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const { raja, milo } = agents;

    if (s.gardenChasePhase === 'idle') {
      if (
        autonomyEnabled &&
        !s.isAgentReservedForManual('raja') &&
        !s.isAgentReservedForManual('milo') &&
        isRoutineAutoEnabled('gardenChase') &&
        isRoutineAutoEnabled('catFlap') &&
        weather === 'clear' &&
        timeOfDay !== 'night' &&
        s.gardenChaseCooldown <= 0
      ) {
        if (
          this.triggerOutdoorRajaMiloChase(
            grid,
            agents,
            allAgents,
            callbacks,
            weather,
            timeOfDay,
            false
          )
        ) {
          s.gardenChaseCooldown = sampleRoutineCooldown('gardenChase', 0.4);
        } else {
          s.gardenChaseCooldown = 18;
        }
      }
      return;
    }

    s.gardenChaseHardTimeout -= dt;
    if (s.gardenChaseHardTimeout <= 0) {
      this.teardownOutdoorRajaMiloChase(agents, callbacks);
      return;
    }

    const badWeather = weather !== 'clear' || timeOfDay === 'night';
    const minSpeedFactor = Math.max(
      0.35,
      Math.min(getSimConfig().characterSpeeds.raja, getSimConfig().characterSpeeds.milo)
    );

    if (s.gardenChasePhase === 'to_flap_out' || s.gardenChasePhase === 'pushing_out') {
      // Mid-flap rain abort: if weather turns bad before both are outside, safely return only outdoor pets!
      if (badWeather) {
        if (!raja.isOutdoors && !milo.isOutdoors) {
          this.teardownOutdoorRajaMiloChase(agents, callbacks);
          return;
        }
        s.gardenChaseRajaIn = !raja.isOutdoors;
        s.gardenChaseMiloIn = !milo.isOutdoors;
        s.gardenChaseFlapReturnOwner = null;
        if (!raja.isOutdoors) raja.stopWalking(true);
        if (!milo.isOutdoors) milo.stopWalking(true);
        s.gardenChasePhase = 'returning_flap';
        s.gardenChaseHardTimeout = Math.max(28, Math.ceil(28 / minSpeedFactor));
        return;
      }

      const advanceExit = (pet: CharacterAgent, alreadyOut: boolean): boolean => {
        if (alreadyOut) return true;
        if (pet.isOutdoors) {
          const outDone = glideAgentToward(pet, CAT_FLAP_OUTSIDE_POS, 1.65, dt);
          if (outDone) {
            // Step slightly clear of the cat flap so the second pet has room
            pet.state = 'walking';
            return true;
          }
          return false;
        }
        const distToFlap = Math.hypot(
          pet.position.x - CAT_FLAP_INSIDE_POS.x,
          pet.position.z - CAT_FLAP_INSIDE_POS.z
        );
        if (
          pet.floor === 0 &&
          pet.currentRoom === 'kitchen' &&
          !pet.onStairs &&
          !pet.isJumping &&
          distToFlap < 0.95
        ) {
          if (s.isCatFlapBusy(pet.id)) {
            pet.stopWalking(false);
            pet.state = 'idle';
            return false;
          }
          pet.stopWalking(false);
          pet.inScriptOverride = true;
          pet.isOutdoors = true;
          pet.state = 'walking';
          pet.statusLabel = 'Pushing out through cat flap for garden chase! 🌿';
          callbacks.setCatFlapOpen?.(-1);
          callbacks.playSound?.('cat_flap');
          s.catFlapCloseTimer = 0.75;
          s.gardenChasePhase = 'pushing_out';
          return false;
        }
        if (pet.path.length === 0 && !pet.onStairs && !pet.isJumping) {
          const fallback =
            findNearestUnoccupiedWalkableTile(grid, CAT_FLAP_IN_TILE, allAgents, pet.id, 2) ??
            CAT_FLAP_IN_TILE;
          pet.walkToTile(grid, fallback, 'Heading to cat flap for garden chase! 🌿', allAgents);
        }
        return false;
      };

      s.gardenChaseRajaOut = advanceExit(raja, s.gardenChaseRajaOut);
      // Strictly stagger Milo until Raja has completely cleared the cat flap onto the patio!
      if (s.gardenChaseRajaOut) {
        s.gardenChaseMiloOut = advanceExit(milo, s.gardenChaseMiloOut);
      }

      // First pet out trots smoothly toward West Lawn Entry while waiting for partner!
      if (s.gardenChaseRajaOut && !s.gardenChaseMiloOut) {
        glideOutdoorAroundHouse(raja, { x: -3.2, y: GRASS_Y, z: 3.6 }, 1.9, dt, 'ground');
      }

      if (s.gardenChaseRajaOut && s.gardenChaseMiloOut) {
        s.gardenChasePhase = 'chasing_lawn';
        s.gardenChaseHardTimeout = Math.max(26, s.gardenChaseTimer + 14);
        raja.speedMultiplier = 1.65;
        milo.speedMultiplier = 1.65;
        raja.triggerPlayLeap(0.36, 0.38);
        milo.triggerPlayLeap(0.32, 0.36);
      }
      return;
    }

    if (s.gardenChasePhase === 'chasing_lawn') {
      s.gardenChaseTimer -= dt;
      if (badWeather || s.gardenChaseTimer <= 0) {
        raja.speedMultiplier = 1.0;
        milo.speedMultiplier = 1.0;
        if (!badWeather) {
          raja.triggerPlayLeap(0.32, 0.38);
          milo.triggerPlayLeap(0.3, 0.36);
          callbacks.showBubble(
            'raja',
            '👼 Raja',
            RAJA_COLOR,
            `WHAT A GARDEN RACE!! (${s.gardenChaseRajaScore}–${s.gardenChaseMiloScore}) Back inside for treats!! 🌿🏆👼`,
            2.9
          );
          callbacks.showBubble(
            'milo',
            '🎀 Milo',
            MILO_COLOR,
            'YIP!! Best outdoor zoomies EVER!! Race you back through the flap!! 🌿🎀',
            2.8
          );
          callbacks.playSound?.('meow_raja');
          callbacks.playSound?.('bark_milo');
        }
        s.gardenChaseRajaIn = !raja.isOutdoors;
        s.gardenChaseMiloIn = !milo.isOutdoors;
        s.gardenChaseFlapReturnOwner = null;
        s.gardenChasePhase = 'returning_flap';
        s.gardenChaseHardTimeout = Math.max(28, Math.ceil(28 / minSpeedFactor));
        return;
      }

      raja.speedMultiplier = 1.65;
      milo.speedMultiplier = 1.65;

      const leader = s.gardenChaseLeaderId === 'raja' ? raja : milo;
      const chaser = s.gardenChaseLeaderId === 'raja' ? milo : raja;
      const targetPt = WEST_LAWN_CHASE_WAYPOINTS[s.gardenChaseWaypointIdx % WEST_LAWN_CHASE_WAYPOINTS.length];

      leader.state = 'walking';
      chaser.state = 'walking';
      leader.statusLabel = 'Leading the West Lawn chase! 🌿💨';
      chaser.statusLabel = `Chasing ${leader.displayName} across the lawn! 🌿⚡`;

      const leaderReached = glideOutdoorAroundHouse(
        leader,
        { x: targetPt.x, y: GRASS_Y, z: targetPt.z },
        2.65,
        dt,
        'ground'
      );
      if (leaderReached) {
        s.gardenChaseWaypointIdx = (s.gardenChaseWaypointIdx + 2) % WEST_LAWN_CHASE_WAYPOINTS.length;
      }

      // Chaser sprints directly after leader strictly via OutdoorWorldGraph (zero fence/furniture clipping!)
      glideOutdoorAroundHouse(
        chaser,
        { x: leader.position.x, y: GRASS_Y, z: leader.position.z },
        2.85,
        dt,
        'ground'
      );

      s.gardenChaseLeapTimer -= dt;
      if (s.gardenChaseLeapTimer <= 0) {
        raja.triggerPlayLeap(0.32, 0.36);
        milo.triggerPlayLeap(0.28, 0.34);
        s.gardenChaseLeapTimer = 1.15;
      }

      s.gardenChaseTagCooldown -= dt;
      const pairDist = Math.hypot(raja.position.x - milo.position.x, raja.position.z - milo.position.z);
      if (s.gardenChaseTagCooldown <= 0 && pairDist <= 0.9) {
        s.gardenChaseTagCooldown = 2.1;
        if (s.gardenChaseLeaderId === 'milo') {
          s.gardenChaseLeaderId = 'raja';
          s.gardenChaseRajaScore++;
          callbacks.showBubble('raja', '👼 Raja', RAJA_COLOR, 'TAG!! My turn to lead the lawn sprint!! 🌿⚡👼', 2.2);
          callbacks.playSound?.('meow_raja');
        } else {
          s.gardenChaseLeaderId = 'milo';
          s.gardenChaseMiloScore++;
          callbacks.showBubble('milo', '🎀 Milo', MILO_COLOR, 'YIP!! TAGGED YOU ON THE LAWN, RAJA!! 🌿🎀', 2.2);
          callbacks.playSound?.('bark_milo');
        }
        s.gardenChaseWaypointIdx = (s.gardenChaseWaypointIdx + 3) % WEST_LAWN_CHASE_WAYPOINTS.length;
      }
      return;
    }

    if (s.gardenChasePhase === 'returning_flap' || s.gardenChasePhase === 'pushing_in') {
      const advanceReturn = (
        petId: 'raja' | 'milo',
        pet: CharacterAgent,
        alreadyIn: boolean
      ): boolean => {
        if (alreadyIn || !pet.isOutdoors) return true;
        if (s.gardenChaseFlapReturnOwner === petId) {
          const inside = glideAgentToward(pet, CAT_FLAP_INSIDE_POS, 1.65, dt);
          if (inside) {
            pet.isOutdoors = false;
            pet.floor = 0;
            pet.position = { ...CAT_FLAP_INSIDE_POS };
            pet.state = 'idle';
            pet.speed = 0;
            pet.statusLabel = 'Back inside from garden chase! 🌿';
            s.gardenChaseFlapReturnOwner = null;
            s.gardenChasePhase = 'returning_flap';
            return true;
          }
          pet.state = 'walking';
          pet.statusLabel = 'Pushing back in through cat flap! 🌿';
          return false;
        }
        const atOuter = glideOutdoorAroundHouse(pet, CAT_FLAP_OUTSIDE_POS, 1.7, dt, 'ground');
        if (atOuter) {
          if (s.gardenChaseFlapReturnOwner !== null || s.isCatFlapBusy(petId)) {
            pet.state = 'idle';
            pet.speed = 0;
            pet.statusLabel = 'Waiting turn at the cat flap! 🌿';
            return false;
          }
          s.gardenChaseFlapReturnOwner = petId;
          s.gardenChasePhase = 'pushing_in';
          callbacks.setCatFlapOpen?.(1);
          callbacks.playSound?.('cat_flap');
          s.catFlapCloseTimer = 0.75;
          pet.state = 'walking';
          pet.statusLabel = 'Pushing back in through cat flap! 🌿';
          return false;
        }
        pet.state = 'walking';
        pet.statusLabel = 'Racing back to the cat flap! 🌿';
        return false;
      };

      s.gardenChaseRajaIn = advanceReturn('raja', raja, s.gardenChaseRajaIn);
      s.gardenChaseMiloIn = advanceReturn('milo', milo, s.gardenChaseMiloIn);

      if (s.gardenChaseRajaIn && s.gardenChaseMiloIn) {
        s.gardenChaseCooldown = sampleRoutineCooldown('gardenChase', 0.35);
        this.teardownOutdoorRajaMiloChase(agents, callbacks);
      }
    }
  }

  teardownOutdoorRajaMiloChase(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    const s = this.state;
    const { raja, milo } = agents;
    const wasActive = s.gardenChasePhase !== 'idle';

    for (const pet of [raja, milo]) {
      pet.speedMultiplier = 1.0;
      if (pet.isOutdoors && (wasActive || s.leases.isOwnedBy(pet, 'garden_chase'))) {
        pet.isOutdoors = false;
        pet.floor = 0;
        pet.position = { ...CAT_FLAP_INSIDE_POS };
        pet.state = 'idle';
        pet.speed = 0;
      }
    }

    s.gardenChasePhase = 'idle';
    s.gardenChaseTimer = 0;
    s.gardenChaseHardTimeout = 0;
    s.gardenChaseRajaOut = false;
    s.gardenChaseMiloOut = false;
    s.gardenChaseRajaIn = false;
    s.gardenChaseMiloIn = false;
    s.gardenChaseFlapReturnOwner = null;

    if (wasActive) {
      callbacks.setCatFlapOpen?.(0);
      if (!s.leases.release(raja, 'garden_chase') && !s.leases.hasLease(raja)) {
        raja.releaseScriptSafely();
      }
      if (!s.leases.release(milo, 'garden_chase') && !s.leases.hasLease(milo)) {
        milo.releaseScriptSafely();
      }
    }
  }
}
