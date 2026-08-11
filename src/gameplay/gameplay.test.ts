import {
  Box2,
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  Vector2,
  Vector3,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CharacterController } from './characterController';
import { HeightFieldCollisionWorld } from './collisionWorld';
import { FollowCamera } from './followCamera';
import { ProgressionTracker } from './progression';

const flatWorld = () =>
  new HeightFieldCollisionWorld({
    sampleSurface: () => ({ height: 0, normal: new Vector3(0, 1, 0) }),
  });

describe('CharacterController', () => {
  it('launches from a grounded state and cuts the jump when released', () => {
    const heldActor = new Object3D();
    const cutActor = new Object3D();
    const camera = new PerspectiveCamera();
    const onJump = vi.fn();
    const held = new CharacterController(heldActor, flatWorld(), { events: { onJump } });
    const cut = new CharacterController(cutActor, flatWorld());

    held.update(1 / 60, { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false }, camera);
    cut.update(1 / 60, { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false }, camera);
    held.update(1 / 60, { moveX: 0, moveY: 0, jumpPressed: true, jumpHeld: true }, camera);
    cut.update(1 / 60, { moveX: 0, moveY: 0, jumpPressed: true, jumpHeld: true }, camera);

    held.update(1 / 30, { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: true }, camera);
    cut.update(1 / 30, { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false }, camera);

    expect(onJump).toHaveBeenCalledTimes(1);
    expect(held.snapshot().phase).toBe('rising');
    expect(cut.velocity.y).toBeLessThan(held.velocity.y);
  });

  it('substeps long frames and respects world boundaries', () => {
    const actor = new Object3D();
    actor.position.set(0.7, 0, 0);
    const world = new HeightFieldCollisionWorld({
      sampleSurface: () => ({ height: 0, normal: new Vector3(0, 1, 0) }),
      bounds: new Box2(new Vector2(-1, -1), new Vector2(1, 1)),
    });
    const controller = new CharacterController(actor, world);
    const camera = new PerspectiveCamera();

    controller.update(0.1, { moveX: 1, moveY: 0, jumpPressed: false, jumpHeld: false }, camera);

    expect(actor.position.x).toBeLessThanOrEqual(0.62 + Number.EPSILON);
    expect(controller.snapshot().grounded).toBe(true);
  });
});

describe('FollowCamera', () => {
  it('pulls in front of opaque geometry instead of clipping through it', () => {
    const camera = new PerspectiveCamera();
    const target = new Object3D();
    const wall = new Mesh(new BoxGeometry(4, 4, 0.5), new MeshBasicMaterial());
    wall.position.set(0, 0.7, -2);
    wall.updateMatrixWorld(true);
    const follow = new FollowCamera(camera, { object: target }, { collisionObjects: [wall] });

    follow.update(1 / 60, true);

    expect(camera.position.z).toBeGreaterThan(-1.75);
    expect(camera.position.z).toBeLessThan(-1);
  });
});

describe('ProgressionTracker', () => {
  it('collects once, reports filtered totals, and restores known save ids', () => {
    const tracker = new ProgressionTracker();
    tracker.registerMany([
      { id: 'garden/core-1', kind: 'energy-core', worldId: 'garden', value: 5, required: true },
      { id: 'garden/gear-1', kind: 'gear', worldId: 'garden' },
      { id: 'foundry/core-1', kind: 'energy-core', worldId: 'foundry', value: 5 },
    ]);
    const listener = vi.fn();
    tracker.subscribe(listener);

    expect(tracker.collect('garden/core-1')).toBe(true);
    expect(tracker.collect('garden/core-1')).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(tracker.getTotals({ worldId: 'garden' })).toEqual({
      collected: 1,
      available: 2,
      value: 5,
      availableValue: 6,
    });
    expect(tracker.getRemainingRequired('garden')).toHaveLength(0);

    const restored = new ProgressionTracker();
    restored.registerMany([
      { id: 'garden/core-1', kind: 'energy-core', worldId: 'garden', value: 5 },
      { id: 'garden/gear-1', kind: 'gear', worldId: 'garden' },
    ]);
    expect(restored.loadSnapshot({ schemaVersion: 1, collectedIds: ['garden/core-1', 'retired/id'] })).toEqual({
      loaded: 1,
      ignored: ['retired/id'],
    });
    expect(restored.isCollected('garden/core-1')).toBe(true);
  });
});
