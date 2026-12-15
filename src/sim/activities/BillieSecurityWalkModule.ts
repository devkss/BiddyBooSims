import {
  getRoomAtTile,
  tileToWorld,
  type RoomId,
  type TileCoord,
} from '../../config/houseLayout';
import {
  getSimConfig,
  isRoutineAutoEnabled,
  sampleRoutineCooldown,
  scaledDuration,
} from '../../config/simConfig';
import type { TimeOfDay, WeatherKind } from '../../dialogue/types';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { findNearestUnoccupiedWalkableTile } from '../Occupancy';
import type { TabletopPropManager } from '../TabletopPropManager';
import type { WorldRegistry } from '../WorldRegistry';
import { glideAgentToward, glideOutdoorAroundHouse } from './OutdoorNavigationHelper';
import {
  CAT_FLAP_IN_TILE,
  CAT_FLAP_INSIDE_POS,
  CAT_FLAP_OUTSIDE_POS,
  GRASS_Y,
  SW_KITCHEN_CORNER_GATE,
  WEST_LAWN_ENTRY_GATE,
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityState,
} from './types';

interface IndoorPatrolStop {
  room: RoomId;
  label: string;
  tile: TileCoord;
  clearLine: string;
}

interface OutdoorPatrolWaypoint {
  pos: { x: number; y: number; z: number };
  scan: boolean;
  label?: string;
  line?: string;
}

const INDOOR_PATROL_STOPS: ReadonlyArray<IndoorPatrolStop> = [
  {
    room: 'kitchen',
    label: 'Kitchen',
    tile: { floor: 0, x: 5, z: 5 },
    clearLine: 'Kitchen clear — bowls and counters secure. 🛡️',
  },
  {
    room: 'living_room',
    label: 'Living Room',
    tile: { floor: 0, x: 17, z: 5 },
    clearLine: 'Living Room clear. All quiet on patrol. 🛡️',
  },
  {
    room: 'bedroom_1',
    label: 'Bedroom 1',
    tile: { floor: 1, x: 19, z: 3 },
    clearLine: 'Upstairs bedroom clear — cosy and secure. 🛡️',
  },
  {
    room: 'bathroom',
    label: 'Bathroom',
    tile: { floor: 1, x: 3, z: 4 },
    clearLine: 'Bathroom clear — loo roll intact! 🛡️',
  },
];

// Cleanly obstacle-free perimeter loop: Back Patio -> West Lawn -> South Lawn -> Footpath -> Open Front Gate -> Front Garden -> Back out Front Gate -> Back Patio
// Strictly stays outside the Front-Garden South brick wall (Z=6.86, X:12.55..15.10) and East wall south of gate (X=15.08, Z:2.38..6.88)!
const OUTDOOR_PATROL_WAYPOINTS: ReadonlyArray<OutdoorPatrolWaypoint> = [
  { pos: SW_KITCHEN_CORNER_GATE, scan: false },
  { pos: WEST_LAWN_ENTRY_GATE, scan: false },
  {
    pos: { x: -4.4, y: GRASS_Y, z: 3.2 },
    scan: true,
    label: 'Scanning West Garden & Lawn 🛡️',
    line: 'Back garden & lawn clear — no ginger trespassers! 🛡️',
  },
  { pos: WEST_LAWN_ENTRY_GATE, scan: false },
  { pos: SW_KITCHEN_CORNER_GATE, scan: false },
  { pos: { x: 4.32, y: GRASS_Y, z: 7.65 }, scan: false },
  { pos: { x: 13.15, y: GRASS_Y, z: 7.65 }, scan: false },
  { pos: { x: 15.75, y: GRASS_Y, z: 7.65 }, scan: false }, // East past South brick wall onto footpath
  { pos: { x: 15.75, y: GRASS_Y, z: 1.55 }, scan: false }, // North along footpath to open Front Gate
  { pos: { x: 14.35, y: GRASS_Y, z: 1.55 }, scan: false }, // Through open wooden Front Gate
  {
    pos: { x: 13.85, y: GRASS_Y, z: 2.2 },
    scan: true,
    label: 'Checking Front Garden & Driveway 🛡️',
    line: 'Front garden & driveway clear! House perimeter secure. 🛡️',
  },
  { pos: { x: 14.35, y: GRASS_Y, z: 1.55 }, scan: false }, // Exit back through open Front Gate
  { pos: { x: 15.75, y: GRASS_Y, z: 1.55 }, scan: false }, // Onto footpath outside gate
  { pos: { x: 15.75, y: GRASS_Y, z: 7.65 }, scan: false }, // South along footpath clear of East brick wall
  { pos: { x: 13.15, y: GRASS_Y, z: 7.65 }, scan: false }, // West clear of South brick wall
  { pos: { x: 4.32, y: GRASS_Y, z: 7.65 }, scan: false },
];

