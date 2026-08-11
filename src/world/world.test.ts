import { describe, expect, it } from 'vitest';
import { InstancedMesh, Matrix4 } from 'three';
import { createRobozWorld } from './createRobozWorld';

describe('Skygear Atoll world', () => {
  it('exposes playable spawn, ground samples, and a full collectible route', () => {
    const world = createRobozWorld({ seed: 42, quality: 'low' });
    const spawnGround = world.sampleSurface(world.spawnPoint.x, world.spawnPoint.z);

    expect(world.group.name).toBe('SkygearAtoll');
    expect(spawnGround?.walkable).toBe(true);
    expect(spawnGround?.height).toBeLessThan(world.spawnPoint.y);
    expect(world.surfaces.length).toBeGreaterThanOrEqual(10);
    expect(world.collectibles).toHaveLength(7);
    expect(world.sampleSurface(70, 70)).toBeNull();

    const bridgeSurfaces = world.surfaces.filter((surface) => surface.kind === 'bridge');
    expect(bridgeSurfaces.length).toBeGreaterThan(10);
    for (const bridgeNumber of [0, 1]) {
      const planks = bridgeSurfaces.filter((surface) => surface.id.startsWith(`bridge-${bridgeNumber}-`));
      expect(planks.length).toBeGreaterThan(5);
      for (let index = 1; index < planks.length; index += 1) {
        const previous = planks[index - 1];
        const current = planks[index];
        if (previous && current) expect(Math.abs(current.top - previous.top)).toBeLessThanOrEqual(0.7);
      }
    }

    const meadow = world.surfaces.find((surface) => surface.id === 'meadow');
    expect(meadow?.radius).toBeGreaterThan(0);
    if (meadow?.center && meadow.radius) {
      expect(world.sampleSurface(meadow.center.x + meadow.radius + 0.05, meadow.center.z)).toBeNull();
    }

    world.update(2, 1 / 60);
    world.dispose();
  });

  it('keeps authored dressing deterministic for the same seed', () => {
    const first = createRobozWorld({ seed: 913, quality: 'low' });
    const second = createRobozWorld({ seed: 913, quality: 'low' });
    const firstDetail = first.group.getObjectByName('GroundDetails')?.children[0];
    const secondDetail = second.group.getObjectByName('GroundDetails')?.children[0];
    expect(firstDetail).toBeInstanceOf(InstancedMesh);
    expect(secondDetail).toBeInstanceOf(InstancedMesh);
    const firstMatrix = new Matrix4();
    const secondMatrix = new Matrix4();
    (firstDetail as InstancedMesh).getMatrixAt(0, firstMatrix);
    (secondDetail as InstancedMesh).getMatrixAt(0, secondMatrix);

    expect(firstMatrix.elements).toEqual(secondMatrix.elements);
    expect(first.collectibles.map((item) => item.position.toArray())).toEqual(
      second.collectibles.map((item) => item.position.toArray()),
    );

    first.dispose();
    second.dispose();
  });
});
