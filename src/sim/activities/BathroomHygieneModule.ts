import { FLOOR_HEIGHT } from '../../config/houseLayout';
import {
  getHumanOutfitSpec,
  pickContextualWardrobeOutfit,
} from '../../config/outfits';
import type { IntruderWitnessId } from '../../dialogue/routineComments';
import {
  getSimConfig,
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
  scaledDuration,
} from '../../config/simConfig';
import type { TimeOfDay } from '../../dialogue/types';
import type { CharacterAgent } from '../CharacterAgent';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { NavGrid } from '../NavGrid';
import { findNearestUnoccupiedWalkableTile, getSlotOccupant } from '../Occupancy';
import { simRandom } from '../rng';
import type { PlacedObject, WorldRegistry } from '../WorldRegistry';
import type {
  ActivityAgents,
  ActivityCallbacks,
  ActivityHost,
  ActivityState,
  BathroomSinkHygieneMode,
} from './types';

const SINK_HYGIENE_LEASE = 'bathroom_sink_hygiene';
const SHOWER_ROUTINE_LEASE = 'bathroom_over_bath_shower';

const SHOWER_SINGING_LINES: readonly string[] = [
  '🎵 Glory, glory Man United… oh, hot water’s lovely today! 🚿🎶',
  '🎵 Singing in the steam! Acoustics in this bathroom are Grammy-worthy! 🚿🎤',
  '🎵 Don’t stop me nowww — scrub-a-dub! 🚿✨',
  '🎵 Nothing beats a proper hot shower and fresh clobber! 🚿🧼',
];

function getSpeakerMeta(agent: CharacterAgent): { label: string; color: string } {
  if (agent.id === 'kandy') return { label: '👓 Kandy', color: '#d97706' };
  return { label: `🧑 ${agent.displayName}`, color: '#38bdf8' };
}

/**
 * Computes the exact world standing spot & facing yaw directly underneath the `1.94m` chrome
 * overhead shower head inside `bathtub` (`4 x 2` tiles), respecting any Build Mode rotation (`0/90/180/270`).
 */
export function computeBathtubShowerPose(
  tub: PlacedObject,
  registry: WorldRegistry
): { x: number; y: number; z: number; yaw: number; tubCenter: { x: number; y: number; z: number } } {
  const tubCenter = registry.getWorldCenter(tub);
  const rad = (-tub.rotation * Math.PI) / 180;
  // Local cavity spot inside the curved glass shower screen (`lx = +0.44m`, `lz = 0.0m`, floor `y = +0.22m`)
  const lx = 0.44;
  const lz = 0.0;
  const wx = tubCenter.x + lx * Math.cos(rad) + lz * Math.sin(rad);
  const wz = tubCenter.z - lx * Math.sin(rad) + lz * Math.cos(rad);
  // Face the `+X` chrome shower head & control valve plate cleanly
  const yaw = Math.PI / 2 + rad;
  return {
    x: wx,
    y: tubCenter.y + 0.22,
    z: wz,
    yaw,
    tubCenter,
  };
}

/**
 * Modular V2.63 Director handling Upstairs Bathroom Personal Hygiene for all `species === 'human'` actors:
 * 1. **Wash Face & Brush Teeth (`bathroom_sink_1`)**: uses live `setBathroomTapVFX` + held sculpted `toothbrush` prop + `wash_face`/`brush_teeth` poses while preserving Queen Rani's Magic Mirror & Toilet contention!
 * 2. **Over-Bath Shower (`bathtub_1`)**: steps inside the tub directly under the `1.94m` shower head with `'shower_bare'` + dense 36-tile animated **Sims Pixel Privacy Blur** + sparkling falling spray & rising steam VFX (`0` PointLights!) + joyful shower singing + brisk Sims 360° spin-change into fresh clothes + Bedroom 1 Washing Basket hamper toss (with `postGym` flag ready for M6 Gym Routine auto-chaining!).
 */
export class BathroomHygieneModule {
  constructor(
    private readonly state: ActivityState,
    private readonly host: ActivityHost
  ) {}

  private findBathroomSink(registry: WorldRegistry): PlacedObject | undefined {
    return registry.getAll().find((o) => o.def.defId === 'bathroom_sink');
  }

  private findBathtub(registry: WorldRegistry): PlacedObject | undefined {
    return registry.getAll().find((o) => o.def.defId === 'bathtub');
  }

  private findWashingBasket(registry: WorldRegistry): PlacedObject | undefined {
    return registry.getAll().find((o) => o.def.defId === 'washing_basket');
  }

