import { Box2, Vector2, Vector3 } from 'three';
import type {
  CapsuleShape,
  CharacterCollisionWorld,
  MotionContact,
  MotionResult,
  SurfaceSample,
} from './types';

export interface HeightFieldWorldOptions {
  sampleSurface: (x: number, z: number) => SurfaceSample | null;
  /** Optional playable X/Z bounds. The capsule radius is respected. */
  bounds?: Box2;
  maxStepHeight?: number;
  maxSlopeAngle?: number;
}

/**
 * Lightweight collision adapter for stylized terrain. It resolves the ground,
 * step-ups and arena edges while keeping the controller independent of the
 * rendering mesh. For caves/overhangs, replace this with a BVH/Rapier adapter.
 */
export class HeightFieldCollisionWorld implements CharacterCollisionWorld {
  private readonly sampleSurface: HeightFieldWorldOptions['sampleSurface'];
  private readonly bounds?: Box2;
  private readonly maxStepHeight: number;
  private readonly minimumGroundNormalY: number;

  constructor(options: HeightFieldWorldOptions) {
    this.sampleSurface = options.sampleSurface;
    this.bounds = options.bounds?.clone();
    this.maxStepHeight = options.maxStepHeight ?? 0.55;
    this.minimumGroundNormalY = Math.cos(options.maxSlopeAngle ?? Math.PI * 0.3);
  }

  moveCapsule(start: Vector3, displacement: Vector3, shape: CapsuleShape): MotionResult {
    const destination = start.clone().add(displacement);
    const contacts: MotionContact[] = [];

    if (this.bounds) {
      const minX = this.bounds.min.x + shape.radius;
      const maxX = this.bounds.max.x - shape.radius;
      const minZ = this.bounds.min.y + shape.radius;
      const maxZ = this.bounds.max.y - shape.radius;
      const requestedX = destination.x;
      const requestedZ = destination.z;
      destination.x = Math.min(maxX, Math.max(minX, destination.x));
      destination.z = Math.min(maxZ, Math.max(minZ, destination.z));

      if (destination.x !== requestedX) {
        contacts.push({ normal: new Vector3(requestedX > maxX ? -1 : 1, 0, 0), kind: 'wall' });
      }
      if (destination.z !== requestedZ) {
        contacts.push({ normal: new Vector3(0, 0, requestedZ > maxZ ? -1 : 1), kind: 'wall' });
      }
    }

    const startSurface = this.sampleSurface(start.x, start.z);
    const surface = this.sampleSurface(destination.x, destination.z);
    const canUseSurface = surface && surface.normal.y >= this.minimumGroundNormalY && surface.walkable !== false;

    // A steep uphill discontinuity acts like a wall; retaining the requested Y
    // still permits intentional jumps across it.
    if (
      canUseSurface &&
      startSurface &&
      surface.height - Math.max(start.y, startSurface.height) > this.maxStepHeight &&
      destination.y < surface.height
    ) {
      destination.x = start.x;
      destination.z = start.z;
      contacts.push({ normal: horizontalNormal(displacement), kind: 'wall' });
    } else if (canUseSurface && destination.y <= surface.height) {
      destination.y = surface.height;
      contacts.push({
        normal: surface.normal.clone().normalize(),
        point: new Vector3(destination.x, surface.height, destination.z),
        kind: 'ground',
      });
    }

    return { position: destination, contacts };
  }

  probeGround(position: Vector3, distance: number, _shape: CapsuleShape): SurfaceSample | null {
    const surface = this.sampleSurface(position.x, position.z);
    if (!surface || surface.walkable === false || surface.normal.y < this.minimumGroundNormalY) return null;
    const gap = position.y - surface.height;
    return gap >= -0.02 && gap <= distance ? surface : null;
  }
}

function horizontalNormal(displacement: Vector3): Vector3 {
  const planar = new Vector2(displacement.x, displacement.z);
  if (planar.lengthSq() < 1e-8) return new Vector3(0, 0, 1);
  planar.normalize().multiplyScalar(-1);
  return new Vector3(planar.x, 0, planar.y);
}
