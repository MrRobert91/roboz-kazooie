import { BoxGeometry, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createRobozWorld } from '../world/createRobozWorld';
import { CharacterController } from './characterController';
import { HeightFieldCollisionWorld } from './collisionWorld';
import { FixedStepClock } from './fixedStepClock';
import { FollowCamera } from './followCamera';
import {
  MAX_REPLAY_TICKS,
  REPLAY_FIXED_STEP_SECONDS,
  parseDeterministicReplay,
  type DeterministicReplayV1,
} from './replay';
import { createSimulationState, stepSimulation, type SimulationState, type SimulationStepContext } from './simulation';
import { TickInputBuffer, neutralTickInput, resetRuntimeTiming, type SimulationTickInput } from './tickInput';
import type { CharacterMotionSnapshot } from './types';

const checkpointTicks = new Set([0, 20, 45, 60, 120, 190, 239]);

describe('fixed-step production simulation', () => {
  it('syncs an animated blocker matrix before the production camera raycast', () => {
    const actor = new Object3D();
    const camera = new PerspectiveCamera();
    const blocker = new Mesh(new BoxGeometry(3, 3, 0.5), new MeshBasicMaterial());
    blocker.position.set(10, 0, -3);
    blocker.updateMatrixWorld(true);
    const controller = new CharacterController(actor, new HeightFieldCollisionWorld({
      sampleSurface: () => ({ height: 0, normal: new Vector3(0, 1, 0) }),
    }));
    const followCamera = new FollowCamera(camera, { object: actor }, {
      distance: 6,
      height: 0,
      minDistance: 1,
      collisionObjects: [blocker],
    });
    followCamera.setOrbit(0, 0);
    followCamera.update(0, true);
    expect(camera.position.z).toBeCloseTo(-6, 6);

    const moveBlockerIntoCameraPath = () => blocker.position.set(0, 0, -3);
    moveBlockerIntoCameraPath();
    followCamera.update(0, true);
    expect(camera.position.z).toBeCloseTo(-6, 6);

    let syncCalls = 0;
    const state = createSimulationState();
    const context: SimulationStepContext = {
      controller,
      camera,
      followCamera,
      actor,
      updateWorld: () => undefined,
      updateChallenges: moveBlockerIntoCameraPath,
      syncCollisionTransforms: () => {
        blocker.updateMatrixWorld(true);
        syncCalls += 1;
      },
      updateEffects: () => undefined,
      updateActor: () => undefined,
    };
    stepSimulation(state, neutralTickInput(), context, 1 / 60);

    expect(syncCalls).toBe(1);
    expect(blocker.matrixWorld.elements[12]).toBeCloseTo(0, 6);
    expect(camera.position.z).toBeGreaterThan(-3);
    blocker.geometry.dispose();
    (blocker.material as MeshBasicMaterial).dispose();
  });

  it('matches intermediate and final checkpoints at 30, 60, and 120 Hz', () => {
    const replay = createValidatedReplay();
    const baseline = runProductionReplay(replay, constantSchedule(60, 4));
    for (const renderHz of [30, 120] as const) {
      const candidate = runProductionReplay(replay, constantSchedule(renderHz, 4));
      expectReplayEquivalent(candidate, baseline);
    }

    expect(baseline.steps).toBe(240);
    expect(baseline.droppedSeconds).toBe(0);
    expect(baseline.events.jump).toBe(2);
    expect(baseline.events.dash).toBe(2);
    expect(baseline.blockerSyncCalls).toBe(240);
    expect(baseline.blockedCameraTicks).toBeGreaterThan(0);
  });

  it('matches under jitter and after a bounded two-second stall', () => {
    const replay = createValidatedReplay();
    const baseline = runProductionReplay(replay, constantSchedule(60, 4));
    const jittered = runProductionReplay(replay, jitterSchedule(4));
    const stalled = runProductionReplay(replay, stallSchedule());

    expectReplayEquivalent(jittered, baseline);
    expectReplayEquivalent(stalled, baseline);
    expect(jittered.droppedSeconds).toBe(0);
    expect(stalled.maxStepsInFrame).toBe(5);
    expect(stalled.droppedSeconds).toBeCloseTo(23 / 12, 6);
    expect(stalled.overloadFrames).toBe(1);
  });

  it('bounds catch-up and keeps accumulator telemetry invariant', () => {
    const clock = new FixedStepClock({ stepSeconds: 0.01, maxFrameSeconds: 0.1, maxSubSteps: 4 });
    clock.resetAccumulator(10);
    const executed: number[] = [];
    const overloaded = clock.advance(2, (_step, index) => executed.push(index));

    expect(executed).toEqual([0, 1, 2, 3]);
    expect(overloaded.executedSteps).toBe(4);
    expect(overloaded.droppedSeconds).toBeCloseTo(1.96, 10);
    expect(overloaded.interpolationAlpha).toBeGreaterThanOrEqual(0);
    expect(overloaded.interpolationAlpha).toBeLessThan(1);
    expect(clock.snapshot().overloadFrames).toBe(1);
    expect(clock.snapshot().timelineSeconds).toBeCloseTo(12, 10);

    const recovered = clock.advance(0.01, () => undefined);
    expect(recovered.executedSteps).toBe(1);
    expect(clock.snapshot().totalDroppedSeconds).toBeCloseTo(1.96, 10);
  });
});

