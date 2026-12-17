import { tileToWorld, type TileCoord } from '../../config/houseLayout';
import {
  getSimConfig,
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
  scaledDuration,
} from '../../config/simConfig';
import type { TimeOfDay } from '../../dialogue/types';
import { LACY_PARCEL_STACK_DEFAULT_POS } from '../../render/models/lacyParcel';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { findNearestUnoccupiedWalkableTile } from '../Occupancy';
import { simRandom } from '../rng';
import type { WorldRegistry } from '../WorldRegistry';
import { glideAgentToward } from './OutdoorNavigationHelper';
import {
  GRASS_Y,
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityState,
} from './types';

export const MAX_LACY_PARCELS = 3;

const LACY_PARCEL_LEASE = 'lacy_parcel_collection';
const LACY_BILLIE_CAMEO_LEASE = 'lacy_parcel_billie_inspection';

const FRONT_DOOR_INDOOR_TILE: TileCoord = { floor: 0, x: 24, z: 1 };
const FRONT_DOOR_INDOOR_POS = { x: 12.18, y: 0, z: 0.96 };
const FRONT_DOOR_OUTDOOR_POS = { x: 13.08, y: GRASS_Y + 0.06, z: 1.0 };

/**
 * Obstacle-free Southbound waypoints from Front Door doorstep -> charcoal slate stepping stones ->
 * open wooden Front Gate -> weathered British street pavement -> South street edge toward No. 33!
 * Strictly stays inside open gate opening (`z = 1.55..1.62`) & pavement (`x = 16.05`), clear of
 * low brick walls, wheelie bins, and the parked Alpine White BMW 335i (`x = 17.45..19.65`).
 */
export const LACY_PARCEL_SOUTH_ROUTE: ReadonlyArray<{ x: number; y: number; z: number }> = [
  { x: 14.48, y: GRASS_Y + 0.06, z: 1.55 },
  { x: 15.72, y: GRASS_Y + 0.065, z: 1.62 },
  { x: 16.05, y: GRASS_Y + 0.065, z: 7.6 },
  { x: 16.05, y: GRASS_Y + 0.065, z: 14.2 },
];

export const LACY_PARCEL_NORTH_ROUTE: ReadonlyArray<{ x: number; y: number; z: number }> = [
  { x: 16.05, y: GRASS_Y + 0.065, z: 7.6 },
  { x: 15.72, y: GRASS_Y + 0.065, z: 1.62 },
  { x: 14.48, y: GRASS_Y + 0.06, z: 1.55 },
  FRONT_DOOR_OUTDOOR_POS,
];

function buildLaceySmsLine(recipientName: string): string {
  const templates = [
    `📱 Lacey (Text): "Hey ${recipientName}! Courier just dropped a parcel on my doorstep — any chance you could grab it for me? 🌷📦"`,
    `📱 Lacey (Text): "Hi ${recipientName}! My delivery arrived early while I’m out — could you pop it inside yours for me? 🙏📦"`,
    `📱 Lacey (Text): "${recipientName}!! DPD left a box by my front door — lifesaver if you can tuck it inside till Hope or I pop over! 💐📦"`,
  ];
  return templates[Math.floor(simRandom() * templates.length)];
}

const KANDY_REPLY_LINES: readonly string[] = [
  'No worries Lacey, grabbing it off your doorstep now! 👍📱',
  'On it, Lacey! Popping down the pavement to rescue your parcel! 📱🏃',
  'Consider it sorted, Lacey — I’ll keep it safe by our front door! 📦✨',
];

const BILLIE_INSPECTION_LINES: readonly string[] = [
  'Package scanned. Zero catnip contraband detected. Perimeter secure. 🛡️📦',
  'Parcel stack sniffed & cleared by Security Commander Billie. Proceed. 🛡️🐾',
  'Cardboard structural integrity: 10/10. Might sit on it later. 🛡️📦',
];

function getSpeakerMeta(agent: CharacterAgent): { label: string; color: string } {
  if (agent.id === 'kandy') return { label: '👓 Kandy', color: '#d97706' };
  return { label: `🧑 ${agent.displayName}`, color: '#38bdf8' };
}

