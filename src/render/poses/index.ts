import { HUMAN_BATHROOM_POSES } from './humanBathroomPoses';
import { HUMAN_GYM_POSES } from './humanGymPoses';
import { HUMAN_KITCHEN_POSES } from './humanKitchenPoses';
import { HUMAN_LEISURE_POSES } from './humanLeisurePoses';
import { HUMAN_PARCEL_POSES } from './humanParcelPoses';
import {
  HUMAN_QUIRK_AND_GAMING_POSES,
  isGlassesInHandDuringClean,
} from './humanQuirkAndGamingPoses';
import { HUMAN_WARDROBE_POSES } from './humanWardrobePoses';
import type { HumanPoseContext, HumanPoseEvaluator } from './types';

export type { HumanPoseContext, HumanPoseEvaluator } from './types';
export { isGlassesInHandDuringClean };

/**
 * Modular registry mapping each human `KandyRoutineAction` to its dedicated pose evaluator.
 * New milestones (M2–M7: Quirk fidgets, TV/Console Gaming, Shower, Laundry, Pilates/Weights,
 * Parcel carry) register directly here instead of growing `HumanoidGlbAdapter.ts`.
 */
export const HUMAN_ACTION_POSES: Readonly<Partial<Record<string, HumanPoseEvaluator>>> = {
  ...HUMAN_BATHROOM_POSES,
  ...HUMAN_GYM_POSES,
  ...HUMAN_KITCHEN_POSES,
  ...HUMAN_LEISURE_POSES,
  ...HUMAN_PARCEL_POSES,
  ...HUMAN_QUIRK_AND_GAMING_POSES,
  ...HUMAN_WARDROBE_POSES,
};

/** Evaluates a registered human routine pose, returning true if an evaluator actively posed bones. */
export function applyHumanActionPose(action: string, ctx: HumanPoseContext): boolean {
  const fn = HUMAN_ACTION_POSES[action];
  if (!fn) return false;
  return fn(ctx) !== false;
}
