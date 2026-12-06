import type { ReplayChatLogEntry } from '../sim/ReplayRecorder';

export interface ReplayBarHandlers {
  /** Called continuously when the user drags the slider or clicks a chat log line (targetSec in recorder clock) */
  onScrubTo: (targetSec: number) => void;
  /** Called when clicking -5s rewind step */
  onStepBack5s: () => void;
  /** Called when clicking Play / Pause while in replay (or pausing live!) */
  onTogglePlayPause: () => void;
  /** Called when cycling replay speed (1x <-> 0.5x) */
  onToggleSpeed: () => void;
  /** Called when clicking Back to Live */
  onReturnToLive: () => void;
}

export interface ReplayBarViewState {
  isReplayMode: boolean;
  isPlayingReplay: boolean;
  playbackRate: 0.5 | 1;
  minSec: number;
  maxSec: number;
  currentSec: number;
  chatLog: readonly ReplayChatLogEntry[];
  chatLogVersion: number;
}

const SPEAKER_FILTERS: ReadonlyArray<{ id: string; label: string; title: string }> = [
  { id: 'all', label: 'All', title: 'Show all speakers' },
  { id: 'kandy', label: '👓', title: 'Filter Kandy' },
  { id: 'rani', label: '👑', title: 'Filter Queen Rani' },
  { id: 'raja', label: '👼R', title: 'Filter Raja' },
  { id: 'billie', label: '👼B', title: 'Filter Billie' },
  { id: 'milo', label: '🎀', title: 'Filter Milo' },
  { id: 'ginger', label: '🐱', title: 'Filter Ginger Intruder' },
  { id: 'magic_mirror', label: '🪞', title: 'Filter Magic Mirror' },
];

function formatRelSec(offsetSec: number): string {
  const clamped = Math.max(0, offsetSec);
  if (clamped < 0.15) return '0.0s';
  return `-${clamped.toFixed(1)}s`;
}

/**
 * Manages the frosted-glass 60-second Instant Replay Scrubber bar +
 * Clickable 60-Second Conversation Log drawer cleanly above the bottom HUD dock.
 */
export class ReplayBarController {
  private barEl = document.getElementById('replay-bar') as HTMLDivElement | null;
  private back5Btn = document.getElementById('btn-replay-back5') as HTMLButtonElement | null;
  private playBtn = document.getElementById('btn-replay-play') as HTMLButtonElement | null;
  private speedBtn = document.getElementById('btn-replay-speed') as HTMLButtonElement | null;
  private sliderEl = document.getElementById('replay-slider') as HTMLInputElement | null;
  private ticksEl = document.getElementById('replay-ticks') as HTMLDivElement | null;
  private timecodeEl = document.getElementById('replay-timecode') as HTMLSpanElement | null;
  private liveBtn = document.getElementById('btn-replay-live') as HTMLButtonElement | null;
  private logToggleBtn = document.getElementById('btn-replay-log') as HTMLButtonElement | null;

  private logPanelEl = document.getElementById('replay-log-panel') as HTMLDivElement | null;
  private logFiltersEl = document.getElementById('replay-log-filters') as HTMLDivElement | null;
  private logListEl = document.getElementById('replay-log-list') as HTMLDivElement | null;
  private logCloseBtn = document.getElementById('btn-replay-log-close') as HTMLButtonElement | null;

  private handlers: ReplayBarHandlers;
  private logOpen = false;
  private speakerFilter = 'all';
  private lastMinSec = 0;
  private lastMaxSec = 0;
  private lastLogVersion = -1;
  private lastRenderedFilter = '';
  private lastTickRenderTime = -1;
  private isDraggingSlider = false;
  private activeEntryId: number | null = null;
  private lastState: ReplayBarViewState | null = null;
  private lastIsReplay: boolean | null = null;
  private lastSliderVal = '';
  private lastSliderDisabled: boolean | null = null;
  private lastPlayText = '';
  private lastPlayTitle = '';
  private lastSpeedText = '';
  private lastTimecodeText = '';
  private lastTimecodeRewound: boolean | null = null;
  private lastLiveDisabled: boolean | null = null;
  private lastLogToggleText = '';
  private lastLogTsRefreshSec = -1;

  constructor(handlers: ReplayBarHandlers) {
    this.handlers = handlers;

    this.back5Btn?.addEventListener('click', () => this.handlers.onStepBack5s());
    this.playBtn?.addEventListener('click', () => this.handlers.onTogglePlayPause());
    this.speedBtn?.addEventListener('click', () => this.handlers.onToggleSpeed());
    this.liveBtn?.addEventListener('click', () => this.handlers.onReturnToLive());

    this.logToggleBtn?.addEventListener('click', () => {
      this.setLogOpen(!this.logOpen);
    });
    this.logCloseBtn?.addEventListener('click', () => {
      this.setLogOpen(false);
    });

    if (this.sliderEl) {
      this.sliderEl.addEventListener('pointerdown', () => {
        this.isDraggingSlider = true;
      });
      window.addEventListener('pointerup', () => {
        this.isDraggingSlider = false;
      });
      window.addEventListener('pointercancel', () => {
        this.isDraggingSlider = false;
      });
      this.sliderEl.addEventListener('input', () => {
        const frac = Number(this.sliderEl!.value) / 1000;
        const span = Math.max(0, this.lastMaxSec - this.lastMinSec);
        if (span <= 0.05) return;
        const target = this.lastMinSec + frac * span;
        if (frac >= 0.996) {
          this.handlers.onReturnToLive();
        } else {
          this.handlers.onScrubTo(target);
        }
      });
    }

    this.renderFilterChips();
  }