/**
 * Modular V2.65 Director handling **Collect Lacy's Package** for any `species === 'human'` actor:
 * 1. Incoming SMS text notification chime (`phone_text_chime`) + Lacy message -> pull out phone & text reply
 * 2. Walk to Front Door -> open door -> step outside across charcoal stepping stones & open front gate
 * 3. Stroll South down the extended British pavement past the parked BMW to `Z = 14.2m`
 * 4. Smoothly vanish off-street (`offStreetHidden = true`) while picking up parcel from Lacy's No. 33 doorstep
 * 5. Reappear cradling the sculpted 3D cardboard courier box (`lacy_parcel` + `carry_parcel`), walk North back inside
 * 6. Bend smoothly (`place_parcel`) to stack up to **3 visible 3D parcels** at the open NE hallway corner `(24, 0)`
 *    (with automatic Build Mode fallback!) + **Officer Billie Parcel Security Inspection** cameo!
 */
export class LacyParcelModule {
  private walkRetries = 0;

  constructor(private readonly state: ActivityState) {}

  isAgentInLacyParcel(agentId: string): boolean {
    const s = this.state;
    return (
      (s.lacyParcelPhase !== 'idle' && s.lacyParcelAgent?.id === agentId) ||
      (s.lacyBillieCameoPhase !== 'idle' && agentId === 'billie')
    );
  }

  /** True while the parcel runner is physically outside on the front pavement / stepping through Front Door. */
  isRunnerOutdoors(): boolean {
    const p = this.state.lacyParcelPhase;
    return (
      p === 'stepping_out' ||
      p === 'walk_south_pavement' ||
      p === 'away_at_lacy' ||
      p === 'walk_north_pavement' ||
      p === 'stepping_in'
    );
  }