  /** True when the upstairs bathroom is actively occupied by Toilet, Sink Hygiene, Shower, or Rani's Magic Mirror. */
  isBathroomBusy(): boolean {
    const s = this.state;
    return (
      s.toiletPhase !== 'idle' ||
      s.sinkHygienePhase !== 'idle' ||
      s.showerPhase !== 'idle' ||
      s.raniMirrorPhase !== 'idle'
    );
  }

  /** True while `agentId` is privately inside the shower (uninterruptible by casual routines or Rani Door Service). */
  isAgentInShowerPrivacy(agentId: string): boolean {
    const s = this.state;
    return (
      s.showerAgent?.id === agentId &&
      (s.showerPhase === 'entering_tub' ||
        s.showerPhase === 'showering' ||
        s.showerPhase === 'exiting_tub')
    );
  }

  isAgentInBathroomHygiene(agentId: string): boolean {
    const s = this.state;
    return (
      (s.sinkHygienePhase !== 'idle' && s.sinkHygieneAgent?.id === agentId) ||
      (s.showerPhase !== 'idle' && s.showerAgent?.id === agentId)
    );
  }

  private isAgentBusyElsewhere(
    person: CharacterAgent,
    agents: ActivityAgents,
    allowActiveQuirk: boolean
  ): boolean {
    const s = this.state;
    if (person.isOutdoors || person.onStairs || person.inFreeformMotion || person.isJumping) {
      return true;
    }
    if (person.id === 'kandy' && (s.toiletPhase !== 'idle' || s.doorPhase !== 'idle')) {
      return true;
    }
    if (s.gingerIntruderPhase !== 'idle' && s.kitchenRefugees.has(person.id as IntruderWitnessId)) return true;
    if (
      s.wardrobeChangePhase !== 'idle' && s.wardrobeChangeAgent === person
    ) return true;
    if (s.bedSheetPhase !== 'idle' && s.bedSheetAgent === person) return true;
    if (s.laundryRunPhase !== 'idle' && s.laundryRunAgent === person) return true;
    if (s.sinkHygienePhase !== 'idle' && s.sinkHygieneAgent === person) return true;
    if (s.showerPhase !== 'idle' && s.showerAgent === person) return true;
    if (person.inScriptOverride && !allowActiveQuirk) return true;
    if (!allowActiveQuirk && s.leases.hasLease(person)) return true;
    if (person === agents.kandy && s.pausedMeal) return true;
    return false;
  }

  private yieldActiveHumanQuirkIfNeeded(person: CharacterAgent): void {
    const s = this.state;
    if (s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === person) {
      this.host.teardownHumanQuirk();
    }
  }

  // ==================== 1. WASH FACE & BRUSH TEETH (`bathroom_sink_1`) ====================

  triggerBathroomSinkHygiene(
    mode: BathroomSinkHygieneMode,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    actor?: CharacterAgent
  ): boolean {
    const s = this.state;
    const person = actor ?? agents.kandy;
    if (person.species !== 'human') return false;
    if (this.isBathroomBusy()) return false;
    const activeQuirk = s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === person;
    if (this.isAgentBusyElsewhere(person, agents, activeQuirk)) return false;

    const sink = this.findBathroomSink(registry);
    if (!sink) return false;
    const sinkSlot = registry.resolveSlots(sink, 'human')[0];
    if (!sinkSlot || getSlotOccupant(sinkSlot, allAgents, person.id, true)) return false;

    this.yieldActiveHumanQuirkIfNeeded(person);

    if (
      !s.leases.tryAcquire(person, {
        ownerId: SINK_HYGIENE_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownSinkHygiene(callbacks, grid, allAgents),
      })
    ) {
      return false;
    }

    if (person.getActiveSlot()) {
      person.vacateActiveSlot(grid, allAgents);
    }
    const approach =
      findNearestUnoccupiedWalkableTile(grid, sinkSlot.approachTile, allAgents, person.id, 2) ??
      sinkSlot.approachTile;
    const statusText =
      mode === 'wash_face'
        ? 'Heading to Bathroom Sink to wash face 💦'
        : mode === 'brush_teeth'
          ? 'Heading to Bathroom Sink to brush teeth 🪥'
          : 'Heading upstairs to freshen up 🧼🪥';
    if (!person.walkToTile(grid, approach, statusText, allAgents)) {
      s.leases.release(person, SINK_HYGIENE_LEASE);
      return false;
    }

    s.sinkHygienePhase = 'to_sink';
    s.sinkHygieneMode = mode;
    s.sinkHygieneAgent = person;
    s.sinkHygieneTimer = 0;
    s.sinkHygieneSfxTimer = 0;
    s.sinkHygieneHardTimeout = 42;
    person.inScriptOverride = true;
    recordSimTrace('routine', `🪥 ${person.displayName} started Bathroom Sink Hygiene (${mode})`);
    return true;
  }

