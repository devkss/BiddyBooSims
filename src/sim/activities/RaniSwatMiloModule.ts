import {
  tileToWorld,
  type TileCoord,
} from '../../config/houseLayout';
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
import type { NavGrid } from '../NavGrid';
import { findNearestUnoccupiedWalkableTile } from '../Occupancy';
import { simRandom } from '../rng';
import type { WorldRegistry } from '../WorldRegistry';
import {
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityState,
  type RaniSwatMiloOptions,
} from './types';

const RANI_LABEL = '👑 Queen Rani';
const RANI_COLOR = '#ec4899';
const MILO_LABEL = '🎀 Milo';
const MILO_COLOR = '#14b8a6';
const RAJA_LABEL = '👼 Raja';
const RAJA_COLOR = '#eab308';
const BILLIE_LABEL = '👼 Billie';
const BILLIE_COLOR = '#64748b';
const KANDY_LABEL = '👓 Kandy';
const KANDY_COLOR = '#d97706';

const RESCUER_NEARBY_RADIUS_M = 7.5;
const AUTO_RANI_MILO_MAX_DIST_M = 7.5;

const RANI_SCOLD_LINES = [
  'Milo!! Honestly, you’re far too loud and rowdy in MY house!! 👑😤',
  'Enough of that racket, Milo!! *BAP!* Learn some royal peace and quiet!! 👑💢',
  'Milo! Quit bouncing off the walls — *BAP! BAP!* Royal calm ONLY!! 👑😾',
] as const;

const MILO_RECOIL_LINES = [
  'YIP!! Ow — I was only playing!! 😰🐾',
  'EEP!! Sorry Your Majesty — retreating to my blanket!! 😰🛏️',
] as const;

const MILO_COWER_SCARED_LINES = [
  '*trembles* I was only playing!! Has she gone?! 👀🛏️',
  '*shivers* Is Queen Rani still looking?! I didn’t mean to be loud!! 👀💦',
  '*peeks out* Has she gone yet?! I was literally just playing!! 🛏️😰',
] as const;

const MILO_COWER_COMFORTED_LINES = [
  '*sniffs* Thanks… I really was only playing… 🥺❤️',
  '*peeks out* Phew… glad you’re here! She’s scary when she swats! 🥺🐾',
] as const;

const RAJA_PROTECT_LINES = [
  'Don’t worry little bro — I’ve got your back! She’s all bark, no bite! 💛🛡️',
  'Hey Milo, you’re safe with me mate! I’ll keep Queen Grumpy away! 💛🐾',
] as const;

const BILLIE_WARN_LINES = [
  'Leave little Milo alone, Rani. Let the lad play. 🕶️🐾',
  'Oi, Rani — pack it in! Let little Milo play in peace. 🕶️',
] as const;

const RANI_REPLY_TO_BILLIE_LINES = [
  'Hmph! He was disturbing my royal serenity… fine, for now. 👑😒',
  'Tch! Very well, Officer Billie… I’ll let him off with a royal warning! 👑🙄',
] as const;

const KANDY_COMFORT_LINES = [
  'Aww, it’s okay Milo mate — *pat pat* — you were only playing! Queen Rani’s just being a diva! ❤️',
  'There, there little buddy — *pat pat* — you’re a good boy! Don’t mind her royal grumpiness! ❤️🐾',
] as const;

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(simRandom() * items.length)] ?? items[0];
}

