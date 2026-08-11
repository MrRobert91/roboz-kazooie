import { MathUtils, Object3D, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import type { FollowTarget } from './types';

export interface FollowCameraOptions {
  distance?: number;
  minDistance?: number;
  height?: number;
  minPitch?: number;
  maxPitch?: number;
  positionSharpness?: number;
  aimSharpness?: number;
  lookSensitivity?: number;
  collisionPadding?: number;
  /** Objects tested against camera obstruction rays. */
  collisionObjects?: readonly Object3D[] | (() => readonly Object3D[]);
  /** Return false for foliage, particles, pickups, and other non-blocking art. */
  collisionFilter?: (object: Object3D) => boolean;
}

/**
 * Spring-smoothed orbit/follow camera with pitch limits and obstruction pull-in.
 * Pointer/touch deltas are deliberately fed in from outside so this class does
 * not own browser listeners or prevent menus from capturing input.
 */
export class FollowCamera {
  private readonly camera: PerspectiveCamera;
  private readonly target: FollowTarget;
  private readonly raycaster = new Raycaster();
  private readonly smoothedFocus = new Vector3();
  private readonly desiredFocus = new Vector3();
  private readonly desiredPosition = new Vector3();
  private readonly offset = new Vector3();
  private readonly distance: number;
  private readonly minDistance: number;
  private readonly height: number;
  private readonly minPitch: number;
  private readonly maxPitch: number;
  private readonly positionSharpness: number;
  private readonly aimSharpness: number;
  private readonly lookSensitivity: number;
  private readonly collisionPadding: number;
  private readonly collisionObjects?: FollowCameraOptions['collisionObjects'];
  private readonly collisionFilter?: FollowCameraOptions['collisionFilter'];
  private yaw = 0;
  private pitch = 0.24;
  private initialized = false;

  constructor(camera: PerspectiveCamera, target: FollowTarget, options: FollowCameraOptions = {}) {
    this.camera = camera;
    this.target = target;
    this.distance = options.distance ?? 6.8;
    this.minDistance = Math.min(options.minDistance ?? 1.15, this.distance);
    this.height = options.height ?? 0.7;
    this.minPitch = options.minPitch ?? -0.12;
    this.maxPitch = options.maxPitch ?? 0.78;
    this.positionSharpness = options.positionSharpness ?? 13;
    this.aimSharpness = options.aimSharpness ?? 18;
    this.lookSensitivity = options.lookSensitivity ?? 0.0025;
    this.collisionPadding = options.collisionPadding ?? 0.28;
    this.collisionObjects = options.collisionObjects;
    this.collisionFilter = options.collisionFilter;
    this.raycaster.near = 0.05;
  }

  /** Pointer deltas in CSS pixels. Pass touch/stick deltas after scaling similarly. */
  applyLookDelta(deltaX: number, deltaY: number): void {
    this.yaw -= deltaX * this.lookSensitivity;
    this.pitch = MathUtils.clamp(this.pitch - deltaY * this.lookSensitivity, this.minPitch, this.maxPitch);
  }

  /** Adds a normalized gamepad-look vector, using radians/second. */
  applyLookAxis(axis: Vector2, deltaSeconds: number, turnRate = 2.3): void {
    const magnitude = MathUtils.clamp(axis.length(), 0, 1);
    if (magnitude < 0.12) return;
    const scaled = (magnitude - 0.12) / 0.88;
    this.yaw -= (axis.x / magnitude) * scaled * turnRate * deltaSeconds;
    this.pitch = MathUtils.clamp(
      this.pitch - (axis.y / magnitude) * scaled * turnRate * deltaSeconds,
      this.minPitch,
      this.maxPitch,
    );
  }

  update(deltaSeconds: number, snap = false): void {
    const delta = Math.min(Math.max(deltaSeconds, 0), 0.1);
    this.target.object.getWorldPosition(this.desiredFocus);
    if (this.target.focusOffset) {
      this.offset.copy(this.target.focusOffset);
      this.target.object.localToWorld(this.offset);
      this.desiredFocus.copy(this.offset);
    }
    this.desiredFocus.y += this.height;

    if (!this.initialized || snap) {
      this.smoothedFocus.copy(this.desiredFocus);
    } else {
      this.smoothedFocus.lerp(this.desiredFocus, 1 - Math.exp(-this.aimSharpness * delta));
    }

    const horizontalDistance = Math.cos(this.pitch) * this.distance;
    this.desiredPosition.set(
      Math.sin(this.yaw) * horizontalDistance,
      Math.sin(this.pitch) * this.distance,
      -Math.cos(this.yaw) * horizontalDistance,
    );
    this.desiredPosition.add(this.smoothedFocus);
    this.resolveObstruction(this.desiredPosition);

    if (!this.initialized || snap) {
      this.camera.position.copy(this.desiredPosition);
      this.initialized = true;
    } else {
      this.camera.position.lerp(this.desiredPosition, 1 - Math.exp(-this.positionSharpness * delta));
      // The smoothing path can cross a corner even when the final desired ray is
      // clear, so clamp the actual camera position as a final no-clipping gate.
      this.resolveObstruction(this.camera.position);
    }
    this.camera.lookAt(this.smoothedFocus);
  }

  /** Immediately places the camera behind the target's current facing. */
  recenterBehindTarget(): void {
    this.yaw = this.target.object.rotation.y;
  }

  getAngles(): Readonly<{ yaw: number; pitch: number }> {
    return { yaw: this.yaw, pitch: this.pitch };
  }

  /** Sets an authored opening angle or restores a saved player camera. */
  setOrbit(yaw: number, pitch: number): void {
    this.yaw = yaw;
    this.pitch = MathUtils.clamp(pitch, this.minPitch, this.maxPitch);
  }

  private resolveObstruction(position: Vector3): void {
    const objects = typeof this.collisionObjects === 'function' ? this.collisionObjects() : this.collisionObjects;
    if (!objects?.length) return;

    this.offset.copy(position).sub(this.smoothedFocus);
    const desiredDistance = this.offset.length();
    if (desiredDistance < 1e-5) return;

    this.raycaster.far = desiredDistance;
    this.raycaster.set(this.smoothedFocus, this.offset.normalize());
    const hit = this.raycaster
      .intersectObjects(objects as Object3D[], true)
      .find((intersection) => !this.collisionFilter || this.collisionFilter(intersection.object));
    if (!hit) return;

    const resolvedDistance = Math.max(this.minDistance, hit.distance - this.collisionPadding);
    position.copy(this.smoothedFocus).addScaledVector(this.offset, resolvedDistance);
  }
}