  teardownSinkHygiene(
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    const person = s.sinkHygieneAgent;
    if (s.sinkHygienePhase !== 'idle') {
      // Only shut bathroom tap off if Toilet wash-hands isn't owning the tap
      if (s.toiletPhase === 'idle') {
        callbacks.setBathroomTapVFX?.(false);
      }
    }
    if (person) {
      if (person.kandyAction === 'wash_face' || person.kandyAction === 'brush_teeth') {
        person.kandyAction = 'none';
      }
      if (person.carriedItem === 'toothbrush') {
        person.carriedItem = 'none';
      }
      if (person.getActiveSlot() && grid) {
        person.vacateActiveSlot(grid, allAgents);
      }
      const released = s.leases.release(person, SINK_HYGIENE_LEASE, {
        stopWalk: true,
        resetStateToIdle: true,
      });
      if (!released && !s.leases.hasLease(person)) {
        person.releaseScriptSafely({ stopWalk: true, resetStateToIdle: true });
      }
      if (person.state === 'walking') {
        person.stopWalking(true);
      }
      person.inScriptOverride = false;
      person.statusLabel = 'Chilling';
    }
    s.sinkHygienePhase = 'idle';
    s.sinkHygieneAgent = null;
    s.sinkHygieneTimer = 0;
    s.sinkHygieneSfxTimer = 0;
    s.sinkHygieneHardTimeout = 0;
    this.sinkWalkRetries = 0;
  }

  private sinkWalkRetries = 0;
  private showerWalkRetries = 0;

  private updateSinkHygieneState(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    if (s.sinkHygienePhase === 'idle') return;
    const person = s.sinkHygieneAgent;
    s.sinkHygieneHardTimeout -= dt;
    if (!person || s.sinkHygieneHardTimeout <= 0 || person.isOutdoors) {
      this.teardownSinkHygiene(callbacks, grid, allAgents);
      return;
    }

    if (s.sinkHygienePhase === 'to_sink') {
      if (person.onStairs || person.path.length > 0) return;
      const sink = this.findBathroomSink(registry);
      const sinkSlot = sink ? registry.resolveSlots(sink, 'human')[0] : null;
      if (!sink || !sinkSlot || s.raniMirrorPhase !== 'idle') {
        this.teardownSinkHygiene(callbacks, grid, allAgents);
        return;
      }
      // Verify true physical arrival on Bathroom floor near vanity sink (never execute remotely if blocked!)
      const distToSink = Math.hypot(
        person.position.x - sinkSlot.anchorPos.x,
        person.position.z - sinkSlot.anchorPos.z
      );
      if (person.floor !== sink.floor || distToSink > 1.45) {
        if (this.sinkWalkRetries < 2) {
          this.sinkWalkRetries++;
          const retry =
            findNearestUnoccupiedWalkableTile(grid, sinkSlot.approachTile, allAgents, person.id, 2) ??
            sinkSlot.approachTile;
          if (person.walkToTile(grid, retry, 'Heading to Bathroom Sink 🧼', allAgents)) {
            return;
          }
        }
        this.teardownSinkHygiene(callbacks, grid, allAgents);
        return;
      }
      this.sinkWalkRetries = 0;
      person.position = { ...sinkSlot.anchorPos };
      person.speed = 0;
      person.yaw = sinkSlot.facingYaw;
      person.state = 'standing_use';
      const sinkCenter = registry.getWorldCenter(sink);
      callbacks.setBathroomTapVFX?.(true, sinkCenter, sink.rotation);
      callbacks.playSound?.('tap_running');
      const meta = getSpeakerMeta(person);

      if (s.sinkHygieneMode === 'wash_face' || s.sinkHygieneMode === 'both') {
        s.sinkHygienePhase = 'washing_face';
        s.sinkHygieneTimer = scaledDuration(3.6, 1.5);
        s.sinkHygieneSfxTimer = 0.7;
        person.kandyAction = 'wash_face';
        person.carriedItem = 'none';
        person.statusLabel = 'Washing face at Bathroom Sink 💦';
        callbacks.showBubble(
          person.id,
          meta.label,
          meta.color,
          'Ooh, splash of cold water wakes you right up! 💦✨',
          3.2
        );
      } else {
        this.enterBrushingTeethPhase(person, callbacks);
      }
      return;
    }

    if (s.sinkHygienePhase === 'washing_face') {
      s.sinkHygieneTimer -= dt;
      s.sinkHygieneSfxTimer -= dt;
      if (s.sinkHygieneSfxTimer <= 0) {
        callbacks.playSound?.('face_splash');
        s.sinkHygieneSfxTimer = 1.6;
      }
      if (s.sinkHygieneTimer <= 0) {
        if (s.sinkHygieneMode === 'both') {
          this.enterBrushingTeethPhase(person, callbacks);
        } else {
          if (s.toiletPhase === 'idle') callbacks.setBathroomTapVFX?.(false);
          s.sinkHygieneCooldown = sampleRoutineCooldown('bathroomSinkHygiene', 0.9);
          this.teardownSinkHygiene(callbacks, grid, allAgents);
        }
      }
      return;
    }

    if (s.sinkHygienePhase === 'brushing_teeth') {
      s.sinkHygieneTimer -= dt;
      s.sinkHygieneSfxTimer -= dt;
      if (s.sinkHygieneSfxTimer <= 0) {
        callbacks.playSound?.('brush_teeth');
        s.sinkHygieneSfxTimer = 1.45;
      }
      if (s.sinkHygieneTimer <= 0) {
        if (s.toiletPhase === 'idle') callbacks.setBathroomTapVFX?.(false);
        const meta = getSpeakerMeta(person);
        callbacks.showBubble(
          person.id,
          meta.label,
          meta.color,
          'Minty fresh pearly whites! Ready to face the cats! 🪥✨',
          3.0
        );
        s.sinkHygieneCooldown = sampleRoutineCooldown('bathroomSinkHygiene', 0.9);
        this.teardownSinkHygiene(callbacks, grid, allAgents);
      }
    }
  }