describe('timestamped tick input', () => {
  it('latches a short jump pulse for one tick while held state persists independently', () => {
    const input = new TickInputBuffer();
    input.clear(0);
    input.enqueueHeld(0.002, held({ jumpHeld: true, moveY: 0.4 }));
    input.enqueuePressed(0.002, 'jump');
    input.enqueueHeld(0.004, held({ jumpHeld: false, moveY: 0.4 }));

    const first = input.consume(1 / 60);
    const second = input.consume(2 / 60);
    expect(first.jumpPressed).toBe(true);
    expect(first.jumpHeld).toBe(false);
    expect(first.moveY).toBe(0.4);
    expect(second.jumpPressed).toBe(false);
    expect(second.jumpHeld).toBe(false);
    expect(second.moveY).toBe(0.4);
  });

  it('does not apply a current input edge retroactively across a five-step catch-up', () => {
    const clock = new FixedStepClock();
    const input = new TickInputBuffer();
    clock.resetAccumulator(0);
    input.clear(0);
    input.enqueuePressed(0.1, 'dash');
    const catchupInputs: SimulationTickInput[] = [];

    const catchup = clock.advance(0.1, (_step, _index, tickEnd) => catchupInputs.push(input.consume(tickEnd)));
    expect(catchup.executedSteps).toBe(5);
    expect(catchupInputs.every((tick) => !tick.dashPressed)).toBe(true);

    const nextInputs: SimulationTickInput[] = [];
    clock.advance(1 / 60, (_step, _index, tickEnd) => nextInputs.push(input.consume(tickEnd)));
    expect(nextInputs).toHaveLength(1);
    expect(nextInputs[0]?.dashPressed).toBe(true);
    clock.advance(1 / 60, (_step, _index, tickEnd) => nextInputs.push(input.consume(tickEnd)));
    expect(nextInputs[1]?.dashPressed).toBe(false);
  });

  it('normalizes non-finite and out-of-range programmatic held axes', () => {
    const input = new TickInputBuffer();
    input.clear(0);
    input.enqueueHeld(0.001, held({ moveX: Number.POSITIVE_INFINITY, moveY: 2, lookAxisX: Number.NaN, lookAxisY: -3 }));
    const tick = input.consume(1 / 60);
    expect(tick.moveX).toBe(0);
    expect(tick.moveY).toBe(1);
    expect(tick.lookAxisX).toBe(0);
    expect(tick.lookAxisY).toBe(-1);
  });

  it.each(['pause', 'blur', 'hidden'])('clears held and edge events exactly on %s reset', () => {
    const clock = new FixedStepClock();
    const input = new TickInputBuffer();
    clock.resetAccumulator(0);
    input.clear(0);
    input.enqueueHeld(0.002, held({ moveX: 1, jumpHeld: true }));
    input.enqueuePressed(0.003, 'jump');
    input.enqueuePressed(0.004, 'dash');
    input.enqueueLookDelta(0.005, 20, -8);

    resetRuntimeTiming(clock, input, 0.01);
    const tick = input.consume(0.01 + 1 / 60);
    expect(tick).toEqual(neutralTickInput());
    expect(clock.snapshot().interpolationAlpha).toBe(0);
  });
});

