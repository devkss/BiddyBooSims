import type { SoundEffectId } from '../audio/SoundEngine';
import type { TileCoord } from '../config/houseLayout';
import type { CharacterAgent } from './CharacterAgent';
import type { NavGrid } from './NavGrid';
import {
  findNearestUnoccupiedOpenIdleTile,
  getSlotOccupant,
  isTileOccupiedByPeer,
} from './Occupancy';
import type { WorldRegistry } from './WorldRegistry';

export interface PetBubbleCallback {
  (speakerId: string, speakerLabel: string, accentColor: string, text: string, durationSec?: number): void;
}

type BowlGuardPhase = 'idle' | 'billie_approaching' | 'staring_down' | 'billie_holding';

/**
 * Coordinates signature household pet AI scripts cleanly with bulletproof teardown:
 * 1. Billie Bowl Guardian: catches Milo sneaking food from the cat bowls (`pet_bowls`),
 *    marches over, glares stoically ("HMPH."), and sends Milo back to his own turquoise bowl!
 * 2. Raja & Milo Best-Pals Play-Chase: energetic indoor tag / zoomies around the furniture!
 */
export class PetBehaviorDirector {
  private bowlGuardPhase: BowlGuardPhase = 'idle';
  private bowlGuardTimer = 0;
  private bowlGuardCooldown = 0;
  private bowlGuardHardTimeout = 0;

  private playActive = false;
  private playRemaining = 0;
  private playNextDashTimer = 0;
  private playCooldown = 10.0; // Spark their first play burst ~10s after load!

  get isBowlGuardActive(): boolean {
    return this.bowlGuardPhase !== 'idle';
  }

  get isPlayChaseActive(): boolean {
    return this.playActive;
  }

  /**
   * Forces an immediate teardown of any active pet scripts (e.g., if furniture is removed
   * or a user clicks to manually command one of the pets).
   */
  cancelAll(billie: CharacterAgent, milo: CharacterAgent, raja: CharacterAgent): void {
    this.teardownBowlGuard(billie, milo);
    this.teardownPlayChase(raja, milo);
  }

  cancelPlayForUserCommand(agentId: string, raja: CharacterAgent, milo: CharacterAgent): void {
    if (this.playActive && (agentId === 'raja' || agentId === 'milo')) {
      this.teardownPlayChase(raja, milo);
    }
  }

  update(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    billie: CharacterAgent,
    milo: CharacterAgent,
    raja: CharacterAgent,
    autonomyEnabled: boolean,
    showBubble: PetBubbleCallback,
    allAgents: readonly CharacterAgent[] = [billie, milo, raja],
    playSound?: (id: SoundEffectId) => void
  ): void {
    if (this.bowlGuardCooldown > 0) this.bowlGuardCooldown -= dt;
    if (this.playCooldown > 0) this.playCooldown -= dt;

    this.updateBowlGuardian(dt, grid, registry, billie, milo, raja, showBubble, allAgents, playSound);
    if (autonomyEnabled) {
      this.updateRajaMiloPlay(dt, grid, billie, milo, raja, showBubble, allAgents, playSound);
    }
  }

