import { describe, expect, it } from 'vitest';
import { ManualActionQueue } from '../src/app/ManualActionQueue';
import { CAST_REGISTRY, CORE_RESIDENT_IDS } from '../src/config/castRegistry';
import type { TimeOfDay, WeatherKind } from '../src/dialogue/types';
import type { HouseholdCharacterId } from '../src/render/CharacterRig';
import { ActorRegistry } from '../src/sim/ActorRegistry';
import { AgentLeaseManager } from '../src/sim/AgentLeaseManager';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { GRASS_Y } from '../src/sim/activities/types';
import { NavGrid } from '../src/sim/NavGrid';
import { PetBehaviorDirector } from '../src/sim/PetBehaviorDirector';
import { SetSceneDirector, type SetSceneCallbacks } from '../src/sim/SetSceneDirector';
import { TabletopPropManager, type KnockableSurfaceDefId } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';
import { withSeededRng } from '../src/sim/rng';
import { HAMMER_SCENES } from '../src/sim/scenes/hammerScenes';

const MILO_PROTECTED_TOYS = [
  'milo_blanket',
  'milo_ball',
  'milo_teddy',
  'milo_tug_rope',
] as const;

interface SoakSummary {
  ticks: number;
  bubblesEmitted: number;
  manualExecuted: number;
  setSceneActivated: boolean;
  gingerRaidActivated: boolean;
  finalSnapshot: Record<
    HouseholdCharacterId,
    { floor: number; x: number; y: number; z: number; yaw: number; state: string }
  >;
  pendingManualAtEnd: number;
  pendingLabelsAtEnd: string[];
  activeLeasesAtEnd: Record<string, string | null>;
}

