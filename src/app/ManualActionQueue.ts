import type { HouseholdCharacterId } from '../render/CharacterRig';

export type ManualActionReadiness = 'ready' | 'wait' | 'drop';

export interface QueuedManualAction {
  /** Logical queue channel (typically lead character ID or `'scene'` for Set Scenes). */
  channel: string;
  /** Human-readable description shown in live toasts (e.g. "☕ Make Coffee", "Walk to Kitchen"). */
  label: string;
  /** All household characters involved in this action; reserves priority over autonomous wandering while queued. */
  agentIds: readonly HouseholdCharacterId[];
  /** Optional deduplication signature to avoid queuing identical back-to-back clicks. */
  dedupeKey?: string;
  /**
   * Optional tri-state readiness check:
   * - `'ready'`: preconditions met, attempt `execute()`
   * - `'wait'`: temporarily busy, keep queued in FIFO order
   * - `'drop'`: target became stale/impossible, evict immediately without blocking the channel
   */
  evaluate?: () => ManualActionReadiness;
  /** Backwards-compatible boolean readiness check (used when `evaluate` is omitted). */
  canRunNow?: () => boolean;
  /** Executes the action; returns true if successfully launched. */
  execute: () => boolean;
  /** Optional lifetime in seconds before an unfulfilled stale action expires (default 120s). */
  ttlSec?: number;
  /** Optional callback invoked when the action launches (either immediately or from queue). */
  onStarted?: (wasQueued: boolean) => void;
  /** Optional callback invoked when an action is dropped as stale/impossible or fails execution. */
  onDropped?: () => void;
}

interface InternalQueuedItem extends QueuedManualAction {
  remainingTtl: number;
}

export interface SubmitManualActionResult {
  status: 'executed' | 'queued' | 'duplicate' | 'dropped';
  /** Number of pending actions currently queued on this channel (0 when executed immediately or dropped). */
  channelPending: number;
}

const DEFAULT_TTL_SEC = 120;
const MAX_PER_CHANNEL = 6;
const MAX_TOTAL_ITEMS = 16;

/**
 * Sims-style FIFO manual user action queue.
 *
 * Whenever the user clicks a floor tile, furniture slot, exterior door, routine, or Set Scene
 * while the involved character(s) are currently busy (mid-routine, on stairs, outdoors,
 * mid-motion, slot occupied, or inside an active Set Scene), the action is queued next instead
 * of being ignored — and launches automatically with priority over autonomy the very first
 * frame the character(s) become eligible.
 */
export class ManualActionQueue {
  private readonly items: InternalQueuedItem[] = [];

  private resolveReadiness(action: QueuedManualAction): ManualActionReadiness {
    if (action.evaluate) return action.evaluate();
    return action.canRunNow?.() ? 'ready' : 'wait';
  }

