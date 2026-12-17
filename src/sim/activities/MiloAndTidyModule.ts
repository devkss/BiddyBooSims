import {
  tileToWorld,
  type TileCoord,
} from '../../config/houseLayout';
import {
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
} from '../../config/simConfig';
import type { TimeOfDay } from '../../dialogue/types';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import {
  findNearestUnoccupiedOpenIdleTile,
  findNearestUnoccupiedWalkableTile,
  getSlotOccupant,
} from '../Occupancy';
import type {
  KnockableSurfaceDefId,
  TabletopPropManager,
} from '../TabletopPropManager';
import type { WorldRegistry } from '../WorldRegistry';
import {
  placeItemNearHome,
  restoreObjectNearHome,
} from './OutdoorNavigationHelper';
import {
  MILO_PROTECTED_DEFS,
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityState,
  type StoredItemHome,
} from './types';

/**
 * Manages household item & mischief routines:
 * - Milo's Night & Morning Plaid Blanket carry routine
 * - Milo's Protective Toy/Blanket Guard (Pickup -> Bark -> Drop -> Return Home)
 * - Cat Surface-Jump Knock-Offs (\`BAP!\`) & Kandy Tidy-Up
 * - Conversation-triggered one-shot routines (Rani to plum double bed, Milo sofa retreat)
 */
export class MiloAndTidyModule {
  constructor(private readonly state: ActivityState) {}

  /**
   * Triggers Queen Rani walking upstairs to nap on Kandy's plum double bed!
   */
  triggerRaniUpstairsBed(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    const { rani } = agents;
    if (rani.onStairs || rani.inScriptOverride || rani.isOutdoors) return false;
    const bed = registry.getAll().find((o) => o.def.defId === 'double_bed');
    if (!bed) return false;
    const catSlot = registry
      .resolveSlots(bed, 'cat')
      .find((s) => !getSlotOccupant(s, allAgents, rani.id, true));
    if (!catSlot) return false;
    const ok = rani.goToSlot(grid, catSlot, allAgents);
    if (ok) {
      rani.statusLabel = 'Heading upstairs to plum double bed 👑';
    }
    return ok;
  }

  /**
   * Triggers Milo scampering back to the Navy Sofa when Queen Rani glares at him!
   */
  triggerRaniGlareMiloSofa(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    const { rani, milo } = agents;
    if (milo.onStairs || milo.inScriptOverride) return false;
    if (rani.currentRoom !== 'living_room' || milo.currentRoom !== 'living_room') return false;
    const sofa = registry.getAll().find((o) => o.def.defId === 'navy_sofa');
    if (!sofa) return false;
    const retreatTile = findNearestUnoccupiedWalkableTile(
      grid,
      { floor: sofa.floor, x: sofa.x + 2, z: Math.max(0, sofa.z - 1) },
      allAgents,
      milo.id,
      3
    );
    if (!retreatTile) return false;
    return milo.walkToTile(grid, retreatTile, 'Retreating to the navy sofa! 🎀', allAgents);
  }

  /**
   * Triggers Raja leaping up onto the Coffee Table, Monitor Desk, Kitchen Counter,
   * or batting VR/gaming gear off the Baker's Rack!
   */
  triggerRajaJumpAndBap(
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    const { raja } = agents;
    if (raja.onStairs || raja.inScriptOverride) return false;
    const targetSurfaces: KnockableSurfaceDefId[] = [
      'rustic_iron_coffee_table',
      'pc_pedestal_desk',
      'kitchen_right_return',
      'marvel_bakers_rack',
    ];
    for (const defId of targetSurfaces) {
      if (props.getKnockableOnSurface(defId, 'raja').length === 0) continue;
      const obj = registry.getAll().find((o) => o.def.defId === defId);
      if (!obj) continue;
      const jumpSlot = registry
        .resolveSlots(obj, 'cat')
        .find(
          (s) =>
            (s.slotId === 'cat_jump_coffee_table' ||
              s.slotId === 'cat_jump_pc_desk' ||
              s.slotId === 'cat_jump_kitchen_counter' ||
              s.slotId === 'cat_bat_bakers_rack') &&
            !getSlotOccupant(s, allAgents, raja.id, true)
        );
      if (jumpSlot && raja.goToSlot(grid, jumpSlot, allAgents)) {
        raja.statusLabel =
          defId === 'marvel_bakers_rack'
            ? "Eyeing the VR gear on the Baker's Rack! 👼"
            : `Leaping onto ${obj.def.name}! 👼`;
        return true;
      }
    }
    return false;
  }

  /**
   * Sends Raja or Billie over to the Baker's Rack to bat the Meta Quest VR headset,
   * VR controllers, or console game controllers off the shelves!
   */
  triggerCatBatBakersRack(
    catId: 'raja' | 'billie',
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    const cat = agents[catId];
    if (cat.onStairs || cat.inScriptOverride || cat.isOutdoors) return false;
    if (props.getKnockableOnSurface('marvel_bakers_rack', catId).length === 0) return false;
    const rack = registry.getAll().find((o) => o.def.defId === 'marvel_bakers_rack');
    if (!rack) return false;
    const batSlot = registry
      .resolveSlots(rack, 'cat')
      .find(
        (s) =>
          (s.slotId === 'cat_bat_bakers_rack' || s.slotId === 'cat_inspect_marvel_rack') &&
          !getSlotOccupant(s, allAgents, cat.id, true)
      );
    if (!batSlot) return false;
    if (cat.goToSlot(grid, batSlot, allAgents)) {
      cat.statusLabel =
        catId === 'raja'
          ? "Sneaking over to bat Kandy's VR & controllers! 👼"
          : "Inspecting the Baker's Rack controllers... 👼";
      return true;
    }
    return false;
  }

