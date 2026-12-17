import * as THREE from 'three';
import {
  buildGameControllerMesh,
  buildGamingPcTowerMesh,
  buildHomePrinterMesh,
  buildMetaQuestControllerMesh,
  buildMetaQuestHeadsetMesh,
} from '../render/models/gamingTechProps';
import {
  buildAshtrayMesh,
  buildCigarettePackMesh,
  buildCoffeeMugMesh,
} from '../render/models/householdProps';
import type { ReplayPropSnapshot } from './ReplayRecorder';
import type { PlacedObject, WorldRegistry } from './WorldRegistry';

export type KnockablePropKind =
  | 'coffee_mug'
  | 'ashtray'
  | 'cigarettes'
  | 'vr_headset'
  | 'vr_controller'
  | 'game_controller'
  | 'gaming_pc'
  | 'home_printer';
export type KnockableSurfaceDefId =
  | 'kitchen_right_return'
  | 'rustic_iron_coffee_table'
  | 'pc_pedestal_desk'
  | 'marvel_bakers_rack';

export interface KnockablePropState {
  id: string;
  label: string;
  kind: KnockablePropKind;
  surfaceDefId: KnockableSurfaceDefId;
  /** Local resting position relative to parent furniture center (at rotation = 0) */
  restLocal: { x: number; y: number; z: number };
  /** Local floor landing spot relative to parent furniture center when knocked off */
  knockedLocal: { x: number; y: number; z: number };
  /** Optional local resting yaw offset (radians) relative to parent furniture facing */
  restYawOffset?: number;
  /** True when cats can swat this individual object off the shelf/surface */
  knockable: boolean;
  /** Optional whitelist of character IDs permitted to knock this prop off (e.g. Raja & Billie) */
  allowedKnockers?: readonly string[];
  /** Marks interactive tech/gaming items reserved for upcoming Guest activities */
  guestUsable?: boolean;
  status: 'on_surface' | 'falling' | 'knocked';
  fallProgress: number;
  knockedBy?: string;
  mesh: THREE.Group;
  colorHex?: number;
}

interface PropSpec {
  id: string;
  label: string;
  kind: KnockablePropKind;
  surfaceDefId: KnockableSurfaceDefId;
  restLocal: { x: number; y: number; z: number };
  knockedLocal: { x: number; y: number; z: number };
  restYawOffset?: number;
  knockable?: boolean;
  allowedKnockers?: readonly string[];
  guestUsable?: boolean;
  colorHex?: number;
  variant?: 'left' | 'right' | 'white' | 'midnight';
}

const DEFAULT_PROP_SPECS: ReadonlyArray<PropSpec> = [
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

  // ---- Baker's Rack Shelf 2 (2nd from bottom, y = 0.532m): Meta Quest VR Headset + 2 Touch Controllers ----
  {
    id: 'bakers_rack_vr_headset',
    label: 'Meta Quest VR headset',
    kind: 'vr_headset',
    surfaceDefId: 'marvel_bakers_rack',
    restLocal: { x: 0.0, y: 0.532, z: 0.04 },
    knockedLocal: { x: -0.02, y: 0.022, z: 0.64 },
    knockable: true,
    allowedKnockers: ['raja', 'billie'],
    guestUsable: true,
  },
  {
    id: 'bakers_rack_vr_ctrl_left',
    label: 'left VR controller',
    kind: 'vr_controller',
    surfaceDefId: 'marvel_bakers_rack',
    restLocal: { x: -0.25, y: 0.532, z: 0.07 },
    knockedLocal: { x: -0.34, y: 0.02, z: 0.58 },
    knockable: true,
    allowedKnockers: ['raja', 'billie'],
    guestUsable: true,
    variant: 'left',
  },
  {
    id: 'bakers_rack_vr_ctrl_right',
    label: 'right VR controller',
    kind: 'vr_controller',
    surfaceDefId: 'marvel_bakers_rack',
    restLocal: { x: 0.25, y: 0.532, z: 0.07 },
    knockedLocal: { x: 0.34, y: 0.02, z: 0.58 },
    knockable: true,
    allowedKnockers: ['raja', 'billie'],
    guestUsable: true,
    variant: 'right',
  },

  // ---- Baker's Rack Bottom Shelf (y = 0.172m): Gaming PC Tower, Home Printer & 2 Game Controllers ----
  {
    id: 'bakers_rack_pc',
    label: 'gaming PC tower',
    kind: 'gaming_pc',
    surfaceDefId: 'marvel_bakers_rack',
    restLocal: { x: -0.31, y: 0.172, z: 0.03 },
    knockedLocal: { x: -0.31, y: 0.172, z: 0.03 },
    knockable: false,
  },
  {
    id: 'bakers_rack_printer',
    label: 'home printer',
    kind: 'home_printer',
    surfaceDefId: 'marvel_bakers_rack',
    restLocal: { x: -0.04, y: 0.172, z: 0.02 },
    knockedLocal: { x: -0.04, y: 0.172, z: 0.02 },
    knockable: false,
  },
  {
    id: 'bakers_rack_gamepad_1',
    label: 'white game controller',
    kind: 'game_controller',
    surfaceDefId: 'marvel_bakers_rack',
    restLocal: { x: 0.22, y: 0.172, z: 0.11 },
    restYawOffset: -0.18,
    knockedLocal: { x: 0.16, y: 0.018, z: 0.56 },
    knockable: true,
    allowedKnockers: ['raja', 'billie'],
    guestUsable: true,
    variant: 'white',
  },
  {
    id: 'bakers_rack_gamepad_2',
    label: 'midnight game controller',
    kind: 'game_controller',
    surfaceDefId: 'marvel_bakers_rack',
    restLocal: { x: 0.3, y: 0.172, z: -0.02 },
    restYawOffset: 0.26,
    knockedLocal: { x: 0.42, y: 0.018, z: 0.64 },
    knockable: true,
    allowedKnockers: ['raja', 'billie'],
    guestUsable: true,
    variant: 'midnight',
  },
];