  submit(action: QueuedManualAction): SubmitManualActionResult {
    const hasConflictAhead = this.items.some(
      (existing) =>
        existing.channel === action.channel ||
        existing.agentIds.some((id) => action.agentIds.includes(id))
    );

    if (!hasConflictAhead) {
      const readiness = this.resolveReadiness(action);
      if (readiness === 'drop') {
        action.onDropped?.();
        return { status: 'dropped', channelPending: 0 };
      }
      if (readiness === 'ready') {
        if (action.execute()) {
          action.onStarted?.(false);
          return { status: 'executed', channelPending: 0 };
        }
        // Preconditions claimed ready but execution failed -> drop cleanly rather than poisoning channel for 120s!
        action.onDropped?.();
        return { status: 'dropped', channelPending: 0 };
      }
    }

    // Deduplicate identical consecutive clicks on the same channel
    if (action.dedupeKey) {
      for (let i = this.items.length - 1; i >= 0; i--) {
        if (this.items[i].channel === action.channel) {
          if (this.items[i].dedupeKey === action.dedupeKey) {
            return {
              status: 'duplicate',
              channelPending: this.getPendingCount(action.channel),
            };
          }
          break;
        }
      }
    }

    // Enforce bounded channel & global queue sizes so repeated clicks never leak memory
    const channelIndices: number[] = [];
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].channel === action.channel) channelIndices.push(i);
    }
    while (channelIndices.length >= MAX_PER_CHANNEL) {
      const oldestIdx = channelIndices.shift()!;
      this.items.splice(oldestIdx, 1);
      for (let j = 0; j < channelIndices.length; j++) channelIndices[j] -= 1;
    }
    while (this.items.length >= MAX_TOTAL_ITEMS) {
      this.items.shift();
    }

    this.items.push({
      ...action,
      remainingTtl: action.ttlSec ?? DEFAULT_TTL_SEC,
    });

    return {
      status: 'queued',
      channelPending: this.getPendingCount(action.channel),
    };
  }

  /**
   * Advances queue TTLs and launches the head ready action for each unblocked channel/character
   * in strict FIFO order. Call BEFORE autonomous directors & `agent.update()` each Live frame!
   */
  update(dt: number): string[] {
    if (this.items.length === 0) return [];

    // 1. Prune expired stale actions & notify callers cleanly
    for (let i = this.items.length - 1; i >= 0; i--) {
      this.items[i].remainingTtl -= dt;
      if (this.items[i].remainingTtl <= 0) {
        const [expired] = this.items.splice(i, 1);
        expired.onDropped?.();
      }
    }

    const launched: string[] = [];
    const blockedChannels = new Set<string>();
    const blockedAgents = new Set<HouseholdCharacterId>();

    let idx = 0;
    while (idx < this.items.length) {
      const item = this.items[idx];
      const isBlocked =
        blockedChannels.has(item.channel) ||
        item.agentIds.some((id) => blockedAgents.has(id));

      if (isBlocked) {
        blockedChannels.add(item.channel);
        for (const id of item.agentIds) blockedAgents.add(id);
        idx++;
        continue;
      }

      const readiness = this.resolveReadiness(item);
      if (readiness === 'drop') {
        this.items.splice(idx, 1);
        item.onDropped?.();
        continue;
      }

      if (readiness === 'ready') {
        // Always remove before executing so a failed execute() never poisons the channel at 60Hz for 120s!
        this.items.splice(idx, 1);
        if (item.execute()) {
          blockedChannels.add(item.channel);
          for (const id of item.agentIds) blockedAgents.add(id);
          item.onStarted?.(true);
          launched.push(item.label);
        } else {
          item.onDropped?.();
        }
        continue;
      }

      // Still waiting on preconditions -> hold strict FIFO order behind this item!
      blockedChannels.add(item.channel);
      for (const id of item.agentIds) blockedAgents.add(id);
      idx++;
    }

    return launched;
  }

  hasPendingFor(agentId: HouseholdCharacterId): boolean {
    return this.items.some((item) => item.agentIds.includes(agentId));
  }

  hasPendingChannel(channel: string): boolean {
    return this.items.some((item) => item.channel === channel);
  }

  getPendingCount(channel?: string): number {
    if (!channel) return this.items.length;
    let count = 0;
    for (const item of this.items) {
      if (item.channel === channel) count++;
    }
    return count;
  }

  getPendingLabels(channel?: string): string[] {
    return this.items
      .filter((item) => !channel || item.channel === channel)
      .map((item) => item.label);
  }

  getPendingSnapshot(): Array<{
    channel: string;
    label: string;
    agentIds: readonly HouseholdCharacterId[];
    remainingTtl: number;
  }> {
    return this.items.map((item) => ({
      channel: item.channel,
      label: item.label,
      agentIds: [...item.agentIds],
      remainingTtl: item.remainingTtl,
    }));
  }

  clear(): number {
    const count = this.items.length;
    this.items.length = 0;
    return count;
  }
}
