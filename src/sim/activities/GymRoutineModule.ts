import { FLOOR_HEIGHT, tileToWorld, worldToTile, type TileCoord } from '../../config/houseLayout';
import {
  getHumanOutfitSpec,
  pickContextualWardrobeOutfit,
} from '../../config/outfits';
import {
  getSimConfig,
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
  scaledDuration,
} from '../../config/simConfig';
import type { TimeOfDay } from '../../dialogue/types';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import { getCharacterEnvelope } from '../CharacterBounds';
import type { NavGrid } from '../NavGrid';
import { findNearestUnoccupiedWalkableTile } from '../Occupancy';
import { simRandom } from '../rng';
import type { PlacedObject, WorldRegistry } from '../WorldRegistry';
import type {
  ActivityAgents,
  ActivityCallbacks,
  ActivityHost,
  ActivityState,
} from './types';

const GYM_ROUTINE_LEASE = 'spare_room_gym_routine';
const GYM_PET_CAMEO_LEASE = 'spare_room_gym_pet_cameo';
const WARDROBE_DEF_IDS = new Set(['white_closed_wardrobe', 'white_open_wardrobe', 'wardrobe']);

const DUMBBELL_QUIPS: readonly string[] = [
  'Bicep curls & shoulder press — feel the burn! 💪🏋️',
  'Light weight baby!! One more crisp rep! 🏋️🔥',
  'Keeping the shoulders loose for Thor hammer duty! 💪⚡',
];

const KETTLEBELL_QUIPS: readonly string[] = [
  'Hip-hinge kettlebell swings — smooth power! 🏋️💥',
  '16kg cast iron flying like a pendulum! 🔥💪',
  'Last set of kettlebell swings — heart rate’s properly up! 💦🏋️',
];

function getSpeakerMeta(agent: CharacterAgent): { label: string; color: string } {
  if (agent.id === 'kandy') return { label: '👓 Kandy', color: '#d97706' };
  return { label: `🧑 ${agent.displayName}`, color: '#38bdf8' };
}

/**
 * Modular V2.64 Director handling the Bedroom 2 Spare Room Home Gym Routine for any `species === 'human'`:
 * 1. Walk to Bedroom 1 Wardrobe -> brisk Sims 360° spin-change into `'gym_shorts'` (shorts only, barefoot)
 * 2. Walk to Bedroom 2 `pilates_mat` -> floor Pilates mat flow (`pilates_exercise`: The Hundred / Single-Leg
 *    Extensions + Glute Bridge) with **Fun Cast Cameo** (nearby free Milo or Raja trots onto mat edge to "help"!)
 * 3. Step to `gym_weights_rack` -> pick up twin hex `'dumbbells'` (`dumbbell_curls`, hiding rack dumbbells)
 *    -> swap to cast-iron `'kettlebell'` (`kettlebell_swings`, hiding rack kettlebell)
 * 4. Non-punitive sweaty finish remark -> restore rack props -> **auto-chain straight into M5 Over-Bath Hot Shower
 *    (`postGym: true`)** -> fresh normal clothes + sweaty `'gym_shorts'` dropped into Bedroom 1 Washing Basket
 *    (with graceful wardrobe fallback if `bathtub` was removed in Build Mode!).
 */
export class GymRoutineModule {
  private walkRetries = 0;

  constructor(
    private readonly state: ActivityState,
    private readonly host: ActivityHost
  ) {}

  private findWardrobe(registry: WorldRegistry): PlacedObject | undefined {
    const all = registry.getAll();
    return (
      all.find((o) => o.def.defId === 'white_closed_wardrobe') ??
      all.find((o) => o.def.defId === 'white_open_wardrobe') ??
      all.find((o) => WARDROBE_DEF_IDS.has(o.def.defId))
    );
  }

  private findPilatesMat(registry: WorldRegistry): PlacedObject | undefined {
    return registry.getAll().find((o) => o.def.defId === 'pilates_mat');
  }