  /**
   * Starts the "Someone Picks Up Milo's Blanket / Ball / Teddy -> Milo Barks -> Drop -> Return Home" loop!
   * Can be triggered manually by clicking one of Milo's items as Kandy or a cat, OR autonomously!
   */
  triggerItemPickup(
    thief: CharacterAgent,
    instanceId: string,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    if (
      this.state.guardPhase !== 'idle' ||
      this.state.blanketPhase !== 'idle' ||
      this.state.teddyPhase !== 'idle' ||
      this.state.raniSwatPhase !== 'idle' ||
      this.state.isAgentInFeatherWand('milo') ||
      this.state.isAgentInFeatherWand(thief.id)
    ) {
      return false;
    }
    if (thief.id === 'milo' || thief.onStairs || thief.inScriptOverride || thief.isOutdoors) {
      return false;
    }
    const { milo } = agents;
    if (milo.onStairs || milo.inScriptOverride) return false;

    const itemObj = registry.get(instanceId);
    if (!itemObj || !MILO_PROTECTED_DEFS.has(itemObj.def.defId)) return false;

    const home: StoredItemHome = this.state.miloItemHomes.get(instanceId) ?? {
      instanceId: itemObj.instanceId,
      defId: itemObj.def.defId as StoredItemHome['defId'],
      floor: itemObj.floor,
      x: itemObj.x,
      z: itemObj.z,
      rotation: itemObj.rotation,
    };
    this.state.miloItemHomes.set(instanceId, home);

    const approach = findNearestUnoccupiedWalkableTile(
      grid,
      { floor: itemObj.floor, x: itemObj.x, z: itemObj.z },
      allAgents,
      thief.id,
      2
    );
    if (!approach) return false;
    if (thief.getActiveSlot()) thief.vacateActiveSlot(grid, allAgents);
    if (!thief.walkToTile(grid, approach, `Picking up ${itemObj.def.name}`, allAgents)) {
      return false;
    }

    if (!this.state.leases.tryAcquire(thief, {
      ownerId: 'milo_guard',
      priority: LOCK_PRIORITY.guard,
      onPreempt: () => this.teardownMiloGuard(agents, registry, callbacks, grid),
    })) {
      return false;
    }

    this.state.guardPhase = 'thief_approaching';
    this.state.guardThief = thief;
    this.state.guardItem = home;
    this.state.guardHardTimeout = 28;

    const accent =
      thief.id === 'kandy'
        ? '#d97706'
        : thief.id === 'rani'
          ? '#9d174d'
          : thief.id === 'raja'
            ? '#ca8a04'
            : '#334155';
    const shortName =
      home.defId === 'milo_blanket'
        ? 'blanket'
        : home.defId === 'milo_ball'
          ? 'lime ball'
          : home.defId === 'milo_tug_rope'
            ? 'rainbow tug rope'
            : 'teddy';
    callbacks.showBubble(
      thief.id,
      thief.displayName,
      accent,
      thief.id === 'kandy'
        ? `Let me tidy Milo's ${shortName} over here...`
        : `Ooh, pinching Milo's ${shortName}!`,
      2.6
    );
    return true;
  }