  private resolveDropSpot(
    grid: NavGrid,
    allAgents: readonly CharacterAgent[],
    actorId: string
  ): { dropPos: { x: number; y: number; z: number }; approachTile: TileCoord } {
    // Primary iconic UK hallway spot: open NE corner `(24, 0)` right beside the Front Door!
    if (grid.isWalkable(0, 24, 0)) {
      return {
        dropPos: { ...LACY_PARCEL_STACK_DEFAULT_POS },
        approachTile:
          findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 24, z: 1 }, allAgents, actorId, 2) ??
          { floor: 0, x: 24, z: 1 },
      };
    }
    // Graceful Build Mode fallback if the player placed furniture on `(24, 0)`
    const altTile =
      findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 23, z: 1 }, allAgents, actorId, 3) ??
      grid.findNearestWalkable({ floor: 0, x: 23, z: 1 }, 4) ?? { floor: 0, x: 23, z: 2 };
    const altWorld = tileToWorld(altTile.x, altTile.z, 0);
    const app =
      findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: Math.max(10, altTile.x - 1), z: altTile.z }, allAgents, actorId, 2) ??
      altTile;
    return {
      dropPos: { x: altWorld.x, y: 0, z: altWorld.z },
      approachTile: app,
    };
  }

  releaseBillieCameo(
    agents: ActivityAgents,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    const wasActive = s.lacyBillieCameoPhase !== 'idle';
    s.lacyBillieCameoPhase = 'idle';
    s.lacyBillieCameoTimer = 0;
    s.lacyBillieCameoSpoken = false;
    if (wasActive && agents.billie) {
      const billie = agents.billie;
      if (s.gingerIntruderPhase === 'idle' && s.billieSecurityPhase === 'idle') {
        billie.isSecurityMode = false;
      }
      if (billie.inScriptOverride) {
        billie.releaseScriptSafely();
      }
      if (grid && allAgents) {
        billie.vacateActiveSlot(grid, allAgents);
      }
      s.leases.release(billie, LACY_BILLIE_CAMEO_LEASE);
      billie.statusLabel = 'Chilling';
    }
  }

  teardownLacyParcel(
    agents: ActivityAgents,
    callbacks?: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[],
    releaseBillie = true
  ): void {
    const s = this.state;
    const person = s.lacyParcelAgent;
    if (releaseBillie) {
      this.releaseBillieCameo(agents, grid, allAgents);
    }

    const hadPhase = s.lacyParcelPhase !== 'idle';
    s.lacyParcelPhase = 'idle';
    s.lacyParcelAgent = null;
    s.lacyParcelTimer = 0;
    s.lacyParcelHardTimeout = 0;
    s.lacyParcelWaypointIdx = 0;
    this.walkRetries = 0;

    // Close Front Door cleanly unless Queen Rani Door Service owns the Front Door!
    if (hadPhase && !(s.doorPhase !== 'idle' && s.activeDoor === 'front')) {
      callbacks?.setDoorOpen('front', false);
    }

    if (person) {
      person.offStreetHidden = false;
      if (
        person.kandyAction === 'phone_pull_out' ||
        person.kandyAction === 'phone_doom_scroll' ||
        person.kandyAction === 'phone_put_away' ||
        person.kandyAction === 'carry_parcel' ||
        person.kandyAction === 'place_parcel'
      ) {
        person.kandyAction = 'none';
      }
      if (person.carriedItem === 'smartphone' || person.carriedItem === 'lacy_parcel') {
        person.carriedItem = 'none';
      }
      if (person.isOutdoors) {
        person.isOutdoors = false;
        person.floor = 0;
        const safeTile =
          grid && allAgents
            ? findNearestUnoccupiedWalkableTile(grid, FRONT_DOOR_INDOOR_TILE, allAgents, person.id, 3) ??
              FRONT_DOOR_INDOOR_TILE
            : FRONT_DOOR_INDOOR_TILE;
        const safePos = tileToWorld(safeTile.x, safeTile.z, 0);
        person.position = { ...safePos };
        person.yaw = -Math.PI / 2;
      }
      if (person.inScriptOverride) {
        person.releaseScriptSafely();
      }
      if (grid && allAgents) {
        person.vacateActiveSlot(grid, allAgents);
      }
      s.leases.release(person, LACY_PARCEL_LEASE);
      person.statusLabel = 'Chilling';
    }
  }

  /**
   * Simulates Lacy or Hope coming over to collect the stacked parcels, resetting `lacyParcelCount` to `0`!
   */
  clearLacyParcelStack(callbacks?: ActivityCallbacks, silent = false): number {
    const s = this.state;
    const prev = s.lacyParcelCount;
    s.lacyParcelCount = 0;
    s.lacyParcelDropPos = null;
    callbacks?.setLacyParcelStackVFX?.(0);
    if (!silent && prev > 0) {
      callbacks?.playSound?.('door_close');
      callbacks?.showBubble(
        'kandy',
        '📦 Lacey & Hope',
        '#ec4899',
        prev === 1
          ? 'Thanks a million Kandy — grabbed my parcel! See you soon! 💐📦'
          : `Thanks so much Kandy — collected all ${prev} parcels! Lifesaver! 💐📦`,
        3.8
      );
      recordSimTrace('routine', `📦 Cleared Lacey's parcel stack (${prev} parcel(s) collected)`);
    }
    return prev;
  }

  triggerLacyParcelCollection(
    grid: NavGrid,
    _registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    opts?: { actor?: CharacterAgent; force?: boolean }
  ): boolean {
    const s = this.state;
    const actor = opts?.actor ?? agents.kandy;
    if (!actor || actor.species !== 'human') return false;
    if (s.lacyParcelPhase !== 'idle') return false;
    if (s.lacyParcelCount >= MAX_LACY_PARCELS) return false;
    if (actor.isOutdoors || actor.onStairs || actor.inScriptOverride) return false;
    if (s.doorPhase !== 'idle' || s.gingerIntruderPhase !== 'idle') return false;

    if (
      !s.leases.tryAcquire(actor, {
        ownerId: LACY_PARCEL_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownLacyParcel(agents, callbacks, grid, allAgents),
      })
    ) {
      return false;
    }

    actor.vacateActiveSlot(grid, allAgents);
    actor.stopWalking(true);
    actor.inScriptOverride = true;
    actor.state = 'standing_use';
    actor.carriedItem = 'smartphone';
    actor.kandyAction = 'phone_pull_out';
    actor.statusLabel = 'Reading text from Lacey 📱';

    s.lacyParcelAgent = actor;
    s.lacyParcelPhase = 'phone_pull_out';
    s.lacyParcelTimer = scaledDuration(0.9, 0.45);
    s.lacyParcelHardTimeout = 60;
    s.lacyParcelWaypointIdx = 0;
    this.walkRetries = 0;

    callbacks.playSound?.('phone_text_chime');
    const smsLine = buildLaceySmsLine(actor.displayName);
    callbacks.showBubble(actor.id, '📱 Lacey (SMS)', '#ec4899', smsLine, 3.6);
    recordSimTrace(
      'routine',
      `📦 ${actor.displayName} received Lacey parcel text (${s.lacyParcelCount}/${MAX_LACY_PARCELS})`
    );
    return true;
  }

  private maybeStartBillieParcelInspection(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    dropPos: { x: number; y: number; z: number }
  ): void {
    const s = this.state;
    const billie = agents.billie;
    if (
      !billie ||
      s.lacyBillieCameoPhase !== 'idle' ||
      billie.isOutdoors ||
      billie.onStairs ||
      billie.floor !== 0 ||
      billie.inScriptOverride ||
      billie.state === 'napping' ||
      s.isAgentReservedForManual('billie')
    ) {
      return;
    }
    if (
      !s.leases.tryAcquire(billie, {
        ownerId: LACY_BILLIE_CAMEO_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.releaseBillieCameo(agents, grid, allAgents),
      })
    ) {
      return;
    }
    const targetTile =
      findNearestUnoccupiedWalkableTile(
        grid,
        { floor: 0, x: 23, z: 1 },
        allAgents,
        'billie',
        3
      ) ?? { floor: 0, x: 23, z: 1 };
    billie.vacateActiveSlot(grid, allAgents);
    billie.inScriptOverride = true;
    if (!billie.walkToTile(grid, targetTile, 'Inspecting Lacey’s parcel stack 🛡️📦', allAgents)) {
      billie.inScriptOverride = false;
      s.leases.release(billie, LACY_BILLIE_CAMEO_LEASE);
      return;
    }
    s.lacyBillieCameoPhase = 'approaching';
    s.lacyBillieCameoTimer = 10.0;
    s.lacyBillieCameoSpoken = false;
    s.lacyParcelDropPos = { ...dropPos };
  }

  private updateBillieParcelCameo(
    dt: number,
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    if (s.lacyBillieCameoPhase === 'idle') return;
    const billie = agents.billie;
    if (!billie || billie.isOutdoors) {
      this.releaseBillieCameo(agents, grid, allAgents);
      return;
    }
    s.lacyBillieCameoTimer -= dt;
    if (s.lacyBillieCameoTimer <= 0) {
      this.releaseBillieCameo(agents, grid, allAgents);
      return;
    }
    if (s.lacyBillieCameoPhase === 'approaching') {
      if (billie.onStairs || billie.path.length > 0) return;
      const lookPos = s.lacyParcelDropPos ?? LACY_PARCEL_STACK_DEFAULT_POS;
      billie.yaw = Math.atan2(lookPos.x - billie.position.x, lookPos.z - billie.position.z);
      billie.state = 'standing_use';
      billie.isSecurityMode = true;
      billie.statusLabel = 'Scanning Lacey’s parcel stack 🛡️📦';
      s.lacyBillieCameoPhase = 'inspecting';
      s.lacyBillieCameoTimer = scaledDuration(2.6, 1.2);
      if (!s.lacyBillieCameoSpoken) {
        s.lacyBillieCameoSpoken = true;
        const line =
          BILLIE_INSPECTION_LINES[Math.floor(simRandom() * BILLIE_INSPECTION_LINES.length)];
        callbacks.showBubble('billie', '🛡️ Billie', '#60a5fa', line, 3.6);
        callbacks.playSound?.('meow_billie');
      }
    }
  }

  update(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    allowAutonomy: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    this.updateBillieParcelCameo(dt, grid, agents, allAgents, callbacks);

    if (s.lacyParcelPhase !== 'idle') {
      const person = s.lacyParcelAgent;
      if (!person) {
        this.teardownLacyParcel(agents, callbacks, grid, allAgents);
        return;
      }

      s.lacyParcelHardTimeout -= dt;
      if (s.lacyParcelHardTimeout <= 0) {
        this.teardownLacyParcel(agents, callbacks, grid, allAgents);
        return;
      }

      const walkSpeed = Math.max(
        0.75,
        person.maxSpeed * (getSimConfig().characterSpeeds[person.id as keyof ReturnType<typeof getSimConfig>['characterSpeeds']] ?? 1.0)
      );

      if (s.lacyParcelPhase === 'phone_pull_out') {
        s.lacyParcelTimer -= dt;
        if (s.lacyParcelTimer <= 0) {
          s.lacyParcelPhase = 'phone_reply';
          s.lacyParcelTimer = scaledDuration(1.75, 0.75);
          person.kandyAction = 'phone_doom_scroll';
          person.statusLabel = 'Replying to Lacey’s text 📱';
          const speaker = getSpeakerMeta(person);
          const reply = KANDY_REPLY_LINES[Math.floor(simRandom() * KANDY_REPLY_LINES.length)];
          callbacks.showBubble(person.id, speaker.label, speaker.color, reply, 3.2);
        }
        return;
      }

      if (s.lacyParcelPhase === 'phone_reply') {
        s.lacyParcelTimer -= dt;
        if (s.lacyParcelTimer <= 0) {
          s.lacyParcelPhase = 'phone_put_away';
          s.lacyParcelTimer = scaledDuration(0.7, 0.35);
          person.kandyAction = 'phone_put_away';
          person.statusLabel = 'Pocketing phone 📱';
        }
        return;
      }

      if (s.lacyParcelPhase === 'phone_put_away') {
        s.lacyParcelTimer -= dt;
        if (s.lacyParcelTimer <= 0) {
          person.kandyAction = 'none';
          person.carriedItem = 'none';
          const doorTile =
            findNearestUnoccupiedWalkableTile(grid, FRONT_DOOR_INDOOR_TILE, allAgents, person.id, 2) ??
            FRONT_DOOR_INDOOR_TILE;
          if (!person.walkToTile(grid, doorTile, 'Heading to Front Door for Lacey’s parcel 📦', allAgents)) {
            this.teardownLacyParcel(agents, callbacks, grid, allAgents);
            return;
          }
          s.lacyParcelPhase = 'to_front_door_out';
          s.lacyParcelHardTimeout = 45;
          this.walkRetries = 0;
        }
        return;
      }

      if (s.lacyParcelPhase === 'to_front_door_out') {
        if (person.onStairs || person.path.length > 0) return;
        const dist = Math.hypot(
          person.position.x - FRONT_DOOR_INDOOR_POS.x,
          person.position.z - FRONT_DOOR_INDOOR_POS.z
        );
        if (person.floor !== 0 || dist > 1.75) {
          if (this.walkRetries < 2) {
            this.walkRetries++;
            const retry =
              findNearestUnoccupiedWalkableTile(grid, FRONT_DOOR_INDOOR_TILE, allAgents, person.id, 2) ??
              FRONT_DOOR_INDOOR_TILE;
            if (person.walkToTile(grid, retry, 'Heading to Front Door for Lacey’s parcel 📦', allAgents)) {
              return;
            }
          }
          this.teardownLacyParcel(agents, callbacks, grid, allAgents);
          return;
        }
        // Upgrade lease to `LOCK_PRIORITY.door` while outside on the street so casual routines cannot hijack!
        s.leases.tryAcquire(person, {
          ownerId: LACY_PARCEL_LEASE,
          priority: LOCK_PRIORITY.door,
          onPreempt: () => this.teardownLacyParcel(agents, callbacks, grid, allAgents),
        });
        callbacks.setDoorOpen('front', true);
        callbacks.playSound?.('door_open');
        person.isOutdoors = true;
        person.state = 'walking';
        person.statusLabel = 'Stepping out Front Door for Lacey’s parcel 🚪';
        s.lacyParcelPhase = 'stepping_out';
        s.lacyParcelHardTimeout = 45;
        return;
      }

      if (s.lacyParcelPhase === 'stepping_out') {
        person.state = 'walking';
        if (glideAgentToward(person, FRONT_DOOR_OUTDOOR_POS, walkSpeed * 0.92, dt)) {
          if (!(s.doorPhase !== 'idle' && s.activeDoor === 'front')) {
            callbacks.setDoorOpen('front', false);
            callbacks.playSound?.('door_close');
          }
          s.lacyParcelPhase = 'walk_south_pavement';
          s.lacyParcelWaypointIdx = 0;
          person.statusLabel = 'Walking South to Lacey’s doorstep 📦';
        }
        return;
      }

      if (s.lacyParcelPhase === 'walk_south_pavement') {
        const wp = LACY_PARCEL_SOUTH_ROUTE[s.lacyParcelWaypointIdx];
        if (!wp) {
          s.lacyParcelPhase = 'away_at_lacy';
          s.lacyParcelTimer = scaledDuration(getSimConfig().durations.lacyParcelAwaySec, 0.8);
          person.offStreetHidden = true;
          person.state = 'idle';
          person.speed = 0;
          person.statusLabel = 'Grabbing parcel from Lacey’s doorstep (No. 33) 📦';
          return;
        }
        person.state = 'walking';
        if (glideAgentToward(person, wp, walkSpeed, dt)) {
          s.lacyParcelWaypointIdx++;
        }
        return;
      }

      if (s.lacyParcelPhase === 'away_at_lacy') {
        s.lacyParcelTimer -= dt;
        person.offStreetHidden = true;
        if (s.lacyParcelTimer <= 0) {
          person.offStreetHidden = false;
          person.carriedItem = 'lacy_parcel';
          person.kandyAction = 'carry_parcel';
          person.yaw = Math.PI; // Facing North back up the street!
          person.state = 'walking';
          person.statusLabel = 'Carrying Lacey’s parcel back up the street 📦';
          s.lacyParcelPhase = 'walk_north_pavement';
          s.lacyParcelWaypointIdx = 0;
          s.lacyParcelHardTimeout = 45;
          callbacks.playSound?.('item_pickup');
          const speaker = getSpeakerMeta(person);
          callbacks.showBubble(
            person.id,
            speaker.label,
            speaker.color,
            'Got Lacey’s parcel safe & sound — bit weighty, wonder what she ordered! 📦😄',
            3.4
          );
        }
        return;
      }

      if (s.lacyParcelPhase === 'walk_north_pavement') {
        const wp = LACY_PARCEL_NORTH_ROUTE[s.lacyParcelWaypointIdx];
        if (!wp) {
          callbacks.setDoorOpen('front', true);
          callbacks.playSound?.('door_open');
          s.lacyParcelPhase = 'stepping_in';
          person.statusLabel = 'Bringing Lacey’s parcel inside Front Door 📦';
          return;
        }
        person.state = 'walking';
        if (glideAgentToward(person, wp, walkSpeed * 0.92, dt)) {
          s.lacyParcelWaypointIdx++;
        }
        return;
      }

      if (s.lacyParcelPhase === 'stepping_in') {
        person.state = 'walking';
        if (glideAgentToward(person, FRONT_DOOR_INDOOR_POS, walkSpeed * 0.88, dt)) {
          person.isOutdoors = false;
          person.floor = 0;
          if (!(s.doorPhase !== 'idle' && s.activeDoor === 'front')) {
            callbacks.setDoorOpen('front', false);
            callbacks.playSound?.('door_close');
          }
          // Retain `LOCK_PRIORITY.door` until the carried parcel is safely stacked on the hallway floor!
          const spot = this.resolveDropSpot(grid, allAgents, person.id);
          s.lacyParcelDropPos = { ...spot.dropPos };
          const distToDrop = Math.hypot(
            person.position.x - spot.dropPos.x,
            person.position.z - spot.dropPos.z
          );
          if (distToDrop <= 0.95) {
            this.enterPlacingParcel(person);
          } else if (
            person.walkToTile(
              grid,
              spot.approachTile,
              'Stacking Lacey’s parcel inside Front Door 📦',
              allAgents
            )
          ) {
            s.lacyParcelPhase = 'to_parcel_stack';
            s.lacyParcelHardTimeout = 20;
          } else {
            this.enterPlacingParcel(person);
          }
        }
        return;
      }

      if (s.lacyParcelPhase === 'to_parcel_stack') {
        if (person.onStairs || person.path.length > 0) return;
        this.enterPlacingParcel(person);
        return;
      }

      if (s.lacyParcelPhase === 'placing_parcel') {
        s.lacyParcelTimer -= dt;
        if (s.lacyParcelTimer <= 0.55 && person.carriedItem === 'lacy_parcel') {
          person.carriedItem = 'none';
          const dropPos = s.lacyParcelDropPos ?? LACY_PARCEL_STACK_DEFAULT_POS;
          s.lacyParcelCount = Math.min(MAX_LACY_PARCELS, s.lacyParcelCount + 1);
          callbacks.setLacyParcelStackVFX?.(s.lacyParcelCount, dropPos);
          callbacks.playSound?.('parcel_set_down');

          const speaker = getSpeakerMeta(person);
          const stackLine =
            s.lacyParcelCount === 1
              ? 'Popped Lacey’s parcel safely inside the front door for her! 📦✨'
              : s.lacyParcelCount === 2
                ? 'Parcel number two neatly stacked for Lacey & Hope! 📦📦'
                : 'Three parcels stacked by the door — practically running a post office for Lacey now! 😂📦📦📦';
          callbacks.showBubble(person.id, speaker.label, speaker.color, stackLine, 3.6);
          recordSimTrace(
            'routine',
            `📦 ${person.displayName} stacked Lacey's parcel (${s.lacyParcelCount}/${MAX_LACY_PARCELS})`
          );
          this.maybeStartBillieParcelInspection(grid, agents, allAgents, dropPos);
        }
        if (s.lacyParcelTimer <= 0) {
          s.lacyParcelCooldown = sampleRoutineCooldown('lacyParcel', 0.9);
          // Keep Officer Billie's independent parcel sniff-inspection running after Kandy finishes!
          this.teardownLacyParcel(agents, callbacks, grid, allAgents, false);
        }
      }
      return;
    }

    // Autonomous Daytime Lacy Parcel Collection (only when stack < 3 & daytime!)
    if (!allowAutonomy || timeOfDay === 'night' || timeOfDay === 'evening') return;
    if (!isRoutineAutoEnabled('lacyParcel')) return;
    if (s.lacyParcelCount >= MAX_LACY_PARCELS) return;

    s.lacyParcelCooldown -= dt;
    if (s.lacyParcelCooldown <= 0) {
      if (
        !s.isAgentReservedForManual('kandy') &&
        this.triggerLacyParcelCollection(grid, registry, agents, allAgents, callbacks, {
          actor: agents.kandy,
        })
      ) {
        s.lacyParcelCooldown = sampleRoutineCooldown('lacyParcel', 0.9);
      } else {
        s.lacyParcelCooldown = 20 + simRandom() * 14;
      }
    }
  }

  private enterPlacingParcel(person: CharacterAgent): void {
    const s = this.state;
    const dropPos = s.lacyParcelDropPos ?? LACY_PARCEL_STACK_DEFAULT_POS;
    person.yaw = Math.atan2(dropPos.x - person.position.x, dropPos.z - person.position.z);
    person.state = 'standing_use';
    person.kandyAction = 'place_parcel';
    person.statusLabel = 'Stacking Lacey’s parcel by Front Door 📦';
    s.lacyParcelPhase = 'placing_parcel';
    s.lacyParcelTimer = scaledDuration(1.25, 0.55);
    s.lacyParcelHardTimeout = 14;
  }
}