  private findWeightsRack(registry: WorldRegistry): PlacedObject | undefined {
    return registry.getAll().find((o) => o.def.defId === 'gym_weights_rack');
  }

  isAgentInGymRoutine(agentId: string): boolean {
    const s = this.state;
    return (
      (s.gymPhase !== 'idle' && s.gymAgent?.id === agentId) ||
      (s.gymPetCameoPhase !== 'idle' && s.gymPetCameoId === agentId)
    );
  }

  releasePetCameo(
    agents: ActivityAgents,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    const cameoId = s.gymPetCameoId;
    const pet = cameoId ? agents[cameoId] : null;
    s.gymPetCameoPhase = 'idle';
    s.gymPetCameoId = null;
    s.gymPetCameoTimer = 0;
    s.gymPetCameoSpoken = false;
    if (pet) {
      pet.catAction = 'none';
      pet.miloAction = 'none';
      if (pet.inScriptOverride) {
        pet.releaseScriptSafely();
      }
      if (grid && allAgents) {
        pet.vacateActiveSlot(grid, allAgents);
      }
      s.leases.release(pet, GYM_PET_CAMEO_LEASE);
      pet.statusLabel = 'Chilling';
    }
  }

  teardownGymRoutine(
    agents: ActivityAgents,
    callbacks?: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[],
    restoreRackVisual = true,
    restoreOutfit = true
  ): void {
    const s = this.state;
    const person = s.gymAgent;
    this.releasePetCameo(agents, grid, allAgents);

    s.gymPhase = 'idle';
    s.gymAgent = null;
    s.gymTimer = 0;
    s.gymHardTimeout = 0;
    s.gymSfxTimer = 0;
    s.gymShortsSwapped = false;
    s.gymMatReturnPos = null;
    this.walkRetries = 0;

    if (restoreRackVisual) {
      s.gymRackDumbbellsOn = true;
      s.gymRackKettlebellOn = true;
      callbacks?.setGymRackPropsVisible?.(true, true);
    }

    if (person) {
      if (restoreOutfit && person.outfit === 'gym_shorts') {
        person.outfit =
          s.gymPreviousOutfit &&
          s.gymPreviousOutfit !== 'gym_shorts' &&
          s.gymPreviousOutfit !== 'shower_bare'
            ? s.gymPreviousOutfit
            : 'default_hoodie_jeans';
        person.privacyBlur = false;
      }
      if (
        person.kandyAction === 'change_clothes_spin' ||
        person.kandyAction === 'pilates_exercise' ||
        person.kandyAction === 'press_ups' ||
        person.kandyAction === 'burpees' ||
        person.kandyAction === 'dumbbell_curls' ||
        person.kandyAction === 'kettlebell_swings'
      ) {
        person.kandyAction = 'none';
      }
      if (person.carriedItem === 'dumbbells' || person.carriedItem === 'kettlebell') {
        person.carriedItem = 'none';
      }
      person.position.y = person.floor * FLOOR_HEIGHT;
      if (person.inScriptOverride) {
        person.releaseScriptSafely();
      }
      if (grid && allAgents) {
        person.vacateActiveSlot(grid, allAgents);
      }
      s.leases.release(person, GYM_ROUTINE_LEASE);
    }
  }