  get isLogOpen(): boolean {
    return this.logOpen;
  }

  setVisible(visible: boolean): void {
    this.barEl?.classList.toggle('hidden', !visible);
    if (!visible) {
      this.logPanelEl?.classList.add('hidden');
    } else {
      this.logPanelEl?.classList.toggle('hidden', !this.logOpen);
    }
  }

  setLogOpen(open: boolean): void {
    this.logOpen = open;
    this.logPanelEl?.classList.toggle('hidden', !open);
    this.logToggleBtn?.classList.toggle('active', open);
    if (open && this.lastState) {
      this.renderLogList(this.lastState, true);
    }
  }

  private renderFilterChips(): void {
    if (!this.logFiltersEl) return;
    this.logFiltersEl.innerHTML = '';
    for (const f of SPEAKER_FILTERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'replay-filter-chip';
      if (this.speakerFilter === f.id) btn.classList.add('active');
      btn.textContent = f.label;
      btn.title = f.title;
      btn.addEventListener('click', () => {
        this.speakerFilter = f.id;
        this.renderFilterChips();
        if (this.lastState) {
          this.renderLogList(this.lastState, true);
        }
      });
      this.logFiltersEl.appendChild(btn);
    }
  }

  update(state: ReplayBarViewState): void {
    this.lastState = state;
    this.lastMinSec = state.minSec;
    this.lastMaxSec = state.maxSec;

    const span = Math.max(0, state.maxSec - state.minSec);
    const offsetBack = Math.max(0, state.maxSec - state.currentSec);

    if (this.barEl && this.lastIsReplay !== state.isReplayMode) {
      this.barEl.classList.toggle('is-replay', state.isReplayMode);
      this.lastIsReplay = state.isReplayMode;
    }

    if (this.sliderEl && !this.isDraggingSlider) {
      const frac = span > 0.05 ? Math.max(0, Math.min(1, (state.currentSec - state.minSec) / span)) : 1;
      const nextVal = String(Math.round(frac * 1000));
      if (nextVal !== this.lastSliderVal) {
        this.sliderEl.value = nextVal;
        this.lastSliderVal = nextVal;
      }
      const nextDisabled = span < 0.25;
      if (nextDisabled !== this.lastSliderDisabled) {
        this.sliderEl.disabled = nextDisabled;
        this.lastSliderDisabled = nextDisabled;
      }
    }

    if (this.playBtn) {
      const nextPlayText = state.isReplayMode && !state.isPlayingReplay ? '▶' : '⏸';
      if (nextPlayText !== this.lastPlayText) {
        this.playBtn.textContent = nextPlayText;
        this.lastPlayText = nextPlayText;
      }
      const nextPlayTitle =
        state.isReplayMode && !state.isPlayingReplay
          ? 'Play Replay (Space)'
          : state.isReplayMode
            ? 'Pause Replay (Space)'
            : 'Pause & Inspect Here (Space)';
      if (nextPlayTitle !== this.lastPlayTitle) {
        this.playBtn.title = nextPlayTitle;
        this.lastPlayTitle = nextPlayTitle;
      }
    }

    if (this.speedBtn) {
      const nextSpeed = state.playbackRate === 0.5 ? '0.5×' : '1×';
      if (nextSpeed !== this.lastSpeedText) {
        this.speedBtn.textContent = nextSpeed;
        this.speedBtn.classList.toggle('active', state.playbackRate === 0.5);
        this.lastSpeedText = nextSpeed;
      }
    }

    if (this.timecodeEl) {
      const nextText = !state.isReplayMode
        ? span >= 1
          ? `● LIVE (${Math.min(60, Math.round(span))}s)`
          : '● LIVE'
        : `⏪ ${formatRelSec(offsetBack)}`;
      if (nextText !== this.lastTimecodeText) {
        this.timecodeEl.textContent = nextText;
        this.lastTimecodeText = nextText;
      }
      if (this.lastTimecodeRewound !== state.isReplayMode) {
        this.timecodeEl.classList.toggle('rewound', state.isReplayMode);
        this.lastTimecodeRewound = state.isReplayMode;
      }
    }

    if (this.liveBtn && this.lastLiveDisabled !== !state.isReplayMode) {
      this.liveBtn.disabled = !state.isReplayMode;
      this.liveBtn.classList.toggle('highlight', state.isReplayMode);
      this.lastLiveDisabled = !state.isReplayMode;
    }

    if (this.logToggleBtn) {
      const nextLogText = `💬 Log (${state.chatLog.length})`;
      if (nextLogText !== this.lastLogToggleText) {
        this.logToggleBtn.textContent = nextLogText;
        this.lastLogToggleText = nextLogText;
      }
    }

    // Re-render timeline tick marks at most ~4 Hz or whenever chatLog changes
    const needTickRefresh =
      state.chatLogVersion !== this.lastLogVersion ||
      Math.abs(state.maxSec - this.lastTickRenderTime) >= 0.35;
    if (needTickRefresh) {
      this.renderTicks(state);
      this.lastTickRenderTime = state.maxSec;
    }

    if (this.logOpen) {
      const logChanged =
        state.chatLogVersion !== this.lastLogVersion ||
        this.speakerFilter !== this.lastRenderedFilter;
      if (logChanged) {
        this.renderLogList(state, false);
        this.lastLogTsRefreshSec = state.maxSec;
      } else if (
        state.isReplayMode ||
        Math.abs(state.maxSec - this.lastLogTsRefreshSec) >= 0.25
      ) {
        this.updateLogTimestampsAndHighlight(state);
        this.lastLogTsRefreshSec = state.maxSec;
      }
    }

    this.lastLogVersion = state.chatLogVersion;
  }

