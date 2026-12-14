import { describe, expect, it } from 'vitest';
import {
  CAST_REGISTRY,
  CORE_RESIDENT_IDS,
  HUMAN_VISITOR_IDS,
  getCastDescriptor,
} from '../src/config/castRegistry';
import { ActorRegistry } from '../src/sim/ActorRegistry';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import { createSeededRng, simRandom, withSeededRng } from '../src/sim/rng';

describe('Track 4 (V2.49) — Phase 3 Visitors Foundation', () => {
  it('Task 1: CAST_REGISTRY provides single-source-of-truth descriptors for all 12 cast members including 6 canon visitors', () => {
    expect(CORE_RESIDENT_IDS).toEqual(['kandy', 'rani', 'raja', 'billie', 'milo']);
    expect(HUMAN_VISITOR_IDS).toEqual(['max', 'suky', 'lacy', 'gavin', 'maggie', 'hope']);
    expect(Object.keys(CAST_REGISTRY)).toHaveLength(12);

    // Core household exact live speeds & heights
    expect(getCastDescriptor('kandy')).toMatchObject({
      species: 'human',
      archetype: 'humanoid',
      maxSpeed: 1.75,
      targetHeight: 1.8,
      role: 'resident',
    });
    expect(getCastDescriptor('rani').maxSpeed).toBe(1.32);
    expect(getCastDescriptor('raja').maxSpeed).toBe(2.05);
    expect(getCastDescriptor('billie').maxSpeed).toBe(1.15);
    expect(getCastDescriptor('milo')).toMatchObject({
      species: 'dog',
      archetype: 'dog',
      maxSpeed: 2.15,
      targetHeight: 0.437,
    });

    // Phase 3 canon visitors: Lacey display name, tall Max (1.03x), child Hope (0.78x), Gavin shades, Suky sari
    expect(getCastDescriptor('lacy').displayName).toBe('Lacey');
    expect(getCastDescriptor('max').targetHeight).toBeCloseTo(1.85, 2);
    expect(getCastDescriptor('hope').targetHeight).toBeCloseTo(1.4, 2);
    expect(getCastDescriptor('gavin').classicPalette?.glasses).toBe('sunglasses');
    expect(getCastDescriptor('suky').classicPalette?.hairStyle).toBe('sari_drape');
    expect(getCastDescriptor('hope').classicPalette?.hairStyle).toBe('ponytail');
  });

  it('Task 1: ActorRegistry manages core residents and dynamic Phase 3 visitors cleanly by role and species', () => {
    const registry = new ActorRegistry();
    for (const id of CORE_RESIDENT_IDS) {
      const desc = getCastDescriptor(id);
      registry.register({
        descriptor: desc,
        agent: new CharacterAgent({
          id: desc.id,
          displayName: desc.displayName,
          species: desc.species,
          startTile: desc.startTile,
          maxSpeed: desc.maxSpeed,
          radius: desc.radius,
          energyLevel: desc.energyLevel,
        }),
      });
    }

    expect(registry.getResidents()).toHaveLength(5);
    expect(registry.getVisitors()).toHaveLength(0);
    expect(registry.getBySpecies('human').map((e) => e.id)).toEqual(['kandy']);

    // Dynamically admit 2 Phase 3 human visitors (Max + Hope)
    for (const id of ['max', 'hope'] as const) {
      const desc = getCastDescriptor(id);
      registry.register({
        descriptor: desc,
        agent: new CharacterAgent({
          id: desc.id,
          displayName: desc.displayName,
          species: desc.species,
          startTile: desc.startTile,
          maxSpeed: desc.maxSpeed,
          radius: desc.radius,
          energyLevel: desc.energyLevel,
        }),
      });
    }

    expect(registry.getVisitors().map((e) => e.id)).toEqual(['max', 'hope']);
    expect(registry.getBySpecies('human').map((e) => e.id)).toEqual(['kandy', 'max', 'hope']);
    expect(registry.getActiveAgents()).toHaveLength(7);

    // Depart Max cleanly
    expect(registry.unregister('max')).toBe(true);
    expect(registry.has('max')).toBe(false);
    expect(registry.getVisitors().map((e) => e.id)).toEqual(['hope']);
  });

  it('Task 1: Seeded PRNG produces reproducible sequences and restores Math.random on exit/throw', () => {
    const rngA = createSeededRng(42);
    const rngB = createSeededRng(42);
    const seqA = Array.from({ length: 10 }, () => rngA());
    const seqB = Array.from({ length: 10 }, () => rngB());
    expect(seqA).toEqual(seqB);
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true);

    const run1 = withSeededRng(999, () => [simRandom(), Math.random(), simRandom()]);
    const run2 = withSeededRng(999, () => [simRandom(), Math.random(), simRandom()]);
    expect(run1).toEqual(run2);

    // Restores original Math.random even if callback throws
    const origMathRandom = Math.random;
    expect(() =>
      withSeededRng(123, () => {
        expect(Math.random).not.toBe(origMathRandom);
        throw new Error('boom');
      })
    ).toThrow('boom');
    expect(Math.random).toBe(origMathRandom);
  });
});
