import { Box3, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createCameraCollisionProxies } from './cameraCollisionProxies';
import type { WorldSurface } from './types';

describe('camera collision proxies', () => {
  it('raycasts after matrix sync despite invisible material and disposes owned resources', () => {
    const surface: WorldSurface = {
      id: 'test-platform',
      kind: 'platform',
      bounds: new Box3(new Vector3(-1, 0, -3), new Vector3(1, 1, -2)),
      top: 1,
    };
    const proxies = createCameraCollisionProxies([surface]);
    const blocker = proxies.objects[0];
    expect(blocker).toBeInstanceOf(Mesh);
    if (!(blocker instanceof Mesh)) throw new Error('Expected a mesh camera blocker.');
    expect(blocker.material.visible).toBe(false);

    const geometryDispose = vi.spyOn(blocker.geometry, 'dispose');
    const materialDispose = vi.spyOn(blocker.material, 'dispose');
    proxies.syncTransforms();
    const hits = new Raycaster(new Vector3(0, 0.5, 0), new Vector3(0, 0, -1), 0, 10)
      .intersectObjects(proxies.objects as Mesh[], false);

    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((hit) => hit.object === blocker)).toBe(true);
    expect(hits[0]?.object).toBe(blocker);
    proxies.dispose();
    expect(geometryDispose).toHaveBeenCalledOnce();
    expect(materialDispose).toHaveBeenCalledOnce();
  });
});