describe('replay validation', () => {
  it('rejects unknown fields, incompatible timing, invalid seed, and unbounded duration', () => {
    const valid = JSON.parse(JSON.stringify(createReplayDefinition())) as Record<string, unknown>;
    expect(() => parseDeterministicReplay(JSON.stringify({ ...valid, extra: true }))).toThrow(/unknown or missing/i);
    expect(() => parseDeterministicReplay(JSON.stringify({ ...valid, fixedStepSeconds: 1 / 30 }))).toThrow(/exactly 1\/60/i);
    expect(() => parseDeterministicReplay(JSON.stringify({ ...valid, seed: -1 }))).toThrow(/unsigned 32-bit/i);
    expect(() => parseDeterministicReplay(JSON.stringify({ ...valid, ticks: [] }))).toThrow(/duration/i);
    expect(() => parseDeterministicReplay(JSON.stringify({ ...valid, ticks: Array.from({ length: MAX_REPLAY_TICKS + 1 }, () => null) }))).toThrow(/duration/i);

    const ticks = (valid.ticks as unknown[]).slice(0, 1);
    const first = ticks[0] as { tick: number; input: Record<string, unknown> };
    first.input.unknownAction = true;
    expect(() => parseDeterministicReplay(JSON.stringify({ ...valid, ticks }))).toThrow(/unknown or missing/i);

    expect(MAX_REPLAY_TICKS).toBe(72_000);
  });
});

interface ReplayEvents { jump: number; land: number; dash: number }

interface ReplayCheckpoint {
  position: Vector3;
  velocity: Vector3;
  grounded: boolean;
  phase: CharacterMotionSnapshot['phase'];
  facingAngle: number;
  dashActiveSeconds: number;
  dashCooldownSeconds: number;
  cameraPosition: Vector3;
  cameraDirection: Vector3;
  cameraYaw: number;
  cameraPitch: number;
  events: ReplayEvents;
}

interface ReplayResult {
  checkpoints: Map<number, ReplayCheckpoint>;
  events: ReplayEvents;
  steps: number;
  droppedSeconds: number;
  overloadFrames: number;
  maxStepsInFrame: number;
  blockerSyncCalls: number;
  blockedCameraTicks: number;
  dashTrajectory: Vector3[];
}

