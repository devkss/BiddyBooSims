import { OBJECT_CATALOG, type SmartObjectDef } from '../config/objectCatalog';
import { SEASON_META, type SeasonKind, type SeasonMode } from '../config/season';
import type { TimeOfDay, WeatherKind } from '../dialogue/types';
import type { HouseholdCharacterId } from '../render/CharacterRig';
import type { FloorViewMode } from '../render/DollhouseScene';
import type { WallCutawayMode } from '../render/WallCutaway';
import type { ResolvedInteractionSlot } from '../sim/WorldRegistry';
import { clampMenuRect, computeSafeMenuPads } from './MobileViewportController';

export type TimeMode = 'auto' | TimeOfDay;

const AGENT_CHIP_META: Record<HouseholdCharacterId, { emoji: string; name: string }> = {
  kandy: { emoji: '👓', name: 'Kandy' },
  rani: { emoji: '👑', name: 'Rani' },
  raja: { emoji: '👼', name: 'Raja' },
  billie: { emoji: '👼', name: 'Billie' },
  milo: { emoji: '🎀', name: 'Milo' },
};

export interface HudHandlers {
  onFloorMode: (mode: FloorViewMode) => void;
  onWallMode: (mode: WallCutawayMode) => void;
  onToggleBuildMode: () => void;
  onRotateHeld: () => void;
  onDeleteHeld: () => void;
  onCancelHeld: () => void;
  onResetLayout: () => void;
  onSelectCatalogItem: (defId: string) => void;
  onSelectAgent: (agentId: HouseholdCharacterId) => void;
  onCharacterPillContextMenu?: (agentId: HouseholdCharacterId, screenX: number, screenY: number) => void;
  onToggleAutonomy: () => void;
  onSparkChat: () => void;
  onCycleWeather: () => void;
  onCycleTime: () => void;
  onCycleSeason?: () => void;
  onToggleSound: () => void;
  onToggleKandyModel?: () => void;
  onReleaseSceneCamera?: () => void;
  onToggleNavDebug: () => void;
  onResetCamera: () => void;
}

export class HudController {
  private buildBtn = document.getElementById('btn-build-mode') as HTMLButtonElement | null;
  private sceneBanner = document.getElementById('scene-banner') as HTMLDivElement | null;
  private sceneBannerTitle = document.getElementById('scene-banner-title') as HTMLSpanElement | null;
  private sceneBannerSub = document.getElementById('scene-banner-sub') as HTMLSpanElement | null;
  private sceneFreeCamBtn = document.getElementById('btn-scene-freecam') as HTMLButtonElement | null;
  private buildBanner = document.getElementById('build-banner') as HTMLDivElement;
  private buildHint = document.getElementById('build-hint') as HTMLSpanElement;
  private rotateBtn = document.getElementById('btn-rotate-obj') as HTMLButtonElement;
  private deleteBtn = document.getElementById('btn-delete-obj') as HTMLButtonElement;
  private cancelBtn = document.getElementById('btn-cancel-obj') as HTMLButtonElement;
  private resetLayoutBtn = document.getElementById('btn-reset-layout') as HTMLButtonElement | null;
  private exitBuildBtn = document.getElementById('btn-exit-build') as HTMLButtonElement;

  private catalogDrawer = document.getElementById('catalog-drawer') as HTMLElement;
  private catalogSearch = document.getElementById('catalog-search') as HTMLInputElement;
  private catalogTabs = document.getElementById('catalog-tabs') as HTMLDivElement;
  private catalogGrid = document.getElementById('catalog-grid') as HTMLDivElement;
  private catalogCount = document.getElementById('catalog-count') as HTMLSpanElement;
  private activeCategory: 'all' | SmartObjectDef['category'] = 'all';
  private searchQuery = '';
  private placedCounts: Record<string, number> = {};
  private catalogDirty = true;
  private onSelectCatalogItem: (defId: string) => void;

  private autonomyBtn = document.getElementById('btn-autonomy') as HTMLButtonElement;
  private chatBtn = document.getElementById('btn-chat-now') as HTMLButtonElement;
  private weatherBtn = document.getElementById('btn-weather') as HTMLButtonElement;
  private timeBtn = document.getElementById('btn-time') as HTMLButtonElement | null;
  private seasonBtn = document.getElementById('btn-season') as HTMLButtonElement | null;
  private soundBtn = document.getElementById('btn-sound') as HTMLButtonElement | null;
  private kandyModelBtn = document.getElementById('btn-kandy-model') as HTMLButtonElement | null;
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
  private mobileActiveAvatar = document.getElementById('mobile-active-avatar') as HTMLSpanElement | null;
  private mobileActiveName = document.getElementById('mobile-active-name') as HTMLSpanElement | null;
  private mobileActiveText = document.getElementById('mobile-active-text') as HTMLSpanElement | null;
  private selectedAgentId: HouseholdCharacterId = 'kandy';

