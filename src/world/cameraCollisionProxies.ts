import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import type { WorldSurface } from './types';

export interface CameraCollisionProxySet {
  readonly root: Group;
  readonly objects: readonly Object3D[];
  syncTransforms(): void;
  dispose(): void;
}

/** Builds invisible, gameplay-aligned blockers without raycasting decorative art. */
export function createCameraCollisionProxies(surfaces: readonly WorldSurface[]): CameraCollisionProxySet {
  const root = new Group();
  root.name = 'CameraCollisionProxies';
  const material = new MeshBasicMaterial({ visible: false });

  for (const surface of surfaces) {
    const size = surface.bounds.getSize(new Vector3());
    const center = surface.bounds.getCenter(new Vector3());
    let proxy: Mesh;
    if (surface.center && surface.radius) {
      const depth = 24;
      proxy = new Mesh(new CylinderGeometry(surface.radius, surface.radius, depth, 20), material);
      proxy.position.set(surface.center.x, surface.top - depth / 2, surface.center.z);
    } else {
      const thickness = Math.max(size.y, surface.kind === 'bridge' ? 0.3 : 0.5);
      proxy = new Mesh(new BoxGeometry(Math.max(size.x, 0.1), thickness, Math.max(size.z, 0.1)), material);
      proxy.position.set(center.x, surface.top - thickness / 2, center.z);
    }
    proxy.name = `CameraBlocker_${surface.id}`;
    root.add(proxy);
  }

  const objects = Object.freeze([...root.children]);
  return {
    root,
    objects,
    syncTransforms: () => root.updateMatrixWorld(true),
    dispose: () => {
      for (const object of objects) if (object instanceof Mesh) object.geometry.dispose();
      material.dispose();
    },
  };
}
