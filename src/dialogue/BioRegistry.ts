import { STARTER_BIOS } from '../data/bios/starterBios';
import type { BioFact, CharacterBio, RelationshipBio } from './types';

export class BioRegistry {
  private bios = new Map<string, CharacterBio>();

  constructor(initialBios: readonly CharacterBio[] = STARTER_BIOS) {
    for (const bio of initialBios) {
      this.bios.set(bio.id, structuredClone(bio));
    }
  }

  get(id: string): CharacterBio | undefined {
    return this.bios.get(id);
  }

  getAll(): CharacterBio[] {
    return [...this.bios.values()];
  }

  upsertBio(bio: CharacterBio): void {
    this.bios.set(bio.id, structuredClone(bio));
  }

  /**
   * Parses and imports a user-supplied JSON CharacterBio cleanly.
   */
  importBioJson(jsonText: string): { ok: boolean; bio?: CharacterBio; error?: string } {
    try {
      const parsed = JSON.parse(jsonText) as CharacterBio;
      if (!parsed || typeof parsed.id !== 'string' || typeof parsed.displayName !== 'string') {
        return { ok: false, error: 'Bio JSON must include string "id" and "displayName".' };
      }
      if (!parsed.voice || !Array.isArray(parsed.bioFacts) || !parsed.boundaries) {
        return {
          ok: false,
          error: 'Bio JSON must include "voice", "bioFacts[]", and "boundaries".',
        };
      }
      this.upsertBio(parsed);
      return { ok: true, bio: parsed };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid JSON syntax',
      };
    }
  }

  getRelationship(fromId: string, toId: string): RelationshipBio | undefined {
    return this.bios.get(fromId)?.relationships[toId];
  }

  pickFact(
    bio: CharacterBio,
    preferredCategory?: BioFact['category'],
    contextTags: readonly string[] = [],
    opts?: { allowHumanOnly?: boolean; presentObjects?: ReadonlySet<string> }
  ): BioFact | undefined {
    if (bio.bioFacts.length === 0) return undefined;

    const eligible = bio.bioFacts.filter((f) => {
      if (opts?.allowHumanOnly === false && f.humanOnly) return false;
      if (
        opts?.presentObjects &&
        f.requiredObjects &&
        !f.requiredObjects.every((id) => opts.presentObjects!.has(id))
      ) {
        return false;
      }
      return true;
    });
    const basePool = eligible.length > 0 ? eligible : bio.bioFacts;

    const categoryMatches = preferredCategory
      ? basePool.filter((f) => f.category === preferredCategory)
      : basePool;
    const pool = categoryMatches.length > 0 ? categoryMatches : basePool;

    if (contextTags.length > 0) {
      const contextMatches = pool.filter((f) =>
        f.contextHints?.some((h) => contextTags.includes(h))
      );
      if (contextMatches.length > 0) {
        return contextMatches[Math.floor(Math.random() * contextMatches.length)];
      }
    }

    return pool[Math.floor(Math.random() * pool.length)];
  }
}