  updateMiloBlanketRoutine(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const { milo } = agents;

    if (this.state.blanketPhase === 'idle') {
      if (this.state.guardPhase !== 'idle' || milo.onStairs || milo.inScriptOverride) return;
      const blanket = registry.getAll().find((o) => o.def.defId === 'milo_blanket');
      if (!blanket) return;

      // Ensure home position is recorded for Floor 0
      if (blanket.floor === 0 && !this.state.miloItemHomes.has(blanket.instanceId)) {
        this.state.miloItemHomes.set(blanket.instanceId, {
          instanceId: blanket.instanceId,
          defId: 'milo_blanket',
          floor: 0,
          x: blanket.x,
          z: blanket.z,
          rotation: blanket.rotation,
        });
      }

      if (timeOfDay === 'night' && blanket.floor === 0) {
        if (
          !isRoutineAutoEnabled('miloBlanket') ||
          this.state.isAgentReservedForManual('milo') ||
          this.state.raniSwatPhase !== 'idle' ||
          this.state.isAgentInFeatherWand('milo')
        ) {
          return;
        }
        const approach =
          registry.resolveSlots(blanket, 'dog')[0]?.approachTile ??
          findNearestUnoccupiedWalkableTile(
            grid,
            { floor: blanket.floor, x: blanket.x, z: blanket.z },
            allAgents,
            milo.id,
            2
          );
        if (
          approach &&
          this.state.leases.tryAcquire(milo, {
            ownerId: 'milo_blanket',
            priority: LOCK_PRIORITY.casual,
            onPreempt: () => this.teardownBlanketRoutine(agents, registry, callbacks, grid),
          })
        ) {
          if (!milo.walkToTile(grid, approach, 'Fetching blanket for bedtime! 🎀', allAgents)) {
            this.state.leases.release(milo, 'milo_blanket', { stopWalk: false, resetStateToIdle: false });
          } else {
            this.state.blanketPhase = 'to_blanket_down';
            this.state.blanketHardTimeout = 35;
            this.state.carriedBlanketMeta = {
              instanceId: blanket.instanceId,
              defId: 'milo_blanket',
              floor: blanket.floor,
              x: blanket.x,
              z: blanket.z,
              rotation: blanket.rotation,
            };
            callbacks.showBubble(
              'milo',
              '🎀 Milo',
              '#0d9488',
              'Bedtime! Taking my blanket up to Bedroom 1! 🎀',
              3.0
            );
            callbacks.playSound?.('bark_milo');
          }
        }
      } else if (timeOfDay !== 'night' && blanket.floor === 1) {
        if (
          !isRoutineAutoEnabled('miloBlanket') ||
          this.state.isAgentReservedForManual('milo') ||
          this.state.raniSwatPhase !== 'idle' ||
          this.state.isAgentInFeatherWand('milo')
        ) {
          return;
        }
        // Morning / daytime: bring blanket back downstairs to original Living Room starting spot!
        if (milo.getActiveSlot()) milo.vacateActiveSlot(grid, allAgents);
        const approach =
          registry.resolveSlots(blanket, 'dog')[0]?.approachTile ??
          findNearestUnoccupiedWalkableTile(
            grid,
            { floor: blanket.floor, x: blanket.x, z: blanket.z },
            allAgents,
            milo.id,
            2
          );
        if (
          approach &&
          this.state.leases.tryAcquire(milo, {
            ownerId: 'milo_blanket',
            priority: LOCK_PRIORITY.casual,
            onPreempt: () => this.teardownBlanketRoutine(agents, registry, callbacks, grid),
          })
        ) {
          if (!milo.walkToTile(grid, approach, 'Bringing blanket back downstairs! 🎀', allAgents)) {
            this.state.leases.release(milo, 'milo_blanket', { stopWalk: false, resetStateToIdle: false });
          } else {
            this.state.blanketPhase = 'to_blanket_up';
            this.state.blanketHardTimeout = 35;
            this.state.carriedBlanketMeta = this.state.miloItemHomes.get(blanket.instanceId) ?? {
              instanceId: blanket.instanceId,
              defId: 'milo_blanket',
              floor: 0,
              x: 13,
              z: 0,
              rotation: 0,
            };
            callbacks.showBubble(
              'milo',
              '🎀 Milo',
              '#0d9488',
              'Morning!! Bringing my blanket back downstairs! 🎀',
              3.0
            );
            callbacks.playSound?.('bark_milo');
          }
        }
      }
      return;
    }

    this.state.blanketHardTimeout -= dt;
    if (this.state.blanketHardTimeout <= 0) {
      this.teardownBlanketRoutine(agents, registry, callbacks);
      return;
    }

    if (this.state.blanketPhase === 'to_blanket_down' && milo.path.length === 0) {
      const meta = this.state.carriedBlanketMeta;
      if (!meta) {
        this.teardownBlanketRoutine(agents, registry, callbacks);
        return;
      }
      callbacks.runTransientWorldMutation(() => {
        registry.removeObject(meta.instanceId);
      });
      callbacks.playSound?.('item_pickup');
      milo.carriedItem = 'milo_blanket';
      // Carry up to the wide-open center floor of Bedroom 1 (20, 4) — well clear of the bed & walls!
      // Walk Milo to the adjacent approach tile (dropTile.x, dropTile.z + 1) so he NEVER drops it under his own paws!
      const { dropTile, approachTile } = this.pickUpstairsBlanketSpots(grid, allAgents, milo.id);
      this.state.upstairsBlanketDropTile = dropTile;
      if (!milo.walkToTile(grid, approachTile, 'Carrying blanket up to Bedroom 1 🎀', allAgents)) {
        this.teardownBlanketRoutine(agents, registry, callbacks);
        return;
      }
      this.state.blanketPhase = 'carrying_up';
      this.state.blanketHardTimeout = 35;
      return;
    }

    if (this.state.blanketPhase === 'carrying_up' && milo.path.length === 0 && milo.floor === 1) {
      const meta = this.state.carriedBlanketMeta;
      if (meta) {
        const preferredDrop = this.state.upstairsBlanketDropTile ?? { floor: 1 as const, x: 20, z: 4 };
        const miloTile = milo.getCurrentTile();
        let dropTile: TileCoord = preferredDrop;
        // Never drop the blanket onto the exact tile Milo is standing on if an open spot is available!
        if (
          !grid.isWalkable(dropTile.floor, dropTile.x, dropTile.z) ||
          (dropTile.x === miloTile.x && dropTile.z === miloTile.z)
        ) {
          dropTile =
            this.pickUpstairsBlanketSpots(grid, allAgents, milo.id, miloTile).dropTile;
        }
        milo.carriedItem = 'none';
        callbacks.runTransientWorldMutation(() => {
          registry.placeNew(meta.instanceId, 'milo_blanket', 1, dropTile.x, dropTile.z, 0);
        });
        const placed = registry.get(meta.instanceId);
        this.state.blanketPhase = 'idle';
        this.state.carriedBlanketMeta = null;
        this.state.upstairsBlanketDropTile = null;
        this.state.leases.release(milo, 'milo_blanket', { stopWalk: false, resetStateToIdle: false });
        if (placed) {
          // If Milo somehow landed on the placed tile, step him cleanly onto its open approach tile first
          const slot = registry.resolveSlots(placed, 'dog')[0];
          if (slot) {
            const cur = milo.getCurrentTile();
            if (cur.floor === placed.floor && cur.x === placed.x && cur.z === placed.z) {
              milo.position = tileToWorld(slot.approachTile.x, slot.approachTile.z, slot.approachTile.floor);
            }
            milo.goToSlot(grid, slot, allAgents);
            milo.statusLabel = 'Sleeping under plaid blanket 🎀';
          }
        }
      } else {
        this.teardownBlanketRoutine(agents, registry, callbacks);
      }
      return;
    }

    if (this.state.blanketPhase === 'to_blanket_up' && milo.path.length === 0) {
      const meta = this.state.carriedBlanketMeta;
      if (!meta) {
        this.teardownBlanketRoutine(agents, registry, callbacks);
        return;
      }
      callbacks.runTransientWorldMutation(() => {
        registry.removeObject(meta.instanceId);
      });
      callbacks.playSound?.('item_pickup');
      milo.carriedItem = 'milo_blanket';
      // Walk to the open approach tile IN FRONT of Milo's downstairs home spot so he never drops it under his paws!
      const frontOffset =
        meta.rotation === 0
          ? { dx: 0, dz: 1 }
          : meta.rotation === 180
            ? { dx: 0, dz: -1 }
            : meta.rotation === 90
              ? { dx: -1, dz: 0 }
              : { dx: 1, dz: 0 };
      const idealApproach: TileCoord = {
        floor: 0,
        x: meta.x + frontOffset.dx,
        z: meta.z + frontOffset.dz,
      };
      const approachHome =
        (grid.isWalkable(idealApproach.floor, idealApproach.x, idealApproach.z)
          ? idealApproach
          : findNearestUnoccupiedWalkableTile(grid, idealApproach, allAgents, milo.id, 3)) ??
        { floor: 0 as const, x: 13, z: 1 };
      if (!milo.walkToTile(grid, approachHome, 'Carrying blanket back to Living Room 🎀', allAgents)) {
        this.teardownBlanketRoutine(agents, registry, callbacks);
        return;
      }
      this.state.blanketPhase = 'carrying_down';
      this.state.blanketHardTimeout = 35;
      return;
    }

    if (this.state.blanketPhase === 'carrying_down' && milo.path.length === 0 && milo.floor === 0) {
      const meta = this.state.carriedBlanketMeta;
      if (meta) {
        milo.carriedItem = 'none';
        placeItemNearHome(grid, registry, meta, allAgents, milo.id, callbacks);
        const placed = registry.get(meta.instanceId);
        if (placed) {
          const cur = milo.getCurrentTile();
          if (cur.floor === placed.floor && cur.x === placed.x && cur.z === placed.z) {
            const safeOut =
              registry.resolveSlots(placed, 'dog')[0]?.approachTile ??
              findNearestUnoccupiedWalkableTile(grid, cur, allAgents, milo.id, 2);
            if (safeOut) {
              milo.position = tileToWorld(safeOut.x, safeOut.z, safeOut.floor);
            }
          }
        }
      }
      this.state.blanketPhase = 'idle';
      this.state.carriedBlanketMeta = null;
      this.state.upstairsBlanketDropTile = null;
      this.state.leases.release(milo, 'milo_blanket', { stopWalk: false, resetStateToIdle: false });
      milo.statusLabel = 'Blanket back in Living Room! 🎀';
    }
  }

