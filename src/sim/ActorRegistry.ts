import type { CastRole, RigDescriptor } from '../config/castRegistry';
import type { AgentSpecies } from '../config/objectCatalog';
import type { CharacterRig } from '../render/CharacterRig';
import type { CharacterAgent } from './CharacterAgent';

export interface RegisteredActor {
  readonly id: string;
  readonly descriptor: RigDescriptor;
  readonly agent: CharacterAgent;
  readonly rig?: CharacterRig;
}

/**
 * Dynamic runtime registry for all active household characters (core residents,
 * visiting neighbourhood intruders, and Phase 3 human visitors).
 *
 * Replaces fixed 5-resident arrays/records so Phase 3 visitors can enter and depart
 * mid-session while Replay, SleepBubbles, ChatDiscovery, and rendering stay unified.
 */
export class ActorRegistry {
  private readonly entries = new Map<string, RegisteredActor>();

  register(actor: Omit<RegisteredActor, 'id'> & { id?: string }): RegisteredActor {
    const id = actor.id ?? actor.agent.id;
    const entry: RegisteredActor = {
      id,
      descriptor: actor.descriptor,
      agent: actor.agent,
      ...(actor.rig ? { rig: actor.rig } : {}),
    };
    this.entries.set(id, entry);
    return entry;
  }

  unregister(id: string): boolean {
    return this.entries.delete(id);
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  get(id: string): RegisteredActor | undefined {
    return this.entries.get(id);
  }

  getAgent(id: string): CharacterAgent | undefined {
    return this.entries.get(id)?.agent;
  }

  getRig(id: string): CharacterRig | undefined {
    return this.entries.get(id)?.rig;
  }

  getActive(): RegisteredActor[] {
    return [...this.entries.values()];
  }

  getActiveAgents(): CharacterAgent[] {
    return [...this.entries.values()].map((e) => e.agent);
  }

  getByRole(role: CastRole): RegisteredActor[] {
    return [...this.entries.values()].filter((e) => e.descriptor.role === role);
  }

  getBySpecies(species: AgentSpecies): RegisteredActor[] {
    return [...this.entries.values()].filter((e) => e.agent.species === species);
  }

  getResidents(): RegisteredActor[] {
    return this.getByRole('resident');
  }

  getVisitors(): RegisteredActor[] {
    return this.getByRole('visitor');
  }

  clear(): void {
    this.entries.clear();
  }
}