const BILLIE_COLOR = '#334155';
const BILLIE_LABEL = '👼 Billie';

/**
 * Billie's regular room-by-room & garden perimeter Security Walk patrol (V2.50).
 * Inspects Kitchen, Living Room, Bedroom 1 & Bathroom — calling out knocked tabletop props
 * or Raja's shredded bathroom loo roll — then loops the West Lawn & Front Verge via the
 * Back Door cat flap during clear daytime weather.
 */
export class BillieSecurityWalkModule {
  constructor(private readonly state: ActivityState) {}

  private isBillieBusyElsewhere(): boolean {
    const s = this.state;
    if (s.gingerIntruderPhase !== 'idle') return true;
    if (s.catFlapTrips.has('billie')) return true;
    if (s.bellyPhase !== 'idle' && (s.bellyPetId === 'billie' || s.bellyHelperId === 'billie')) {
      return true;
    }
    if (s.tugPhase !== 'idle' && s.tugPartnerId === 'billie') return true;
    if (s.guardPhase !== 'idle' && s.guardThief?.id === 'billie') return true;
    return false;
  }

  triggerBillieSecurityWalk(
    grid: NavGrid,
    _registry: WorldRegistry,
    _props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    weather: WeatherKind = 'clear',
    timeOfDay: TimeOfDay = 'afternoon',
    allowNapping = true
  ): boolean {
    const s = this.state;
    const { billie } = agents;
    if (s.billieSecurityPhase !== 'idle') return false;
    if (
      billie.isOutdoors ||
      billie.onStairs ||
      billie.inScriptOverride ||
      billie.inFreeformMotion ||
      billie.isJumping ||
      this.isBillieBusyElsewhere()
    ) {
      return false;
    }
    if (!allowNapping && billie.state === 'napping') return false;

    if (
      !s.leases.tryAcquire(billie, {
        ownerId: 'billie_security_walk',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownSecurityWalk(agents, callbacks, grid),
      })
    ) {
      return false;
    }

    if (billie.getActiveSlot()) billie.vacateActiveSlot(grid, allAgents);

    s.billieSecurityStopIdx = 0;
    s.billieSecurityGardenIdx = 0;
    s.billieSecurityIncludeGarden = weather === 'clear' && timeOfDay !== 'night';
    s.billieSecurityTimer = 0;
    s.billieSecurityRepathRetries = 0;
    const cfg = getSimConfig();
    const paceFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.billie, cfg.global.actionTempo));
    s.billieSecurityHardTimeout = Math.ceil(145 / paceFactor);
    s.billieSecurityPhase = 'walking_indoor';
    billie.isSecurityMode = false;
    billie.speedMultiplier = 1.0;

    if (!this.dispatchIndoorStop(grid, billie, allAgents)) {
      this.teardownSecurityWalk(agents, callbacks, grid);
      return false;
    }

    callbacks.showBubble(
      'billie',
      BILLIE_LABEL,
      BILLIE_COLOR,
      'Beginning house security round... checking every room. 🛡️',
      2.8
    );
    callbacks.playSound?.('meow_billie');
    return true;
  }

  private dispatchIndoorStop(
    grid: NavGrid,
    billie: CharacterAgent,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    const stop = INDOOR_PATROL_STOPS[this.state.billieSecurityStopIdx];
    if (!stop) return false;
    const target =
      findNearestUnoccupiedWalkableTile(grid, stop.tile, allAgents, billie.id, 3) ?? stop.tile;
    return billie.walkToTile(
      grid,
      target,
      `Security patrol: ${stop.label} 🛡️`,
      allAgents
    );
  }

  private inspectCurrentRoom(
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const { billie } = agents;
    const stop = INDOOR_PATROL_STOPS[s.billieSecurityStopIdx];
    if (!stop) return;

    const knockedInRoom = props.getKnocked().filter((p) => {
      const parent = props.getParentObject(registry, p.surfaceDefId);
      const room = parent
        ? getRoomAtTile(parent.floor, parent.x, parent.z)
        : p.surfaceDefId === 'kitchen_right_return'
          ? 'kitchen'
          : 'living_room';
      return room === stop.room;
    });

    if (stop.room === 'bathroom' && s.rajaTpMessAmount > 0.05) {
      billie.isSecurityMode = true;
      billie.statusLabel = 'SECURITY ALERT: Bathroom loo roll shredded! 🧻🛡️';
      callbacks.showBubble(
        'billie',
        BILLIE_LABEL,
        BILLIE_COLOR,
        'SECURITY ALERT: Bathroom loo roll shredded everywhere! Suspect: Raja!! 🧻🛡️',
        3.6
      );
      callbacks.playSound?.('meow_billie');
      return;
    }

    if (knockedInRoom.length > 0) {
      const first = knockedInRoom[0];
      billie.isSecurityMode = true;
      billie.statusLabel = `Inspecting knocked ${first.label}! 🛡️`;
      callbacks.showBubble(
        'billie',
        BILLIE_LABEL,
        BILLIE_COLOR,
        `HMPH! Someone knocked the ${first.label} onto the floor in the ${stop.label}... Raja!! 🛡️`,
        3.5
      );
      callbacks.playSound?.('meow_billie');
      return;
    }

    billie.isSecurityMode = false;
    billie.statusLabel = `${stop.label} clear 🛡️`;
    callbacks.showBubble('billie', BILLIE_LABEL, BILLIE_COLOR, stop.clearLine, 2.8);
  }

  teardownSecurityWalk(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const s = this.state;
    const { billie } = agents;
    if (s.billieSecurityPhase === 'idle') return;

    s.billieSecurityPhase = 'idle';
    s.billieSecurityTimer = 0;
    s.billieSecurityHardTimeout = 0;
    s.billieSecurityStopIdx = 0;
    s.billieSecurityGardenIdx = 0;
    s.billieSecurityIncludeGarden = false;
    s.billieSecurityRepathRetries = 0;

    billie.isSecurityMode = false;
    billie.speedMultiplier = 1.0;

    if (billie.isOutdoors) {
      billie.isOutdoors = false;
      billie.floor = 0;
      const safeIndoor = grid
        ? tileToWorld(CAT_FLAP_IN_TILE.x, CAT_FLAP_IN_TILE.z, 0)
        : CAT_FLAP_INSIDE_POS;
      billie.position = { x: safeIndoor.x, y: 0, z: safeIndoor.z };
      if (s.catFlapTrips.size === 0) {
        callbacks.setCatFlapOpen?.(0);
      }
    }

    billie.releaseScriptSafely();
    s.leases.release(billie, 'billie_security_walk');
  }

  private finishSecurityWalkCleanly(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    includedGarden: boolean
  ): void {
    const s = this.state;
    const { billie } = agents;
    s.billieSecurityPhase = 'idle';
    s.billieSecurityTimer = 0;
    s.billieSecurityHardTimeout = 0;
    s.billieSecurityStopIdx = 0;
    s.billieSecurityGardenIdx = 0;
    s.billieSecurityIncludeGarden = false;
    s.billieSecurityRepathRetries = 0;
    s.billieSecurityCooldown = sampleRoutineCooldown('billieSecurityWalk', 1.2);

    billie.isSecurityMode = false;
    billie.speedMultiplier = 1.0;
    billie.isOutdoors = false;
    billie.releaseScriptSafely();
    s.leases.release(billie, 'billie_security_walk');

    callbacks.showBubble(
      'billie',
      BILLIE_LABEL,
      BILLIE_COLOR,
      includedGarden
        ? 'Security walk complete — house and gardens all secure. 🛡️'
        : 'Indoor security walk complete — all rooms checked. 🛡️',
      3.0
    );
  }

  updateBillieSecurityWalk(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    allowAuto: boolean,
    timeOfDay: TimeOfDay,
    weather: WeatherKind,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const { billie } = agents;

    if (s.billieSecurityPhase === 'idle') {
      if (
        allowAuto &&
        isRoutineAutoEnabled('billieSecurityWalk') &&
        s.billieSecurityCooldown <= 0 &&
        timeOfDay !== 'night' &&
        !s.isAgentReservedForManual('billie')
      ) {
        const started = this.triggerBillieSecurityWalk(
          grid,
          registry,
          props,
          agents,
          allAgents,
          callbacks,
          weather,
          timeOfDay,
          false
        );
        if (!started) {
          s.billieSecurityCooldown = 18;
        }
      }
      return;
    }

    // Emergency Ginger Intruder always takes precedence over routine patrol!
    if (s.gingerIntruderPhase !== 'idle') {
      this.teardownSecurityWalk(agents, callbacks, grid);
      return;
    }

    s.billieSecurityHardTimeout -= dt;
    if (s.billieSecurityHardTimeout <= 0) {
      this.teardownSecurityWalk(agents, callbacks, grid);
      return;
    }

    const scanSec = scaledDuration(1.5);

    if (s.billieSecurityPhase === 'walking_indoor') {
      if (!billie.onStairs && billie.state !== 'walking') {
        const stop = INDOOR_PATROL_STOPS[s.billieSecurityStopIdx];
        const arrivedInRoom =
          stop && !billie.onStairs && billie.floor === stop.tile.floor && billie.currentRoom === stop.room;
        if (!arrivedInRoom) {
          if (s.billieSecurityRepathRetries < 3) {
            s.billieSecurityRepathRetries++;
            if (this.dispatchIndoorStop(grid, billie, allAgents)) return;
          }
          // Never declare an unreached room clear — advance cleanly to the next stop!
          s.billieSecurityRepathRetries = 0;
          s.billieSecurityStopIdx++;
          if (s.billieSecurityStopIdx < INDOOR_PATROL_STOPS.length) {
            if (!this.dispatchIndoorStop(grid, billie, allAgents)) {
              this.finishSecurityWalkCleanly(agents, callbacks, false);
            }
            return;
          }
          this.finishSecurityWalkCleanly(agents, callbacks, false);
          return;
        }
        s.billieSecurityRepathRetries = 0;
        s.billieSecurityPhase = 'scanning_room';
        s.billieSecurityTimer = 0;
        billie.state = 'idle';
        this.inspectCurrentRoom(registry, props, agents, callbacks);
      }
      return;
    }

    if (s.billieSecurityPhase === 'scanning_room') {
      s.billieSecurityTimer += dt;
      billie.yaw += Math.sin(s.billieSecurityTimer * 3.8) * 1.15 * dt;
      if (s.billieSecurityTimer >= scanSec) {
        billie.isSecurityMode = false;
        s.billieSecurityStopIdx++;
        if (s.billieSecurityStopIdx < INDOOR_PATROL_STOPS.length) {
          s.billieSecurityPhase = 'walking_indoor';
          s.billieSecurityRepathRetries = 0;
          if (!this.dispatchIndoorStop(grid, billie, allAgents)) {
            this.teardownSecurityWalk(agents, callbacks, grid);
          }
          return;
        }

        // Re-check live weather/time before heading outdoors through the cat flap!
        const canGoOut = s.billieSecurityIncludeGarden && weather === 'clear' && timeOfDay !== 'night';
        if (!canGoOut) {
          this.finishSecurityWalkCleanly(agents, callbacks, false);
          return;
        }

        const approach =
          findNearestUnoccupiedWalkableTile(grid, CAT_FLAP_IN_TILE, allAgents, billie.id, 2) ??
          CAT_FLAP_IN_TILE;
        if (
          !billie.walkToTile(
            grid,
            approach,
            'Heading to Back Door cat flap for garden patrol 🛡️',
            allAgents
          )
        ) {
          this.finishSecurityWalkCleanly(agents, callbacks, false);
          return;
        }
        s.billieSecurityPhase = 'to_flap_out';
        s.billieSecurityRepathRetries = 0;
      }
      return;
    }

    if (s.billieSecurityPhase === 'to_flap_out') {
      if (!billie.onStairs && billie.state !== 'walking') {
        if (billie.floor !== 0 || billie.currentRoom !== 'kitchen') {
          if (s.billieSecurityRepathRetries < 3) {
            s.billieSecurityRepathRetries++;
            const approach =
              findNearestUnoccupiedWalkableTile(grid, CAT_FLAP_IN_TILE, allAgents, billie.id, 2) ??
              CAT_FLAP_IN_TILE;
            if (billie.walkToTile(grid, approach, 'Heading to cat flap 🛡️', allAgents)) return;
          }
          this.finishSecurityWalkCleanly(agents, callbacks, false);
          return;
        }

        // Wait politely if another cat is actively pushing through the shared Back Door cat flap
        const flapBusy = [...s.catFlapTrips.values()].some(
          (t) => t.phase === 'pushing_out' || t.phase === 'pushing_in'
        );
        if (flapBusy) return;

        billie.inScriptOverride = true;
        billie.stopWalking(false);
        billie.statusLabel = 'Pushing out cat flap for garden patrol 🛡️';
        billie.state = 'walking';
        billie.speed = billie.maxSpeed * 0.9;
        billie.isOutdoors = true;
        billie.position = { ...CAT_FLAP_INSIDE_POS };
        callbacks.setCatFlapOpen?.(-1);
        callbacks.playSound?.('cat_flap');
        s.catFlapCloseTimer = 0.85;
        s.billieSecurityPhase = 'pushing_out';
      }
      return;
    }

    if (s.billieSecurityPhase === 'pushing_out') {
      const done = glideAgentToward(billie, CAT_FLAP_OUTSIDE_POS, billie.maxSpeed * 0.95, dt);
      if (done) {
        s.billieSecurityPhase = 'patrolling_garden';
        s.billieSecurityGardenIdx = 0;
        billie.speedMultiplier = 1.15;
        billie.statusLabel = 'Patrolling West Garden & perimeter 🛡️';
      }
      return;
    }

    if (s.billieSecurityPhase === 'patrolling_garden') {
      // Mid-walk rain or nightfall cuts the garden loop short safely without crossing brick walls!
      if (s.billieSecurityIncludeGarden && (weather !== 'clear' || timeOfDay === 'night')) {
        s.billieSecurityIncludeGarden = false;
        callbacks.showBubble(
          'billie',
          BILLIE_LABEL,
          BILLIE_COLOR,
          weather !== 'clear'
            ? 'Rain starting — wrapping up garden patrol and heading inside! 🛡️'
            : 'Getting dark — wrapping up garden patrol and heading inside! 🛡️',
          2.8
        );
        if (billie.position.x < 5.0) {
          s.billieSecurityPhase = 'to_flap_in';
          billie.statusLabel = 'Heading back inside from garden 🛡️';
          return;
        }
        if (billie.position.z < 6.8) {
          s.billieSecurityGardenIdx = billie.position.x >= 15.3 ? 12 : 11;
        } else {
          s.billieSecurityGardenIdx = 15;
        }
      }

      if (!s.billieSecurityIncludeGarden && s.billieSecurityGardenIdx === 5) {
        s.billieSecurityPhase = 'to_flap_in';
        billie.statusLabel = 'Returning to Back Door cat flap 🛡️';
        return;
      }

      const wp = OUTDOOR_PATROL_WAYPOINTS[s.billieSecurityGardenIdx];
      if (!wp) {
        s.billieSecurityPhase = 'to_flap_in';
        billie.statusLabel = 'Returning to Back Door cat flap 🛡️';
        return;
      }
      billie.state = 'walking';
      const moveSpeed = billie.maxSpeed * billie.speedMultiplier;
      const reached = glideOutdoorAroundHouse(billie, wp.pos, moveSpeed, dt);
      if (reached) {
        if (wp.scan && s.billieSecurityIncludeGarden) {
          s.billieSecurityPhase = 'scanning_garden';
          s.billieSecurityTimer = 0;
          billie.state = 'idle';
          billie.speed = 0;
          billie.statusLabel = wp.label ?? 'Scanning garden perimeter 🛡️';
          if (wp.line) {
            callbacks.showBubble('billie', BILLIE_LABEL, BILLIE_COLOR, wp.line, 3.0);
          }
        } else {
          s.billieSecurityGardenIdx++;
        }
      }
      return;
    }

    if (s.billieSecurityPhase === 'scanning_garden') {
      if (weather !== 'clear' || timeOfDay === 'night') {
        s.billieSecurityIncludeGarden = false;
        s.billieSecurityPhase = 'patrolling_garden';
        return;
      }
      s.billieSecurityTimer += dt;
      billie.yaw += Math.sin(s.billieSecurityTimer * 3.5) * 1.1 * dt;
      if (s.billieSecurityTimer >= scaledDuration(1.25)) {
        s.billieSecurityGardenIdx++;
        if (s.billieSecurityGardenIdx < OUTDOOR_PATROL_WAYPOINTS.length) {
          s.billieSecurityPhase = 'patrolling_garden';
          billie.statusLabel = 'Patrolling garden perimeter 🛡️';
        } else {
          s.billieSecurityPhase = 'to_flap_in';
          billie.statusLabel = 'Returning to Back Door cat flap 🛡️';
        }
      }
      return;
    }

    if (s.billieSecurityPhase === 'to_flap_in') {
      billie.state = 'walking';
      const moveSpeed = billie.maxSpeed * billie.speedMultiplier;
      const reached = glideOutdoorAroundHouse(billie, CAT_FLAP_OUTSIDE_POS, moveSpeed, dt);
      if (reached) {
        const flapBusy = [...s.catFlapTrips.values()].some(
          (t) => t.phase === 'pushing_out' || t.phase === 'pushing_in'
        );
        if (flapBusy) return;
        callbacks.setCatFlapOpen?.(1);
        callbacks.playSound?.('cat_flap');
        s.catFlapCloseTimer = 0.85;
        s.billieSecurityPhase = 'pushing_in';
        billie.statusLabel = 'Slipping back inside through cat flap 🛡️';
      }
      return;
    }

    if (s.billieSecurityPhase === 'pushing_in') {
      const done = glideAgentToward(billie, CAT_FLAP_INSIDE_POS, billie.maxSpeed * 0.95, dt);
      if (done) {
        billie.floor = 0;
        billie.position = { x: CAT_FLAP_INSIDE_POS.x, y: 0, z: CAT_FLAP_INSIDE_POS.z };
        this.finishSecurityWalkCleanly(agents, callbacks, true);
      }
    }
  }
}
