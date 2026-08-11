import type { Object3D, Vector3 } from 'three';

/** Normalized movement intent. `moveY = 1` means away from the camera. */
export interface CharacterInput {
  moveX: number;
  moveY: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  sprint?: boolean;
}

export interface CapsuleShape {
  /** Radius around the character's vertical axis, in world units. */
  radius: number;
  /** Total character height, measured upward from its feet. */
  height: number;
}

export interface SurfaceSample {
  height: number;
  normal: Vector3;
  /** False makes a surface solid but too steep/unsafe to stand on. */
  walkable?: boolean;
}

export interface MotionContact {
  normal: Vector3;
  point?: Vector3;
  kind?: 'ground' | 'wall' | 'ceiling';
}

export interface MotionResult {
  /** Corrected feet position after resolving the requested displacement. */
  position: Vector3;
  contacts: readonly MotionContact[];
}

/**
 * The narrow physics seam used by the character motor. A Rapier, Octree, BVH,
 * or bespoke height-field implementation can be swapped in without changing
 * input, animation, or camera code.
 */
export interface CharacterCollisionWorld {
  moveCapsule(start: Vector3, displacement: Vector3, shape: CapsuleShape): MotionResult;
  probeGround(position: Vector3, distance: number, shape: CapsuleShape): SurfaceSample | null;
}

export type CharacterMotionPhase = 'grounded' | 'rising' | 'falling';

export interface CharacterMotionSnapshot {
  readonly velocity: Vector3;
  readonly planarSpeed: number;
  readonly grounded: boolean;
  readonly phase: CharacterMotionPhase;
  readonly facingAngle: number;
  readonly timeInAir: number;
}

export interface CharacterControllerEvents {
  onJump?: () => void;
  onLand?: (impactSpeed: number) => void;
  onStep?: (distanceTravelled: number) => void;
}

export interface FollowTarget {
  object: Object3D;
  /** Local-space offset aimed at by the camera, usually near the head. */
  focusOffset?: Vector3;
}