  private renderTicks(state: ReplayBarViewState): void {
    if (!this.ticksEl) return;
    const span = state.maxSec - state.minSec;
    if (span <= 0.1 || state.chatLog.length === 0) {
      this.ticksEl.innerHTML = '';
      return;
    }

    const frag = document.createDocumentFragment();
    for (const entry of state.chatLog) {
      const pct = Math.max(0, Math.min(100, ((entry.timeSec - state.minSec) / span) * 100));
      const tick = document.createElement('span');
      tick.className = 'replay-tick';
      tick.style.left = `${pct.toFixed(2)}%`;
      tick.style.background = entry.accentColor;
      frag.appendChild(tick);
    }
    this.ticksEl.innerHTML = '';
    this.ticksEl.appendChild(frag);
  }

  private renderLogList(state: ReplayBarViewState, forceScrollCheck: boolean): void {
    if (!this.logListEl) return;
    this.lastRenderedFilter = this.speakerFilter;

    const wasNearBottom =
      forceScrollCheck ||
      this.logListEl.scrollHeight - this.logListEl.scrollTop - this.logListEl.clientHeight < 36;

    const entries = state.chatLog.filter(
      (e) => this.speakerFilter === 'all' || e.speakerId === this.speakerFilter
    );

    if (entries.length === 0) {
      this.logListEl.innerHTML = `<div class="replay-log-empty">No dialogue lines in the last 60s${
        this.speakerFilter === 'all' ? ' yet — spark a chat or wait for the household!' : ' for this character.'
      }</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    for (const entry of entries) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'replay-log-item';
      btn.dataset.entryId = String(entry.id);
      btn.dataset.timeSec = String(entry.timeSec);
      btn.title = 'Click to rewind 3D scene straight to this line!';

      const head = document.createElement('div');
      head.className = 'replay-log-item-head';

      const dot = document.createElement('span');
      dot.className = 'replay-log-dot';
      dot.style.background = entry.accentColor;

      const who = document.createElement('span');
      who.className = 'replay-log-speaker';
      who.textContent = entry.speakerName;

      const ts = document.createElement('span');
      ts.className = 'replay-log-time';
      ts.textContent = formatRelSec(state.maxSec - entry.timeSec);

      head.append(dot, who, ts);

      const text = document.createElement('div');
      text.className = 'replay-log-text';
      text.textContent = entry.text;

      btn.append(head, text);
      btn.addEventListener('click', () => {
        // Jump slightly (+0.08s) after speech start so the 3D bubble is guaranteed visible on that frame!
        const jumpSec = Math.min(this.lastMaxSec, entry.timeSec + 0.08);
        this.activeEntryId = entry.id;
        this.handlers.onScrubTo(jumpSec);
      });
      frag.appendChild(btn);
    }

    this.logListEl.innerHTML = '';
    this.logListEl.appendChild(frag);
    this.updateLogTimestampsAndHighlight(state);

    if (wasNearBottom && !state.isReplayMode) {
      this.logListEl.scrollTop = this.logListEl.scrollHeight;
    }
  }

  private updateLogTimestampsAndHighlight(state: ReplayBarViewState): void {
    if (!this.logListEl) return;
    let closestId: number | null = this.activeEntryId;
    if (state.isReplayMode) {
      let bestDelta = 1.6;
      for (const e of state.chatLog) {
        const delta = Math.abs(state.currentSec - e.timeSec);
        if (delta <= bestDelta) {
          bestDelta = delta;
          closestId = e.id;
        }
      }
    } else {
      closestId = null;
      this.activeEntryId = null;
    }

    const rows = this.logListEl.querySelectorAll<HTMLButtonElement>('.replay-log-item');
    rows.forEach((row) => {
      const id = Number(row.dataset.entryId);
      const tSec = Number(row.dataset.timeSec);
      const tsEl = row.querySelector<HTMLSpanElement>('.replay-log-time');
      if (tsEl) {
        tsEl.textContent = formatRelSec(state.maxSec - tSec);
      }
      row.classList.toggle('active', closestId !== null && id === closestId);
    });
  }
}
