import type { MonitorScreenMode } from '../../render/models/pcPedestalDesk';
import type { CharacterAgent } from '../../sim/CharacterAgent';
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
}
