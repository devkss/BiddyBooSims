import * as THREE from 'three';
import {
  buildAshtrayMesh,
  buildCigarettePackMesh,
  buildCoffeeMugMesh,
} from '../render/models/householdProps';
import type { PlacedObject, WorldRegistry } from './WorldRegistry';

export type KnockablePropKind = 'coffee_mug' | 'ashtray' | 'cigarettes';
export type KnockableSurfaceDefId =
  | 'kitchen_right_return'
  | 'rustic_iron_coffee_table'
  | 'pc_pedestal_desk';

export interface KnockablePropState {
  id: string;
  label: string;
  kind: KnockablePropKind;
  surfaceDefId: KnockableSurfaceDefId;
  /** Local resting position relative to parent furniture center (at rotation = 0) */
  restLocal: { x: number; y: number; z: number };
  /** Local floor landing spot relative to parent furniture center when knocked off */
  knockedLocal: { x: number; y: number; z: number };
  status: 'on_surface' | 'falling' | 'knocked';
  fallProgress: number;
  knockedBy?: string;
  mesh: THREE.Group;
  colorHex?: number;
}

const DEFAULT_PROP_SPECS: ReadonlyArray<{
  id: string;
  label: string;
  kind: KnockablePropKind;
  surfaceDefId: KnockableSurfaceDefId;
  restLocal: { x: number; y: number; z: number };
  knockedLocal: { x: number; y: number; z: number };
  colorHex?: number;
}> = [
  {
    id: 'kitchen_mug_1',
    label: 'kitchen coffee mug',
    kind: 'coffee_mug',
    surfaceDefId: 'kitchen_right_return',
    restLocal: { x: -0.14, y: 0.906, z: -0.32 },
    knockedLocal: { x: -0.62, y: 0.042, z: -0.3 },
    colorHex: 0xf1f5f9,
  },
  {
    id: 'kitchen_mug_2',
    label: 'kitchen tea mug',
    kind: 'coffee_mug',
    surfaceDefId: 'kitchen_right_return',
    restLocal: { x: -0.14, y: 0.906, z: 0.26 },
    knockedLocal: { x: -0.62, y: 0.042, z: 0.28 },
    colorHex: 0x60a5fa,
  },
  {
    id: 'coffee_table_mug',
    label: 'coffee mug',
    kind: 'coffee_mug',
    surfaceDefId: 'rustic_iron_coffee_table',
    restLocal: { x: -0.36, y: 0.455, z: -0.14 },
    knockedLocal: { x: -0.58, y: 0.042, z: -0.56 },
    colorHex: 0xd97706,
  },
  {
    id: 'coffee_table_ashtray',
    label: 'ashtray',
    kind: 'ashtray',
    surfaceDefId: 'rustic_iron_coffee_table',
    restLocal: { x: 0.06, y: 0.455, z: 0.14 },
    knockedLocal: { x: 0.14, y: 0.025, z: 0.56 },
  },
  {
    id: 'coffee_table_cigarettes',
    label: 'packet of cigarettes',
    kind: 'cigarettes',
    surfaceDefId: 'rustic_iron_coffee_table',
    restLocal: { x: 0.3, y: 0.455, z: 0.08 },
    knockedLocal: { x: 0.54, y: 0.018, z: 0.5 },
  },
  {
    id: 'desk_mug',
    label: 'desk coffee mug',
    kind: 'coffee_mug',
    surfaceDefId: 'pc_pedestal_desk',
    restLocal: { x: 0.45, y: 0.74, z: 0.12 },
    knockedLocal: { x: 0.34, y: 0.042, z: 0.76 },
    colorHex: 0x334155,
  },
];

function rotateLocalXZ(
  local: { x: number; y: number; z: number },
  rotationDeg: number
): { x: number; y: number; z: number } {
  const rad = (-rotationDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: local.x * c + local.z * s,
    y: local.y,
    z: -local.x * s + local.z * c,
  };
}

/**
 * Manages live tabletop/countertop knockable props (mugs on Kitchen Counter, Coffee Table &
 * Monitor Desk, plus Ashtray & Cigarette Packet on the Coffee Table):
 * - Automatically tracks their parent furniture piece even if moved/rotated in Build Mode.
 * - Plays a smooth slide-and-tumble floor fall when swatted (`BAP!`) by a cat on that surface.
 * - Allows Kandy to tidy knocked props right back onto the tabletop!
 */
export class TabletopPropManager {
  readonly rootGroup = new THREE.Group();
  private props = new Map<string, KnockablePropState>();