  private enterBrushingTeethPhase(
    person: CharacterAgent,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    s.sinkHygienePhase = 'brushing_teeth';
    s.sinkHygieneTimer = scaledDuration(4.8, 1.8);
    s.sinkHygieneSfxTimer = 0.5;
    person.state = 'standing_use';
    person.kandyAction = 'brush_teeth';
    person.carriedItem = 'toothbrush';
    person.statusLabel = 'Brushing teeth at Bathroom Sink 🪥';
    callbacks.playSound?.('brush_teeth');
    const meta = getSpeakerMeta(person);
    callbacks.showBubble(
      person.id,
      meta.label,
      meta.color,
      'Quick scrub — two minutes dentist’s orders! 🪥🫧',
      3.2
    );
  }

  // ==================== 2. OVER-BATH SHOWER (`bathtub_1` + SIMS PIXEL BLUR) ====================

  triggerShowerRoutine(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    opts?: { actor?: CharacterAgent; postGym?: boolean }
  ): boolean {
    const s = this.state;
    const person = opts?.actor ?? agents.kandy;
    if (person.species !== 'human') return false;
    if (this.isBathroomBusy()) return false;
    const activeQuirk = s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === person;
    if (this.isAgentBusyElsewhere(person, agents, activeQuirk)) return false;

    const tub = this.findBathtub(registry);
    if (!tub) return false;
    const tubSlot = registry.resolveSlots(tub, 'human')[0];
    if (!tubSlot || getSlotOccupant(tubSlot, allAgents, person.id, true)) return false;

    this.yieldActiveHumanQuirkIfNeeded(person);

    if (
      !s.leases.tryAcquire(person, {
        ownerId: SHOWER_ROUTINE_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownShowerRoutine(callbacks, grid, allAgents),
      })
    ) {
      return false;
    }

    if (person.getActiveSlot()) {
      person.vacateActiveSlot(grid, allAgents);
    }
    const approach =
      findNearestUnoccupiedWalkableTile(grid, tubSlot.approachTile, allAgents, person.id, 2) ??
      tubSlot.approachTile;
    const walkLabel = opts?.postGym
      ? 'Heading upstairs for a post-workout hot shower! 🚿💪'
      : 'Heading upstairs for a hot shower 🚿';
    if (!person.walkToTile(grid, approach, walkLabel, allAgents)) {
      s.leases.release(person, SHOWER_ROUTINE_LEASE);
      return false;
    }

    s.showerPhase = 'to_tub';
    s.showerAgent = person;
    s.showerPostGym = Boolean(opts?.postGym);
    s.showerPreviousOutfit =
      person.outfit === 'shower_bare' ? 'default_hoodie_jeans' : person.outfit;
    s.showerReturnPos = null;
    s.showerTimer = 0;
    s.showerSfxTimer = 0;
    s.showerSingDone = false;
    s.showerHardTimeout = 45;
    person.inScriptOverride = true;
    const meta = getSpeakerMeta(person);
    callbacks.showBubble(
      person.id,
      meta.label,
      meta.color,
      opts?.postGym
        ? 'Phew, great workout! Definitely earned a hot shower! 🚿💪'
        : 'Time for a nice hot shower upstairs! 🚿✨',
      3.4
    );
    recordSimTrace('routine', `🚿 ${person.displayName} heading upstairs for Over-Bath Shower`);
    return true;
  }