  /**
   * Selects a wide-open Bedroom 1 carpet tile (with clear floor on all sides & a clear South
   * approach tile) so Milo's nighttime blanket never traps him between the bed and wall!
   */
  private pickUpstairsBlanketSpots(
    grid: NavGrid,
    allAgents: readonly CharacterAgent[],
    miloId: string,
    avoidTile?: TileCoord
  ): { dropTile: TileCoord; approachTile: TileCoord } {
    const preferredCandidates: TileCoord[] = [
      { floor: 1, x: 20, z: 4 }, // Wide-open center of Bedroom 1 in front of bed!
      { floor: 1, x: 21, z: 4 },
      { floor: 1, x: 19, z: 4 },
      { floor: 1, x: 20, z: 3 },
      { floor: 1, x: 21, z: 3 },
      { floor: 1, x: 20, z: 5 },
      { floor: 1, x: 22, z: 4 },
    ];
    for (const c of preferredCandidates) {
      if (avoidTile && c.x === avoidTile.x && c.z === avoidTile.z) continue;
      const app: TileCoord = { floor: 1, x: c.x, z: c.z + 1 };
      if (
        grid.isOpenIdleTile(c.floor, c.x, c.z) &&
        grid.isWalkable(app.floor, app.x, app.z)
      ) {
        return { dropTile: c, approachTile: app };
      }
    }
    const openFallback =
      findNearestUnoccupiedOpenIdleTile(grid, { floor: 1, x: 20, z: 4 }, allAgents, miloId, 5) ??
      findNearestUnoccupiedWalkableTile(grid, { floor: 1, x: 20, z: 4 }, allAgents, miloId, 5) ??
      { floor: 1 as const, x: 20, z: 4 };
    const appFallback =
      (grid.isWalkable(1, openFallback.x, openFallback.z + 1)
        ? { floor: 1 as const, x: openFallback.x, z: openFallback.z + 1 }
        : findNearestUnoccupiedWalkableTile(grid, openFallback, allAgents, miloId, 2)) ??
      openFallback;
    return { dropTile: openFallback, approachTile: appFallback };
  }