  triggerGymRoutine(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    opts?: { actor?: CharacterAgent; force?: boolean }
  ): boolean {
    const s = this.state;
    const actor = opts?.actor ?? agents.kandy;
    if (!actor || actor.species !== 'human') return false;
    if (s.gymPhase !== 'idle') return false;
    if (actor.isOutdoors || actor.onStairs || actor.inScriptOverride) return false;
    if (actor.id === 'kandy' && this.host.isKandyBusyWithDoor()) return false;
    if (s.gingerIntruderPhase !== 'idle') return false;

    const mat = this.findPilatesMat(registry);
    const rack = this.findWeightsRack(registry);
    // Need at least the Pilates mat OR weights rack present to run a Bedroom 2 gym session
    if (!mat && !rack) return false;

    if (
      !s.leases.tryAcquire(actor, {
        ownerId: GYM_ROUTINE_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownGymRoutine(agents, callbacks, grid, allAgents, true),
      })
    ) {
      return false;
    }

    actor.vacateActiveSlot(grid, allAgents);
    actor.inScriptOverride = true;
    actor.kandyAction = 'none';
    actor.carriedItem = 'none';
    s.gymAgent = actor;
    s.gymPreviousOutfit =
      actor.outfit !== 'gym_shorts' && actor.outfit !== 'shower_bare'
        ? actor.outfit
        : 'default_hoodie_jeans';
    s.gymShortsSwapped = false;
    s.gymSfxTimer = 0;
    s.gymMatReturnPos = null;
    this.walkRetries = 0;

    // Ensure rack props start clean on the rack
    s.gymRackDumbbellsOn = true;
    s.gymRackKettlebellOn = true;
    callbacks.setGymRackPropsVisible?.(true, true);

    const speaker = getSpeakerMeta(actor);
    const wardrobe = this.findWardrobe(registry);
    const wSlot = wardrobe ? registry.resolveSlots(wardrobe, 'human')[0] : null;
    if (wardrobe && wSlot && actor.outfit !== 'gym_shorts') {
      const target =
        findNearestUnoccupiedWalkableTile(grid, wSlot.approachTile, allAgents, actor.id, 2) ??
        wSlot.approachTile;
      if (actor.walkToTile(grid, target, 'Heading to wardrobe for gym shorts 🏋️', allAgents)) {
        s.gymPhase = 'to_wardrobe';
        s.gymHardTimeout = 30;
        callbacks.showBubble(
          actor.id,
          speaker.label,
          speaker.color,
          'Time for a proper Bedroom 2 gym session — yellow vest & red gym slippers on! 🏋️💪',
          3.4
        );
        recordSimTrace('routine', `🏋️ ${actor.displayName} started Spare Room Gym Routine`);
        return true;
      }
    }

    // Fallback if already wearing gym shorts or wardrobes were removed: spin-change right where we stand or walk straight to mat!
    if (actor.outfit === 'gym_shorts') {
      if (this.beginWalkToPilatesOrWeights(grid, registry, actor, allAgents, callbacks)) {
        recordSimTrace('routine', `🏋️ ${actor.displayName} started Spare Room Gym Routine`);
        return true;
      }
      this.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
      return false;
    }

    s.gymPhase = 'changing_to_shorts';
    s.gymTimer = scaledDuration(1.45, 0.7);
    s.gymHardTimeout = 10;
    actor.state = 'standing_use';
    actor.kandyAction = 'change_clothes_spin';
    actor.statusLabel = 'Changing into Gym Shorts 🏋️';
    callbacks.playSound?.('clothes_whoosh');
    callbacks.triggerOutfitChangePuff?.(
      { x: actor.position.x, y: actor.position.y + 0.9, z: actor.position.z },
      actor.floor
    );
    recordSimTrace('routine', `🏋️ ${actor.displayName} started Spare Room Gym Routine`);
    return true;
  }

  private beginWalkToPilatesOrWeights(
    grid: NavGrid,
    registry: WorldRegistry,
    person: CharacterAgent,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const s = this.state;
    const mat = this.findPilatesMat(registry);
    const matSlot = mat ? registry.resolveSlots(mat, 'human')[0] : null;
    if (mat && matSlot) {
      const target =
        findNearestUnoccupiedWalkableTile(grid, matSlot.approachTile, allAgents, person.id, 2) ??
        matSlot.approachTile;
      if (person.walkToTile(grid, target, 'Heading to Pilates mat 🧘', allAgents)) {
        s.gymPhase = 'to_pilates_mat';
        s.gymHardTimeout = 30;
        this.walkRetries = 0;
        return true;
      }
    }
    return this.beginWalkToWeightsRack(grid, registry, person, allAgents, callbacks);
  }

