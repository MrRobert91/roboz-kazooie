import type { SimulationTickInput } from './tickInput';

export const REPLAY_FIXED_STEP_SECONDS = 1 / 60;
export const MAX_REPLAY_TICKS = 60 * 60 * 20;

export interface ReplayTickInput {
  tick: number;
  input: SimulationTickInput;
}

export interface DeterministicReplayV1 {
  schemaVersion: 1;
  seed: number;
  fixedStepSeconds: number;
  ticks: ReplayTickInput[];
}

/** Parses an untrusted replay artifact and enforces the deterministic tick contract. */
export function parseDeterministicReplay(json: string): DeterministicReplayV1 {
  const value: unknown = JSON.parse(json);
  if (!isRecord(value) || value.schemaVersion !== 1) throw new Error('Unsupported replay schema.');
  assertExactKeys(value, ['schemaVersion', 'seed', 'fixedStepSeconds', 'ticks'], 'replay');
  if (typeof value.seed !== 'number' || !Number.isInteger(value.seed) || value.seed < 0 || value.seed > 0xffffffff) {
    throw new Error('Replay seed must be an unsigned 32-bit integer.');
  }
  if (value.fixedStepSeconds !== REPLAY_FIXED_STEP_SECONDS) throw new Error('Replay fixed step must be exactly 1/60 second.');
  if (!Array.isArray(value.ticks)) throw new Error('Replay ticks must be an array.');
  if (value.ticks.length < 1 || value.ticks.length > MAX_REPLAY_TICKS) throw new Error('Replay duration is outside supported bounds.');

  const ticks = value.ticks.map((candidate, expectedTick): ReplayTickInput => {
    if (!isRecord(candidate) || candidate.tick !== expectedTick || !isRecord(candidate.input)) {
      throw new Error(`Replay tick ${expectedTick} is missing or out of order.`);
    }
    assertExactKeys(candidate, ['tick', 'input'], `replay tick ${expectedTick}`);
    assertExactKeys(candidate.input, [
      'moveX', 'moveY', 'jumpHeld', 'jumpPressed', 'sprint', 'dashPressed',
      'lookAxisX', 'lookAxisY', 'lookDeltaX', 'lookDeltaY',
    ], `replay tick ${expectedTick} input`);
    const { moveX, moveY, jumpPressed, jumpHeld, sprint, dashPressed, lookAxisX, lookAxisY, lookDeltaX, lookDeltaY } = candidate.input;
    if (!isAxis(moveX) || !isAxis(moveY)) throw new Error(`Replay tick ${expectedTick} has invalid movement axes.`);
    if (!isAxis(lookAxisX) || !isAxis(lookAxisY)) throw new Error(`Replay tick ${expectedTick} has invalid look axes.`);
    if (!isLookDelta(lookDeltaX) || !isLookDelta(lookDeltaY)) throw new Error(`Replay tick ${expectedTick} has invalid look delta.`);
    if (typeof jumpPressed !== 'boolean' || typeof jumpHeld !== 'boolean') {
      throw new Error(`Replay tick ${expectedTick} has invalid jump state.`);
    }
    if (typeof sprint !== 'boolean' || typeof dashPressed !== 'boolean') throw new Error(`Replay tick ${expectedTick} has invalid action state.`);
    return {
      tick: expectedTick,
      input: { moveX, moveY, jumpPressed, jumpHeld, sprint, dashPressed, lookAxisX, lookAxisY, lookDeltaX, lookDeltaY },
    };
  });

  return {
    schemaVersion: 1,
    seed: value.seed,
    fixedStepSeconds: value.fixedStepSeconds,
    ticks,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAxis(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= -1 && value <= 1;
}

function isLookDelta(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= -4096 && value <= 4096;
}

function assertExactKeys(record: Record<string, unknown>, expected: readonly string[], label: string): void {
  const actual = Object.keys(record).sort();
  const allowed = [...expected].sort();
  if (actual.length !== allowed.length || actual.some((key, index) => key !== allowed[index])) {
    throw new Error(`${label} contains unknown or missing fields.`);
  }
}