function runFourDirectorSoak(durationSec: number, seed: number): SoakSummary {
  return withSeededRng(seed, () => {
    const navGrid = new NavGrid();
    const worldRegistry = new WorldRegistry(navGrid, true);
    const propManager = new TabletopPropManager(false);
    const leases = new AgentLeaseManager();
    const activityDirector = new HouseholdActivityDirector(leases);
    const petDirector = new PetBehaviorDirector(leases);
    const setSceneDirector = new SetSceneDirector(leases);
    for (const def of HAMMER_SCENES) {
      setSceneDirector.registerScene(def);
    }
    const manualActionQueue = new ManualActionQueue();
    const actorRegistry = new ActorRegistry();

    const agentById = {} as Record<HouseholdCharacterId, CharacterAgent>;
    const agents: CharacterAgent[] = [];
    for (const id of CORE_RESIDENT_IDS) {
      const desc = CAST_REGISTRY[id];
      const agent = new CharacterAgent({
        id: desc.id,
        displayName: desc.displayName,
        species: desc.species,
        startTile: desc.startTile,
        maxSpeed: desc.maxSpeed,
        radius: desc.radius,
        energyLevel: desc.energyLevel,
      });
      agentById[id] = agent;
      agents.push(agent);
      actorRegistry.register({ descriptor: desc, agent });
    }

    const gingerDesc = CAST_REGISTRY.ginger;
    const gingerAgent = new CharacterAgent({
      id: 'ginger',
      displayName: gingerDesc.displayName,
      species: gingerDesc.species,
      startTile: gingerDesc.startTile,
      maxSpeed: gingerDesc.maxSpeed,
      radius: gingerDesc.radius,
      energyLevel: gingerDesc.energyLevel,
    });
    gingerAgent.isOutdoors = true;
    actorRegistry.register({ descriptor: gingerDesc, agent: gingerAgent });

    const activityAgents: ActivityAgents = {
      ...agentById,
      ginger: gingerAgent,
    };
    activityDirector.syncHomePositions(worldRegistry);

    let bubblesEmitted = 0;
    let manualExecuted = 0;
    let setSceneActivated = false;
    let gingerRaidActivated = false;

    const activityCallbacks: ActivityCallbacks = {
      showBubble: () => {
        bubblesEmitted += 1;
      },
      setDoorOpen: () => {},
      setCatFlapOpen: () => {},
      spawnGardenFlower: () => {},
      setGardenBirdState: () => {},
      setGardenSquirrelState: () => {},
      runTransientWorldMutation: (fn) => fn(),
      playSound: () => {},
      setCabinetMjolnirVisible: () => {},
      setCounterKettleVisible: () => {},
      setBathroomTapVFX: () => {},
      setKitchenTapVFX: () => {},
      setToiletPeeVFX: () => {},
      triggerToiletFlushVFX: () => {},
      setPoliceSiren: () => {},
      triggerWaterSprayVFX: () => {},
      setBathroomTPMessVFX: () => {},
      setRedLaserDotVFX: () => {},
      setMagicMirrorVFX: () => {},
      setTugRopeVFX: () => {},
    };

    const sceneKnockedPropIds = new Set<string>();
    const setSceneCallbacks: SetSceneCallbacks = {
      showBubble: () => {
        bubblesEmitted += 1;
      },
      prepareHouseholdForScene: (participants) => {
        petDirector.cancelAll(agentById.billie, agentById.milo, agentById.raja);
        activityDirector.tidyForSetScene(
          participants,
          activityAgents,
          worldRegistry,
          activityCallbacks,
          navGrid
        );
      },
      knockSceneProps: (surfaces) => {
        for (const defId of surfaces) {
          for (const p of propManager.getKnockableOnSurface(defId as KnockableSurfaceDefId, 'raja')) {
            if (propManager.knockProp(p.id, 'raja')) {
              sceneKnockedPropIds.add(p.id);
            }
          }
        }
      },
      restoreSceneProps: (surfaces) => {
        const filter = surfaces && surfaces.length > 0 ? new Set(surfaces) : null;
        for (const id of [...sceneKnockedPropIds]) {
          const p = propManager.getById(id);
          if (!filter || (p && filter.has(p.surfaceDefId))) {
            propManager.resetProp(id);
            sceneKnockedPropIds.delete(id);
          }
        }
      },
    };

    const dt = 0.1;
    const totalTicks = Math.round(durationSec / dt);
    let currentTime: TimeOfDay = 'afternoon';
    let weather: WeatherKind = 'clear';

    for (let tick = 0; tick < totalTicks; tick++) {
      const elapsedSec = tick * dt;

      // Scheduled multi-director stress events mirroring real gameplay
      if (tick === 50) {
        manualActionQueue.submit({
          channel: 'milo',
          label: 'Rainbow Tug-of-War',
          agentIds: ['milo'],
          dedupeKey: 'soak:tug',
          canRunNow: () =>
            !setSceneDirector.isSceneActive &&
            !agentById.milo.onStairs &&
            !agentById.milo.isOutdoors &&
            !agentById.milo.inScriptOverride &&
            !activityDirector.isMiloTugActive,
          execute: () => {
            const ok = activityDirector.triggerMiloTugRope(
              navGrid,
              worldRegistry,
              activityAgents,
              agents,
              activityCallbacks,
              { allowNapping: true }
            );
            if (ok) manualExecuted += 1;
            return ok;
          },
        });
      }
      if (tick === 180) {
        manualActionQueue.submit({
          channel: 'kandy',
          label: 'Red Laser Pointer',
          agentIds: ['kandy', 'raja'],
          dedupeKey: 'soak:laser',
          canRunNow: () =>
            !setSceneDirector.isSceneActive &&
            !agentById.kandy.inScriptOverride &&
            !agentById.kandy.onStairs &&
            !agentById.raja.inScriptOverride &&
            !agentById.raja.onStairs &&
            !agentById.raja.isOutdoors,
          execute: () => {
            const ok = activityDirector.triggerRajaLaserFrenzy(
              navGrid,
              worldRegistry,
              activityAgents,
              agents,
              activityCallbacks,
              true
            );
            if (ok) manualExecuted += 1;
            return ok;
          },
        });
      }
      if (tick === 350) {
        const started = activityDirector.triggerGingerIntruder(
          navGrid,
          worldRegistry,
          activityAgents,
          agents,
          activityCallbacks
        );
        if (started) gingerRaidActivated = true;
      }
      if (tick === 550) {
        currentTime = 'night';
      }
      if (tick === 720) {
        manualActionQueue.submit({
          channel: 'scene',
          label: 'The Power of Thor',
          agentIds: ['kandy', 'rani', 'raja', 'billie', 'milo'],
          dedupeKey: 'soak:scene:kandy_thor',
          canRunNow: () =>
            !setSceneDirector.isSceneActive &&
            !activityDirector.isKandyOnToilet &&
            !agents.some((a) => a.onStairs),
          execute: () => {
            const ok = setSceneDirector.triggerScene(
              'kandy_thor',
              navGrid,
              worldRegistry,
              activityAgents,
              agents,
              setSceneCallbacks
            );
            if (ok) {
              setSceneActivated = true;
              manualExecuted += 1;
            }
            return ok;
          },
        });
      }
      if (tick === 1150) {
        currentTime = 'morning';
        weather = 'rain';
      }
      if (tick === 1320) {
        manualActionQueue.submit({
          channel: 'kandy',
          label: 'Make Coffee',
          agentIds: ['kandy'],
          dedupeKey: 'soak:brew',
          canRunNow: () =>
            !setSceneDirector.isSceneActive &&
            !agentById.kandy.inScriptOverride &&
            !agentById.kandy.onStairs,
          execute: () => {
            const ok = activityDirector.triggerKandyBrew(
              navGrid,
              worldRegistry,
              activityAgents,
              agents,
              activityCallbacks
            );
            if (ok) manualExecuted += 1;
            return ok;
          },
        });
      }
      if (tick === 1500) {
        weather = 'clear';
        currentTime = 'afternoon';
      }

      // 1. SetSceneDirector
      setSceneDirector.update(
        dt,
        navGrid,
        worldRegistry,
        activityAgents,
        agents,
        !manualActionQueue.hasPendingChannel('scene'),
        currentTime,
        setSceneCallbacks
      );
      const silenceOtherDirectors = setSceneDirector.isFullCastScene;

      // 2. ManualActionQueue
      manualActionQueue.update(dt);

      // 3. Ginger/PlayChase conflict guard (exact main.ts behavior)
      if (
        activityDirector.isGingerIntruderActive &&
        petDirector.isPlayChaseActive &&
        ((agentById.raja.floor === 0 && agentById.raja.currentRoom === 'kitchen') ||
          (agentById.milo.floor === 0 && agentById.milo.currentRoom === 'kitchen') ||
          activityDirector.fleeingKitchenResidentIds.includes('raja') ||
          activityDirector.fleeingKitchenResidentIds.includes('milo'))
      ) {
        petDirector.cancelPlayChase(agentById.raja, agentById.milo);
      }

      // 4. PetBehaviorDirector & HouseholdActivityDirector
      petDirector.update(
        dt,
        navGrid,
        worldRegistry,
        agentById.billie,
        agentById.milo,
        agentById.raja,
        !silenceOtherDirectors,
        () => {
          bubblesEmitted += 1;
        },
        agents,
        () => {},
        (id) => manualActionQueue.hasPendingFor(id as HouseholdCharacterId)
      );

      activityDirector.update(
        dt,
        navGrid,
        worldRegistry,
        propManager,
        activityAgents,
        agents,
        true,
        currentTime,
        weather,
        activityCallbacks,
        silenceOtherDirectors,
        (id) => manualActionQueue.hasPendingFor(id as HouseholdCharacterId)
      );

      propManager.update(dt, worldRegistry);

      // 5. Agent updates
      const activePeers = activityDirector.isGingerVisible ? [...agents, gingerAgent] : agents;
      for (const agent of agents) {
        agent.update(
          dt,
          navGrid,
          worldRegistry,
          activePeers,
          !setSceneDirector.isParticipant(agent.id) &&
            !manualActionQueue.hasPendingFor(agent.id as HouseholdCharacterId),
          currentTime
        );
      }
      if (
        (activityDirector.isGingerVisible || setSceneDirector.isGingerSceneVisible) &&
        !setSceneDirector.isGingerSceneVisible
      ) {
        gingerAgent.update(dt, navGrid, worldRegistry, activePeers, false, currentTime);
      }

      if (setSceneDirector.isSceneActive) setSceneActivated = true;
      if (activityDirector.isGingerIntruderActive) gingerRaidActivated = true;

      // ---------- STRICT PER-TICK INVARIANTS ----------
      for (const agent of [...agents, gingerAgent]) {
        expect(
          Number.isFinite(agent.position.x) &&
            Number.isFinite(agent.position.y) &&
            Number.isFinite(agent.position.z),
          `Non-finite position for ${agent.id} at t=${elapsedSec.toFixed(1)}s`
        ).toBe(true);
        expect(
          Number.isFinite(agent.yaw) &&
            Number.isFinite(agent.speed) &&
            Number.isFinite(agent.leapHeight),
          `Non-finite kinematics for ${agent.id} at t=${elapsedSec.toFixed(1)}s`
        ).toBe(true);
        const minY = agent.isOutdoors ? GRASS_Y - 0.05 : -0.05;
        expect(
          agent.position.y,
          `Floor burial for ${agent.id} (outdoors=${agent.isOutdoors}) at t=${elapsedSec.toFixed(1)}s (y=${agent.position.y})`
        ).toBeGreaterThanOrEqual(minY);
        expect(
          agent.position.y,
          `Ceiling escape for ${agent.id} at t=${elapsedSec.toFixed(1)}s (y=${agent.position.y})`
        ).toBeLessThanOrEqual(5.8);
      }

      // Zero orphaned script overrides without an active AgentLeaseManager lease
      for (const resident of agents) {
        if (resident.inScriptOverride) {
          expect(
            leases.hasLease(resident),
            `Orphaned inScriptOverride on ${resident.id} with NO lease at t=${elapsedSec.toFixed(1)}s (status="${resident.statusLabel}")`
          ).toBe(true);
        }
      }

      // Zero vanished Milo protected toys (always in WorldRegistry or tracked in active routine)
      for (const defId of MILO_PROTECTED_TOYS) {
        expect(
          activityDirector.hasToyInWorldOrActiveRoutine(defId, worldRegistry),
          `Milo protected toy "${defId}" vanished at t=${elapsedSec.toFixed(1)}s`
        ).toBe(true);
      }
    }

    const finalSnapshot = {} as SoakSummary['finalSnapshot'];
    for (const id of CORE_RESIDENT_IDS) {
      const a = agentById[id];
      finalSnapshot[id] = {
        floor: a.floor,
        x: a.position.x,
        y: a.position.y,
        z: a.position.z,
        yaw: a.yaw,
        state: a.state,
      };
    }

    return {
      ticks: totalTicks,
      bubblesEmitted,
      manualExecuted,
      setSceneActivated,
      gingerRaidActivated,
      finalSnapshot,
      pendingManualAtEnd: manualActionQueue.getPendingCount(),
      pendingLabelsAtEnd: manualActionQueue.getPendingLabels(),
      activeLeasesAtEnd: Object.fromEntries(
        agents.map((a) => [a.id, `${leases.getOwner(a)} | state=${a.state} | status=${a.statusLabel} | out=${a.isOutdoors}`])
      ),
    };
  });
}

describe('Track 4 (V2.49) — Deterministic 4-Director Soak Test', () => {
  it('runs 180 simulated seconds across all 4 directors with zero NaN, zero floor burial, zero orphaned leases, and zero lost toys', () => {
    const result = runFourDirectorSoak(180, 20260249);
    expect(result.ticks).toBe(1800);
    expect(result.setSceneActivated).toBe(true);
    expect(result.gingerRaidActivated).toBe(true);
    expect(result.manualExecuted).toBeGreaterThanOrEqual(2);
    expect(
      result.pendingManualAtEnd,
      `Pending manual items: ${JSON.stringify(result.pendingLabelsAtEnd)} | leases: ${JSON.stringify(result.activeLeasesAtEnd)}`
    ).toBe(0);
  });

  it('produces bit-for-bit identical simulation outcomes across two back-to-back runs with the same seed', () => {
    const runA = runFourDirectorSoak(30, 20260249);
    const runB = runFourDirectorSoak(30, 20260249);
    expect(runA).toEqual(runB);
  });
});
