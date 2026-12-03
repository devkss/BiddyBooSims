import { KITCHEN_BATH_BED_OBJECTS } from './catalog/kitchenBathBedObjects';
import { LIVING_ROOM_OBJECTS } from './catalog/livingRoomObjects';
import type { SmartObjectDef } from './catalog/types';

export type {
  AgentSpecies,
  InitialPlacement,
  InteractionSlotDef,
  NeedEffects,
  PostureType,
  RotationDeg,
  SmartObjectDef,
} from './catalog/types';

export { INITIAL_PLACEMENTS } from './catalog/initialPlacements';

export const OBJECT_CATALOG: Record<string, SmartObjectDef> = {
  ...LIVING_ROOM_OBJECTS,
  ...KITCHEN_BATH_BED_OBJECTS,
};