  teardownShowerRoutine(
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    const person = s.showerAgent;
    callbacks.setShowerVFX?.(false);
    if (person) {
      // Bulletproof invariant: NEVER leave anyone bare, privacy-blurred, or stranded in gym_shorts on interrupted post-gym shower!
      person.privacyBlur = false;
      if (
        person.outfit === 'shower_bare' ||
        (s.showerPostGym && person.outfit === 'gym_shorts')
      ) {
        const safePrev =
          s.showerPreviousOutfit &&
          s.showerPreviousOutfit !== 'shower_bare' &&
          s.showerPreviousOutfit !== 'gym_shorts'
            ? s.showerPreviousOutfit
            : s.gymPreviousOutfit &&
                s.gymPreviousOutfit !== 'shower_bare' &&
                s.gymPreviousOutfit !== 'gym_shorts'
              ? s.gymPreviousOutfit
              : 'default_hoodie_jeans';
        person.outfit = safePrev;
      }
      if (
        s.showerReturnPos &&
        (s.showerPhase === 'entering_tub' ||
          s.showerPhase === 'showering' ||
          s.showerPhase === 'exiting_tub' ||
          person.position.y > FLOOR_HEIGHT + 0.05)
      ) {
        person.position.x = s.showerReturnPos.x;
        person.position.y = FLOOR_HEIGHT;
        person.position.z = s.showerReturnPos.z;
        person.floor = 1;
      }
      if (
        person.kandyAction === 'take_shower' ||
        person.kandyAction === 'change_clothes_spin' ||
        person.kandyAction === 'toss_hamper'
      ) {
        person.kandyAction = 'none';
      }
      if (person.carriedItem === 'laundry_bundle') {
        person.carriedItem = 'none';
      }
      if (person.getActiveSlot() && grid) {
        person.vacateActiveSlot(grid, allAgents);
      }
      const released = s.leases.release(person, SHOWER_ROUTINE_LEASE, {
        stopWalk: true,
        resetStateToIdle: true,
      });
      if (!released && !s.leases.hasLease(person)) {
        person.releaseScriptSafely({ stopWalk: true, resetStateToIdle: true });
      }
      if (person.state === 'walking') {
        person.stopWalking(true);
      }
      person.inScriptOverride = false;
      person.statusLabel = 'Chilling';
    }
    s.showerPhase = 'idle';
    s.showerAgent = null;
    s.showerPostGym = false;
    s.showerReturnPos = null;
    s.showerTimer = 0;
    s.showerSfxTimer = 0;
    s.showerSingDone = false;
    s.showerHardTimeout = 0;
    this.showerWalkRetries = 0;
  }

  private flushPendingRaniDoorAfterShower(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const s = this.state;
    if (s.doorPhase === 'rani_waiting_return' || s.doorPhase === 'rani_outside') {
      this.host.summonKandyToLetRaniIn(grid, agents, allAgents, callbacks);
      return true;
    }
    if (s.pendingRaniDoorOut) {
      const pending = s.pendingRaniDoorOut;
      s.pendingRaniDoorOut = null;
      this.host.triggerRaniDoorService(
        grid,
        agents,
        allAgents,
        callbacks,
        pending.door,
        pending.activity,
        pending.seatId
      );
      return true;
    }
    return false;
  }

