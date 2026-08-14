export interface SimulationTickInput {
  moveX: number;
  moveY: number;
  jumpHeld: boolean;
  jumpPressed: boolean;
  sprint: boolean;
  dashPressed: boolean;
  lookAxisX: number;
  lookAxisY: number;
  lookDeltaX: number;
  lookDeltaY: number;
}

export interface HeldInputState {
  moveX: number;
  moveY: number;
  jumpHeld: boolean;
  sprint: boolean;
  lookAxisX: number;
  lookAxisY: number;
}

type InputEvent =
  | { timestampSeconds: number; sequence: number; kind: 'held'; state: HeldInputState }
  | { timestampSeconds: number; sequence: number; kind: 'jump' | 'dash' }
  | { timestampSeconds: number; sequence: number; kind: 'look'; deltaX: number; deltaY: number };

const NEUTRAL_HELD: HeldInputState = {
  moveX: 0,
  moveY: 0,
  jumpHeld: false,
  sprint: false,
  lookAxisX: 0,
  lookAxisY: 0,
};

/** Timestamped browser-input latch consumed exactly once by fixed ticks. */
export class TickInputBuffer {
  private readonly events: InputEvent[] = [];
  private held: HeldInputState = { ...NEUTRAL_HELD };
  private sequence = 0;
  private lastConsumedTimestamp = Number.NEGATIVE_INFINITY;

  enqueueHeld(timestampSeconds: number, state: HeldInputState): void {
    this.enqueue({
      timestampSeconds: this.normalizeTimestamp(timestampSeconds),
      sequence: this.sequence++,
      kind: 'held',
      state: {
        moveX: normalizeAxis(state.moveX),
        moveY: normalizeAxis(state.moveY),
        jumpHeld: state.jumpHeld === true,
        sprint: state.sprint === true,
        lookAxisX: normalizeAxis(state.lookAxisX),
        lookAxisY: normalizeAxis(state.lookAxisY),
      },
    });
  }

  enqueuePressed(timestampSeconds: number, action: 'jump' | 'dash'): void {
    this.enqueue({ timestampSeconds: this.normalizeTimestamp(timestampSeconds), sequence: this.sequence++, kind: action });
  }

  enqueueLookDelta(timestampSeconds: number, deltaX: number, deltaY: number): void {
    if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) return;
    this.enqueue({ timestampSeconds: this.normalizeTimestamp(timestampSeconds), sequence: this.sequence++, kind: 'look', deltaX, deltaY });
  }

  consume(tickEndTimestampSeconds: number): SimulationTickInput {
    if (!Number.isFinite(tickEndTimestampSeconds) || tickEndTimestampSeconds < this.lastConsumedTimestamp) {
      throw new Error('Input ticks must be consumed in monotonic timestamp order.');
    }
    let jumpPressed = false;
    let dashPressed = false;
    let lookDeltaX = 0;
    let lookDeltaY = 0;
    let consumed = 0;
    for (const event of this.events) {
      if (event.timestampSeconds > tickEndTimestampSeconds) break;
      consumed += 1;
      if (event.kind === 'held') this.held = event.state;
      else if (event.kind === 'jump') jumpPressed = true;
      else if (event.kind === 'dash') dashPressed = true;
      else if (event.kind === 'look') {
        lookDeltaX += event.deltaX;
        lookDeltaY += event.deltaY;
      }
    }
    if (consumed > 0) this.events.splice(0, consumed);
    this.lastConsumedTimestamp = tickEndTimestampSeconds;
    return { ...this.held, jumpPressed, dashPressed, lookDeltaX, lookDeltaY };
  }

  clear(timestampSeconds: number): void {
    if (!Number.isFinite(timestampSeconds)) throw new Error('Input reset timestamp must be finite.');
    this.events.length = 0;
    this.held = { ...NEUTRAL_HELD };
    this.lastConsumedTimestamp = Math.max(this.lastConsumedTimestamp, timestampSeconds);
  }

  private normalizeTimestamp(timestampSeconds: number): number {
    if (!Number.isFinite(timestampSeconds)) throw new Error('Input event timestamp must be finite.');
    // Late browser events belong to the next unconsumed tick, never to a tick
    // whose catch-up simulation has already completed.
    return Math.max(timestampSeconds, this.lastConsumedTimestamp + Number.EPSILON);
  }

  private enqueue(event: InputEvent): void {
    this.events.push(event);
    this.events.sort((left, right) => left.timestampSeconds - right.timestampSeconds || left.sequence - right.sequence);
  }
}

export function neutralTickInput(): SimulationTickInput {
  return { ...NEUTRAL_HELD, jumpPressed: false, dashPressed: false, lookDeltaX: 0, lookDeltaY: 0 };
}

/** Shared reset seam for pause, blur, visibility changes, and deterministic tests. */
export function resetRuntimeTiming(
  clock: Pick<FixedStepClock, 'resetAccumulator'>,
  input: TickInputBuffer,
  timestampSeconds: number,
): void {
  clock.resetAccumulator(timestampSeconds);
  input.clear(timestampSeconds);
}

function normalizeAxis(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}
import type { FixedStepClock } from './fixedStepClock';