  teardownBlanketRoutine(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const { milo } = agents;
    if (this.state.carriedBlanketMeta && !registry.get(this.state.carriedBlanketMeta.instanceId)) {
      restoreObjectNearHome(registry, this.state.carriedBlanketMeta, callbacks, grid, milo.id);
    }
    if (milo.carriedItem === 'milo_blanket' || this.state.leases.isOwnedBy(milo, 'milo_blanket')) {
      milo.carriedItem = 'none';
    }
    if (this.state.blanketPhase !== 'idle') {
      if (!this.state.leases.release(milo, 'milo_blanket') && !this.state.leases.hasLease(milo)) {
        milo.releaseScriptSafely();
      }
    }
    this.state.blanketPhase = 'idle';
    this.state.carriedBlanketMeta = null;
    this.state.upstairsBlanketDropTile = null;
    this.state.blanketHardTimeout = 0;
  }

  // ==================== 3. MILO PROTECTIVE TOY / BLANKET GUARD ====================
  updateMiloItemGuard(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    callbacks: ActivityCallbacks
  ): void {
    const { milo } = agents;

    if (this.state.guardPhase === 'idle') {
      if (
        autonomyEnabled &&
        !this.state.isAgentReservedForManual('milo') &&
        isRoutineAutoEnabled('miloGuard') &&
        this.state.guardAutoCooldown <= 0 &&
        this.state.blanketPhase === 'idle' &&
        !milo.onStairs &&
        !milo.inScriptOverride &&
        milo.floor === 0
      ) {
        // Occasionally have Kandy or a cat in the Living Room pick up Milo's ball, teddy, or blanket!
        const miloItems = registry
          .getAll()
          .filter((o) => MILO_PROTECTED_DEFS.has(o.def.defId) && o.floor === 0);
        const candidates = [agents.raja, agents.kandy, agents.rani, agents.billie].filter(
          (a) =>
            !this.state.isAgentReservedForManual(a.id) &&
            !a.onStairs &&
            !a.inScriptOverride &&
            !a.isOutdoors &&
            a.floor === 0 &&
            a.currentRoom === 'living_room'
        );
        if (miloItems.length > 0 && candidates.length > 0) {
          const thief = candidates[Math.floor(Math.random() * candidates.length)];
          const target = miloItems[Math.floor(Math.random() * miloItems.length)];
          if (this.triggerItemPickup(thief, target.instanceId, grid, registry, agents, allAgents, callbacks)) {
            this.state.guardAutoCooldown = sampleRoutineCooldown('miloGuard', 0.4);
            recordSimTrace('routine', `🛡️ Milo Protective Guard (${thief.displayName} pinched toy)`);
          } else {
            this.state.guardAutoCooldown = 14;
          }
        } else {
          this.state.guardAutoCooldown = 10;
        }
      }
      return;
    }

    this.state.guardHardTimeout -= dt;
    const needsThief =
      this.state.guardPhase === 'thief_approaching' ||
      this.state.guardPhase === 'milo_chasing' ||
      this.state.guardPhase === 'milo_barking' ||
      this.state.guardPhase === 'thief_startled';
    if (this.state.guardHardTimeout <= 0 || !this.state.guardItem || (needsThief && !this.state.guardThief)) {
      this.teardownMiloGuard(agents, registry, callbacks, grid);
      return;
    }

    const thief = this.state.guardThief!;
    const item = this.state.guardItem;
    const shortName =
      item.defId === 'milo_blanket'
        ? 'blanket'
        : item.defId === 'milo_ball'
          ? 'lime ball'
          : item.defId === 'milo_tug_rope'
            ? 'rainbow tug rope'
            : 'teddy';

    if (this.state.guardPhase === 'thief_approaching' && thief.path.length === 0) {
      // Never hijack Milo if he went outdoors, stepped onto stairs, or entered another script while thief walked over!
      const miloUnavailable =
        milo.isOutdoors ||
        milo.onStairs ||
        milo.inScriptOverride ||
        milo.inFreeformMotion ||
        milo.isJumping ||
        this.state.blanketPhase !== 'idle' ||
        this.state.teddyPhase !== 'idle' ||
        this.state.tugPhase !== 'idle' ||
        this.state.raniSwatPhase !== 'idle' ||
        this.state.isAgentInFeatherWand('milo') ||
        this.state.catFlapTrips.has('milo') ||
        this.state.kitchenRefugees.has('milo');
      if (
        miloUnavailable ||
        !this.state.leases.tryAcquire(milo, {
          ownerId: 'milo_guard',
          priority: LOCK_PRIORITY.guard,
          onPreempt: () => this.teardownMiloGuard(agents, registry, callbacks, grid),
        })
      ) {
        if (this.state.leases.isOwnedBy(thief, 'milo_guard') || !this.state.leases.hasLease(thief)) {
          thief.carriedItem = 'none';
          if (!this.state.leases.release(thief, 'milo_guard') && !this.state.leases.hasLease(thief)) {
            thief.releaseScriptSafely();
          }
        }
        this.state.guardPhase = 'idle';
        this.state.guardThief = null;
        this.state.guardItem = null;
        this.state.guardHardTimeout = 0;
        return;
      }

      // Thief picks up the item and walks 3 tiles away!
      callbacks.runTransientWorldMutation(() => {
        registry.removeObject(item.instanceId);
      });
      callbacks.playSound?.('item_pickup');
      thief.carriedItem = item.defId;
      const moveAway =
        findNearestUnoccupiedWalkableTile(
          grid,
          { floor: thief.floor, x: Math.min(22, thief.getCurrentTile().x + 3), z: Math.max(3, thief.getCurrentTile().z - 3) },
          allAgents,
          thief.id,
          3
        ) ?? { floor: 0 as const, x: 17, z: 7 };
      thief.walkToTile(grid, moveAway, `Carrying Milo's ${shortName}`, allAgents);

      // Milo IMMEDIATELY gets furious and charges over barking extra loudly!
      if (milo.getActiveSlot()) milo.vacateActiveSlot(grid, allAgents);
      milo.isAngry = true;
      milo.walkToTile(grid, moveAway, `Furiously chasing ${thief.displayName}! 💢`, allAgents);
      callbacks.playSound?.('bark_milo_angry');
      callbacks.showBubble(
        'milo',
        '🎀 Milo',
        '#dc2626',
        `GRRR!! WOOF!! PUT MY ${shortName.toUpperCase()} DOWN!! 💢`,
        3.0
      );
      this.state.guardPhase = 'milo_chasing';
      this.state.guardHardTimeout = 24;
      return;
    }

    if (this.state.guardPhase === 'milo_chasing') {
      const dist = Math.hypot(
        milo.position.x - thief.position.x,
        milo.position.z - thief.position.z
      );
      if (milo.floor === thief.floor && (dist <= 1.35 || (milo.path.length === 0 && thief.path.length === 0))) {
        thief.stopWalking(true);
        milo.stopWalking(false);
        milo.faceToward(thief.position);
        thief.faceToward(milo.position);
        milo.state = 'talking';
        milo.isAngry = true;
        milo.statusLabel = `Furiously barking at ${thief.displayName}! 💢`;
        callbacks.playSound?.('bark_milo_angry');
        callbacks.showBubble(
          'milo',
          '🎀 Milo',
          '#dc2626',
          `WOOF!! BARK!! BARK!! DROP MY ${shortName.toUpperCase()} RIGHT NOW!! 💢🎀`,
          2.8
        );
        this.state.guardPhase = 'milo_barking';
        this.state.guardTimer = 0.52;
      } else if (milo.path.length === 0 && !milo.onStairs) {
        const chaseTile = findNearestUnoccupiedWalkableTile(
          grid,
          thief.getCurrentTile(),
          allAgents,
          milo.id,
          2
        );
        if (chaseTile) milo.walkToTile(grid, chaseTile, `Furiously chasing ${thief.displayName}! 💢`, allAgents);
      }
      return;
    }

    if (this.state.guardPhase === 'milo_barking') {
      milo.faceToward(thief.position);
      thief.faceToward(milo.position);
      this.state.guardTimer -= dt;
      if (this.state.guardTimer <= 0) {
        // Extra-loud angry bark STARTLES the thief — they visibly shake in fright before dropping it!
        thief.isStartled = true;
        thief.state = 'idle';
        thief.statusLabel = `Startled by Milo's loud bark! ❗`;
        callbacks.playSound?.('startle_yelp');
        if (thief.species === 'cat') {
          callbacks.playSound?.(
            thief.id === 'rani' ? 'meow_rani' : thief.id === 'raja' ? 'meow_raja' : 'meow_billie'
          );
        }
        const accent =
          thief.id === 'kandy'
            ? '#d97706'
            : thief.id === 'rani'
              ? '#9d174d'
              : thief.id === 'raja'
                ? '#ca8a04'
                : '#334155';
        callbacks.showBubble(
          thief.id,
          thief.displayName,
          accent,
          thief.id === 'kandy'
            ? 'WHOA!! Alright Milo, chill — I’m putting it down!!'
            : thief.id === 'rani'
              ? 'EEP!! Such volume!! Take it, loud little beast!!'
              : 'YIKES!! Okay okay — don’t bite my tail!!',
          2.6
        );
        this.state.guardPhase = 'thief_startled';
        this.state.guardTimer = 1.25;
      }
      return;
    }

    if (this.state.guardPhase === 'thief_startled') {
      milo.faceToward(thief.position);
      thief.faceToward(milo.position);
      this.state.guardTimer -= dt;
      if (this.state.guardTimer <= 0) {
        // Shake finishes -> thief drops the object onto a nearby walkable tile & Milo calms down to retrieve it!
        thief.isStartled = false;
        milo.isAngry = false;
        const dropTile =
          findNearestUnoccupiedWalkableTile(grid, thief.getCurrentTile(), allAgents, thief.id, 3) ??
          thief.getCurrentTile();
        thief.carriedItem = 'none';
        callbacks.runTransientWorldMutation(() => {
          registry.placeNew(item.instanceId, item.defId, dropTile.floor, dropTile.x, dropTile.z, item.rotation);
        });
        callbacks.playSound?.('item_drop');
        this.state.leases.release(thief, 'milo_guard', { stopWalk: false, resetStateToIdle: false });
        // Release guardThief immediately so a subsequent teardown never wipes their next script!
        this.state.guardThief = null;
        this.state.guardPhase = 'milo_to_dropped';
        this.state.guardTimer = 0.45;
      }
      return;
    }

    if (this.state.guardPhase === 'milo_to_dropped') {
      this.state.guardTimer -= dt;
      if (this.state.guardTimer <= 0) {
        // Milo picks up his dropped item and carries it straight back to its original starting position!
        callbacks.runTransientWorldMutation(() => {
          registry.removeObject(item.instanceId);
        });
        callbacks.playSound?.('item_pickup');
        milo.carriedItem = item.defId;
        // Walk to the open approach tile IN FRONT of the item's home spot so Milo never drops it under his own paws!
        const frontOffset =
          item.rotation === 0
            ? { dx: 0, dz: 1 }
            : item.rotation === 180
              ? { dx: 0, dz: -1 }
              : item.rotation === 90
                ? { dx: -1, dz: 0 }
                : { dx: 1, dz: 0 };
        const idealApproach: TileCoord = {
          floor: item.floor,
          x: item.x + frontOffset.dx,
          z: item.z + frontOffset.dz,
        };
        const approachHome =
          (grid.isWalkable(idealApproach.floor, idealApproach.x, idealApproach.z)
            ? idealApproach
            : findNearestUnoccupiedWalkableTile(grid, idealApproach, allAgents, milo.id, 3)) ??
          { floor: item.floor, x: item.x, z: item.z };
        milo.walkToTile(grid, approachHome, `Returning ${shortName} to its spot! 🎀`, allAgents);
        this.state.guardPhase = 'milo_returning';
        this.state.guardHardTimeout = 24;
      }
      return;
    }

    if (this.state.guardPhase === 'milo_returning' && milo.path.length === 0) {
      milo.carriedItem = 'none';
      placeItemNearHome(grid, registry, item, allAgents, milo.id, callbacks);
      const placed = registry.get(item.instanceId);
      if (placed) {
        const cur = milo.getCurrentTile();
        if (cur.floor === placed.floor && cur.x === placed.x && cur.z === placed.z) {
          const safeOut =
            registry.resolveSlots(placed, 'dog')[0]?.approachTile ??
            findNearestUnoccupiedWalkableTile(grid, cur, allAgents, milo.id, 2);
          if (safeOut) {
            milo.position = tileToWorld(safeOut.x, safeOut.z, safeOut.floor);
          }
        }
      }
      callbacks.playSound?.('item_drop');
      callbacks.playSound?.('bark_milo');
      callbacks.showBubble(
        'milo',
        '🎀 Milo',
        '#0d9488',
        `Safe back in its spot! TA-DA!! 🎀`,
        2.6
      );
      this.state.leases.release(milo, 'milo_guard', { stopWalk: false, resetStateToIdle: false });
      milo.statusLabel = `Returned ${shortName} safely! 🎀`;
      this.state.guardPhase = 'idle';
      this.state.guardThief = null;
      this.state.guardItem = null;
    }
  }