  private updateShowerState(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    if (s.showerPhase === 'idle') return;
    const person = s.showerAgent;
    s.showerHardTimeout -= dt;
    if (!person || s.showerHardTimeout <= 0 || person.isOutdoors) {
      this.teardownShowerRoutine(callbacks, grid, allAgents);
      return;
    }

    if (s.showerPhase === 'to_tub') {
      if (person.onStairs || person.path.length > 0) return;
      const tub = this.findBathtub(registry);
      const tubSlot = tub ? registry.resolveSlots(tub, 'human')[0] : null;
      if (!tub || !tubSlot || s.toiletPhase !== 'idle' || s.raniMirrorPhase !== 'idle') {
        this.teardownShowerRoutine(callbacks, grid, allAgents);
        return;
      }
      // Verify true physical arrival on Bathroom floor beside the bathtub (ZERO cross-floor teleport!)
      const distToTub = Math.hypot(
        person.position.x - tubSlot.anchorPos.x,
        person.position.z - tubSlot.anchorPos.z
      );
      if (person.floor !== tub.floor || distToTub > 1.55) {
        if (this.showerWalkRetries < 2) {
          this.showerWalkRetries++;
          const retry =
            findNearestUnoccupiedWalkableTile(grid, tubSlot.approachTile, allAgents, person.id, 2) ??
            tubSlot.approachTile;
          if (person.walkToTile(grid, retry, 'Heading upstairs for a hot shower 🚿', allAgents)) {
            return;
          }
        }
        this.teardownShowerRoutine(callbacks, grid, allAgents);
        return;
      }
      this.showerWalkRetries = 0;
      // Upgrade lease to bathroom privacy lock (`LOCK_PRIORITY.toilet`) once stepping into shower!
      s.leases.release(person, SHOWER_ROUTINE_LEASE);
      if (
        !s.leases.tryAcquire(person, {
          ownerId: SHOWER_ROUTINE_LEASE,
          priority: LOCK_PRIORITY.toilet,
          onPreempt: () => this.teardownShowerRoutine(callbacks, grid, allAgents),
        })
      ) {
        this.teardownShowerRoutine(callbacks, grid, allAgents);
        return;
      }

      s.showerReturnPos = {
        x: person.position.x,
        y: FLOOR_HEIGHT,
        z: person.position.z,
      };
      s.showerPreviousOutfit =
        person.outfit === 'shower_bare' ? 'default_hoodie_jeans' : person.outfit;
      s.showerPhase = 'entering_tub';
      s.showerTimer = scaledDuration(0.95, 0.45);
      s.showerHardTimeout = Math.max(36, scaledDuration(getSimConfig().durations.showerSec, 2.8) + 24);
      person.state = 'standing_use';
      person.kandyAction = 'change_clothes_spin';
      person.statusLabel = 'Stepping into the shower 🚿';
      callbacks.triggerOutfitChangePuff?.(person.position, person.floor);
      callbacks.playSound?.('clothes_whoosh');
      return;
    }

    if (s.showerPhase === 'entering_tub') {
      s.showerTimer -= dt;
      person.yaw += dt * Math.PI * 2.2;
      if (s.showerTimer <= 0.45 && !person.privacyBlur) {
        person.outfit = 'shower_bare';
        person.privacyBlur = true;
      }
      if (s.showerTimer <= 0) {
        const tub = this.findBathtub(registry);
        if (!tub) {
          this.teardownShowerRoutine(callbacks, grid, allAgents);
          return;
        }
        const pose = computeBathtubShowerPose(tub, registry);
        person.position.x = pose.x;
        person.position.y = pose.y;
        person.position.z = pose.z;
        person.floor = 1;
        person.yaw = pose.yaw;
        person.outfit = 'shower_bare';
        person.privacyBlur = true;
        person.state = 'standing_use';
        person.kandyAction = 'take_shower';
        person.statusLabel = 'Enjoying a hot shower 🚿🫧';
        const showerDur = scaledDuration(getSimConfig().durations.showerSec, 2.8);
        s.showerPhase = 'showering';
        s.showerTimer = showerDur;
        s.showerHardTimeout = Math.max(36, showerDur + 20);
        s.showerSfxTimer = 1.9;
        s.showerSingDone = false;
        callbacks.setShowerVFX?.(true, pose.tubCenter, tub.rotation);
        callbacks.playSound?.('shower_spray');
      }
      return;
    }

    if (s.showerPhase === 'showering') {
      s.showerTimer -= dt;
      s.showerSfxTimer -= dt;
      if (s.showerSfxTimer <= 0) {
        callbacks.playSound?.('shower_spray');
        s.showerSfxTimer = 2.0;
      }
      if (!s.showerSingDone && s.showerTimer <= scaledDuration(getSimConfig().durations.showerSec, 2.8) * 0.65) {
        s.showerSingDone = true;
        const meta = getSpeakerMeta(person);
        const line =
          SHOWER_SINGING_LINES[Math.floor(simRandom() * SHOWER_SINGING_LINES.length)];
        callbacks.showBubble(person.id, meta.label, meta.color, line, 4.0);
      }
      if (s.showerTimer <= 0) {
        callbacks.setShowerVFX?.(false);
        if (s.showerReturnPos) {
          person.position.x = s.showerReturnPos.x;
          person.position.y = FLOOR_HEIGHT;
          person.position.z = s.showerReturnPos.z;
        }
        s.showerPhase = 'exiting_tub';
        s.showerTimer = scaledDuration(1.15, 0.5);
        s.showerHardTimeout = Math.max(s.showerHardTimeout, 30);
        person.kandyAction = 'change_clothes_spin';
        person.statusLabel = 'Drying off & changing into fresh clothes ✨';
        callbacks.triggerOutfitChangePuff?.(person.position, person.floor);
        callbacks.playSound?.('clothes_whoosh');
      }
      return;
    }

    if (s.showerPhase === 'exiting_tub') {
      s.showerTimer -= dt;
      person.yaw += dt * Math.PI * 2.2;
      if (s.showerTimer <= 0.5 && person.privacyBlur) {
        const freshOutfit = pickContextualWardrobeOutfit(
          s.showerPreviousOutfit === 'gym_shorts' ? 'default_hoodie_jeans' : s.showerPreviousOutfit,
          timeOfDay
        );
        person.outfit = freshOutfit;
        person.privacyBlur = false;
        const spec = getHumanOutfitSpec(freshOutfit);
        const meta = getSpeakerMeta(person);
        callbacks.showBubble(
          person.id,
          meta.label,
          meta.color,
          `Squeaky clean & fresh ${spec.label}! Feeling brand new! 🚿✨`,
          3.4
        );
      }
      if (s.showerTimer <= 0) {
        person.kandyAction = 'none';
        person.privacyBlur = false;
        if (person.outfit === 'shower_bare') {
          person.outfit = pickContextualWardrobeOutfit(s.showerPreviousOutfit, timeOfDay);
        }
        // Lightweight fun cameo: nearby upstairs cat remarks on the steamy bathroom!
        this.maybeShowShowerSteamCatRemark(agents, callbacks);

        // If Queen Rani was waiting outside/inside while Kandy showered, sprint straight to her door NOW!
        if (
          person.id === 'kandy' &&
          (s.doorPhase === 'rani_waiting_return' ||
            s.doorPhase === 'rani_outside' ||
            Boolean(s.pendingRaniDoorOut))
        ) {
          this.host.addDirtyLaundryItem(
            s.showerPostGym ? 'gym_shorts' : 'worn_outfit',
            callbacks
          );
          s.showerCooldown = sampleRoutineCooldown('showerRoutine', 0.9);
          this.teardownShowerRoutine(callbacks, grid, allAgents);
          this.flushPendingRaniDoorAfterShower(grid, agents, allAgents, callbacks);
          return;
        }

        // Downgrade lease back to casual for the optional Bedroom 1 Washing Basket hamper toss!
        s.leases.release(person, SHOWER_ROUTINE_LEASE);
        const basket = this.findWashingBasket(registry);
        const bSlot = basket ? registry.resolveSlots(basket, 'human')[0] : null;
        if (
          basket &&
          bSlot &&
          s.leases.tryAcquire(person, {
            ownerId: SHOWER_ROUTINE_LEASE,
            priority: LOCK_PRIORITY.casual,
            onPreempt: () => this.teardownShowerRoutine(callbacks, grid, allAgents),
          })
        ) {
          const approach =
            findNearestUnoccupiedWalkableTile(grid, bSlot.approachTile, allAgents, person.id, 2) ??
            bSlot.approachTile;
          person.carriedItem = 'laundry_bundle';
          if (
            person.walkToTile(
              grid,
              approach,
              'Dropping worn clothes in Washing Basket 🧺',
              allAgents
            )
          ) {
            s.showerPhase = 'to_hamper';
            s.showerHardTimeout = 28;
            this.showerWalkRetries = 0;
            return;
          }
          person.carriedItem = 'none';
        }
        // Graceful completion if Washing Basket deleted or unreachable
        s.showerCooldown = sampleRoutineCooldown('showerRoutine', 0.9);
        this.teardownShowerRoutine(callbacks, grid, allAgents);
      }
      return;
    }

    if (s.showerPhase === 'to_hamper') {
      if (person.onStairs || person.path.length > 0) return;
      const basket = this.findWashingBasket(registry);
      const bSlot = basket ? registry.resolveSlots(basket, 'human')[0] : null;
      if (!basket || !bSlot) {
        this.teardownShowerRoutine(callbacks, grid, allAgents);
        return;
      }
      const distToBasket = Math.hypot(
        person.position.x - bSlot.anchorPos.x,
        person.position.z - bSlot.anchorPos.z
      );
      if (person.floor !== basket.floor || distToBasket > 1.55) {
        if (this.showerWalkRetries < 2) {
          this.showerWalkRetries++;
          const retry =
            findNearestUnoccupiedWalkableTile(grid, bSlot.approachTile, allAgents, person.id, 2) ??
            bSlot.approachTile;
          if (
            person.walkToTile(grid, retry, 'Dropping worn clothes in Washing Basket 🧺', allAgents)
          ) {
            return;
          }
        }
        this.teardownShowerRoutine(callbacks, grid, allAgents);
        return;
      }
      this.showerWalkRetries = 0;
      person.yaw = bSlot.facingYaw;
      s.showerPhase = 'tossing_hamper';
      s.showerTimer = scaledDuration(1.3, 0.5);
      person.state = 'standing_use';
      person.kandyAction = 'toss_hamper';
      person.statusLabel = 'Tossing worn clothes in Washing Basket 🧺';
      return;
    }

    if (s.showerPhase === 'tossing_hamper') {
      s.showerTimer -= dt;
      if (s.showerTimer <= 0.45 && person.carriedItem === 'laundry_bundle') {
        person.carriedItem = 'none';
        this.host.addDirtyLaundryItem(
          s.showerPostGym ? 'gym_shorts' : 'worn_outfit',
          callbacks
        );
        callbacks.playSound?.('item_drop');
      }
      if (s.showerTimer <= 0) {
        s.showerCooldown = sampleRoutineCooldown('showerRoutine', 0.9);
        this.teardownShowerRoutine(callbacks, grid, allAgents);
      }
    }
  }

