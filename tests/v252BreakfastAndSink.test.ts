import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { SoundEngine, type SoundEffectId } from '../src/audio/SoundEngine';
import { createDefaultSimConfig, resetSimConfig } from '../src/config/simConfig';
import {
  buildBreakfastPlateMesh,
  buildCerealBowlMesh,
  buildCerealBoxMesh,
  buildCleanDishMesh,
  buildEggsAndSausagesMesh,
  buildFryingPanMesh,
  buildMilkJugMesh,
} from '../src/render/models/breakfastAndSinkProps';

afterEach(() => {
  resetSimConfig();
});

function countPointLights(obj: THREE.Object3D): number {
  let n = 0;
  obj.traverse((c) => {
    if (c instanceof THREE.PointLight) n++;
  });
  return n;
}

function countMeshes(obj: THREE.Object3D): number {
  let n = 0;
  obj.traverse((c) => {
    if (c instanceof THREE.Mesh) n++;
  });
  return n;
}

describe('Milestone 3 (V2.52) — Kandy Breakfast & Kitchen Sink Dirty-Dish Wash-Up', () => {
  it('Task 1: builds all 3D breakfast & sink props with valid geometry and 0 PointLights, registers config keys, and plays new kitchen SFX cleanly', () => {
    const props = [
      buildMilkJugMesh(),
      buildCerealBoxMesh(),
      buildCerealBowlMesh(true),
      buildCerealBowlMesh(false),
      buildEggsAndSausagesMesh(),
      buildFryingPanMesh('empty'),
      buildFryingPanMesh('sizzling'),
      buildBreakfastPlateMesh(true),
      buildBreakfastPlateMesh(false),
      buildCleanDishMesh(),
    ];

    for (const mesh of props) {
      expect(mesh).toBeInstanceOf(THREE.Group);
      expect(countMeshes(mesh)).toBeGreaterThanOrEqual(2);
      expect(countPointLights(mesh)).toBe(0);
    }

    const cfg = createDefaultSimConfig();
    expect(cfg.routines.breakfast).toEqual({ enabled: true, cooldownSec: 210 });
    expect(cfg.routines.sinkWashUp).toEqual({ enabled: true, cooldownSec: 18 });
    expect(cfg.durations.breakfastCookSec).toBe(6.5);
    expect(cfg.durations.breakfastEatSec).toBe(12.0);
    expect(cfg.durations.sinkWashSec).toBe(7.5);

    const engine = new SoundEngine();
    const newSfx: SoundEffectId[] = [
      'cereal_pour',
      'liquid_pour',
      'pan_sizzle',
      'cutlery_clink',
      'dish_wash',
    ];
    for (const id of newSfx) {
      expect(() => engine.play(id)).not.toThrow();
    }
  });
});