function runProductionReplay(replay: DeterministicReplayV1, renderSchedule: readonly number[]): ReplayResult {
  const world = createRobozWorld({ seed: replay.seed, quality: 'low' });
  world.group.updateMatrixWorld(true);
  expect(world.sampleSurface(world.spawnPoint.x, world.spawnPoint.z)?.walkable).toBe(true);

  const actor = new Object3D();
  actor.position.copy(world.spawnPoint);
  const camera = new PerspectiveCamera(52, 16 / 9, 0.08, 180);
  const collision = new HeightFieldCollisionWorld({ sampleSurface: world.sampleSurface, maxStepHeight: 0.7 });
  const events: ReplayEvents = { jump: 0, land: 0, dash: 0 };
  const controller = new CharacterController(actor, collision, {
    walkSpeed: 6.2,
    sprintSpeed: 8.6,
    jumpSpeed: 10.8,
    events: {
      onJump: () => { events.jump += 1; },
      onLand: () => { events.land += 1; },
    },
  });
  const blocker = new Mesh(new BoxGeometry(3.2, 4, 0.6), new MeshBasicMaterial());
  blocker.position.set(actor.position.x, actor.position.y + 1.2, actor.position.z + 4);
  blocker.updateMatrixWorld(true);
  const followCamera = new FollowCamera(camera, { object: actor, focusOffset: new Vector3(0, 1.25, 0) }, {
    distance: 9.1,
    height: 0.5,
    collisionObjects: [blocker],
  });
  followCamera.setOrbit(2.85, 0.22);
  followCamera.update(0, true);
  const state = createSimulationState();
  let blockerSyncCalls = 0;
  const context: SimulationStepContext = {
    controller,
    camera,
    followCamera,
    actor,
    updateWorld: (elapsed, step) => world.update(elapsed, step),
    updateChallenges: (elapsed) => {
      blocker.position.set(
        actor.position.x + Math.sin(elapsed * 1.7) * 0.7,
        actor.position.y + 1.2,
        actor.position.z + 4 + Math.cos(elapsed * 1.3) * 0.3,
      );
    },
    syncCollisionTransforms: () => {
      blocker.updateMatrixWorld(true);
      blockerSyncCalls += 1;
    },
    updateEffects: () => undefined,
    updateActor: () => undefined,
    onDash: () => { events.dash += 1; },
  };
  const clock = new FixedStepClock({ stepSeconds: replay.fixedStepSeconds });
  const checkpoints = new Map<number, ReplayCheckpoint>();
  const dashTrajectory: Vector3[] = [];
  let maxStepsInFrame = 0;
  let blockedCameraTicks = 0;

  for (const renderDelta of renderSchedule) {
    const report = clock.advance(renderDelta, (step, tick) => {
      const replayTick = replay.ticks[tick];
      if (!replayTick) throw new Error(`Render schedule exceeded replay at tick ${tick}.`);
      const result = stepSimulation(state, replayTick.input, context, step);
      if (state.dashActiveSeconds > 0) dashTrajectory.push(actor.position.clone());
      const focus = actor.position.clone().add(new Vector3(0, 1.75, 0));
      if (camera.position.distanceTo(focus) < 8.8) blockedCameraTicks += 1;
      if (checkpointTicks.has(tick)) checkpoints.set(tick, captureCheckpoint(actor, camera, followCamera, state, result.motion, events));
    });
    maxStepsInFrame = Math.max(maxStepsInFrame, report.executedSteps);
  }
  const clockState = clock.snapshot();
  blocker.geometry.dispose();
  (blocker.material as MeshBasicMaterial).dispose();
  world.dispose();
  return {
    checkpoints,
    events: { ...events },
    steps: clockState.totalSteps,
    droppedSeconds: clockState.totalDroppedSeconds,
    overloadFrames: clockState.overloadFrames,
    maxStepsInFrame,
    blockerSyncCalls,
    blockedCameraTicks,
    dashTrajectory,
  };
}

function captureCheckpoint(
  actor: Object3D,
  camera: PerspectiveCamera,
  followCamera: FollowCamera,
  state: SimulationState,
  motion: CharacterMotionSnapshot,
  events: ReplayEvents,
): ReplayCheckpoint {
  const angles = followCamera.getAngles();
  return {
    position: actor.position.clone(),
    velocity: motion.velocity.clone(),
    grounded: motion.grounded,
    phase: motion.phase,
    facingAngle: motion.facingAngle,
    dashActiveSeconds: state.dashActiveSeconds,
    dashCooldownSeconds: state.dashCooldownSeconds,
    cameraPosition: camera.position.clone(),
    cameraDirection: camera.getWorldDirection(new Vector3()),
    cameraYaw: angles.yaw,
    cameraPitch: angles.pitch,
    events: { ...events },
  };
}

