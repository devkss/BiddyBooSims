import type { CharacterAgent } from './CharacterAgent';
import type { PlacedObject, WorldRegistry } from './WorldRegistry';

const MAX_CHAIR_DESK_DIST = 1.8;
const MIN_CHAIR_FACING_COS = Math.cos((65 * Math.PI) / 180);

/**
 * Returns the nearest `sihoo_office_chair` on the same floor that is physically
 * positioned near and oriented toward a given `pc_pedestal_desk` (within 1.8m & ±65°).
 * Protects against Build Mode moving/rotating the chair across the room.
 */
export function findNearbyPcOfficeChair(
  pcDesk: PlacedObject,
  worldRegistry: WorldRegistry
): PlacedObject | null {
  const deskCenter = worldRegistry.getWorldCenter(pcDesk);
  let bestChair: PlacedObject | null = null;
  let bestDist = Infinity;

  for (const obj of worldRegistry.getAll()) {
    if (obj.def.defId !== 'sihoo_office_chair' || obj.floor !== pcDesk.floor) continue;
    const chairCenter = worldRegistry.getWorldCenter(obj);
    const dx = deskCenter.x - chairCenter.x;
    const dz = deskCenter.z - chairCenter.z;
    const dist = Math.hypot(dx, dz);
    if (dist > MAX_CHAIR_DESK_DIST || dist < 0.05) continue;

    // Resolve chair's seat slot facing (world yaw in radians) and ensure it faces the desk!
    const seatSlot = worldRegistry.resolveSlots(obj, 'human')[0];
    if (seatSlot) {
      const fwdX = Math.sin(seatSlot.facingYaw);
      const fwdZ = Math.cos(seatSlot.facingYaw);
      const dot = (fwdX * dx + fwdZ * dz) / dist;
      if (dot < MIN_CHAIR_FACING_COS) continue;
    }

    if (dist < bestDist) {
      bestDist = dist;
      bestChair = obj;
    }
  }
  return bestChair;
}

/**
 * Returns `true` when a human agent is sitting idle/working in a `sihoo_office_chair`
 * that is actually near & facing a `pc_pedestal_desk` on the same floor (not moved away in Build Mode!).
 */
export function isHumanSeatedAtNearbyPcDesk(
  agent: Pick<CharacterAgent, 'species' | 'state' | 'floor' | 'kandyAction' | 'isSmoking' | 'getActiveSlot'>,
  worldRegistry: WorldRegistry
): boolean {
  if (agent.species !== 'human') return false;
  if (agent.state !== 'sitting') return false;
  if (agent.kandyAction !== 'none' && agent.kandyAction !== 'pc_typing') return false;
  if (agent.isSmoking) return false;

  const slot = agent.getActiveSlot();
  if (!slot || slot.defId !== 'sihoo_office_chair') return false;

  const chairObj = worldRegistry.getAll().find((o) => o.instanceId === slot.objectId);
  if (!chairObj) return false;

  for (const obj of worldRegistry.getAll()) {
    if (obj.def.defId !== 'pc_pedestal_desk' || obj.floor !== chairObj.floor) continue;
    if (findNearbyPcOfficeChair(obj, worldRegistry)?.instanceId === chairObj.instanceId) {
      return true;
    }
  }
  return false;
}
