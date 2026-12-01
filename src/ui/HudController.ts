import type { WeatherKind } from '../dialogue/types';
import type { HouseholdCharacterId } from '../render/CharacterRig';
import type { FloorViewMode } from '../render/DollhouseScene';
import type { WallCutawayMode } from '../render/WallCutaway';
import type { ResolvedInteractionSlot } from '../sim/WorldRegistry';

export interface HudHandlers {
  onFloorMode: (mode: FloorViewMode) => void;
  onWallMode: (mode: WallCutawayMode) => void;
  onToggleBuildMode: () => void;
  onRotateHeld: () => void;
  onCancelHeld: () => void;
  onSelectAgent: (agentId: HouseholdCharacterId) => void;
  onToggleAutonomy: () => void;
  onSparkChat: () => void;
  onCycleWeather: () => void;
  onToggleNavDebug: () => void;
  onResetCamera: () => void;
}

export class HudController {
  private buildBtn = document.getElementById('btn-build-mode') as HTMLButtonElement;
  private buildBanner = document.getElementById('build-banner') as HTMLDivElement;
  private buildHint = document.getElementById('build-hint') as HTMLSpanElement;
  private rotateBtn = document.getElementById('btn-rotate-obj') as HTMLButtonElement;
  private cancelBtn = document.getElementById('btn-cancel-obj') as HTMLButtonElement;
  private exitBuildBtn = document.getElementById('btn-exit-build') as HTMLButtonElement;

  private autonomyBtn = document.getElementById('btn-autonomy') as HTMLButtonElement;
  private chatBtn = document.getElementById('btn-chat-now') as HTMLButtonElement;
  private weatherBtn = document.getElementById('btn-weather') as HTMLButtonElement;
  private navDebugBtn = document.getElementById('btn-debug-nav') as HTMLButtonElement;
  private resetCamBtn = document.getElementById('btn-reset-cam') as HTMLButtonElement;

  private statusEls: Record<HouseholdCharacterId, HTMLDivElement> = {
    kandy: document.getElementById('status-kandy') as HTMLDivElement,
    rani: document.getElementById('status-rani') as HTMLDivElement,
    raja: document.getElementById('status-raja') as HTMLDivElement,
    billie: document.getElementById('status-billie') as HTMLDivElement,
    milo: document.getElementById('status-milo') as HTMLDivElement,
  };
  private toastEl = document.getElementById('hud-toast') as HTMLDivElement;
  private objectMenu = document.getElementById('object-menu') as HTMLDivElement;
  private objectMenuTitle = document.getElementById('object-menu-title') as HTMLDivElement;
  private objectMenuActions = document.getElementById('object-menu-actions') as HTMLDivElement;

  private toastTimer = 0;

  constructor(handlers: HudHandlers) {
    document.querySelectorAll<HTMLButtonElement>('[data-floor-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.floorMode as FloorViewMode;
        this.setFloorModeActive(mode);
        handlers.onFloorMode(mode);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-wall-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.wallMode as WallCutawayMode;
        this.setWallModeActive(mode);
        handlers.onWallMode(mode);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-select-agent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.selectAgent as HouseholdCharacterId;
        this.setSelectedAgent(id);
        handlers.onSelectAgent(id);
      });
    });

    this.buildBtn.addEventListener('click', () => handlers.onToggleBuildMode());
    this.exitBuildBtn.addEventListener('click', () => handlers.onToggleBuildMode());
    this.rotateBtn.addEventListener('click', () => handlers.onRotateHeld());
    this.cancelBtn.addEventListener('click', () => handlers.onCancelHeld());

    this.autonomyBtn.addEventListener('click', () => handlers.onToggleAutonomy());
    this.chatBtn.addEventListener('click', () => handlers.onSparkChat());
    this.weatherBtn.addEventListener('click', () => handlers.onCycleWeather());
    this.navDebugBtn.addEventListener('click', () => handlers.onToggleNavDebug());
    this.resetCamBtn.addEventListener('click', () => handlers.onResetCamera());
  }

  setFloorModeActive(mode: FloorViewMode): void {
    document.querySelectorAll<HTMLButtonElement>('[data-floor-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.floorMode === mode);
    });
  }

  setWallModeActive(mode: WallCutawayMode): void {
    document.querySelectorAll<HTMLButtonElement>('[data-wall-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.wallMode === mode);
    });
  }

  setSelectedAgent(id: HouseholdCharacterId): void {
    document.querySelectorAll<HTMLButtonElement>('[data-select-agent]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.selectAgent === id);
    });
  }

  setBuildModeUI(active: boolean, hint = '', holdingObject = false): void {
    this.buildBtn.classList.toggle('active', active);
    this.buildBanner.classList.toggle('hidden', !active);
    if (hint) this.buildHint.textContent = hint;
    this.rotateBtn.disabled = !holdingObject;
    this.cancelBtn.disabled = !holdingObject;
  }

  setAutonomyUI(on: boolean): void {
    this.autonomyBtn.classList.toggle('active', on);
    this.autonomyBtn.textContent = on ? '✨ Autonomy: ON' : '✨ Autonomy: OFF';
  }

  setWeatherUI(weather: WeatherKind): void {
    const labelMap: Record<WeatherKind, string> = {
      clear: '☀️ Clear',
      rain: '🌧️ UK Rain',
      snow: '❄️ Snow',
    };
    this.weatherBtn.textContent = labelMap[weather];
  }

  setNavDebugUI(on: boolean): void {
    this.navDebugBtn.classList.toggle('active', on);
    this.navDebugBtn.textContent = on ? '🧭 Hide A* Grid' : '🧭 Show A* Grid';
  }

  updateAgentStatuses(statuses: Record<HouseholdCharacterId, string>): void {
    (Object.keys(this.statusEls) as HouseholdCharacterId[]).forEach((id) => {
      if (this.statusEls[id]) {
        this.statusEls[id].textContent = statuses[id];
      }
    });
  }

  showObjectMenu(
    screenX: number,
    screenY: number,
    title: string,
    slots: readonly ResolvedInteractionSlot[],
    onChoose: (slot: ResolvedInteractionSlot) => void
  ): void {
    this.objectMenuTitle.textContent = title;
    this.objectMenuActions.innerHTML = '';

    for (const slot of slots) {
      const btn = document.createElement('button');
      btn.className = 'object-menu-btn';
      btn.textContent = slot.label;
      btn.addEventListener('click', () => {
        this.hideObjectMenu();
        onChoose(slot);
      });
      this.objectMenuActions.appendChild(btn);
    }

    const left = Math.min(window.innerWidth - 205, Math.max(12, screenX + 10));
    const top = Math.min(window.innerHeight - 170, Math.max(70, screenY - 12));
    this.objectMenu.style.left = `${left}px`;
    this.objectMenu.style.top = `${top}px`;
    this.objectMenu.classList.remove('hidden');
  }

  hideObjectMenu(): void {
    this.objectMenu.classList.add('hidden');
  }

  showToast(message: string, durationMs = 2600): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, durationMs);
  }
}
