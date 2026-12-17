import {
  HUMAN_OUTFITS,
  type HumanOutfitId,
} from '../../config/outfits';
import {
  ALL_BED_SHEET_PALETTES,
  BED_SHEET_PALETTES,
  type BedSheetPaletteId,
} from '../../render/models/bedroomSuite';
import type { WasherVisualPhase } from '../../render/models/fittedKitchen';
import type { MonitorScreenMode } from '../../render/models/pcPedestalDesk';
import {
  ALL_SOFA_GAMES,
  ALL_TV_CHANNELS,
  TV_MODE_LABELS,
  type SofaGameKind,
  type TvChannelKind,
  type TvScreenMode,
} from '../../render/screens/AnimatedScreenController';
import type { CharacterAgent } from '../../sim/CharacterAgent';
import type { BathroomSinkHygieneMode } from '../../sim/activities/types';
import { findNearbyPcOfficeChair } from '../../sim/pcDeskHelper';
import type { PlacedObject, WorldRegistry } from '../../sim/WorldRegistry';
import type { HudController } from '../../ui/HudController';

export interface ObjectMenuAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export interface ObjectMenuContext {
  readonly event: MouseEvent;
  readonly clickedObj: PlacedObject;
  readonly activeAgent: CharacterAgent;
  readonly worldRegistry: WorldRegistry;
  readonly hud: HudController;
  queueDirectSlotAction(
    agent: CharacterAgent,
    objectId: string,
    slotId: string,
    label: string
  ): void;
  setPcMonitorMode?(mode: MonitorScreenMode): void;
  setWallTvMode?(mode: TvScreenMode): void;
  triggerWatchTv?(agent: CharacterAgent, channel?: TvChannelKind): void;
  triggerSofaGaming?(agent: CharacterAgent, gameKind?: SofaGameKind): void;
  triggerClothesChange?(agent: CharacterAgent, targetOutfit?: HumanOutfitId): void;
  triggerChangeBedSheets?(agent: CharacterAgent, targetPalette?: BedSheetPaletteId): void;
  triggerWashingMachineRun?(agent: CharacterAgent): void;
  triggerBathroomSinkHygiene?(agent: CharacterAgent, mode: BathroomSinkHygieneMode): void;
  triggerShowerRoutine?(agent: CharacterAgent): void;
  triggerGymRoutine?(agent: CharacterAgent): void;
  dirtyHamperCount?: number;
  currentBedSheetPalette?: BedSheetPaletteId;
  washerCyclePhase?: WasherVisualPhase;
}

export type ObjectMenuHandler = (ctx: ObjectMenuContext) => boolean;

/**
 * Modular per-`defId` world-click menu registry (`V2.59`).
 * Keeps new object menus (PC Desk, TV Channels, Sofa Gaming, Wardrobe, Washer, Shower,
 * Pilates/Weights, Lacy Parcels) decoupled from `WorldInteractionController.ts` and
 * checks `activeAgent.species` / capabilities so Phase 3 human visitors work seamlessly.
 */
export class ObjectMenuRegistry {
  private readonly handlers = new Map<string, ObjectMenuHandler>();

  register(defId: string, handler: ObjectMenuHandler): void {
    this.handlers.set(defId, handler);
  }

  has(defId: string): boolean {
    return this.handlers.has(defId);
  }

  tryOpen(ctx: ObjectMenuContext): boolean {
    const handler = this.handlers.get(ctx.clickedObj.def.defId);
    if (!handler) return false;
    return handler(ctx);
  }
}