  teardownMiloGuard(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    if (this.state.guardItem && !registry.get(this.state.guardItem.instanceId)) {
      restoreObjectNearHome(registry, this.state.guardItem, callbacks, grid, agents.milo.id);
    }
    if (this.state.guardThief) {
      const thief = this.state.guardThief;
      if (this.state.leases.isOwnedBy(thief, 'milo_guard') || !this.state.leases.hasLease(thief)) {
        thief.carriedItem = 'none';
        thief.isStartled = false;
        if (!this.state.leases.release(thief, 'milo_guard') && !this.state.leases.hasLease(thief)) {
          thief.releaseScriptSafely();
        }
      }
    }
    const miloWasOwnedByGuard =
      this.state.leases.isOwnedBy(agents.milo, 'milo_guard') ||
      (this.state.guardPhase !== 'idle' &&
        this.state.guardPhase !== 'thief_approaching' &&
        !this.state.leases.hasLease(agents.milo));
    if (miloWasOwnedByGuard) {
      agents.milo.carriedItem = 'none';
      agents.milo.isAngry = false;
      if (
        !this.state.leases.release(agents.milo, 'milo_guard') &&
        !this.state.leases.hasLease(agents.milo)
      ) {
        agents.milo.releaseScriptSafely();
      }
    }
    this.state.guardPhase = 'idle';
    this.state.guardThief = null;
    this.state.guardItem = null;
    this.state.guardHardTimeout = 0;
  }