function dist2D(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Strictly enforces the 8:00 AM – 10:00 PM daytime window for autonomous Queen Rani swatting Milo:
 * - Never fires at `'night'` (even under HUD manual override).
 * - In live UK-clock Auto mode (`ukHour` provided): requires `8 <= ukHour < 22`.
 * - In explicit HUD `morning` / `afternoon` / `evening` modes (`ukHour === undefined`): allowed.
 */
export function isRaniSwatWindow(timeOfDay: TimeOfDay, ukHour?: number): boolean {
  if (timeOfDay === 'night') return false;
  if (ukHour !== undefined) {
    return ukHour >= 8 && ukHour < 22;
  }
  return true;
}

type RescuerId = 'raja' | 'billie' | 'kandy';

/**
 * V2.57 Milestone 3 — Queen Rani Tells Off & Swats Milo + Under-Blanket Cowering + Household Rescue:
 * - Daytime-only (`8am–10pm`) autonomous routine when Milo is awake & active indoors.
 * - Rani approaches & double-swats Milo (`scold_swat`) → Milo recoils (`swat_recoil`) and bolts to
 *   `milo_blanket` to hide beneath the organic creased plaid tent (`blanket_cower`).
 * - Nearby free rescuers join automatically with independent single-rescuer leases:
 *   - **Raja nearby**: rushes beside Milo's blanket to guard & reassure (`protect_milo`, `comforted = true`).
 *   - **Billie nearby**: marches up to Queen Rani to warn her to leave little Milo alone (`warn_rani`).
 *   - **Kandy nearby & Raja NOT protecting Milo**: kneels beside Milo's blanket with gentle pats (`comfort_milo`, `comforted = true`).
 */
export class RaniSwatMiloModule {
  private rajaRepathRetries = 0;
  private billieRepathRetries = 0;
  private kandyRepathRetries = 0;

  constructor(private readonly state: ActivityState) {}

  private isAgentCoreBusy(agent: CharacterAgent): boolean {
    if (
      agent.isOutdoors ||
      agent.onStairs ||
      agent.inScriptOverride ||
      agent.inFreeformMotion ||
      agent.isJumping
    ) {
      return true;
    }
    return this.state.isAgentReservedForManual(agent.id);
  }

  private isRaniBusy(agents: ActivityAgents): boolean {
    const s = this.state;
    if (this.isAgentCoreBusy(agents.rani)) return true;
    if (s.doorPhase !== 'idle' || s.raniMirrorPhase !== 'idle') return true;
    if (s.kitchenRefugees.has('rani')) return true;
    if (s.guardPhase !== 'idle' && s.guardThief?.id === 'rani') return true;
    if (s.bellyPhase !== 'idle' && s.bellyPetId === 'rani') return true;
    if (s.tugPhase !== 'idle' && s.tugPartnerId === 'rani') return true;
    if (s.laserPhase === 'rani_tease') return true;
    if (s.raniSwatPhase !== 'idle' || s.isAgentInFeatherWand('rani')) return true;
    return false;
  }

  private isMiloBusy(agents: ActivityAgents): boolean {
    const s = this.state;
    if (this.isAgentCoreBusy(agents.milo)) return true;
    if (s.catFlapTrips.has('milo') || s.gardenChasePhase !== 'idle') return true;
    if (s.blanketPhase !== 'idle' || s.guardPhase !== 'idle' || s.teddyPhase !== 'idle') return true;
    if (s.tugPhase !== 'idle') return true;
    if (s.bellyPhase !== 'idle' && (s.bellyPetId === 'milo' || s.bellyHelperId === 'milo')) return true;
    if (s.kitchenRefugees.has('milo')) return true;
    if (s.raniSwatPhase !== 'idle' || s.isAgentInFeatherWand('milo')) return true;
    return false;
  }

  private isRajaFreeToRescue(agents: ActivityAgents): boolean {
    const s = this.state;
    const { raja } = agents;
    if (this.isAgentCoreBusy(raja) || raja.state === 'napping') return false;
    if (s.catFlapTrips.has('raja') || s.gardenChasePhase !== 'idle') return false;
    if (s.laserPhase !== 'idle') return false;
    if (s.rajaTpPhase === 'to_roll' || s.rajaTpPhase === 'unraveling' || s.rajaTpPhase === 'pouncing_pile') {
      return false;
    }
    if (s.guardPhase !== 'idle' && s.guardThief?.id === 'raja') return false;
    if (s.bellyPhase !== 'idle' && (s.bellyPetId === 'raja' || s.bellyHelperId === 'raja')) return false;
    if (s.tugPhase !== 'idle' && s.tugPartnerId === 'raja') return false;
    if (s.kitchenRefugees.has('raja') || s.isAgentInFeatherWand('raja')) return false;
    return true;
  }

  private isBillieFreeToWarn(agents: ActivityAgents): boolean {
    const s = this.state;
    const { billie } = agents;
    if (this.isAgentCoreBusy(billie) || billie.state === 'napping') return false;
    if (s.catFlapTrips.has('billie')) return false;
    if (s.gingerIntruderPhase !== 'idle' && !s.billiePoliceDutyFinished) return false;
    if (s.billieSecurityPhase !== 'idle') return false;
    if (s.guardPhase !== 'idle' && s.guardThief?.id === 'billie') return false;
    if (s.bellyPhase !== 'idle' && (s.bellyPetId === 'billie' || s.bellyHelperId === 'billie')) return false;
    if (s.tugPhase !== 'idle' && s.tugPartnerId === 'billie') return false;
    if (s.isAgentInFeatherWand('billie')) return false;
    return true;
  }

  private isKandyFreeToComfort(agents: ActivityAgents): boolean {
    const s = this.state;
    const { kandy } = agents;
    if (this.isAgentCoreBusy(kandy) || kandy.state === 'napping') return false;
    if (s.toiletPhase !== 'idle') return false;
    if (s.doorPhase !== 'idle' && (s.kandySummonedForOut || s.kandySummonedForReturn)) return false;
    if (s.smokePhase !== 'idle' || s.gardenSmokePhase !== 'idle' || s.coffeePhase !== 'idle') return false;
    if (s.mealPhase !== 'idle' || s.sinkWashPhase !== 'idle') return false;
    if (s.laserPhase !== 'idle' || s.teddyPhase === 'caught_spray') return false;
    if (s.arcadePhase !== 'idle' && (s.arcadePlayer1 === kandy || s.arcadePlayer2 === kandy)) return false;
    if (s.readingPhase !== 'idle' && s.readingAgent === kandy) return false;
    if (s.phoneScrollPhase !== 'idle' || s.vrPhase !== 'idle') return false;
    if (s.tvWatchPhase !== 'idle' && s.tvWatchAgent === kandy) return false;
    if (s.sofaGamingPhase !== 'idle' && (s.sofaGamingPlayer1 === kandy || s.sofaGamingPlayer2 === kandy)) return false;
    if (s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === kandy) return false;
    if (s.wardrobeChangePhase !== 'idle' && s.wardrobeChangeAgent === kandy) return false;
    if (s.rajaTpPhase === 'kandy_to_mess' || s.rajaTpPhase === 'kandy_cleaning') return false;
    if (s.bellyPhase !== 'idle' && s.bellyHelperId === 'kandy') return false;
    if (s.guardPhase !== 'idle' && s.guardThief?.id === 'kandy') return false;
    if (s.kandyTidyingPropId !== null) return false;
    if (s.kitchenRefugees.has('kandy') || s.isAgentInFeatherWand('kandy')) return false;
    return true;
  }

  private findBlanket(registry: WorldRegistry) {
    const s = this.state;
    if (s.raniSwatBlanketInstanceId) {
      const exact = registry.get(s.raniSwatBlanketInstanceId);
      if (exact && exact.def.defId === 'milo_blanket') return exact;
    }
    return registry.getAll().find((o) => o.def.defId === 'milo_blanket') ?? null;
  }

  /** Finds a clean walkable tile near a blanket, preferring front-side approach for Kandy's kneel! */
  private findBlanketAdjacentTile(
    grid: NavGrid,
    blanket: { floor: 0 | 1; x: number; z: number; rotation: number },
    allAgents: readonly CharacterAgent[],
    agentId: string,
    preferFront: boolean
  ): TileCoord | null {
    if (preferFront) {
      const rad = (-blanket.rotation * Math.PI) / 180;
      const fx = Math.round(blanket.x + Math.sin(rad));
      const fz = Math.round(blanket.z + Math.cos(rad));
      const frontCandidates: TileCoord[] = [
        { floor: blanket.floor, x: fx, z: fz },
        { floor: blanket.floor, x: fx + 1, z: fz },
        { floor: blanket.floor, x: fx - 1, z: fz },
        { floor: blanket.floor, x: blanket.x, z: blanket.z + 1 },
        { floor: blanket.floor, x: blanket.x + 1, z: blanket.z + 1 },
        { floor: blanket.floor, x: blanket.x - 1, z: blanket.z + 1 },
      ];
      for (const c of frontCandidates) {
        if (!grid.isWalkable(c.floor, c.x, c.z)) continue;
        const picked = findNearestUnoccupiedWalkableTile(grid, c, allAgents, agentId, 1);
        if (picked && picked.floor === blanket.floor) {
          return picked;
        }
      }
    }
    return findNearestUnoccupiedWalkableTile(
      grid,
      { floor: blanket.floor, x: blanket.x, z: blanket.z },
      allAgents,
      agentId,
      3
    );
  }

  /** Releases ONLY one rescuer cleanly (used by independent rescuer onPreempt so Kandy/Billie/Raja can be pulled away safely!). */
  releaseSingleRescuer(rescuer: RescuerId, agents: ActivityAgents): void {
    const s = this.state;
    if (rescuer === 'raja') {
      const was = s.raniSwatRajaActive;
      s.raniSwatRajaActive = false;
      s.raniSwatRajaArrived = false;
      this.rajaRepathRetries = 0;
      if (agents.raja.catAction === 'protect_milo') agents.raja.catAction = 'none';
      if (was) {
        s.leases.release(agents.raja, 'rani_swat_milo_raja', {
          stopWalk: true,
          resetStateToIdle: true,
        });
      }
    } else if (rescuer === 'billie') {
      const was = s.raniSwatBillieActive;
      s.raniSwatBillieActive = false;
      s.raniSwatBillieArrived = false;
      this.billieRepathRetries = 0;
      if (agents.billie.catAction === 'warn_rani') agents.billie.catAction = 'none';
      if (was) {
        s.leases.release(agents.billie, 'rani_swat_milo_billie', {
          stopWalk: true,
          resetStateToIdle: true,
        });
      }
    } else {
      const was = s.raniSwatKandyActive;
      s.raniSwatKandyActive = false;
      s.raniSwatKandyArrived = false;
      this.kandyRepathRetries = 0;
      if (agents.kandy.kandyAction === 'comfort_milo') agents.kandy.kandyAction = 'none';
      if (was) {
        s.leases.release(agents.kandy, 'rani_swat_milo_kandy', {
          stopWalk: true,
          resetStateToIdle: true,
        });
      }
    }
  }

  triggerRaniSwatMilo(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    options?: RaniSwatMiloOptions
  ): boolean {
    const s = this.state;
    const { rani, milo } = agents;
    const forceManual = Boolean(options?.forceManual);

    if (this.isRaniBusy(agents) || this.isMiloBusy(agents)) return false;
    if (!forceManual && (milo.state === 'napping' || rani.state === 'napping')) return false;

    const blanket = this.findBlanket(registry);
    if (!blanket) return false;

    // Require an approachable tile beside Milo for Rani to walk up and scold/swat him!
    const miloTile = milo.getCurrentTile();
    const raniApproach = findNearestUnoccupiedWalkableTile(
      grid,
      { floor: miloTile.floor, x: miloTile.x + (rani.position.x <= milo.position.x ? -1 : 1), z: miloTile.z },
      allAgents,
      rani.id,
      2
    );
    if (!raniApproach) return false;

    // Acquire leases cleanly for both Rani & Milo (roll back Rani if Milo fails!)
    if (
      !s.leases.tryAcquire(rani, {
        ownerId: 'rani_swat_milo',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownRaniSwatMilo(agents, grid),
      })
    ) {
      return false;
    }
    if (
      !s.leases.tryAcquire(milo, {
        ownerId: 'rani_swat_milo',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownRaniSwatMilo(agents, grid),
      })
    ) {
      s.leases.release(rani, 'rani_swat_milo', { stopWalk: false, resetStateToIdle: false });
      return false;
    }

    if (rani.getActiveSlot()) rani.vacateActiveSlot(grid, allAgents);
    if (milo.getActiveSlot()) milo.vacateActiveSlot(grid, allAgents);

    const simCfg = getSimConfig();
    const paceFactor = Math.max(
      0.35,
      Math.min(simCfg.characterSpeeds.rani, simCfg.characterSpeeds.milo, simCfg.global.actionTempo)
    );
    s.raniSwatPhase = 'rani_approaching';
    s.raniSwatTimer = 0;
    s.raniSwatHardTimeout = Math.max(48.0, Math.ceil(36 / paceFactor));
    s.raniSwatRepathRetries = 0;
    this.rajaRepathRetries = 0;
    this.billieRepathRetries = 0;
    this.kandyRepathRetries = 0;
    s.raniSwatMiloUnderBlanket = false;
    s.raniSwatCowerElapsed = 0;
    s.raniSwatMiloChatterTimer = 3.8;
    s.raniSwatRajaActive = false;
    s.raniSwatRajaArrived = false;
    s.raniSwatBillieActive = false;
    s.raniSwatBillieArrived = false;
    s.raniSwatKandyActive = false;
    s.raniSwatKandyArrived = false;
    s.raniSwatRaniRepliedToBillie = false;
    s.raniSwatRaniReplyTimer = 0;
    s.raniSwatBlanketInstanceId = blanket.instanceId;

    rani.inScriptOverride = true;
    milo.inScriptOverride = true;
    rani.catAction = 'none';
    milo.miloAction = 'none';
    milo.isStartled = false;
    milo.speedMultiplier = 1.0;

    // Hold Milo playfully active in place while Queen Rani marches over to tell him off!
    milo.stopWalking(false);
    milo.state = 'standing_use';
    milo.miloAction = 'happy_prance';
    milo.statusLabel = 'Bouncing & playing loudly! 🐾';

    const alreadyClose = rani.floor === milo.floor && dist2D(rani.position, milo.position) <= 1.25;
    if (alreadyClose) {
      rani.stopWalking(false);
      this.enterSwattingPhase(agents, callbacks);
    } else {
      const walked = rani.walkToTile(grid, raniApproach, 'Marching to tell Milo off! 👑', allAgents);
      if (!walked) {
        this.teardownRaniSwatMilo(agents, grid);
        return false;
      }
      callbacks.showBubble(
        'rani',
        RANI_LABEL,
        RANI_COLOR,
        'Milo! Honestly, keep that racket down — I am coming over there!! 👑😤',
        2.8
      );
      callbacks.playSound?.('meow_rani');
    }

    recordSimTrace('routine', '👑 Queen Rani marching to tell off & swat noisy Milo!');
    return true;
  }

  private enterSwattingPhase(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    const s = this.state;
    const { rani, milo } = agents;
    const swatDur = scaledDuration(2.2, 0.85);

    s.raniSwatPhase = 'rani_swatting';
    s.raniSwatTimer = swatDur;

    rani.stopWalking(false);
    milo.stopWalking(false);
    rani.faceToward(milo.position);
    milo.faceToward(rani.position);

    rani.state = 'standing_use';
    rani.catAction = 'scold_swat';
    rani.statusLabel = 'Telling off & swatting Milo! 👑🐾';

    milo.state = 'standing_use';
    milo.miloAction = 'swat_recoil';
    milo.isStartled = true;
    milo.statusLabel = 'Startled by Queen Rani’s swat! 😰';

    callbacks.showBubble('rani', RANI_LABEL, RANI_COLOR, pickRandom(RANI_SCOLD_LINES), 3.0);
    callbacks.showBubble('milo', MILO_LABEL, MILO_COLOR, pickRandom(MILO_RECOIL_LINES), 2.8);
    callbacks.playSound?.('prop_knock');
    callbacks.playSound?.('startle_yelp');
  }

  private dispatchNearbyRescuers(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const { rani, raja, billie, kandy } = agents;
    const blanket = this.findBlanket(registry);
    if (!blanket) return;
    const blanketCenter = registry.getWorldCenter(blanket);

    // 1. If Billie is nearby Rani: marches straight up to Rani to warn her to leave little Milo alone!
    if (
      !s.raniSwatBillieActive &&
      billie.floor === rani.floor &&
      dist2D(billie.position, rani.position) <= RESCUER_NEARBY_RADIUS_M &&
      this.isBillieFreeToWarn(agents)
    ) {
      const raniTile = rani.getCurrentTile();
      const warnTile = findNearestUnoccupiedWalkableTile(
        grid,
        {
          floor: raniTile.floor,
          x: raniTile.x + (billie.position.x <= rani.position.x ? -1 : 1),
          z: raniTile.z,
        },
        allAgents,
        billie.id,
        2
      );
      if (
        warnTile &&
        s.leases.tryAcquire(billie, {
          ownerId: 'rani_swat_milo_billie',
          priority: LOCK_PRIORITY.casual,
          onPreempt: () => this.releaseSingleRescuer('billie', agents),
        })
      ) {
        if (billie.getActiveSlot()) billie.vacateActiveSlot(grid, allAgents);
        billie.inScriptOverride = true;
        billie.catAction = 'none';
        const ok =
          dist2D(billie.position, rani.position) <= 1.2 ||
          billie.walkToTile(grid, warnTile, 'Going to warn Queen Rani! 🕶️', allAgents);
        if (ok) {
          s.raniSwatBillieActive = true;
          s.raniSwatBillieArrived = false;
          recordSimTrace('routine', '🕶️ Nearby Billie stepping in to warn Queen Rani!');
        } else {
          s.leases.release(billie, 'rani_swat_milo_billie', {
            stopWalk: true,
            resetStateToIdle: true,
          });
        }
      }
    }

    // 2. If Raja is nearby Milo's blanket: rushes over to reassure & protect Milo!
    if (
      !s.raniSwatRajaActive &&
      raja.floor === blanket.floor &&
      dist2D(raja.position, blanketCenter) <= RESCUER_NEARBY_RADIUS_M &&
      this.isRajaFreeToRescue(agents)
    ) {
      const guardTile = this.findBlanketAdjacentTile(grid, blanket, allAgents, raja.id, false);
      if (
        guardTile &&
        s.leases.tryAcquire(raja, {
          ownerId: 'rani_swat_milo_raja',
          priority: LOCK_PRIORITY.casual,
          onPreempt: () => this.releaseSingleRescuer('raja', agents),
        })
      ) {
        if (raja.getActiveSlot()) raja.vacateActiveSlot(grid, allAgents);
        raja.inScriptOverride = true;
        raja.catAction = 'none';
        const ok =
          dist2D(raja.position, blanketCenter) <= 1.15 ||
          raja.walkToTile(grid, guardTile, 'Rushing to protect Milo! 💛', allAgents);
        if (ok) {
          // Strict user rule: Raja takes precedence over Kandy whenever Raja steps in to protect Milo!
          if (s.raniSwatKandyActive) {
            this.releaseSingleRescuer('kandy', agents);
          }
          s.raniSwatRajaActive = true;
          s.raniSwatRajaArrived = false;
          this.rajaRepathRetries = 0;
          recordSimTrace('routine', '💛 Nearby Raja rushing over to protect cowering Milo!');
        } else {
          s.leases.release(raja, 'rani_swat_milo_raja', {
            stopWalk: true,
            resetStateToIdle: true,
          });
        }
      }
    }

    // 3. If Kandy is nearby Milo's blanket AND Raja is NOT there protecting Milo:
    //    Kandy walks over & kneels beside the blanket comforting Milo with gentle pats!
    if (
      !s.raniSwatRajaActive &&
      !s.raniSwatKandyActive &&
      kandy.floor === blanket.floor &&
      dist2D(kandy.position, blanketCenter) <= RESCUER_NEARBY_RADIUS_M &&
      this.isKandyFreeToComfort(agents)
    ) {
      const patTile = this.findBlanketAdjacentTile(grid, blanket, allAgents, kandy.id, true);
      if (
        patTile &&
        s.leases.tryAcquire(kandy, {
          ownerId: 'rani_swat_milo_kandy',
          priority: LOCK_PRIORITY.casual,
          onPreempt: () => this.releaseSingleRescuer('kandy', agents),
        })
      ) {
        if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
        kandy.inScriptOverride = true;
        kandy.kandyAction = 'none';
        const ok =
          dist2D(kandy.position, blanketCenter) <= 1.05 ||
          kandy.walkToTile(grid, patTile, 'Heading over to comfort Milo ❤️', allAgents);
        if (ok) {
          s.raniSwatKandyActive = true;
          s.raniSwatKandyArrived = false;
          callbacks.showBubble(
            'kandy',
            KANDY_LABEL,
            KANDY_COLOR,
            'Aww Milo mate, hang on — I’m coming over! ❤️',
            2.4
          );
          recordSimTrace('routine', '❤️ Nearby Kandy heading over to comfort Milo (Raja not there)!');
        } else {
          s.leases.release(kandy, 'rani_swat_milo_kandy', {
            stopWalk: true,
            resetStateToIdle: true,
          });
        }
      }
    }
  }

  teardownRaniSwatMilo(agents: ActivityAgents, grid?: NavGrid): void {
    const s = this.state;
    const { rani, milo } = agents;
    const wasActive = s.raniSwatPhase !== 'idle';
    const wasUnderBlanket = s.raniSwatMiloUnderBlanket;

    s.raniSwatPhase = 'idle';
    s.raniSwatTimer = 0;
    s.raniSwatHardTimeout = 0;
    s.raniSwatRepathRetries = 0;
    s.raniSwatMiloUnderBlanket = false;
    s.raniSwatCowerElapsed = 0;
    s.raniSwatMiloChatterTimer = 0;
    s.raniSwatRaniRepliedToBillie = false;
    s.raniSwatRaniReplyTimer = 0;
    s.raniSwatBlanketInstanceId = null;

    // Release optional rescuers cleanly first
    this.releaseSingleRescuer('raja', agents);
    this.releaseSingleRescuer('billie', agents);
    this.releaseSingleRescuer('kandy', agents);

    if (rani.catAction === 'scold_swat') rani.catAction = 'none';
    if (
      milo.miloAction === 'swat_recoil' ||
      milo.miloAction === 'blanket_cower' ||
      milo.miloAction === 'happy_prance'
    ) {
      milo.miloAction = 'none';
    }
    milo.isStartled = false;
    milo.speedMultiplier = 1.0;

    if (wasActive) {
      // Ensure Milo never stays stranded on an unwalkable blanket tile after emerging!
      if (wasUnderBlanket && grid) {
        const curTile = milo.getCurrentTile();
        if (!grid.isWalkable(curTile.floor, curTile.x, curTile.z)) {
          const allAgents = Object.values(agents).filter((a): a is CharacterAgent => Boolean(a));
          const safe = findNearestUnoccupiedWalkableTile(grid, curTile, allAgents, milo.id, 3);
          if (safe) {
            milo.position = tileToWorld(safe.x, safe.z, safe.floor);
          }
        }
      }

      if (
        !s.leases.release(rani, 'rani_swat_milo', { stopWalk: true, resetStateToIdle: true }) &&
        !s.leases.hasLease(rani)
      ) {
        rani.releaseScriptSafely({ stopWalk: true, resetStateToIdle: true });
      }
      if (
        !s.leases.release(milo, 'rani_swat_milo', { stopWalk: true, resetStateToIdle: true }) &&
        !s.leases.hasLease(milo)
      ) {
        milo.releaseScriptSafely({ stopWalk: true, resetStateToIdle: true });
      }
    }
  }

  updateRaniSwatMilo(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    allowAuto: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks,
    ukHour?: number
  ): void {
    const s = this.state;
    const { rani, milo, raja, billie, kandy } = agents;

    // 1. Autonomous daytime-only trigger (8am – 10pm, never night!)
    if (s.raniSwatPhase === 'idle') {
      if (
        allowAuto &&
        isRoutineAutoEnabled('raniSwatMilo') &&
        isRaniSwatWindow(timeOfDay, ukHour) &&
        s.raniSwatCooldown <= 0
      ) {
        // Only fire organically when Milo is awake & reasonably near Queen Rani on the same floor
        const sameFloorNearby =
          rani.floor === milo.floor &&
          dist2D(rani.position, milo.position) <= AUTO_RANI_MILO_MAX_DIST_M;
        if (
          sameFloorNearby &&
          milo.state !== 'napping' &&
          rani.state !== 'napping' &&
          this.triggerRaniSwatMilo(grid, registry, agents, allAgents, callbacks, {
            forceManual: false,
          })
        ) {
          s.raniSwatCooldown = sampleRoutineCooldown('raniSwatMilo');
        } else {
          // Short backoff so we don't spin every tick when conditions aren't met yet
          s.raniSwatCooldown = 8 + simRandom() * 6;
        }
      }
      return;
    }

    // Hard safety timeout guarantees zero stuck participants!
    s.raniSwatHardTimeout -= dt;
    if (s.raniSwatHardTimeout <= 0) {
      s.raniSwatCooldown = sampleRoutineCooldown('raniSwatMilo');
      this.teardownRaniSwatMilo(agents, grid);
      return;
    }

    // 2. Phase: Queen Rani marching over to Milo
    if (s.raniSwatPhase === 'rani_approaching') {
      const closeEnough = rani.floor === milo.floor && dist2D(rani.position, milo.position) <= 1.25;
      if (closeEnough) {
        this.enterSwattingPhase(agents, callbacks);
        return;
      }
      if (rani.state !== 'walking' && rani.state !== 'climbing_up' && rani.state !== 'climbing_down') {
        s.raniSwatRepathRetries += 1;
        if (s.raniSwatRepathRetries > 2) {
          s.raniSwatCooldown = 25;
          this.teardownRaniSwatMilo(agents, grid);
          return;
        }
        const mTile = milo.getCurrentTile();
        const retryTile = findNearestUnoccupiedWalkableTile(grid, mTile, allAgents, rani.id, 2);
        if (!retryTile || !rani.walkToTile(grid, retryTile, 'Marching to tell Milo off! 👑', allAgents)) {
          s.raniSwatCooldown = 25;
          this.teardownRaniSwatMilo(agents, grid);
          return;
        }
      }
      return;
    }

    // 3. Phase: Queen Rani double-swatting & Milo recoiling startled!
    if (s.raniSwatPhase === 'rani_swatting') {
      rani.faceToward(milo.position);
      milo.faceToward(rani.position);
      s.raniSwatTimer -= dt;
      if (s.raniSwatTimer <= 0) {
        const blanket = this.findBlanket(registry);
        if (!blanket) {
          s.raniSwatCooldown = sampleRoutineCooldown('raniSwatMilo');
          this.teardownRaniSwatMilo(agents, grid);
          return;
        }
        const boltTile =
          (grid.isWalkable(blanket.floor, blanket.x, blanket.z)
            ? { floor: blanket.floor, x: blanket.x, z: blanket.z }
            : findNearestUnoccupiedWalkableTile(
                grid,
                { floor: blanket.floor, x: blanket.x, z: blanket.z },
                allAgents,
                milo.id,
                2
              )) ?? null;
        if (!boltTile) {
          s.raniSwatCooldown = sampleRoutineCooldown('raniSwatMilo');
          this.teardownRaniSwatMilo(agents, grid);
          return;
        }

        s.raniSwatPhase = 'milo_bolting';
        s.raniSwatRepathRetries = 0;
        rani.catAction = 'none';
        rani.state = 'standing_use';
        rani.statusLabel = 'Glaring after Milo 👑😒';

        milo.miloAction = 'none';
        milo.isStartled = true;
        milo.speedMultiplier = 1.48;
        const alreadyAtBlanket =
          milo.floor === blanket.floor &&
          dist2D(milo.position, registry.getWorldCenter(blanket)) <= 0.65;
        if (alreadyAtBlanket) {
          this.enterCoweringPhase(grid, registry, agents, allAgents, callbacks);
          return;
        }
        if (!milo.walkToTile(grid, boltTile, 'Bolting to hide under blanket! 🛏️💨', allAgents)) {
          s.raniSwatCooldown = sampleRoutineCooldown('raniSwatMilo');
          this.teardownRaniSwatMilo(agents, grid);
          return;
        }
        // Let nearby Billie start marching over to warn Rani immediately while Milo bolts!
        this.dispatchNearbyRescuers(grid, registry, agents, allAgents, callbacks);
      }
      return;
    }

    // 4. Phase: Milo bolting at 1.48x speed straight to his sky-blue plaid blanket!
    if (s.raniSwatPhase === 'milo_bolting') {
      const blanket = this.findBlanket(registry);
      if (!blanket) {
        s.raniSwatCooldown = sampleRoutineCooldown('raniSwatMilo');
        this.teardownRaniSwatMilo(agents, grid);
        return;
      }
      const blanketCenter = registry.getWorldCenter(blanket);
      rani.faceToward(s.raniSwatBillieArrived ? billie.position : milo.position);
      this.updateActiveRescuers(dt, grid, blanket, blanketCenter, agents, allAgents, callbacks);

      const arrived =
        milo.floor === blanket.floor &&
        (dist2D(milo.position, blanketCenter) <= 0.72 ||
          (milo.state !== 'walking' &&
            milo.state !== 'climbing_up' &&
            milo.state !== 'climbing_down' &&
            dist2D(milo.position, blanketCenter) <= 1.15));

      if (arrived) {
        this.enterCoweringPhase(grid, registry, agents, allAgents, callbacks);
        return;
      }

      if (milo.state !== 'walking' && milo.state !== 'climbing_up' && milo.state !== 'climbing_down') {
        s.raniSwatRepathRetries += 1;
        if (s.raniSwatRepathRetries > 2) {
          s.raniSwatCooldown = sampleRoutineCooldown('raniSwatMilo');
          this.teardownRaniSwatMilo(agents, grid);
          return;
        }
        const retry = findNearestUnoccupiedWalkableTile(
          grid,
          { floor: blanket.floor, x: blanket.x, z: blanket.z },
          allAgents,
          milo.id,
          2
        );
        if (!retry || !milo.walkToTile(grid, retry, 'Bolting to hide under blanket! 🛏️💨', allAgents)) {
          s.raniSwatCooldown = sampleRoutineCooldown('raniSwatMilo');
          this.teardownRaniSwatMilo(agents, grid);
        }
      }
      return;
    }

    // 5. Phase: Milo hiding under his creased plaid blanket + nearby Raja/Billie/Kandy rescues!
    if (s.raniSwatPhase === 'cowering_rescue') {
      const blanket = this.findBlanket(registry);
      if (!blanket) {
        s.raniSwatCooldown = sampleRoutineCooldown('raniSwatMilo');
        this.teardownRaniSwatMilo(agents, grid);
        return;
      }
      const blanketCenter = registry.getWorldCenter(blanket);

      s.raniSwatCowerElapsed += dt;
      s.raniSwatTimer -= dt;
      s.raniSwatMiloChatterTimer -= dt;

      // Keep Milo cleanly anchored inside his trembling blanket!
      milo.position = { x: blanketCenter.x, y: blanketCenter.y, z: blanketCenter.z };
      milo.yaw = (-blanket.rotation * Math.PI) / 180;
      milo.miloAction = 'blanket_cower';
      milo.state = 'standing_use';

      // Advance active nearby rescuers (Raja guarding, Billie warning Rani, Kandy kneeling & patting!)
      this.updateActiveRescuers(dt, grid, blanket, blanketCenter, agents, allAgents, callbacks);

      // Periodic terrified / comforted peek remark from Milo beneath his blanket
      if (s.raniSwatMiloChatterTimer <= 0 && s.raniSwatTimer > 1.5) {
        s.raniSwatMiloChatterTimer = 4.6;
        const comforted = s.raniSwatRajaArrived || s.raniSwatKandyArrived;
        callbacks.showBubble(
          'milo',
          MILO_LABEL,
          MILO_COLOR,
          pickRandom(comforted ? MILO_COWER_COMFORTED_LINES : MILO_COWER_SCARED_LINES),
          3.1
        );
      }

      if (s.raniSwatTimer <= 0) {
        s.raniSwatPhase = 'recovering';
        s.raniSwatTimer = scaledDuration(0.95, 0.4);
        s.raniSwatMiloUnderBlanket = false;
        milo.miloAction = 'none';
        milo.isStartled = false;
        milo.statusLabel = 'Peeking out — coast is clear! 🐾';

        const emergeTile = this.findBlanketAdjacentTile(grid, blanket, allAgents, milo.id, true);
        if (emergeTile) {
          milo.position = tileToWorld(emergeTile.x, emergeTile.z, emergeTile.floor);
        }

        callbacks.showBubble(
          'milo',
          MILO_LABEL,
          MILO_COLOR,
          'Phew… coast is clear! Back to playing! 🐾✨',
          2.6
        );
        callbacks.playSound?.('bark_milo');
        // Gently clear rescuer poses for the brief recovery beat
        if (raja.catAction === 'protect_milo') raja.catAction = 'none';
        if (billie.catAction === 'warn_rani') billie.catAction = 'none';
        if (kandy.kandyAction === 'comfort_milo') kandy.kandyAction = 'none';
      }
      return;
    }

    // 6. Phase: Brief calm emerge beat before releasing all leases cleanly
    if (s.raniSwatPhase === 'recovering') {
      s.raniSwatTimer -= dt;
      if (s.raniSwatTimer <= 0) {
        s.raniSwatCooldown = sampleRoutineCooldown('raniSwatMilo');
        this.teardownRaniSwatMilo(agents, grid);
      }
    }
  }

  private enterCoweringPhase(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const { milo } = agents;
    const blanket = this.findBlanket(registry);
    if (!blanket) {
      this.teardownRaniSwatMilo(agents, grid);
      return;
    }
    const center = registry.getWorldCenter(blanket);

    s.raniSwatPhase = 'cowering_rescue';
    s.raniSwatMiloUnderBlanket = true;
    s.raniSwatCowerElapsed = 0;
    s.raniSwatTimer = scaledDuration(getSimConfig().durations.miloCowerSec, 4.0);
    s.raniSwatHardTimeout = Math.max(
      s.raniSwatHardTimeout,
      s.raniSwatTimer + scaledDuration(0.95, 0.4) + 12.0
    );
    s.raniSwatMiloChatterTimer = 4.2;

    milo.stopWalking(false);
    milo.speedMultiplier = 1.0;
    milo.floor = blanket.floor;
    milo.position = { x: center.x, y: center.y, z: center.z };
    milo.yaw = (-blanket.rotation * Math.PI) / 180;
    milo.state = 'standing_use';
    milo.miloAction = 'blanket_cower';
    milo.isStartled = true;
    milo.statusLabel = 'Cowering under blanket! 👀🛏️';

    callbacks.showBubble(
      'milo',
      MILO_LABEL,
      MILO_COLOR,
      pickRandom(MILO_COWER_SCARED_LINES),
      3.4
    );

    // Dispatch any free nearby Raja, Billie, or (if Raja isn't there) Kandy!
    this.dispatchNearbyRescuers(grid, registry, agents, allAgents, callbacks);
  }

  private updateActiveRescuers(
    dt: number,
    grid: NavGrid,
    blanket: { floor: 0 | 1; x: number; z: number; rotation: number },
    blanketCenter: { x: number; y: number; z: number },
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const { rani, raja, billie, kandy } = agents;

    // 1. Raja protecting Milo beside blanket (requires true proximity on blanket.floor — never patting/guarding across room!)
    if (s.raniSwatRajaActive) {
      if (!s.raniSwatRajaArrived) {
        const withinRange =
          raja.floor === blanket.floor && dist2D(raja.position, blanketCenter) <= 1.35;
        if (withinRange) {
          s.raniSwatRajaArrived = true;
          raja.stopWalking(false);
          raja.faceToward(rani.position);
          raja.state = 'standing_use';
          raja.catAction = 'protect_milo';
          raja.statusLabel = 'Reassuring & protecting Milo 💛';
          callbacks.showBubble('raja', RAJA_LABEL, RAJA_COLOR, pickRandom(RAJA_PROTECT_LINES), 3.6);
          callbacks.playSound?.('meow_raja');
        } else if (
          raja.state !== 'walking' &&
          raja.state !== 'climbing_up' &&
          raja.state !== 'climbing_down'
        ) {
          this.rajaRepathRetries += 1;
          const retryTile =
            this.rajaRepathRetries <= 2
              ? this.findBlanketAdjacentTile(grid, blanket, allAgents, raja.id, false)
              : null;
          if (
            !retryTile ||
            !raja.walkToTile(grid, retryTile, 'Rushing to protect Milo! 💛', allAgents)
          ) {
            this.releaseSingleRescuer('raja', agents);
          }
        }
      } else {
        raja.faceToward(rani.position);
      }
    }

    // 2. Billie warning Queen Rani to leave little Milo alone (requires true proximity on rani.floor!)
    if (s.raniSwatBillieActive) {
      if (!s.raniSwatBillieArrived) {
        const withinRange =
          billie.floor === rani.floor && dist2D(billie.position, rani.position) <= 1.4;
        if (withinRange) {
          s.raniSwatBillieArrived = true;
          s.raniSwatRaniReplyTimer = 2.0;
          billie.stopWalking(false);
          billie.faceToward(rani.position);
          rani.faceToward(billie.position);
          billie.state = 'standing_use';
          billie.catAction = 'warn_rani';
          billie.statusLabel = 'Warning Rani to leave Milo alone 🕶️';
          callbacks.showBubble('billie', BILLIE_LABEL, BILLIE_COLOR, pickRandom(BILLIE_WARN_LINES), 3.4);
          callbacks.playSound?.('meow_billie');
        } else if (
          billie.state !== 'walking' &&
          billie.state !== 'climbing_up' &&
          billie.state !== 'climbing_down'
        ) {
          this.billieRepathRetries += 1;
          const rTile = rani.getCurrentTile();
          const retryTile =
            this.billieRepathRetries <= 2
              ? findNearestUnoccupiedWalkableTile(grid, rTile, allAgents, billie.id, 2)
              : null;
          if (
            !retryTile ||
            !billie.walkToTile(grid, retryTile, 'Going to warn Queen Rani! 🕶️', allAgents)
          ) {
            this.releaseSingleRescuer('billie', agents);
          }
        }
      } else {
        billie.faceToward(rani.position);
        rani.faceToward(billie.position);
        if (!s.raniSwatRaniRepliedToBillie) {
          s.raniSwatRaniReplyTimer -= dt;
          if (s.raniSwatRaniReplyTimer <= 0) {
            s.raniSwatRaniRepliedToBillie = true;
            callbacks.showBubble(
              'rani',
              RANI_LABEL,
              RANI_COLOR,
              pickRandom(RANI_REPLY_TO_BILLIE_LINES),
              3.0
            );
            callbacks.playSound?.('meow_rani');
          }
        }
      }
    }

    // 3. Kandy kneeling beside blanket comforting Milo with gentle pats (ONLY when Raja isn't there, & strictly within reach!)
    if (s.raniSwatKandyActive) {
      if (s.raniSwatRajaActive) {
        this.releaseSingleRescuer('kandy', agents);
        return;
      }
      if (!s.raniSwatKandyArrived) {
        const withinRange =
          kandy.floor === blanket.floor && dist2D(kandy.position, blanketCenter) <= 1.35;
        if (withinRange) {
          s.raniSwatKandyArrived = true;
          kandy.stopWalking(false);
          kandy.faceToward(blanketCenter);
          kandy.state = 'standing_use';
          kandy.kandyAction = 'comfort_milo';
          kandy.statusLabel = 'Comforting Milo with gentle pats ❤️';
          callbacks.showBubble(
            'kandy',
            KANDY_LABEL,
            KANDY_COLOR,
            pickRandom(KANDY_COMFORT_LINES),
            3.8
          );
        } else if (
          kandy.state !== 'walking' &&
          kandy.state !== 'climbing_up' &&
          kandy.state !== 'climbing_down'
        ) {
          this.kandyRepathRetries += 1;
          const retryTile =
            this.kandyRepathRetries <= 2
              ? this.findBlanketAdjacentTile(grid, blanket, allAgents, kandy.id, true)
              : null;
          if (
            !retryTile ||
            !kandy.walkToTile(grid, retryTile, 'Heading over to comfort Milo ❤️', allAgents)
          ) {
            this.releaseSingleRescuer('kandy', agents);
          }
        }
      } else {
        kandy.faceToward(blanketCenter);
      }
    }
  }
}
