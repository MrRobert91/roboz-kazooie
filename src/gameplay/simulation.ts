import { Vector2, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import type { CharacterController } from './characterController';
import type { FollowCamera } from './followCamera';
import type { CharacterMotionSnapshot } from './types';
import type { SimulationTickInput } from './tickInput';

export interface SimulationState {
  elapsedSeconds: number;
  dashCooldownSeconds: number;
  dashActiveSeconds: number;
  damageCooldownSeconds: number;
  readonly dashDirection: Vector3;
}

export interface SimulationStepContext {
  controller: CharacterController;
  camera: PerspectiveCamera;
  followCamera: FollowCamera;
  actor: Object3D;
  updateWorld(elapsedSeconds: number, stepSeconds: number): void;
  updateChallenges(elapsedSeconds: number, stepSeconds: number): void;
  syncCollisionTransforms(): void;
  updateEffects(stepSeconds: number): void;
  updateActor(stepSeconds: number, motion: CharacterMotionSnapshot): void;
  afterMotion?(stepSeconds: number, motion: CharacterMotionSnapshot): void;
  onDash?(): void;
}

export interface SimulationStepResult {
  motion: CharacterMotionSnapshot;
  dashTriggered: boolean;
}

export function createSimulationState(): SimulationState {
  return {
    elapsedSeconds: 0,
    dashCooldownSeconds: 0,
    dashActiveSeconds: 0,
    damageCooldownSeconds: 0,
    dashDirection: new Vector3(),
  };
}

/** The single authoritative production gameplay tick, shared by live play and replays. */
export function stepSimulation(
  state: SimulationState,
  input: SimulationTickInput,
  context: SimulationStepContext,
  stepSeconds: number,
  gameplayEnabled = true,
): SimulationStepResult {
  state.elapsedSeconds += stepSeconds;
  context.updateWorld(state.elapsedSeconds, stepSeconds);
  context.updateChallenges(state.elapsedSeconds, stepSeconds);
  context.syncCollisionTransforms();
  context.updateEffects(stepSeconds);

  if (!gameplayEnabled) return { motion: context.controller.snapshot(), dashTriggered: false };

  state.dashCooldownSeconds = Math.max(0, state.dashCooldownSeconds - stepSeconds);
  state.dashActiveSeconds = Math.max(0, state.dashActiveSeconds - stepSeconds);
  state.damageCooldownSeconds = Math.max(0, state.damageCooldownSeconds - stepSeconds);

  context.followCamera.applyLookDelta(input.lookDeltaX, input.lookDeltaY);
  context.followCamera.applyLookAxis(new Vector2(input.lookAxisX, input.lookAxisY), stepSeconds);

  let dashTriggered = false;
  if (input.dashPressed && state.dashCooldownSeconds <= 0) {
    const forward = new Vector3();
    context.camera.getWorldDirection(forward);
    forward.y = 0.12;
    forward.normalize();
    state.dashDirection.copy(forward).setY(0).normalize();
    context.controller.velocity.addScaledVector(forward, 7.5);
    context.controller.velocity.y = Math.max(context.controller.velocity.y, 2.8);
    state.dashActiveSeconds = 0.22;
    state.dashCooldownSeconds = 2.4;
    dashTriggered = true;
    context.onDash?.();
  }
  if (state.dashActiveSeconds > 0) {
    context.controller.velocity.x = state.dashDirection.x * 13;
    context.controller.velocity.z = state.dashDirection.z * 13;
  }

  const motion = context.controller.update(stepSeconds, {
    moveX: input.moveX,
    moveY: input.moveY,
    jumpPressed: input.jumpPressed,
    jumpHeld: input.jumpHeld,
    sprint: input.sprint,
  }, context.camera);
  context.updateActor(stepSeconds, motion);
  context.followCamera.update(stepSeconds);
  context.afterMotion?.(stepSeconds, motion);
  return { motion, dashTriggered };
}