  private toastTimer = 0;
  private readonly abortController = new AbortController();

  constructor(handlers: HudHandlers) {
    const { signal } = this.abortController;
    document.querySelectorAll<HTMLButtonElement>('[data-floor-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.floorMode as FloorViewMode;
        this.setFloorModeActive(mode);
        handlers.onFloorMode(mode);
      }, { signal });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-wall-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.wallMode as WallCutawayMode;
        this.setWallModeActive(mode);
        handlers.onWallMode(mode);
      }, { signal });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-select-agent]').forEach((btn) => {
      const id = btn.dataset.selectAgent as HouseholdCharacterId;
      let longPressTimer: number | null = null;
      let longPressX = 0;
      let longPressY = 0;
      let suppressNextClick = false;
      let lastLongPressMs = 0;

      const clearLongPress = () => {
        if (longPressTimer !== null) {
          window.clearTimeout(longPressTimer);
          longPressTimer = null;
        }
      };

      btn.addEventListener(
        'contextmenu',
        (e) => {
          if (!handlers.onCharacterPillContextMenu) return;
          e.preventDefault();
          e.stopPropagation();
          clearLongPress();
          // Skip trailing mobile-synthesized contextmenu immediately after touch long-press already opened the menu
          if (Date.now() - lastLongPressMs < 400) return;
          handlers.onCharacterPillContextMenu(id, e.clientX, e.clientY);
        },
        { signal }
      );

      btn.addEventListener(
        'pointerdown',
        (e) => {
          if (e.pointerType !== 'touch' || !handlers.onCharacterPillContextMenu) return;
          clearLongPress();
          longPressX = e.clientX;
          longPressY = e.clientY;
          suppressNextClick = false;
          longPressTimer = window.setTimeout(() => {
            longPressTimer = null;
            suppressNextClick = true;
            lastLongPressMs = Date.now();
            handlers.onCharacterPillContextMenu?.(id, longPressX, longPressY);
          }, 450);
        },
        { signal }
      );

      btn.addEventListener(
        'pointermove',
        (e) => {
          if (longPressTimer === null) return;
          if (Math.hypot(e.clientX - longPressX, e.clientY - longPressY) > 10) {
            clearLongPress();
          }
        },
        { signal }
      );

      btn.addEventListener('pointerup', clearLongPress, { signal });
      btn.addEventListener('pointercancel', clearLongPress, { signal });

      btn.addEventListener(
        'click',
        (e) => {
          if (suppressNextClick) {
            suppressNextClick = false;
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          this.hideObjectMenu();
          this.setSelectedAgent(id);
          handlers.onSelectAgent(id);
        },
        { signal }
      );
    });

    // Click-off dismissal: any pointerdown outside #object-menu closes the floating behaviour menu!
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (this.objectMenu.classList.contains('hidden')) return;
        const target = e.target as Node | null;
        if (target && this.objectMenu.contains(target)) return;
        this.hideObjectMenu();
      },
      { signal }
    );

    this.onSelectCatalogItem = handlers.onSelectCatalogItem;
    this.buildBtn?.addEventListener('click', () => handlers.onToggleBuildMode());
    this.exitBuildBtn.addEventListener('click', () => handlers.onToggleBuildMode());
    this.rotateBtn.addEventListener('click', () => handlers.onRotateHeld());
    this.deleteBtn.addEventListener('click', () => handlers.onDeleteHeld());
    this.cancelBtn.addEventListener('click', () => handlers.onCancelHeld());
    this.resetLayoutBtn?.addEventListener('click', () => handlers.onResetLayout());

    this.autonomyBtn.addEventListener('click', () => handlers.onToggleAutonomy());
    this.chatBtn.addEventListener('click', () => handlers.onSparkChat());
    this.weatherBtn.addEventListener('click', () => handlers.onCycleWeather());
    this.timeBtn?.addEventListener('click', () => handlers.onCycleTime());
    this.seasonBtn?.addEventListener('click', () => handlers.onCycleSeason?.());
    this.soundBtn?.addEventListener('click', () => handlers.onToggleSound());
    this.kandyModelBtn?.addEventListener('click', () => handlers.onToggleKandyModel?.());
    this.sceneFreeCamBtn?.addEventListener('click', () => handlers.onReleaseSceneCamera?.());
    this.navDebugBtn.addEventListener('click', () => handlers.onToggleNavDebug());
    this.resetCamBtn.addEventListener('click', () => handlers.onResetCamera());

    this.catalogSearch.addEventListener('input', () => {
      this.searchQuery = this.catalogSearch.value.trim().toLowerCase();
      this.renderCatalogGrid();
    });

    this.renderCatalogTabs();
    this.catalogDirty = true;
  }

  private renderCatalogTabs(): void {
    const categories: Array<{ id: 'all' | SmartObjectDef['category']; label: string }> = [
      { id: 'all', label: 'All' },
      { id: 'pet', label: 'Pets' },
      { id: 'seating', label: 'Seating' },
      { id: 'table', label: 'Tables' },
      { id: 'decor', label: 'Decor' },
      { id: 'appliance', label: 'Kitchen' },
      { id: 'bedroom', label: 'Bedroom' },
      { id: 'bathroom', label: 'Bath' },
    ];
    this.catalogTabs.innerHTML = '';
    for (const cat of categories) {
      const btn = document.createElement('button');
      btn.className = 'catalog-tab';
      if (this.activeCategory === cat.id) btn.classList.add('active');
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        this.activeCategory = cat.id;
        this.renderCatalogTabs();
        this.renderCatalogGrid();
      });
      this.catalogTabs.appendChild(btn);
    }
  }

  refreshCatalogCounts(counts: Record<string, number>): void {
    this.placedCounts = counts;
    if (this.catalogDrawer.classList.contains('hidden')) {
      this.catalogDirty = true;
      return;
    }
    this.catalogDirty = false;
    this.renderCatalogGrid();
  }

  private renderCatalogGrid(): void {
    this.catalogDirty = false;
    // Surface custom / newly crafted items right at the very top so they are immediately visible!
    const featuredOrder = [
      'pet_bowls',
      'milo_corner',
      'milo_blanket',
      'milo_ball',
      'milo_teddy',
      'raja_cat_bed',
      'billie_cat_bed',
      'navy_armchair',
      'navy_sofa',
      'pc_pedestal_desk',
      'sihoo_office_chair',
      'striped_yellow_chair',
      'marvel_hero_dresser',
      'mjolnir_filing_cabinet',
      'arcade_machine',
      'white_oak_bookshelf',
      'photo_fridge_freezer',
      'terracotta_pot',
      'dyson_fan',
      'rustic_iron_coffee_table',
      'alcove_maker_shelves',
      'maker_pegboard',
      'bambu_p2s_printer',
      'bambu_spool',
      'marvel_bakers_rack',
      'rainbow_wicker_drawer',
      'bakers_rack',
      'double_bed',
      'white_closed_wardrobe',
      'white_open_wardrobe',
      'bedroom_twin_shelves',
      'oak_white_dresser',
      'washing_basket',
      'bathroom_sink',
      'bathtub',
      'toilet',
      'bathroom_radiator',
      'cat_tree',
      'bookcase',
    ];
    const allDefs = Object.values(OBJECT_CATALOG).sort((a, b) => {
      const ia = featuredOrder.indexOf(a.defId);
      const ib = featuredOrder.indexOf(b.defId);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return 0;
    });

    const filtered = allDefs.filter((d) => {
      const matchCat = this.activeCategory === 'all' || d.category === this.activeCategory;
      const matchSearch =
        !this.searchQuery ||
        d.name.toLowerCase().includes(this.searchQuery) ||
        d.category.toLowerCase().includes(this.searchQuery);
      return matchCat && matchSearch;
    });

    this.catalogCount.textContent = `${filtered.length} items`;
    this.catalogGrid.innerHTML = '';

    for (const def of filtered) {
      const card = document.createElement('button');
      card.className = 'catalog-item';
      card.disabled = !def.movable;

      const count = this.placedCounts[def.defId] ?? 0;
      const metaText = def.movable
        ? count > 0
          ? `${count} in house • + Add`
          : 'Click to place'
        : 'Fixed fixture';

      card.innerHTML = `
        <div class="catalog-item-top">
          <span class="catalog-item-icon">${def.icon}</span>
          <span class="catalog-item-size">${def.footprint.w}×${def.footprint.h}</span>
        </div>
        <div class="catalog-item-name">${def.name}</div>
        <div class="catalog-item-meta">${metaText}</div>
      `;

      if (def.movable) {
        card.addEventListener('click', () => this.onSelectCatalogItem(def.defId));
      }
      this.catalogGrid.appendChild(card);
    }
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
    this.selectedAgentId = id;
    document.querySelectorAll<HTMLButtonElement>('[data-select-agent]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.selectAgent === id);
    });
    const meta = AGENT_CHIP_META[id];
    if (this.mobileActiveAvatar) this.mobileActiveAvatar.textContent = meta.emoji;
    if (this.mobileActiveName) this.mobileActiveName.textContent = meta.name;
    const status = this.lastAgentStatuses[id] ?? this.statusEls[id]?.textContent ?? '';
    if (this.mobileActiveText && status) this.mobileActiveText.textContent = status;
  }

  setBuildModeUI(
    active: boolean,
    hint = '',
    holdingExisting = false,
    holdingNew = false
  ): void {
    this.buildBtn?.classList.toggle('active', active);
    this.buildBanner.classList.toggle('hidden', !active);
    this.catalogDrawer.classList.toggle('hidden', !active);
    if (active && this.catalogDirty) {
      this.renderCatalogGrid();
    }
    if (hint) this.buildHint.textContent = hint;
    const holdingAny = holdingExisting || holdingNew;
    this.rotateBtn.disabled = !holdingAny;
    this.cancelBtn.disabled = !holdingAny;
    this.deleteBtn.disabled = !holdingExisting;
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

  setTimeUI(mode: TimeMode, resolved: TimeOfDay): void {
    if (!this.timeBtn) return;
    if (mode === 'auto') {
      const icon = resolved === 'night' ? '🌙' : resolved === 'morning' ? '🌅' : '🕒';
      this.timeBtn.textContent = `${icon} Auto`;
      this.timeBtn.classList.remove('active');
      return;
    }
    const labelMap: Record<TimeOfDay, string> = {
      morning: '🌅 Morning',
      afternoon: '☀️ Afternoon',
      evening: '🌇 Evening',
      night: '🌙 Night',
    };
    this.timeBtn.textContent = labelMap[mode];
    this.timeBtn.classList.toggle('active', mode === 'night');
  }

  setSeasonUI(mode: SeasonMode, resolved: SeasonKind): void {
    if (!this.seasonBtn) return;
    const meta = SEASON_META[resolved];
    if (mode === 'auto') {
      this.seasonBtn.textContent = `${meta.emoji} Auto`;
      this.seasonBtn.classList.remove('active');
    } else {
      this.seasonBtn.textContent = `${meta.emoji} ${meta.label}`;
      this.seasonBtn.classList.add('active');
    }
    this.seasonBtn.title = `Garden Season: ${meta.label} (${mode === 'auto' ? 'Auto UK' : 'Manual'}) — ${meta.plumDescription}`;
  }

  setSceneBannerUI(active: boolean, title = '', subtitle = '', cameraLocked = false): void {
    if (!this.sceneBanner) return;
    this.sceneBanner.classList.toggle('hidden', !active);
    if (active) {
      if (this.sceneBannerTitle) this.sceneBannerTitle.textContent = title;
      if (this.sceneBannerSub) this.sceneBannerSub.textContent = subtitle;
      if (this.sceneFreeCamBtn) {
        this.sceneFreeCamBtn.style.display = cameraLocked ? '' : 'none';
      }
    }
  }

  setSoundUI(muted: boolean): void {
    if (!this.soundBtn) return;
    this.soundBtn.classList.toggle('active', !muted);
    this.soundBtn.textContent = muted ? '🔇 Muted' : '🔊 Sound';
  }

  setKandyModelUI(pilotEnabled: boolean, readyCount: number, totalCount = 1): void {
    if (!this.kandyModelBtn) return;
    const showingPilot = pilotEnabled && readyCount > 0;
    this.kandyModelBtn.classList.toggle('active', showingPilot);
    if (!pilotEnabled) {
      this.kandyModelBtn.textContent = '🧱 Classic Cast';
    } else if (readyCount >= totalCount) {
      this.kandyModelBtn.textContent = '✨ 3D Cast';
    } else if (readyCount > 0) {
      this.kandyModelBtn.textContent = `⏳ 3D (${readyCount}/${totalCount})`;
    } else {
      this.kandyModelBtn.textContent = '⏳ Loading 3D…';
    }
  }

  setNavDebugUI(on: boolean): void {
    this.navDebugBtn.classList.toggle('active', on);
    this.navDebugBtn.textContent = on ? '🧭 Hide A* Grid' : '🧭 Show A* Grid';
  }

  private lastAgentStatuses: Partial<Record<HouseholdCharacterId, string>> = {};

  updateAgentStatuses(statuses: Record<HouseholdCharacterId, string>): void {
    (Object.keys(this.statusEls) as HouseholdCharacterId[]).forEach((id) => {
      const next = statuses[id];
      if (this.statusEls[id] && this.lastAgentStatuses[id] !== next) {
        this.statusEls[id].textContent = next;
        this.lastAgentStatuses[id] = next;
        if (id === this.selectedAgentId && this.mobileActiveText) {
          this.mobileActiveText.textContent = next;
        }
      }
    });
  }

  private positionObjectMenu(screenX: number, screenY: number, fallbackWidth: number, fallbackHeight: number): void {
    const isPhoneRail = document.documentElement.classList.contains('mobile-phone-landscape');
    const isTouch = document.documentElement.classList.contains('mobile-touch');
    this.objectMenu.classList.remove('hidden');
    const menuWidth = this.objectMenu.offsetWidth || fallbackWidth;
    const menuHeight = this.objectMenu.offsetHeight || fallbackHeight;
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;

    const castRect = document.querySelector<HTMLElement>('.cast-dock')?.getBoundingClientRect();
    const rightRect = document.getElementById('mobile-right-rail')?.getBoundingClientRect();
    const topRect = document.querySelector<HTMLElement>('.hud-top')?.getBoundingClientRect();
    const replayEl = document.getElementById('replay-bar');
    const replayRect =
      replayEl && !replayEl.classList.contains('hidden') && replayEl.offsetHeight > 0
        ? replayEl.getBoundingClientRect()
        : undefined;

    const pads = computeSafeMenuPads({
      viewportWidth: vw,
      viewportHeight: vh,
      isTouch,
      isPhoneRail,
      leftRailRight: castRect && castRect.width > 0 ? castRect.right : undefined,
      rightRailLeft: rightRect && rightRect.width > 0 ? rightRect.left : undefined,
      topBarBottom: topRect && topRect.height > 0 ? topRect.bottom : undefined,
      replayBarTop: replayRect && replayRect.height > 0 ? replayRect.top : undefined,
    });

    const pos = clampMenuRect({
      anchorX: screenX,
      anchorY: screenY,
      menuWidth,
      menuHeight,
      viewportWidth: vw,
      viewportHeight: vh,
      ...pads,
    });
    this.objectMenu.style.left = `${pos.left}px`;
    this.objectMenu.style.top = `${pos.top}px`;
  }

  showObjectMenu(
    screenX: number,
    screenY: number,
    title: string,
    slots: readonly ResolvedInteractionSlot[],
    onChoose: (slot: ResolvedInteractionSlot) => void,
    getOccupiedBy?: (slot: ResolvedInteractionSlot) => string | null
  ): void {
    this.objectMenuTitle.textContent = title;
    this.objectMenuActions.innerHTML = '';

    for (const slot of slots) {
      const btn = document.createElement('button');
      btn.className = 'object-menu-btn';
      const takenBy = getOccupiedBy?.(slot) ?? null;
      btn.textContent = takenBy ? `${slot.label} (Queue after ${takenBy})` : slot.label;
      btn.addEventListener('click', () => {
        this.hideObjectMenu();
        onChoose(slot);
      });
      this.objectMenuActions.appendChild(btn);
    }

    this.positionObjectMenu(screenX, screenY, 225, 56 + slots.length * 40);
  }

  showActionMenu(
    screenX: number,
    screenY: number,
    title: string,
    actions: ReadonlyArray<{ label: string; onClick: () => void; disabled?: boolean }>
  ): void {
    this.objectMenuTitle.textContent = title;
    this.objectMenuActions.innerHTML = '';

    for (const act of actions) {
      const btn = document.createElement('button');
      btn.className = 'object-menu-btn';
      btn.textContent = act.label;
      if (act.disabled) {
        btn.disabled = true;
        btn.style.opacity = '0.5';
        btn.style.cursor = 'not-allowed';
      } else {
        btn.addEventListener('click', () => {
          this.hideObjectMenu();
          act.onClick();
        });
      }
      this.objectMenuActions.appendChild(btn);
    }

    this.positionObjectMenu(screenX, screenY, 270, 56 + actions.length * 40);
  }

  hideObjectMenu(): void {
    this.objectMenu.classList.add('hidden');
  }

  /** Detaches document and pill event listeners cleanly (used in tests/teardown). */
  dispose(): void {
    this.abortController.abort();
    window.clearTimeout(this.toastTimer);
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
