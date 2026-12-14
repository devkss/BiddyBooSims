import { isEligibleForNightDream, pickSleepBubbleChoice } from '../dialogue/sleepDreams';
import type { SpeechOverlay } from '../dialogue/SpeechOverlay';
import type { TimeOfDay } from '../dialogue/types';
import type { FloorViewMode } from '../render/DollhouseScene';
import type { CharacterAgent } from '../sim/CharacterAgent';

interface SleepTrackerState {
  timer: number;
  lastText: string;
  lastKind: 'sleep' | 'dream' | null;
}

/**
 * Manages lightweight floating sleeping/snoring emojis and upstairs nighttime
 * personality dream thought-bubbles for all active residents and visitors.
 */
export class SleepBubbleController {
  private readonly trackers = new Map<string, SleepTrackerState>();

  update(
    dt: number,
    currentTime: TimeOfDay,
    suppress: boolean,
    floorMode: FloorViewMode,
    agents: readonly CharacterAgent[],
    speechOverlay: SpeechOverlay
  ): void {
    // Prune departed / unregistered actors (e.g. Phase 3 visitors leaving) so no ghost sleep bubbles linger
    if (this.trackers.size > 0) {
      const activeIds = new Set(agents.map((a) => a.id));
      for (const staleId of [...this.trackers.keys()]) {
        if (!activeIds.has(staleId)) {
          this.trackers.delete(staleId);
          speechOverlay.setSleepBubble(staleId, null);
        }
      }
    }

    for (const agent of agents) {
      const id = agent.id;
      const floorVisible =
        floorMode === 'both' ||
        (floorMode === 'downstairs' && agent.floor === 0) ||
        (floorMode === 'upstairs' && agent.floor === 1);
      const isSleeping = !suppress && !agent.isOutdoors && agent.state === 'napping' && floorVisible;

      if (!isSleeping) {
        if (this.trackers.has(id)) {
          this.trackers.delete(id);
          speechOverlay.setSleepBubble(id, null);
        }
        continue;
      }

      const canDream = isEligibleForNightDream(
        agent.floor,
        currentTime,
        agent.getActiveSlot()?.defId
      );
      let state = this.trackers.get(id);
      if (!state) {
        const initial = pickSleepBubbleChoice(id, false);
        state = {
          timer: canDream ? 2.2 + Math.random() * 2.0 : 3.8 + Math.random() * 2.2,
          lastText: initial.text,
          lastKind: initial.kind,
        };
        this.trackers.set(id, state);
        speechOverlay.setSleepBubble(id, initial.kind, initial.text);
        continue;
      }

      state.timer -= dt;
      if (state.timer <= 0) {
        const wantDream = canDream && (state.lastKind !== 'dream' || Math.random() < 0.55);
        const next = pickSleepBubbleChoice(id, wantDream, state.lastText);
        state.lastText = next.text;
        state.lastKind = next.kind;
        state.timer = wantDream ? 4.2 + Math.random() * 2.4 : 3.4 + Math.random() * 2.0;
        speechOverlay.setSleepBubble(id, next.kind, next.text);
      }
    }
  }
}