  private updateBowlGuardian(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    billie: CharacterAgent,
    milo: CharacterAgent,
    raja: CharacterAgent,
    showBubble: PetBubbleCallback,
    allAgents: readonly CharacterAgent[],
    playSound?: (id: SoundEffectId) => void
  ): void {
    const miloEatingCatBowl =
      milo.state === 'eating' && milo.getActiveSlot()?.defId === 'pet_bowls';

    // 1. Trigger Billie interception when Milo sneaks from cat bowls (only when Billie is on Floor 0!)
    if (this.bowlGuardPhase === 'idle') {
      if (
        miloEatingCatBowl &&
        this.bowlGuardCooldown <= 0 &&
        !billie.onStairs &&
        billie.floor === 0 &&
        !billie.inScriptOverride &&
        !milo.inScriptOverride
      ) {
        // Cancel Raja-Milo play if it somehow overlapped
        if (this.playActive) this.teardownPlayChase(raja, milo);

        const miloTile = milo.getCurrentTile();
        const interceptTile =
          this.findAdjacentOpenTile(grid, miloTile, 2, allAgents, billie.id) ?? miloTile;
        const ok = billie.walkToTile(grid, interceptTile, 'Marching to warn Milo!', allAgents);
        if (ok) {
          this.bowlGuardPhase = 'billie_approaching';
          this.bowlGuardHardTimeout = 16.0;
          billie.inScriptOverride = true;
          milo.inScriptOverride = true;
          milo.statusLabel = 'Sneaking cat biscuits!';
          showBubble('milo', '🎀 Milo', '#0d9488', 'Ooh, sneaky cat biscuits! 🎀', 2.4);
          showBubble('billie', '👼 Billie', '#334155', 'HMPH. Not on my watch.', 2.6);
          playSound?.('meow_billie');
        }
      }
      return;
    }

    // Hard safety timeout so neither Billie nor Milo can ever get stuck
    this.bowlGuardHardTimeout -= dt;
    if (this.bowlGuardHardTimeout <= 0) {
      this.teardownBowlGuard(billie, milo);
      return;
    }

    // 2. Billie marching over to the cat bowls
    if (this.bowlGuardPhase === 'billie_approaching') {
      if (!miloEatingCatBowl) {
        // Milo already bolted or was redirected by player
        this.teardownBowlGuard(billie, milo);
        return;
      }

      const dist = Math.hypot(
        billie.position.x - milo.position.x,
        billie.position.z - milo.position.z
      );
      const arrived =
        billie.floor === milo.floor && (dist <= 1.25 || billie.path.length === 0);

      if (arrived) {
        billie.path = [];
        billie.speed = 0;
        billie.state = 'talking';
        billie.statusLabel = 'Warning Milo off!';
        billie.faceToward(milo.position);
        milo.faceToward(billie.position);
        showBubble(
          'billie',
          '👼 Billie',
          '#334155',
          'HMPH. Back away from the cat bowls. 👼',
          2.8
        );
        this.bowlGuardPhase = 'staring_down';
        this.bowlGuardTimer = 1.45;
      }
      return;
    }

    // 3. Stoic glare standoff -> send Milo scurrying to his own turquoise bowl!
    if (this.bowlGuardPhase === 'staring_down') {
      billie.faceToward(milo.position);
      this.bowlGuardTimer -= dt;
      if (this.bowlGuardTimer <= 0) {
        milo.clearScriptOverride();
        showBubble(
          'milo',
          '🎀 Milo',
          '#0d9488',
          'YIP!! Going to my own turquoise bowl! 🎀',
          2.8
        );
        playSound?.('bark_milo');
        this.sendMiloToOwnSpot(grid, registry, milo, allAgents);
        billie.statusLabel = 'Guarding the cat bowls';
        this.bowlGuardPhase = 'billie_holding';
        this.bowlGuardTimer = 2.0;
      }
      return;
    }

    // 4. Billie holds guard briefly, then strolls cleanly into open floor space & releases back to normal AI
    if (this.bowlGuardPhase === 'billie_holding') {
      this.bowlGuardTimer -= dt;
      if (this.bowlGuardTimer <= 0) {
        showBubble('billie', '👼 Billie', '#334155', 'Mrow. Bowls secured.', 2.2);
        playSound?.('meow_billie');
        this.teardownBowlGuard(billie, milo);
        const billieTile = billie.getCurrentTile();
        if (!grid.isOpenIdleTile(billieTile.floor, billieTile.x, billieTile.z)) {
          const openSpot = findNearestUnoccupiedOpenIdleTile(
            grid,
            billieTile,
            allAgents,
            billie.id,
            6
          );
          if (openSpot) {
            billie.walkToTile(grid, openSpot, 'Strolling away from bowls', allAgents);
          }
        }
        this.bowlGuardCooldown = 8.0;
      }
    }
  }

  private sendMiloToOwnSpot(
    grid: NavGrid,
    registry: WorldRegistry,
    milo: CharacterAgent,
    allAgents: readonly CharacterAgent[]
  ): void {
    // Prefer Milo's own turquoise bowl (`milo_corner`), else plaid blanket (`milo_blanket`), else open floor
    const allObjs = registry.getAll();
    const ownBowl = allObjs.find((o) => o.def.defId === 'milo_corner');
    if (ownBowl) {
      const slots = registry
        .resolveSlots(ownBowl, 'dog')
        .filter((s) => !getSlotOccupant(s, allAgents, milo.id, true));
      if (slots.length > 0 && milo.goToSlot(grid, slots[0], allAgents)) {
        milo.statusLabel = 'Retreating to own bowl!';
        return;
      }
    }
    const blanket = allObjs.find((o) => o.def.defId === 'milo_blanket');
    if (blanket) {
      const slots = registry
        .resolveSlots(blanket, 'dog')
        .filter((s) => !getSlotOccupant(s, allAgents, milo.id, true));
      if (slots.length > 0 && milo.goToSlot(grid, slots[0], allAgents)) {
        milo.statusLabel = 'Scurrying to plaid blanket!';
        return;
      }
    }
    const safeTile = this.pickOpenFloorTile(grid, milo.floor, milo.getCurrentTile(), 4, allAgents, milo.id);
    if (safeTile) {
      milo.walkToTile(grid, safeTile, 'Retreating from Billie!', allAgents);
    }
  }