/** Registers modular world-click menus introduced from V2.59 onward. */
export function registerModularObjectMenus(registry: ObjectMenuRegistry): void {
  // Living Room Pedestal PC Desk: human typing session + live monitor screen mode switcher + cat watch!
  registry.register('pc_pedestal_desk', (ctx) => {
    const { event, clickedObj, activeAgent, worldRegistry, hud, queueDirectSlotAction, setPcMonitorMode } =
      ctx;
    const actions: ObjectMenuAction[] = [];

    if (activeAgent.species === 'human') {
      const officeChair = findNearbyPcOfficeChair(clickedObj, worldRegistry);
      const chairSlot = officeChair
        ? worldRegistry.resolveSlots(officeChair, 'human')[0]
        : undefined;
      if (officeChair && chairSlot) {
        actions.push({
          label: `💻 ${activeAgent.displayName}: Sit & Work / Code at PC`,
          onClick: () => {
            setPcMonitorMode?.('code_scroll');
            queueDirectSlotAction(
              activeAgent,
              officeChair.instanceId,
              chairSlot.slotId,
              '💻 Working at PC Desk'
            );
          },
        });
      }
      // Preserve all native human slots on the desk itself (e.g. `check_pc_monitor` standing check)!
      for (const deskSlot of worldRegistry.resolveSlots(clickedObj, 'human')) {
        actions.push({
          label: `🖥️ ${deskSlot.label}`,
          onClick: () => {
            setPcMonitorMode?.('code_scroll');
            queueDirectSlotAction(activeAgent, deskSlot.objectId, deskSlot.slotId, deskSlot.label);
          },
        });
      }

      if (setPcMonitorMode) {
        actions.push(
          {
            label: '💻 Monitor Screen: Scrolling Code',
            onClick: () => {
              setPcMonitorMode('code_scroll');
              hud.showToast('💻 PC Monitor switched to Live Code Scroll!');
            },
          },
          {
            label: '🕹️ Monitor Screen: Live Pong',
            onClick: () => {
              setPcMonitorMode('pong_live');
              hud.showToast('🕹️ PC Monitor switched to Live Pong!');
            },
          },
          {
            label: '✨ Monitor Screen: Screensaver',
            onClick: () => {
              setPcMonitorMode('screensaver');
              hud.showToast('✨ PC Monitor switched to Screensaver!');
            },
          }
        );
      }
    } else {
      // Preserve ALL resolved pet slots (e.g. cat `cat_jump_pc_desk` + `cat_watch_monitor`, dog watch slots!)
      const petIcon = activeAgent.species === 'dog' ? '🐶' : '🐱';
      for (const petSlot of worldRegistry.resolveSlots(clickedObj, activeAgent.species)) {
        actions.push({
          label: `${petIcon} ${petSlot.label}`,
          onClick: () => {
            if (activeAgent.species === 'cat') {
              setPcMonitorMode?.('pong_live');
            }
            queueDirectSlotAction(activeAgent, petSlot.objectId, petSlot.slotId, petSlot.label);
          },
        });
      }
    }

    if (actions.length === 0) return false;
    hud.showActionMenu(event.clientX, event.clientY, '🖥️ PC Pedestal Desk & Monitor', actions);
    return true;
  });

  // Living Room Navy Leather Sofa: native sit/cat-nap slots + Watch TV (5 channels) + Sofa Video Gaming!
  registry.register('navy_sofa', (ctx) => {
    const {
      event,
      clickedObj,
      activeAgent,
      worldRegistry,
      hud,
      queueDirectSlotAction,
      triggerWatchTv,
      triggerSofaGaming,
    } = ctx;
    const actions: ObjectMenuAction[] = [];

    if (activeAgent.species === 'human') {
      if (triggerWatchTv) {
        actions.push({
          label: `📺 ${activeAgent.displayName}: Watch TV (Random Channel)`,
          onClick: () => triggerWatchTv(activeAgent),
        });
      }
      if (triggerSofaGaming) {
        for (const game of ALL_SOFA_GAMES) {
          actions.push({
            label: `🎮 ${activeAgent.displayName}: Play ${TV_MODE_LABELS[game].replace(' (Console)', '')}`,
            onClick: () => triggerSofaGaming(activeAgent, game),
          });
        }
      }
    }

    for (const slot of worldRegistry.resolveSlots(clickedObj, activeAgent.species)) {
      actions.push({
        label: slot.label,
        onClick: () => queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
      });
    }

    if (actions.length === 0) return false;
    hud.showActionMenu(event.clientX, event.clientY, '🛋️ Navy Leather Sofa', actions);
    return true;
  });

  // Bedroom 1 Wardrobes (`white_closed_wardrobe` & `white_open_wardrobe`): full Bigger Wardrobe outfit picker!
  const openWardrobeMenu: ObjectMenuHandler = (ctx) => {
    const {
      event,
      clickedObj,
      activeAgent,
      worldRegistry,
      hud,
      queueDirectSlotAction,
      triggerClothesChange,
    } = ctx;
    const actions: ObjectMenuAction[] = [];

    if (activeAgent.species === 'human' && triggerClothesChange) {
      actions.push({
        label: `✨ ${activeAgent.displayName}: Pick Fresh Outfit (Surprise!)`,
        onClick: () => triggerClothesChange(activeAgent),
      });
      const quickOutfits: HumanOutfitId[] = [
        'man_utd_matchday',
        'man_utd_hoodie_jeans',
        'white_tee_chinos',
        'navy_tee_jeans',
        'navy_hoodie_black_joggers',
        'charcoal_hoodie_navy_joggers',
        'sage_tee_navy_joggers',
        'cosy_hoodie_slippers',
        'gym_shorts',
        'default_hoodie_jeans',
      ];
      for (const oid of quickOutfits) {
        const spec = HUMAN_OUTFITS[oid];
        const wearing = activeAgent.outfit === oid;
        actions.push({
          label: `${spec.emoji} Change → ${spec.label}${wearing ? ' (Wearing)' : ''}`,
          disabled: wearing,
          onClick: () => triggerClothesChange(activeAgent, oid),
        });
      }
    }

    for (const slot of worldRegistry.resolveSlots(clickedObj, activeAgent.species)) {
      actions.push({
        label: slot.label,
        onClick: () => queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
      });
    }

    if (actions.length === 0) return false;
    hud.showActionMenu(
      event.clientX,
      event.clientY,
      clickedObj.def.defId === 'white_closed_wardrobe'
        ? '🚪 Bedroom Wardrobe — Bigger Outfit Collection'
        : '📚 Open Alcove Wardrobe',
      actions
    );
    return true;
  };
  registry.register('white_closed_wardrobe', openWardrobeMenu);
  registry.register('white_open_wardrobe', openWardrobeMenu);

  // Bedroom 1 Woven Washing Basket (`washing_basket`)
  registry.register('washing_basket', (ctx) => {
    const {
      event,
      clickedObj,
      activeAgent,
      worldRegistry,
      hud,
      queueDirectSlotAction,
      triggerClothesChange,
      triggerWashingMachineRun,
      dirtyHamperCount = 0,
      washerCyclePhase = 'idle',
    } = ctx;
    const actions: ObjectMenuAction[] = [];
    if (activeAgent.species === 'human') {
      if (triggerWashingMachineRun) {
        if (washerCyclePhase === 'done') {
          actions.push({
            label: '🫧 Decant Clean Washing → Bedroom Dresser',
            onClick: () => triggerWashingMachineRun(activeAgent),
          });
        } else if (washerCyclePhase === 'washing' || washerCyclePhase === 'spin') {
          actions.push({
            label: '🌀 Kitchen Washing Machine is Spinning...',
            disabled: true,
            onClick: () => {},
          });
        } else {
          actions.push({
            label:
              dirtyHamperCount > 0
                ? `🫧 Do Laundry Load in Washing Machine (${dirtyHamperCount} item${dirtyHamperCount === 1 ? '' : 's'})`
                : '🫧 Run a Quick Laundry Load in Washing Machine',
            onClick: () => triggerWashingMachineRun(activeAgent),
          });
        }
      }
      if (triggerClothesChange) {
        actions.push({
          label: `👕 Change Clothes & Toss Old Outfit in Basket`,
          onClick: () => triggerClothesChange(activeAgent),
        });
      }
    }
    for (const slot of worldRegistry.resolveSlots(clickedObj, activeAgent.species)) {
      actions.push({
        label: `🧺 ${slot.label}`,
        onClick: () => queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
      });
    }
    if (actions.length === 0) return false;
    const title =
      dirtyHamperCount > 0
        ? `🧺 Washing Basket (${dirtyHamperCount} dirty item${dirtyHamperCount === 1 ? '' : 's'})`
        : '🧺 Washing Basket (Empty)';
    hud.showActionMenu(event.clientX, event.clientY, title, actions);
    return true;
  });

  // Bedroom 1 Master Double Bed (`double_bed`): Change Bed Sheets (5 UK linen palettes!) + native Rest / Cat Nap!
  registry.register('double_bed', (ctx) => {
    const {
      event,
      clickedObj,
      activeAgent,
      worldRegistry,
      hud,
      queueDirectSlotAction,
      triggerChangeBedSheets,
      currentBedSheetPalette = 'plum',
    } = ctx;
    const actions: ObjectMenuAction[] = [];
    if (activeAgent.species === 'human' && triggerChangeBedSheets) {
      actions.push({
        label: '🛏️ Change Bed Sheets (Cycle Next Fresh Set)',
        onClick: () => triggerChangeBedSheets(activeAgent),
      });
      for (const pid of ALL_BED_SHEET_PALETTES) {
        const spec = BED_SHEET_PALETTES[pid];
        const isCurrent = pid === currentBedSheetPalette;
        actions.push({
          label: `${spec.emoji} Put On ${spec.label}${isCurrent ? ' (Current)' : ''}`,
          disabled: isCurrent,
          onClick: () => triggerChangeBedSheets(activeAgent, pid),
        });
      }
    }
    for (const slot of worldRegistry.resolveSlots(clickedObj, activeAgent.species)) {
      actions.push({
        label: slot.label,
        onClick: () => queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
      });
    }
    if (actions.length === 0) return false;
    const curSpec = BED_SHEET_PALETTES[currentBedSheetPalette];
    hud.showActionMenu(
      event.clientX,
      event.clientY,
      `🛏️ Master Double Bed (${curSpec.emoji} ${curSpec.label})`,
      actions
    );
    return true;
  });

  // Bedroom 1 White & Oak 7-Drawer Chest (`oak_white_dresser`): Put away clean washing + native Tidy/Inspect!
  registry.register('oak_white_dresser', (ctx) => {
    const {
      event,
      clickedObj,
      activeAgent,
      worldRegistry,
      hud,
      queueDirectSlotAction,
      triggerWashingMachineRun,
      washerCyclePhase = 'idle',
    } = ctx;
    const actions: ObjectMenuAction[] = [];
    if (activeAgent.species === 'human' && triggerWashingMachineRun) {
      if (washerCyclePhase === 'done') {
        actions.push({
          label: '🫧 Collect Clean Washing & Put in Drawers',
          onClick: () => triggerWashingMachineRun(activeAgent),
        });
      } else if (washerCyclePhase === 'washing' || washerCyclePhase === 'spin') {
        actions.push({
          label: `🌀 Washing Machine Running (${washerCyclePhase === 'spin' ? 'Spin Dry!' : 'Washing Suds'})`,
          disabled: true,
          onClick: () => {},
        });
      } else {
        actions.push({
          label: '🧺 Start a Washing Machine Load',
          onClick: () => triggerWashingMachineRun(activeAgent),
        });
      }
    }
    for (const slot of worldRegistry.resolveSlots(clickedObj, activeAgent.species)) {
      actions.push({
        label: slot.label,
        onClick: () => queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
      });
    }
    if (actions.length === 0) return false;
    hud.showActionMenu(event.clientX, event.clientY, '🗄️ White & Oak 7-Drawer Chest', actions);
    return true;
  });

  // 7. V2.63 Upstairs Oak Vanity Sink & Lit Mirror (`bathroom_sink`): Wash Face & Brush Teeth for humans!
  // Strictly returns `false` for non-humans so Queen Rani's Enchanted Magic Mirror menu passes through untouched!
  registry.register('bathroom_sink', (ctx) => {
    const {
      event,
      clickedObj,
      activeAgent,
      worldRegistry,
      hud,
      queueDirectSlotAction,
      triggerBathroomSinkHygiene,
    } = ctx;
    if (activeAgent.species !== 'human') return false;
    const actions: ObjectMenuAction[] = [];
    if (triggerBathroomSinkHygiene) {
      actions.push(
        {
          label: '🧼 Wash Face & Brush Teeth (Full Freshen-Up)',
          onClick: () => triggerBathroomSinkHygiene(activeAgent, 'both'),
        },
        {
          label: '💦 Wash Face at Vanity Sink',
          onClick: () => triggerBathroomSinkHygiene(activeAgent, 'wash_face'),
        },
        {
          label: '🪥 Brush Teeth at Vanity Mirror',
          onClick: () => triggerBathroomSinkHygiene(activeAgent, 'brush_teeth'),
        }
      );
    }
    for (const slot of worldRegistry.resolveSlots(clickedObj, activeAgent.species)) {
      actions.push({
        label: slot.label,
        onClick: () => queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
      });
    }
    if (actions.length === 0) return false;
    hud.showActionMenu(event.clientX, event.clientY, '🪞 Oak Vanity Sink & Lit Mirror', actions);
    return true;
  });

  // 8. V2.63 Upstairs Wood-Panel Bath & Glass Shower (`bathtub`): Over-Bath Hot Shower w/ Pixel Blur!
  registry.register('bathtub', (ctx) => {
    const { event, activeAgent, hud, triggerShowerRoutine } = ctx;
    if (activeAgent.species !== 'human' || !triggerShowerRoutine) return false;
    hud.showActionMenu(event.clientX, event.clientY, '🛁 Wood-Panel Bath & Glass Shower', [
      {
        label: '🚿 Take a Hot Shower (Pixel Blur + Fresh Clothes)',
        onClick: () => triggerShowerRoutine(activeAgent),
      },
    ]);
    return true;
  });

  // 9. V2.64 Bedroom 2 Oak Small Single Bed (`small_single_bed`): Human guest nap or cat snooze!
  registry.register('small_single_bed', (ctx) => {
    const { event, clickedObj, activeAgent, worldRegistry, hud, queueDirectSlotAction } = ctx;
    const actions: ObjectMenuAction[] = [];
    for (const slot of worldRegistry.resolveSlots(clickedObj, activeAgent.species)) {
      actions.push({
        label: activeAgent.species === 'human' ? `🛏️ ${slot.label}` : `🐾 ${slot.label}`,
        onClick: () => queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
      });
    }
    if (actions.length === 0) return false;
    hud.showActionMenu(event.clientX, event.clientY, '🛏️ Oak Small Single Bed', actions);
    return true;
  });

  // 10. V2.64 Bedroom 2 Pilates Exercise Mat (`pilates_mat`): Full Chained Gym Routine + Pet Mat Lounge!
  registry.register('pilates_mat', (ctx) => {
    const {
      event,
      clickedObj,
      activeAgent,
      worldRegistry,
      hud,
      queueDirectSlotAction,
      triggerGymRoutine,
    } = ctx;
    const actions: ObjectMenuAction[] = [];
    if (activeAgent.species === 'human' && triggerGymRoutine) {
      actions.push({
        label: `🧘 ${activeAgent.displayName}: Full Gym Routine (Shorts → Pilates → Weights → Shower)`,
        onClick: () => triggerGymRoutine(activeAgent),
      });
    }
    for (const slot of worldRegistry.resolveSlots(clickedObj, activeAgent.species)) {
      if (activeAgent.species === 'human' && slot.slotId === 'do_pilates') continue;
      actions.push({
        label: `🐾 ${slot.label}`,
        onClick: () => queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
      });
    }
    if (actions.length === 0) return false;
    hud.showActionMenu(event.clientX, event.clientY, '🧘 Pilates Exercise Mat', actions);
    return true;
  });

  // 11. V2.64 Bedroom 2 Dumbbells & Kettlebell Rack (`gym_weights_rack`): Full Chained Gym Routine!
  registry.register('gym_weights_rack', (ctx) => {
    const { event, activeAgent, hud, triggerGymRoutine } = ctx;
    if (activeAgent.species !== 'human' || !triggerGymRoutine) return false;
    hud.showActionMenu(event.clientX, event.clientY, '🏋️ Dumbbells & Kettlebell Rack', [
      {
        label: `🏋️ ${activeAgent.displayName}: Full Gym Routine (Shorts → Pilates → Dumbbells & Kettlebell → Shower)`,
        onClick: () => triggerGymRoutine(activeAgent),
      },
    ]);
    return true;
  });
}