  private beginWalkToWeightsRack(
    grid: NavGrid,
    registry: WorldRegistry,
    person: CharacterAgent,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const s = this.state;
    const rack = this.findWeightsRack(registry);
    const rackSlot = rack ? registry.resolveSlots(rack, 'human')[0] : null;
    if (rack && rackSlot) {
      const target =
        findNearestUnoccupiedWalkableTile(grid, rackSlot.approachTile, allAgents, person.id, 2) ??
        rackSlot.approachTile;
      if (person.walkToTile(grid, target, 'Walking to Dumbbells & Kettlebell Rack 🏋️', allAgents)) {
        s.gymPhase = 'to_weights_rack';
        s.gymHardTimeout = 28;
        this.walkRetries = 0;
        return true;
      }
    }
    // Fallback if weights rack deleted in Build Mode: if Pilates just finished, proceed straight to Post-Gym Shower;
    // otherwise pick a safe walkable tile on the actor's current floor (never hardcoded to Bedroom 2!).
    if (s.gymPhase === 'pilates') {
      void callbacks;
      return false;
    }
    const fallbackTile =
      findNearestUnoccupiedWalkableTile(grid, person.getCurrentTile(), allAgents, person.id, 3) ??
      grid.findNearestWalkable(person.getCurrentTile(), 4);
    if (fallbackTile && person.walkToTile(grid, fallbackTile, 'Grabbing weights 🏋️', allAgents)) {
      s.gymPhase = 'to_weights_rack';
      s.gymHardTimeout = 28;
      this.walkRetries = 0;
      return true;
    }
    void callbacks;
    return false;
  }

  private maybeStartPilatesPetCameo(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    if (s.gymPetCameoPhase !== 'idle') return;
    const mat = this.findPilatesMat(registry);
    if (!mat) return;

    // Prefer Milo first (classic cheeky mat helper!), then Raja
    const candidates: Array<'milo' | 'raja'> = ['milo', 'raja'];
    for (const petId of candidates) {
      const pet = agents[petId];
      if (
        !pet ||
        pet.isOutdoors ||
        pet.onStairs ||
        pet.inScriptOverride ||
        pet.state === 'napping' ||
        s.isAgentReservedForManual(petId)
      ) {
        continue;
      }
      // Pick pet only when already upstairs OR right near the mat so they arrive during the Pilates flow!
      if (pet.floor !== mat.floor) continue;
      if (
        !s.leases.tryAcquire(pet, {
          ownerId: GYM_PET_CAMEO_LEASE,
          priority: LOCK_PRIORITY.casual,
          onPreempt: () => this.releasePetCameo(agents, grid, allAgents),
        })
      ) {
        continue;
      }

      const petSlot = registry.resolveSlots(mat, pet.species)[0];
      const matCenter = registry.getWorldCenter(mat);
      const matCenterTile = worldToTile(matCenter.x, matCenter.z, mat.floor);
      const goalTile: TileCoord | null =
        petSlot?.approachTile ??
        findNearestUnoccupiedWalkableTile(grid, matCenterTile, allAgents, pet.id, 3);
      if (!goalTile) {
        s.leases.release(pet, GYM_PET_CAMEO_LEASE);
        continue;
      }

      pet.vacateActiveSlot(grid, allAgents);
      pet.inScriptOverride = true;
      if (!pet.walkToTile(grid, goalTile, 'Helping with Pilates! 🧘🐾', allAgents)) {
        pet.inScriptOverride = false;
        s.leases.release(pet, GYM_PET_CAMEO_LEASE);
        continue;
      }
      s.gymPetCameoId = petId;
      s.gymPetCameoPhase = 'approaching';
      s.gymPetCameoTimer = 8.0;
      s.gymPetCameoSpoken = false;
      void callbacks;
      return;
    }
  }