  private teardownBowlGuard(billie: CharacterAgent, milo: CharacterAgent): void {
    this.bowlGuardPhase = 'idle';
    this.bowlGuardTimer = 0;
    this.bowlGuardHardTimeout = 0;
    billie.clearScriptOverride();
    milo.clearScriptOverride();
  }

  private updateRajaMiloPlay(
    dt: number,
    grid: NavGrid,
    _billie: CharacterAgent,
    milo: CharacterAgent,
    raja: CharacterAgent,
    showBubble: PetBubbleCallback,
    allAgents: readonly CharacterAgent[],
    playSound?: (id: SoundEffectId) => void
  ): void {
    if (this.bowlGuardPhase !== 'idle') return;

    if (!this.playActive) {
      const sameRoomDist = Math.hypot(
        raja.position.x - milo.position.x,
        raja.position.z - milo.position.z
      );
      if (
        this.playCooldown <= 0 &&
        !raja.onStairs &&
        !milo.onStairs &&
        !raja.inScriptOverride &&
        !milo.inScriptOverride &&
        raja.floor === milo.floor &&
        raja.currentRoom === milo.currentRoom &&
        sameRoomDist <= 4.6
      ) {
        this.playActive = true;
        this.playRemaining = 8.5;
        this.playNextDashTimer = 0;
        raja.inScriptOverride = true;
        milo.inScriptOverride = true;
        showBubble('raja', '👼 Raja', '#ca8a04', 'Race you, Milo! Zoomies time! 👼', 2.6);
        showBubble('milo', '🎀 Milo', '#0d9488', 'YIP!! Catch me, Raja!! 🎀', 2.6);
        playSound?.('meow_raja');
        playSound?.('bark_milo');
      }
      return;
    }

    this.playRemaining -= dt;
    if (this.playRemaining <= 0 || raja.floor !== milo.floor) {
      showBubble('milo', '🎀 Milo', '#0d9488', 'TA-DA!! Best pal chase ever! 🎀', 2.4);
      this.teardownPlayChase(raja, milo);
      this.playCooldown = 18 + Math.random() * 10;
      return;
    }

    this.playNextDashTimer -= dt;
    if (this.playNextDashTimer <= 0 || milo.path.length === 0) {
      const target = this.pickOpenFloorTile(grid, milo.floor, milo.getCurrentTile(), 4, allAgents, milo.id);
      if (target) {
        milo.walkToTile(grid, target, 'Playing tag with Raja!', allAgents);
        const chaseSpot =
          this.findAdjacentOpenTile(grid, target, 2, allAgents, raja.id) ?? target;
        raja.walkToTile(grid, chaseSpot, 'Chasing best pal Milo!', allAgents);
      }
      this.playNextDashTimer = 1.9;
    }
  }

  private teardownPlayChase(raja: CharacterAgent, milo: CharacterAgent): void {
    this.playActive = false;
    this.playRemaining = 0;
    this.playNextDashTimer = 0;
    raja.clearScriptOverride();
    milo.clearScriptOverride();
  }

  private findAdjacentOpenTile(
    grid: NavGrid,
    center: TileCoord,
    radius: number,
    peers: readonly CharacterAgent[] = [],
    selfId?: string
  ): TileCoord | null {
    const candidates: TileCoord[] = [];
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const dist = Math.hypot(dx, dz);
        if (dist < 1 || dist > radius + 0.2) continue;
        const nx = center.x + dx;
        const nz = center.z + dz;
        if (grid.isWalkable(center.floor, nx, nz)) {
          const tile: TileCoord = { floor: center.floor, x: nx, z: nz };
          if (!isTileOccupiedByPeer(tile, peers, selfId, 0.95)) {
            candidates.push(tile);
          }
        }
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort(
      (a, b) =>
        grid.getProximityPenalty(a.floor, a.x, a.z) -
        grid.getProximityPenalty(b.floor, b.x, b.z)
    );
    return candidates[0];
  }

  private pickOpenFloorTile(
    grid: NavGrid,
    floor: 0 | 1,
    awayFrom: TileCoord,
    minDistTiles: number,
    peers: readonly CharacterAgent[] = [],
    selfId?: string
  ): TileCoord | null {
    const all = grid.getAllWalkableTiles(floor);
    const free = all.filter((t) => !isTileOccupiedByPeer(t, peers, selfId, 1.15));
    const base = free.length > 0 ? free : all;
    const strictOpenFar = base.filter(
      (t) =>
        grid.isOpenIdleTile(t.floor, t.x, t.z) &&
        Math.hypot(t.x - awayFrom.x, t.z - awayFrom.z) >= minDistTiles
    );
    const strictOpenAny = base.filter((t) => grid.isOpenIdleTile(t.floor, t.x, t.z));
    const pool =
      strictOpenFar.length > 0
        ? strictOpenFar
        : strictOpenAny.length > 0
          ? strictOpenAny
          : base;
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }
}