  constructor(buildMeshes = true) {
    this.rootGroup.name = 'TabletopKnockableProps_3D';

    for (const spec of DEFAULT_PROP_SPECS) {
      const mesh = buildMeshes
        ? spec.kind === 'coffee_mug'
          ? buildCoffeeMugMesh(spec.colorHex)
          : spec.kind === 'ashtray'
            ? buildAshtrayMesh()
            : buildCigarettePackMesh()
        : new THREE.Group();
      mesh.name = `KnockableProp_${spec.id}`;
      this.rootGroup.add(mesh);

      this.props.set(spec.id, {
        ...spec,
        status: 'on_surface',
        fallProgress: 0,
        mesh,
      });
    }
  }

  getAll(): KnockablePropState[] {
    return [...this.props.values()];
  }

  getById(id: string): KnockablePropState | undefined {
    return this.props.get(id);
  }

  getOnSurface(surfaceDefId: KnockableSurfaceDefId): KnockablePropState[] {
    return this.getAll().filter(
      (p) => p.surfaceDefId === surfaceDefId && p.status === 'on_surface'
    );
  }

  getKnocked(): KnockablePropState[] {
    return this.getAll().filter((p) => p.status === 'knocked');
  }

  hasIntactOnSurface(surfaceDefId: KnockableSurfaceDefId, kind?: KnockablePropKind): boolean {
    return this.getAll().some(
      (p) =>
        p.surfaceDefId === surfaceDefId &&
        p.status === 'on_surface' &&
        (!kind || p.kind === kind)
    );
  }

  knockProp(propId: string, knockedBy?: string): boolean {
    const p = this.props.get(propId);
    if (!p || p.status !== 'on_surface') return false;
    p.status = 'falling';
    p.fallProgress = 0;
    p.knockedBy = knockedBy;
    return true;
  }

  resetProp(propId: string): boolean {
    const p = this.props.get(propId);
    if (!p) return false;
    p.status = 'on_surface';
    p.fallProgress = 0;
    p.knockedBy = undefined;
    p.mesh.rotation.set(0, 0, 0);
    return true;
  }

  getParentObject(registry: WorldRegistry, surfaceDefId: KnockableSurfaceDefId): PlacedObject | undefined {
    return registry.getAll().find((o) => o.def.defId === surfaceDefId);
  }

  update(dt: number, registry: WorldRegistry): void {
    const parentCache = new Map<KnockableSurfaceDefId, PlacedObject | undefined>();
    const getParent = (defId: KnockableSurfaceDefId) => {
      if (!parentCache.has(defId)) {
        parentCache.set(defId, this.getParentObject(registry, defId));
      }
      return parentCache.get(defId);
    };

    for (const p of this.props.values()) {
      const parent = getParent(p.surfaceDefId);
      if (!parent) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;

      const center = registry.getWorldCenter(parent);
      const restOff = rotateLocalXZ(p.restLocal, parent.rotation);
      const knockOff = rotateLocalXZ(p.knockedLocal, parent.rotation);

      const rx = center.x + restOff.x;
      const ry = center.y + restOff.y;
      const rz = center.z + restOff.z;
      const kx = center.x + knockOff.x;
      const ky = center.y + knockOff.y;
      const kz = center.z + knockOff.z;
      const baseYaw = (-parent.rotation * Math.PI) / 180;

      if (p.status === 'on_surface') {
        p.mesh.position.set(rx, ry, rz);
        p.mesh.rotation.set(0, baseYaw, 0);
      } else if (p.status === 'falling') {
        p.fallProgress = Math.min(1, p.fallProgress + dt / 0.52);
        const t = p.fallProgress;
        // Phase 1 (0..0.38): slide across tabletop; Phase 2 (0.38..1.0): tumble down onto floor!
        if (t < 0.38) {
          const s = t / 0.38;
          p.mesh.position.set(rx + (kx - rx) * 0.45 * s, ry, rz + (kz - rz) * 0.45 * s);
          p.mesh.rotation.set(0, baseYaw + s * 0.4, s * 0.18);
        } else {
          const f = (t - 0.38) / 0.62;
          const easeY = f * f;
          p.mesh.position.set(
            rx + (kx - rx) * (0.45 + 0.55 * f),
            ry + (ky - ry) * easeY,
            rz + (kz - rz) * (0.45 + 0.55 * f)
          );
          const tiltTarget = p.kind === 'coffee_mug' ? Math.PI * 0.48 : Math.PI * 0.12;
          p.mesh.rotation.set(tiltTarget * f, baseYaw + 0.4 + f * 1.1, 0.18 + f * 0.35);
        }
        if (p.fallProgress >= 1) {
          p.status = 'knocked';
        }
      } else {
        const tiltTarget = p.kind === 'coffee_mug' ? Math.PI * 0.48 : Math.PI * 0.12;
        p.mesh.position.set(kx, ky, kz);
        p.mesh.rotation.set(tiltTarget, baseYaw + 1.5, 0.53);
      }
    }
  }
}