  private updatePilatesPetCameo(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    if (s.gymPetCameoPhase === 'idle' || !s.gymPetCameoId) return;
    const pet = agents[s.gymPetCameoId];
    const person = s.gymAgent;
    if (!pet || !person) {
      this.releasePetCameo(agents, grid, allAgents);
      return;
    }

    s.gymPetCameoTimer -= dt;
    if (s.gymPetCameoTimer <= 0) {
      this.releasePetCameo(agents, grid, allAgents);
      return;
    }

    if (s.gymPetCameoPhase === 'approaching') {
      if (pet.onStairs || pet.path.length > 0) return;
      const mat = this.findPilatesMat(registry);
      const center = mat ? registry.getWorldCenter(mat) : person.position;
      pet.yaw = Math.atan2(center.x - pet.position.x, center.z - pet.position.z);
      pet.state = 'sitting';
      pet.statusLabel = 'Supervising Pilates Workout 🧘🐾';
      s.gymPetCameoPhase = 'helping';
      if (!s.gymPetCameoSpoken) {
        s.gymPetCameoSpoken = true;
        const speaker = getSpeakerMeta(person);
        if (pet.id === 'milo') {
          callbacks.showBubble(
            'milo',
            '🐶 Milo',
            '#ec4899',
            'ARF!! Helping Dad with Pilates balance — boop!! 🐶🧘❤️',
            3.2
          );
          callbacks.showBubble(
            person.id,
            speaker.label,
            speaker.color,
            'Milo, mate, you’re not a Pilates block — careful of my knees! 😂🐶',
            3.4
          );
          callbacks.playSound?.('bark_milo');
        } else {
          callbacks.showBubble(
            'raja',
            '😇 Raja',
            '#f59e0b',
            'Ooh, giant soft teal rectangle! Clearly rolled out for ME! 🐱🧘',
            3.2
          );
          callbacks.showBubble(
            person.id,
            speaker.label,
            speaker.color,
            'Raja, downward dog does NOT mean sitting on my ankles! 😂🐱',
            3.4
          );
          callbacks.playSound?.('meow_raja');
        }
      }
    }
  }