/**
 * Opens the interactive Living Room Wall TV & Console menu when clicking `LivingRoomTV_Screen` in 3D.
 */
export function openWallTvActionMenu(opts: {
  event: MouseEvent;
  activeAgent: CharacterAgent;
  hud: HudController;
  currentTvMode: TvScreenMode;
  setWallTvMode: (mode: TvScreenMode) => void;
  triggerWatchTv: (agent: CharacterAgent, channel?: TvChannelKind) => void;
  triggerSofaGaming: (agent: CharacterAgent, gameKind?: SofaGameKind) => void;
}): void {
  const { event, activeAgent, hud, currentTvMode, setWallTvMode, triggerWatchTv, triggerSofaGaming } =
    opts;
  const actions: ObjectMenuAction[] = [];

  if (activeAgent.species === 'human') {
    for (const ch of ALL_TV_CHANNELS) {
      actions.push({
        label: `📺 ${activeAgent.displayName}: Watch ${TV_MODE_LABELS[ch]}`,
        onClick: () => triggerWatchTv(activeAgent, ch),
      });
    }
    for (const game of ALL_SOFA_GAMES) {
      actions.push({
        label: `🎮 ${activeAgent.displayName}: Play ${TV_MODE_LABELS[game].replace(' (Console)', '')}`,
        onClick: () => triggerSofaGaming(activeAgent, game),
      });
    }
  } else {
    for (const ch of ALL_TV_CHANNELS) {
      actions.push({
        label: `📡 Switch TV → ${TV_MODE_LABELS[ch]}`,
        onClick: () => {
          setWallTvMode(ch);
          hud.showToast(`📺 TV tuned to ${TV_MODE_LABELS[ch]}!`);
        },
      });
    }
  }

  actions.push({
    label: currentTvMode === 'off' ? '🔌 Turn TV On (Sports HD)' : '🔌 Turn TV Off (Standby)',
    onClick: () => {
      const next: TvScreenMode = currentTvMode === 'off' ? 'sports' : 'off';
      setWallTvMode(next);
      hud.showToast(next === 'off' ? '📺 Wall TV switched to Standby.' : '📺 Wall TV powered ON!');
    },
  });

  hud.showActionMenu(
    event.clientX,
    event.clientY,
    `📺 Living Room Wall TV (${TV_MODE_LABELS[currentTvMode]})`,
    actions
  );
}