function buildPropMeshForSpec(spec: PropSpec): THREE.Group {
  switch (spec.kind) {
    case 'coffee_mug':
      return buildCoffeeMugMesh(spec.colorHex);
    case 'ashtray':
      return buildAshtrayMesh();
    case 'cigarettes':
      return buildCigarettePackMesh();
    case 'vr_headset':
      return buildMetaQuestHeadsetMesh();
    case 'vr_controller':
      return buildMetaQuestControllerMesh(spec.variant === 'right' ? 'right' : 'left');
    case 'game_controller':
      return buildGameControllerMesh(spec.variant === 'midnight' ? 'midnight' : 'white');
    case 'gaming_pc':
      return buildGamingPcTowerMesh();
    case 'home_printer':
      return buildHomePrinterMesh();
  }
}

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
  private suppressedIds = new Set<string>();

  constructor(buildMeshes = true) {
    this.rootGroup.name = 'TabletopKnockableProps_3D';

    for (const spec of DEFAULT_PROP_SPECS) {
      const mesh = buildMeshes ? buildPropMeshForSpec(spec) : new THREE.Group();
      mesh.name = `KnockableProp_${spec.id}`;
      mesh.traverse((child) => {
        child.userData.propId = spec.id;
        child.userData.propKind = spec.kind;
        child.userData.surfaceDefId = spec.surfaceDefId;
      });
      this.rootGroup.add(mesh);

      this.props.set(spec.id, {
        id: spec.id,
        label: spec.label,
        kind: spec.kind,
        surfaceDefId: spec.surfaceDefId,
        restLocal: spec.restLocal,
        knockedLocal: spec.knockedLocal,
        restYawOffset: spec.restYawOffset,
        knockable: spec.knockable ?? true,
        allowedKnockers: spec.allowedKnockers,
        guestUsable: spec.guestUsable,
        colorHex: spec.colorHex,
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

  getByKind(kind: KnockablePropKind): KnockablePropState[] {
    return this.getAll().filter((p) => p.kind === kind);
  }

  /** Individual VR headsets & game controllers ready for upcoming Guest interactions */
  getGuestUsableProps(): KnockablePropState[] {
    return this.getAll().filter((p) => p.guestUsable);
  }

  /** Temporarily hides/suppresses a shelf prop while a character is holding/wearing it (e.g. Meta Quest VR gear!). */
  setPropSuppressed(propId: string, suppressed: boolean): void {
    const p = this.props.get(propId);
    if (suppressed) {
      this.suppressedIds.add(propId);
      if (p) p.mesh.visible = false;
    } else {
      this.suppressedIds.delete(propId);
      if (p) p.mesh.visible = true;
    }
  }

  isPropSuppressed(propId: string): boolean {
    return this.suppressedIds.has(propId);
  }

  clearAllSuppressed(): void {
    for (const id of this.suppressedIds) {
      const p = this.props.get(id);
      if (p) p.mesh.visible = true;
    }
    this.suppressedIds.clear();
  }

  getOnSurface(surfaceDefId: KnockableSurfaceDefId): KnockablePropState[] {
    return this.getAll().filter(
      (p) =>
        p.surfaceDefId === surfaceDefId &&
        p.status === 'on_surface' &&
        !this.suppressedIds.has(p.id)
    );
  }

  /**
   * Returns intact props on a surface that are knockable (and optionally permitted
   * for a specific cat `knockerId`, e.g. Raja or Billie on the Baker's Rack!).
   */
  getKnockableOnSurface(
    surfaceDefId: KnockableSurfaceDefId,
    knockerId?: string
  ): KnockablePropState[] {
    return this.getAll().filter(
      (p) =>
        p.surfaceDefId === surfaceDefId &&
        p.status === 'on_surface' &&
        !this.suppressedIds.has(p.id) &&
        p.knockable &&
        (!knockerId || !p.allowedKnockers || p.allowedKnockers.includes(knockerId))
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
        !this.suppressedIds.has(p.id) &&
        (!kind || p.kind === kind)
    );
  }

  knockProp(propId: string, knockedBy?: string): boolean {
    const p = this.props.get(propId);
    if (!p || p.status !== 'on_surface' || !p.knockable || this.suppressedIds.has(propId)) {
      return false;
    }
    if (knockedBy && p.allowedKnockers && !p.allowedKnockers.includes(knockedBy)) {
      return false;
    }
    p.status = 'falling';
    p.fallProgress = 0;
    p.knockedBy = knockedBy;
    return true;
  }

  resetProp(propId: string): boolean {
    const p = this.props.get(propId);
    if (!p) return false;
    this.suppressedIds.delete(propId);
    p.status = 'on_surface';
    p.fallProgress = 0;
    p.knockedBy = undefined;
    p.mesh.visible = true;
    p.mesh.rotation.set(0, 0, 0);
    return true;
  }

  getParentObject(registry: WorldRegistry, surfaceDefId: KnockableSurfaceDefId): PlacedObject | undefined {
    return registry.getAll().find((o) => o.def.defId === surfaceDefId);
  }

  /** Captures lightweight status + fall progress for all tabletop props for the 60s replay buffer. */
  getReplaySnapshots(): ReplayPropSnapshot[] {
    const out: ReplayPropSnapshot[] = [];
    for (const p of this.props.values()) {
      const suppressed = this.suppressedIds.has(p.id);
      out.push({
        id: p.id,
        status: p.status,
        fallProgress: p.fallProgress,
        ...(suppressed ? { suppressed: true } : {}),
      });
    }
    return out;
  }

  /**
   * Applies a visual-only replay pose to tabletop prop meshes without mutating live `status`/`fallProgress`.
   * Exiting replay and calling `update(0, registry)` immediately restores live prop positions!
   */
  applyReplaySnapshots(snapshots: readonly ReplayPropSnapshot[], registry: WorldRegistry): void {
    const parentCache = new Map<KnockableSurfaceDefId, PlacedObject | undefined>();
    const getParent = (defId: KnockableSurfaceDefId) => {
      if (!parentCache.has(defId)) {
        parentCache.set(defId, this.getParentObject(registry, defId));
      }
      return parentCache.get(defId);
    };
    const byId = new Map(snapshots.map((s) => [s.id, s]));
    for (const p of this.props.values()) {
      const parent = getParent(p.surfaceDefId);
      const snap = byId.get(p.id);
      if (!parent || snap?.suppressed) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      this.positionPropMesh(
        p,
        parent,
        registry,
        snap?.status ?? p.status,
        snap?.fallProgress ?? p.fallProgress
      );
    }
  }

  private positionPropMesh(
    p: KnockablePropState,
    parent: PlacedObject,
    registry: WorldRegistry,
    status: KnockablePropState['status'],
    fallProgress: number
  ): void {
    const center = registry.getWorldCenter(parent);
    const restOff = rotateLocalXZ(p.restLocal, parent.rotation);
    const knockOff = rotateLocalXZ(p.knockedLocal, parent.rotation);

    const rx = center.x + restOff.x;
    const ry = center.y + restOff.y;
    const rz = center.z + restOff.z;
    const kx = center.x + knockOff.x;
    const ky = center.y + knockOff.y;
    const kz = center.z + knockOff.z;
    const baseYaw = (-parent.rotation * Math.PI) / 180 + (p.restYawOffset ?? 0);

    const tiltTarget =
      p.kind === 'coffee_mug'
        ? Math.PI * 0.48
        : p.kind === 'vr_controller'
          ? Math.PI * 0.44
          : p.kind === 'vr_headset'
            ? Math.PI * 0.22
            : p.kind === 'game_controller'
              ? Math.PI * 0.16
              : Math.PI * 0.12;
    const rollTarget =
      p.kind === 'vr_headset' ? 0.32 : p.kind === 'game_controller' ? 0.24 : 0.53;

    if (status === 'on_surface') {
      p.mesh.position.set(rx, ry, rz);
      p.mesh.rotation.set(0, baseYaw, 0);
    } else if (status === 'falling') {
      const t = Math.max(0, Math.min(1, fallProgress));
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
        p.mesh.rotation.set(
          tiltTarget * f,
          baseYaw + 0.4 + f * 1.1,
          0.18 + f * (rollTarget - 0.18)
        );
      }
    } else {
      p.mesh.position.set(kx, ky, kz);
      p.mesh.rotation.set(tiltTarget, baseYaw + 1.5, rollTarget);
    }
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
      if (!parent || this.suppressedIds.has(p.id)) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      if (p.status === 'falling') {
        p.fallProgress = Math.min(1, p.fallProgress + dt / 0.52);
        if (p.fallProgress >= 1) {
          p.status = 'knocked';
        }
      }
      this.positionPropMesh(p, parent, registry, p.status, p.fallProgress);
    }
  }
}
