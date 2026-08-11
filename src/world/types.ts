import type {
  Box3,
  Group,
  Object3D,
  PerspectiveCamera,
  Vector3,
} from 'three';

export interface RobozWorldOptions {
  /** Stable seed used by every decorative placement. */
  seed?: number;
  /** Quality controls decoration density; geometry stays deterministic. */
  quality?: 'low' | 'high';
  /** Optional camera used by camera-facing atmospheric accents. */
  camera?: PerspectiveCamera;
}

export interface WorldSurface {
  id: string;
  kind: 'ground' | 'platform' | 'bridge' | 'hazard';
  bounds: Box3;
  /** World-space top height, useful for simple character controllers. */
  top: number;
  bouncy?: boolean;
  damage?: number;
  /** Optional circular footprint for island ground; AABB remains broad phase. */
  center?: { x: number; z: number };
  radius?: number;
}

export interface WorldCollectible {
  id: string;
  object: Object3D;
  position: Vector3;
  value: number;
}

export interface WorldSurfaceSample {
  height: number;
  normal: Vector3;
  walkable: boolean;
  surface: WorldSurface;
}

export interface RobozWorld {
  group: Group;
  spawnPoint: Vector3;
  surfaces: WorldSurface[];
  collectibles: WorldCollectible[];
  /** Simple ground query compatible with height-field character controllers. */
  sampleSurface(x: number, z: number): WorldSurfaceSample | null;
  /** Animate water, clouds, foliage and collectible presentation. */
  update(elapsedSeconds: number, deltaSeconds: number): void;
  /** Frees every unique geometry, material and generated texture. */
  dispose(): void;
}