  // ==================== 4. CAT SURFACE-JUMP KNOCK-OFF (`BAP!`) & KANDY TIDY-UP ====================
  updateCatKnockOffsAndTidy(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    callbacks: ActivityCallbacks
  ): void {
    const cats = [agents.raja, agents.rani, agents.billie];
    const slotToSurface: Record<string, KnockableSurfaceDefId> = {
      cat_jump_coffee_table: 'rustic_iron_coffee_table',
      cat_jump_kitchen_counter: 'kitchen_right_return',
      cat_jump_pc_desk: 'pc_pedestal_desk',
      cat_bat_bakers_rack: 'marvel_bakers_rack',
      cat_inspect_marvel_rack: 'marvel_bakers_rack',
    };

    for (const cat of cats) {
      if (!isRoutineAutoEnabled('catKnockOff')) break;
      const slot = cat.getActiveSlot();
      const surfaceDefId = slot ? slotToSurface[slot.slotId] : undefined;
      if (!surfaceDefId) {
        this.state.catPerchTimers.delete(cat.id);
        continue;
      }

      const intact = props.getKnockableOnSurface(surfaceDefId, cat.id);
      if (intact.length === 0) continue;

      const prev = this.state.catPerchTimers.get(cat.id) ?? 0;
      const next = prev + dt;
      this.state.catPerchTimers.set(cat.id, next);

      // Raja loves bapping things quickly (1.5s); Billie bats rack gear eagerly (2.2s) & tables at 3.4s; Rani at 3.4s
      const threshold =
        cat.id === 'raja'
          ? 1.5
          : cat.id === 'billie' && surfaceDefId === 'marvel_bakers_rack'
            ? 2.2
            : 3.4;
      if (next >= threshold) {
        this.state.catPerchTimers.set(cat.id, -8.0); // Don't spam multiple knocks in one perch
        const chosen = intact[Math.floor(Math.random() * intact.length)];
        if (props.knockProp(chosen.id, cat.id)) {
          callbacks.playSound?.('prop_knock');
          callbacks.playSound?.(
            cat.id === 'rani' ? 'meow_rani' : cat.id === 'raja' ? 'meow_raja' : 'meow_billie'
          );
          const catAccent =
            cat.id === 'raja' ? '#ca8a04' : cat.id === 'rani' ? '#9d174d' : '#334155';
          const catIcon = cat.id === 'rani' ? '👑' : '👼';
          const line =
            chosen.kind === 'coffee_mug'
              ? `Watch this ${chosen.label} slide off... BAP! ${catIcon}`
              : chosen.kind === 'ashtray'
                ? `Oops — gravity got the ashtray! BAP! ${catIcon}`
                : chosen.kind === 'vr_headset'
                  ? cat.id === 'billie'
                    ? `HMPH. Testing gravity on the Meta Quest VR headset... BAP! ${catIcon}`
                    : `Ooh, shiny VR headset — watch it tumble! BAP! ${catIcon}`
                  : chosen.kind === 'vr_controller'
                    ? cat.id === 'billie'
                      ? `Security drop-test on the ${chosen.label}. BAP! ${catIcon}`
                      : `BAP! Off goes the ${chosen.label}!! ${catIcon}`
                    : chosen.kind === 'game_controller'
                      ? cat.id === 'billie'
                        ? `HMPH. Player 2 controller knocked off the shelf. BAP! ${catIcon}`
                        : `My turn on the ${chosen.label} — BAP!! ${catIcon}`
                      : `BAP! Off goes the packet of cigarettes! ${catIcon}`;
          callbacks.showBubble(cat.id, `${catIcon} ${cat.displayName}`, catAccent, line, 3.0);

          // If Kandy is in the SAME ROOM, he reacts right away!
          if (agents.kandy.currentRoom === cat.currentRoom && !agents.kandy.onStairs) {
            const kandyLine =
              chosen.kind === 'cigarettes'
                ? `Oi ${cat.displayName}! Leave my cigarettes alone!`
                : chosen.kind === 'vr_headset'
                  ? `OI ${cat.displayName.toUpperCase()}!! Watch the VR headset — that wasn't cheap!!`
                  : chosen.kind === 'vr_controller' || chosen.kind === 'game_controller'
                    ? `Oi ${cat.displayName}! Stop swatting the ${chosen.label} off the Baker's Rack!`
                    : `${cat.displayName}! Leave my ${chosen.label} alone!`;
            callbacks.showBubble('kandy', '👓 Kandy', '#d97706', kandyLine, 3.0);
          }
        }
      }
    }

    // Kandy tidies knocked props back onto their table/counter/shelf!
    const { kandy } = agents;
    if (this.state.kandyTidyingPropId) {
      this.state.kandyTidyTimeout -= dt;
      if (this.state.kandyTidyTimeout <= 0 || kandy.path.length === 0) {
        const tidied = props.getById(this.state.kandyTidyingPropId);
        if (tidied) {
          // Pick up all knocked props from this same shelf/table in one neat tidy-up!
          for (const knocked of props.getKnocked()) {
            if (knocked.surfaceDefId === tidied.surfaceDefId) {
              props.resetProp(knocked.id);
            }
          }
        } else {
          props.resetProp(this.state.kandyTidyingPropId);
        }
        callbacks.showBubble(
          'kandy',
          '👓 Kandy',
          '#d97706',
          tidied?.surfaceDefId === 'marvel_bakers_rack'
            ? "Back neatly on the Baker's Rack shelf you go."
            : 'Back up on the table you go.',
          2.4
        );
        this.state.kandyTidyingPropId = null;
        this.state.tidyCooldown = sampleRoutineCooldown('kandyTidy', 0.25);
      }
      return;
    }

    if (
      autonomyEnabled &&
      !this.state.isAgentReservedForManual('kandy') &&
      isRoutineAutoEnabled('kandyTidy') &&
      this.state.tidyCooldown <= 0 &&
      !kandy.isOutdoors &&
      !kandy.onStairs &&
      !kandy.inScriptOverride &&
      !this.state.leases.hasLease(kandy) &&
      kandy.floor === 0 &&
      kandy.path.length === 0
    ) {
      const knocked = props.getKnocked();
      if (knocked.length > 0) {
        const target = knocked[0];
        const parent = props.getParentObject(registry, target.surfaceDefId);
        if (parent) {
          const slots = registry.resolveSlots(parent, 'human');
          const ideal = slots[0]?.approachTile ?? {
            floor: parent.floor,
            x: parent.x,
            z: parent.z,
          };
          const approach =
            findNearestUnoccupiedWalkableTile(grid, ideal, allAgents, kandy.id, 3) ?? ideal;
          if (approach && kandy.walkToTile(grid, approach, `Tidying ${target.label}`, allAgents)) {
            this.state.kandyTidyingPropId = target.id;
            this.state.kandyTidyTimeout = 14;
          }
        }
      }
    }
  }
}