  private finishGymAndHandoff(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const person = s.gymAgent;
    if (!person) {
      this.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
      return;
    }

    const speaker = getSpeakerMeta(person);
    // Rack kettlebell cleanly so all weights sit neatly back on the rack!
    s.gymRackDumbbellsOn = true;
    s.gymRackKettlebellOn = true;
    callbacks.setGymRackPropsVisible?.(true, true);
    callbacks.playSound?.('gym_weights_clink');

    s.gymCooldown = sampleRoutineCooldown('gymRoutine', 0.9);
    callbacks.showBubble(
      person.id,
      speaker.label,
      speaker.color,
      'Phew! Properly worked up a sweat — straight into a hot shower! 💦🚿',
      3.6
    );
    recordSimTrace('routine', `💦 ${person.displayName} finished Spare Room Gym -> chaining Post-Gym Shower`);

    // Release gym lease cleanly BEFORE handing off to BathroomHygieneModule (keeping gym_shorts for the walk to the shower!)
    this.teardownGymRoutine(agents, callbacks, grid, allAgents, true, false);

    // 1. Primary Chain: Automatic Post-Gym Over-Bath Hot Shower -> fresh clothes + sweaty gym_shorts in hamper!
    const chainedShower = this.host.triggerShowerRoutine(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      { actor: person, postGym: true }
    );
    if (chainedShower) {
      return;
    }

    // 2. Graceful Build Mode Fallback (e.g. bathtub deleted or bathroom busy): change back into fresh normal clothes!
    const freshNormal = pickContextualWardrobeOutfit(s.gymPreviousOutfit, timeOfDay);
    const chainedWardrobe = this.host.triggerClothesChange(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      freshNormal,
      person,
      timeOfDay
    );
    if (chainedWardrobe) {
      return;
    }

    // 3. Last-resort safe fallback (if both bathtub & wardrobes were removed): spin-change immediately so actor never stays barefoot!
    person.outfit = freshNormal;
    person.privacyBlur = false;
    const spec = getHumanOutfitSpec(freshNormal);
    callbacks.triggerOutfitChangePuff?.(
      { x: person.position.x, y: person.position.y + 0.9, z: person.position.z },
      person.floor
    );
    callbacks.playSound?.('clothes_whoosh');
    callbacks.showBubble(
      person.id,
      speaker.label,
      speaker.color,
      `Towelled off & back into ${spec.shortLabel}! 👕✨`,
      3.0
    );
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

    if (s.gymPhase !== 'idle') {
      const person = s.gymAgent;
      if (!person || person.isOutdoors) {
        this.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
        return;
      }

      s.gymHardTimeout -= dt;
      if (s.gymHardTimeout <= 0) {
        this.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
        return;
      }

      this.updatePilatesPetCameo(dt, grid, registry, agents, allAgents, callbacks);

      if (s.gymPhase === 'to_wardrobe') {
        if (person.onStairs || person.path.length > 0) return;
        const wardrobe = this.findWardrobe(registry);
        const wSlot = wardrobe ? registry.resolveSlots(wardrobe, 'human')[0] : null;
        if (wardrobe && wSlot) {
          const dist = Math.hypot(
            person.position.x - wSlot.anchorPos.x,
            person.position.z - wSlot.anchorPos.z
          );
          if (person.floor !== wardrobe.floor || dist > 1.6) {
            if (this.walkRetries < 2) {
              this.walkRetries++;
              const retry =
                findNearestUnoccupiedWalkableTile(grid, wSlot.approachTile, allAgents, person.id, 2) ??
                wSlot.approachTile;
              if (person.walkToTile(grid, retry, 'Heading to wardrobe for gym shorts 🏋️', allAgents)) {
                return;
              }
            }
            this.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
            return;
          }
          person.yaw = wSlot.facingYaw;
        }
        this.walkRetries = 0;
        s.gymPhase = 'changing_to_shorts';
        s.gymTimer = scaledDuration(1.45, 0.7);
        s.gymHardTimeout = 10;
        s.gymShortsSwapped = false;
        person.state = 'standing_use';
        person.kandyAction = 'change_clothes_spin';
        person.statusLabel = 'Changing into Gym Shorts 🏋️';
        callbacks.playSound?.('clothes_whoosh');
        callbacks.triggerOutfitChangePuff?.(
          { x: person.position.x, y: person.position.y + 0.9, z: person.position.z },
          person.floor
        );
        return;
      }

      if (s.gymPhase === 'changing_to_shorts') {
        s.gymTimer -= dt;
        if (!s.gymShortsSwapped && s.gymTimer <= scaledDuration(0.72, 0.3)) {
          s.gymShortsSwapped = true;
          person.outfit = 'gym_shorts';
          person.privacyBlur = false;
        }
        if (s.gymTimer <= 0) {
          person.kandyAction = 'none';
          person.outfit = 'gym_shorts';
          if (!this.beginWalkToPilatesOrWeights(grid, registry, person, allAgents, callbacks)) {
            this.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
          }
        }
        return;
      }

      if (s.gymPhase === 'to_pilates_mat') {
        if (person.onStairs || person.path.length > 0) return;
        const mat = this.findPilatesMat(registry);
        const matSlot = mat ? registry.resolveSlots(mat, 'human')[0] : null;
        if (!mat || !matSlot) {
          if (!this.beginWalkToWeightsRack(grid, registry, person, allAgents, callbacks)) {
            this.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
          }
          return;
        }
        const dist = Math.hypot(
          person.position.x - matSlot.anchorPos.x,
          person.position.z - matSlot.anchorPos.z
        );
        if (person.floor !== mat.floor || dist > 1.85) {
          if (this.walkRetries < 2) {
            this.walkRetries++;
            const retry =
              findNearestUnoccupiedWalkableTile(grid, matSlot.approachTile, allAgents, person.id, 2) ??
              matSlot.approachTile;
            if (person.walkToTile(grid, retry, 'Heading to Pilates mat 🧘', allAgents)) {
              return;
            }
          }
          this.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
          return;
        }
        this.walkRetries = 0;
        s.gymMatReturnPos = { ...person.position };
        person.position.x = matSlot.anchorPos.x;
        person.position.y = matSlot.anchorPos.y;
        person.position.z = matSlot.anchorPos.z;
        person.yaw = matSlot.facingYaw;

        const pilatesDur = scaledDuration(getSimConfig().durations.gymPilatesSec, 1.0);
        s.gymPhase = 'pilates';
        s.gymTimer = pilatesDur;
        s.gymHardTimeout = Math.max(24, pilatesDur + 12);
        s.gymSfxTimer = 1.1;
        person.state = 'standing_use';
        person.kandyAction = 'pilates_exercise';
        person.statusLabel = 'Press-Ups & Burpees on Mat 💪';

        const speaker = getSpeakerMeta(person);
        callbacks.showBubble(
          person.id,
          speaker.label,
          speaker.color,
          'Drop and give me twenty! Press-ups & full burpees on the Pilates mat! 💪🔥',
          3.2
        );
        this.maybeStartPilatesPetCameo(grid, registry, agents, allAgents, callbacks);
        return;
      }

      if (s.gymPhase === 'pilates') {
        s.gymTimer -= dt;
        s.gymSfxTimer -= dt;
        if (s.gymSfxTimer <= 0) {
          s.gymSfxTimer = 2.0;
          callbacks.playSound?.('gym_exhale');
        }
        if (s.gymTimer <= 0) {
          // Step cleanly back onto floor level and release any Pilates pet helper
          person.kandyAction = 'none';
          if (s.gymMatReturnPos) {
            person.position.x = s.gymMatReturnPos.x;
            person.position.y = person.floor * FLOOR_HEIGHT;
            person.position.z = s.gymMatReturnPos.z;
            s.gymMatReturnPos = null;
          } else {
            person.position.y = person.floor * FLOOR_HEIGHT;
          }
          this.releasePetCameo(agents, grid, allAgents);

          if (!this.beginWalkToWeightsRack(grid, registry, person, allAgents, callbacks)) {
            this.finishGymAndHandoff(grid, registry, agents, allAgents, timeOfDay, callbacks);
          }
        }
        return;
      }

      if (s.gymPhase === 'to_weights_rack') {
        if (person.onStairs || person.path.length > 0) return;
        const rack = this.findWeightsRack(registry);
        const rackSlot = rack ? registry.resolveSlots(rack, 'human')[0] : null;
        const targetPos = rackSlot?.anchorPos ?? tileToWorld(person.getCurrentTile().x, person.getCurrentTile().z, person.floor);
        const targetFloor = rack?.floor ?? person.floor;
        const dist = Math.hypot(person.position.x - targetPos.x, person.position.z - targetPos.z);
        if (person.floor !== targetFloor || dist > 1.7) {
          if (this.walkRetries < 2 && rackSlot) {
            this.walkRetries++;
            const retry =
              findNearestUnoccupiedWalkableTile(grid, rackSlot.approachTile, allAgents, person.id, 2) ??
              rackSlot.approachTile;
            if (person.walkToTile(grid, retry, 'Walking to Dumbbells & Kettlebell Rack 🏋️', allAgents)) {
              return;
            }
          }
          this.teardownGymRoutine(agents, callbacks, grid, allAgents, true);
          return;
        }
        this.walkRetries = 0;
        if (rackSlot) {
          person.position.x = rackSlot.anchorPos.x;
          person.position.z = rackSlot.anchorPos.z;
          // Prefer facing away from the rack into open room space for swings, checking clearance against nearby Build Mode furniture!
          const awayYaw = rackSlot.facingYaw + Math.PI;
          const swingClear = grid.isWorldPointClear(
            person.floor,
            person.position.x + Math.sin(awayYaw) * 0.48,
            person.position.z + Math.cos(awayYaw) * 0.48,
            0.22
          );
          const env = getCharacterEnvelope(person.species);
          person.yaw = swingClear
            ? awayYaw
            : grid.resolveSafeYaw(person.floor, person.position.x, person.position.z, awayYaw, awayYaw, env);
        } else {
          const env = getCharacterEnvelope(person.species);
          person.yaw = grid.resolveSafeYaw(
            person.floor,
            person.position.x,
            person.position.z,
            person.yaw,
            person.yaw,
            env
          );
        }

        const weightsDur = scaledDuration(getSimConfig().durations.gymWeightsSec, 1.0);
        s.gymPhase = 'dumbbell_curls';
        s.gymTimer = weightsDur;
        s.gymHardTimeout = Math.max(24, weightsDur + 12);
        s.gymSfxTimer = 1.2;
        s.gymRackDumbbellsOn = false;
        s.gymRackKettlebellOn = true;
        callbacks.setGymRackPropsVisible?.(false, true);
        callbacks.playSound?.('gym_weights_clink');

        person.state = 'standing_use';
        person.carriedItem = 'dumbbells';
        person.kandyAction = 'dumbbell_curls';
        person.statusLabel = 'Lifting Dumbbells 💪🏋️';

        const speaker = getSpeakerMeta(person);
        const line = DUMBBELL_QUIPS[Math.floor(simRandom() * DUMBBELL_QUIPS.length)];
        callbacks.showBubble(person.id, speaker.label, speaker.color, line, 3.2);
        return;
      }

      if (s.gymPhase === 'dumbbell_curls') {
        s.gymTimer -= dt;
        s.gymSfxTimer -= dt;
        if (s.gymSfxTimer <= 0) {
          s.gymSfxTimer = 1.85;
          callbacks.playSound?.('gym_exhale');
        }
        if (s.gymTimer <= 0) {
          const weightsDur = scaledDuration(getSimConfig().durations.gymWeightsSec, 1.0);
          s.gymPhase = 'kettlebell_swings';
          s.gymTimer = weightsDur;
          s.gymHardTimeout = Math.max(24, weightsDur + 12);
          s.gymSfxTimer = 1.25;
          s.gymRackDumbbellsOn = true;
          s.gymRackKettlebellOn = false;
          callbacks.setGymRackPropsVisible?.(true, false);
          callbacks.playSound?.('gym_weights_clink');

          person.carriedItem = 'kettlebell';
          person.kandyAction = 'kettlebell_swings';
          person.statusLabel = 'Kettlebell Swings 🏋️🔥';

          const speaker = getSpeakerMeta(person);
          const line = KETTLEBELL_QUIPS[Math.floor(simRandom() * KETTLEBELL_QUIPS.length)];
          callbacks.showBubble(person.id, speaker.label, speaker.color, line, 3.2);
        }
        return;
      }

      if (s.gymPhase === 'kettlebell_swings') {
        s.gymTimer -= dt;
        s.gymSfxTimer -= dt;
        if (s.gymSfxTimer <= 0) {
          s.gymSfxTimer = 1.55;
          callbacks.playSound?.('gym_exhale');
        }
        if (s.gymTimer <= 0) {
          this.finishGymAndHandoff(grid, registry, agents, allAgents, timeOfDay, callbacks);
        }
      }
      return;
    }

    // Autonomous Daytime Spare Room Gym Session (morning / afternoon, calm cooldown!)
    if (!allowAutonomy || timeOfDay === 'night' || timeOfDay === 'evening') return;
    if (!isRoutineAutoEnabled('gymRoutine')) return;

    s.gymCooldown -= dt;
    if (s.gymCooldown <= 0) {
      if (
        !s.isAgentReservedForManual('kandy') &&
        this.triggerGymRoutine(grid, registry, agents, allAgents, callbacks, {
          actor: agents.kandy,
        })
      ) {
        s.gymCooldown = sampleRoutineCooldown('gymRoutine', 0.9);
      } else {
        s.gymCooldown = 22 + simRandom() * 14;
      }
    }
  }
}
