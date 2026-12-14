import type { CharacterAgent } from './CharacterAgent';

/**
 * Priority ladder for exclusive character script ownership across HouseholdActivityDirector,
 * PetBehaviorDirector, and SetSceneDirector. Higher numbers may preempt lower numbers ONLY
 * when `allowPreempt: true` is explicitly requested.
 */
export const LOCK_PRIORITY = {
  idle: 0,
  casual: 10,
  social: 20,
  guard: 30,
  door: 40,
  emergency: 50,
  toilet: 60,
  scene: 70,
} as const;

export type LockPriority = (typeof LOCK_PRIORITY)[keyof typeof LOCK_PRIORITY];

export interface AgentLeaseRequest {
  ownerId: string;
  priority: LockPriority;
  /** When true, strictly higher priority may preempt the active owner via `current.onPreempt()`. Defaults to `false`. */
  allowPreempt?: boolean;
  /** Invoked when a strictly higher-priority owner preempts this lease. */
  onPreempt?: () => void;
}

export interface AgentReleaseOptions {
  /** Whether to call `agent.releaseScriptSafely(...)` on release (defaults to `true`). */
  clearOverride?: boolean;
  /** Passed to `releaseScriptSafely`: stops non-stair walking when true (defaults to `true`). */
  stopWalk?: boolean;
  /** Passed to `releaseScriptSafely`: resets non-stair state to `'idle'` when true (defaults to `true`). */
  resetStateToIdle?: boolean;
}

interface ActiveLease {
  ownerId: string;
  priority: LockPriority;
  onPreempt?: () => void;
}

/**
 * Priority-arbitrated, owner-scoped lock manager for household characters.
 *
 * Guarantees:
 * - `release(agent, ownerId)` is a strict no-op unless `ownerId` matches the active lease owner,
 *   making cross-routine lock-stealing structurally impossible.
 * - `tryAcquire(agent, req)` automatically invokes `current.onPreempt()` before transferring
 *   ownership to a strictly higher-priority routine when `allowPreempt: true`.
 * - Releasing a lease invokes `agent.releaseScriptSafely()` so mid-staircase climbs are preserved.
 */
export class AgentLeaseManager {
  private readonly leases = new Map<string, ActiveLease>();

  tryAcquire(agent: CharacterAgent, req: AgentLeaseRequest): boolean {
    const current = this.leases.get(agent.id);

    // If an external legacy caller set `inScriptOverride = true` without going through this manager,
    // respect it unless explicit preemption is requested at high priority.
    if (!current) {
      if (agent.inScriptOverride && !req.allowPreempt) {
        return false;
      }
      this.leases.set(agent.id, {
        ownerId: req.ownerId,
        priority: req.priority,
        onPreempt: req.onPreempt,
      });
      agent.inScriptOverride = true;
      return true;
    }

    // Idempotent re-acquire by the same owner refreshes callback/priority without preempting itself.
    if (current.ownerId === req.ownerId) {
      current.priority = req.priority;
      if (req.onPreempt !== undefined) {
        current.onPreempt = req.onPreempt;
      }
      agent.inScriptOverride = true;
      return true;
    }

    if (!req.allowPreempt || req.priority <= current.priority) {
      return false;
    }

    // Delete old lease BEFORE calling `onPreempt` so any `release(agent, oldOwnerId)` inside
    // `onPreempt` is a clean no-op and never touches the incoming owner's lease!
    this.leases.delete(agent.id);
    current.onPreempt?.();

    this.leases.set(agent.id, {
      ownerId: req.ownerId,
      priority: req.priority,
      onPreempt: req.onPreempt,
    });
    agent.inScriptOverride = true;
    return true;
  }

  release(agent: CharacterAgent, ownerId: string, opts: AgentReleaseOptions = {}): boolean {
    const current = this.leases.get(agent.id);
    if (!current || current.ownerId !== ownerId) {
      return false;
    }
    this.leases.delete(agent.id);
    if (opts.clearOverride !== false) {
      agent.releaseScriptSafely({
        stopWalk: opts.stopWalk,
        resetStateToIdle: opts.resetStateToIdle,
      });
    }
    return true;
  }

  canAcquire(
    agent: CharacterAgent,
    req: Pick<AgentLeaseRequest, 'ownerId' | 'priority' | 'allowPreempt'>
  ): boolean {
    const current = this.leases.get(agent.id);
    if (!current) {
      return !agent.inScriptOverride || Boolean(req.allowPreempt);
    }
    if (current.ownerId === req.ownerId) return true;
    return Boolean(req.allowPreempt) && req.priority > current.priority;
  }

  isOwnedBy(agent: CharacterAgent, ownerId: string): boolean {
    return this.leases.get(agent.id)?.ownerId === ownerId;
  }

  getOwner(agent: CharacterAgent): string | null {
    return this.leases.get(agent.id)?.ownerId ?? null;
  }

  hasLease(agent: CharacterAgent): boolean {
    return this.leases.has(agent.id);
  }

  clear(): void {
    this.leases.clear();
  }
}