function expectReplayEquivalent(candidate: ReplayResult, expected: ReplayResult): void {
  expect(candidate.steps).toBe(expected.steps);
  expect(candidate.events).toEqual(expected.events);
  expect(candidate.blockerSyncCalls).toBe(expected.blockerSyncCalls);
  expect(candidate.blockedCameraTicks).toBe(expected.blockedCameraTicks);
  expect(candidate.dashTrajectory).toHaveLength(expected.dashTrajectory.length);
  candidate.dashTrajectory.forEach((position, index) => expectVectorClose(position, expected.dashTrajectory[index] ?? new Vector3()));
  expect([...candidate.checkpoints.keys()]).toEqual([...expected.checkpoints.keys()]);
  for (const [tick, baseline] of expected.checkpoints) {
    const actual = candidate.checkpoints.get(tick);
    expect(actual, `checkpoint ${tick}`).toBeDefined();
    if (!actual) continue;
    expectVectorClose(actual.position, baseline.position);
    expectVectorClose(actual.velocity, baseline.velocity);
    expectVectorClose(actual.cameraPosition, baseline.cameraPosition);
    expectVectorClose(actual.cameraDirection, baseline.cameraDirection);
    expect(actual.grounded).toBe(baseline.grounded);
    expect(actual.phase).toBe(baseline.phase);
    expect(actual.facingAngle).toBeCloseTo(baseline.facingAngle, 6);
    expect(actual.dashActiveSeconds).toBeCloseTo(baseline.dashActiveSeconds, 6);
    expect(actual.dashCooldownSeconds).toBeCloseTo(baseline.dashCooldownSeconds, 6);
    expect(actual.cameraYaw).toBeCloseTo(baseline.cameraYaw, 6);
    expect(actual.cameraPitch).toBeCloseTo(baseline.cameraPitch, 6);
    expect(actual.events).toEqual(baseline.events);
  }
}

function createValidatedReplay(): DeterministicReplayV1 {
  return parseDeterministicReplay(JSON.stringify(createReplayDefinition()));
}

function createReplayDefinition(): DeterministicReplayV1 {
  return {
    schemaVersion: 1,
    seed: 0x524f424f,
    fixedStepSeconds: REPLAY_FIXED_STEP_SECONDS,
    ticks: Array.from({ length: 240 }, (_, tick) => ({ tick, input: replayInput(tick) })),
  };
}

function replayInput(tick: number): SimulationTickInput {
  const quadrant = Math.floor(tick / 50) % 4;
  const movement = [
    [0, 0.35], [0.35, 0], [0, -0.35], [-0.35, 0],
  ][quadrant] ?? [0, 0];
  return {
    moveX: movement[0] ?? 0,
    moveY: movement[1] ?? 0,
    jumpPressed: tick === 20 || tick === 120,
    jumpHeld: (tick >= 20 && tick < 34) || (tick >= 120 && tick < 132),
    sprint: tick >= 70 && tick < 100,
    dashPressed: tick === 45 || tick === 190,
    lookAxisX: tick >= 60 && tick < 90 ? 0.22 : 0,
    lookAxisY: tick >= 145 && tick < 165 ? -0.16 : 0,
    lookDeltaX: tick === 30 ? 12 : 0,
    lookDeltaY: tick === 30 ? -5 : 0,
  };
}

function held(overrides: Partial<ReturnType<typeof heldDefaults>> = {}): ReturnType<typeof heldDefaults> {
  return { ...heldDefaults(), ...overrides };
}

function heldDefaults() {
  return { moveX: 0, moveY: 0, jumpHeld: false, sprint: false, lookAxisX: 0, lookAxisY: 0 };
}

function constantSchedule(renderHz: 30 | 60 | 120, seconds: number): number[] {
  return Array.from({ length: renderHz * seconds }, () => 1 / renderHz);
}

function jitterSchedule(seconds: number): number[] {
  return Array.from({ length: seconds * 60 }, (_, index) => index % 2 === 0 ? 1 / 48 : 1 / 80);
}

function stallSchedule(): number[] {
  return [...constantSchedule(60, 1), 2, ...Array.from({ length: 175 }, () => 1 / 60)];
}

function expectVectorClose(actual: Vector3, expected: Vector3): void {
  expect(actual.x).toBeCloseTo(expected.x, 6);
  expect(actual.y).toBeCloseTo(expected.y, 6);
  expect(actual.z).toBeCloseTo(expected.z, 6);
}
