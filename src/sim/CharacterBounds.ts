import type { AgentSpecies } from '../config/objectCatalog';

/**
 * Exact 2D horizontal physical collision envelope for each species, derived directly
 * from the 3D procedural meshes in `src/render/CharacterRig.ts` (including cat noses,
 * jowls, Queen Rani's tiara, Raja & Billie's floating golden angel halos, and Milo's muzzle!).
 */
export interface CharacterEnvelope {
  /** Minimum torso-center clearance from walls & furniture (half body width) */
  bodyRadius: number;
  /** Forward distance (+Z in local rig space) from root to head/nose/halo probe center */
  headOffset: number;
  /** Radius of the head/nose/halo probe circle */
  headRadius: number;
  /** Rear distance (-Z in local rig space) from root to rear torso/tail base probe */
  rearOffset: number;
  /** Radius of the rear probe circle */
  rearRadius: number;
  /** Total forward reach from root center to tip of nose/halo (`headOffset + headRadius`) */
  forwardReach: number;
}

export const CHARACTER_ENVELOPES: Readonly<Record<AgentSpecies, CharacterEnvelope>> = {
  // Kandy: shoulders/waist core + shoes/face (+0.18m) & swinging arms (+0.25m), torso back (-0.14m)
  human: {
    bodyRadius: 0.16,
    headOffset: 0.13,
    headRadius: 0.14,
    rearOffset: 0.06,
    rearRadius: 0.08,
    forwardReach: 0.27,
  },
  // Queen Rani, Raja, Billie: elongated quadrupeds whose noses reach +0.44–0.452m and
  // whose golden halos reach +0.41m ahead of their root center!
  cat: {
    bodyRadius: 0.145,
    headOffset: 0.30,
    headRadius: 0.16,
    rearOffset: 0.20,
    rearRadius: 0.10,
    forwardReach: 0.46,
  },
  // Milo: compact blue-merle Chihuahua whose nose reaches +0.366m ahead of root center
  dog: {
    bodyRadius: 0.13,
    headOffset: 0.25,
    headRadius: 0.14,
    rearOffset: 0.14,
    rearRadius: 0.09,
    forwardReach: 0.39,
  },
};

export function getCharacterEnvelope(species: AgentSpecies): CharacterEnvelope {
  return CHARACTER_ENVELOPES[species];
}

export interface EnvelopeProbe {
  kind: 'body' | 'neck' | 'head' | 'rear';
  x: number;
  z: number;
  radius: number;
}

/**
 * Computes the oriented multi-circle collision probes for a character at (x, z) facing `yaw`
 * (where yaw = 0 faces +Z, yaw = PI/2 faces +X, matching Three.js `rotation.y`).
 */
export function getEnvelopeProbes(
  x: number,
  z: number,
  yaw: number,
  env: CharacterEnvelope
): EnvelopeProbe[] {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  return [
    { kind: 'body', x, z, radius: env.bodyRadius },
    {
      kind: 'neck',
      x: x + fx * env.headOffset * 0.5,
      z: z + fz * env.headOffset * 0.5,
      radius: env.bodyRadius * 0.9,
    },
    {
      kind: 'head',
      x: x + fx * env.headOffset,
      z: z + fz * env.headOffset,
      radius: env.headRadius,
    },
    {
      kind: 'rear',
      x: x - fx * env.rearOffset,
      z: z - fz * env.rearOffset,
      radius: env.rearRadius,
    },
  ];
}