  private maybeShowShowerSteamCatRemark(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks
  ): void {
    const candidates: Array<{ id: 'raja' | 'billie'; label: string; color: string; line: string }> = [
      {
        id: 'raja',
        label: '😇 Raja',
        color: '#f59e0b',
        line: 'Whoa, Kandy turned the bathroom into a tropical sauna again! 💨🐾',
      },
      {
        id: 'billie',
        label: '🛡️ Billie',
        color: '#60a5fa',
        line: 'Steam visibility down to 10%. Bathroom perimeter remains secure. 🛡️💨',
      },
    ];
    for (const c of candidates) {
      const cat = agents[c.id];
      if (!cat || cat.isOutdoors || cat.floor !== 1 || cat.state === 'napping') continue;
      callbacks.showBubble(c.id, c.label, c.color, c.line, 3.6);
      return;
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
    this.updateSinkHygieneState(dt, grid, registry, allAgents, callbacks);
    this.updateShowerState(dt, grid, registry, agents, allAgents, timeOfDay, callbacks);

    if (!allowAutonomy || timeOfDay === 'night') return;

    // 1. Morning / Evening Wash Face & Brush Teeth at Bathroom Sink
    if (s.sinkHygienePhase === 'idle' && isRoutineAutoEnabled('bathroomSinkHygiene')) {
      s.sinkHygieneCooldown -= dt;
      if (s.sinkHygieneCooldown <= 0) {
        if (
          !s.isAgentReservedForManual('kandy') &&
          this.triggerBathroomSinkHygiene(
            timeOfDay === 'morning' || timeOfDay === 'evening' ? 'both' : 'wash_face',
            grid,
            registry,
            agents,
            allAgents,
            callbacks,
            agents.kandy
          )
        ) {
          s.sinkHygieneCooldown = sampleRoutineCooldown('bathroomSinkHygiene', 0.9);
        } else {
          s.sinkHygieneCooldown = 14 + simRandom() * 10;
        }
      }
    }

    // 2. Daytime / Morning / Evening Over-Bath Hot Shower!
    if (s.showerPhase === 'idle' && isRoutineAutoEnabled('showerRoutine')) {
      s.showerCooldown -= dt;
      if (s.showerCooldown <= 0) {
        if (
          !s.isAgentReservedForManual('kandy') &&
          this.triggerShowerRoutine(grid, registry, agents, allAgents, callbacks, {
            actor: agents.kandy,
          })
        ) {
          s.showerCooldown = sampleRoutineCooldown('showerRoutine', 0.9);
        } else {
          s.showerCooldown = 18 + simRandom() * 12;
        }
      }
    }
  }
}
