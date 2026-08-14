export interface FixedStepClockOptions {
  /** Duration of one authoritative simulation tick. Defaults to 60 Hz. */
  stepSeconds?: number;
  /** Maximum wall-clock time accepted from one rendered frame. */
  maxFrameSeconds?: number;
  /** Maximum simulation ticks executed before excess backlog is dropped. */
  maxSubSteps?: number;
}

export interface FixedStepAdvanceReport {
  executedSteps: number;
  acceptedFrameSeconds: number;
  droppedSeconds: number;
  interpolationAlpha: number;
}

export interface FixedStepSnapshot {
  stepSeconds: number;
  maxFrameSeconds: number;
  maxSubSteps: number;
  accumulatorSeconds: number;
  interpolationAlpha: number;
  totalSteps: number;
  simulatedSeconds: number;
  totalDroppedSeconds: number;
  overloadFrames: number;
  timelineSeconds: number;
}

export type FixedStepCallback = (stepSeconds: number, stepIndex: number, tickEndTimestampSeconds: number) => void;

/**
 * Converts variable render deltas into deterministic simulation ticks.
 * Long frames are clamped and excess whole ticks are dropped after a bounded
 * catch-up pass, preventing an unbounded spiral-of-death.
 */
export class FixedStepClock {
  readonly stepSeconds: number;
  readonly maxFrameSeconds: number;
  readonly maxSubSteps: number;

  private accumulatorSeconds = 0;
  private totalSteps = 0;
  private totalDroppedSeconds = 0;
  private overloadFrames = 0;
  private timelineSeconds = 0;

  constructor(options: FixedStepClockOptions = {}) {
    this.stepSeconds = options.stepSeconds ?? 1 / 60;
    this.maxFrameSeconds = options.maxFrameSeconds ?? 0.25;
    this.maxSubSteps = options.maxSubSteps ?? 5;
    if (!Number.isFinite(this.stepSeconds) || this.stepSeconds <= 0) throw new Error('Fixed step must be positive and finite.');
    if (!Number.isFinite(this.maxFrameSeconds) || this.maxFrameSeconds < this.stepSeconds) {
      throw new Error('Maximum frame time must be finite and at least one fixed step.');
    }
    if (!Number.isInteger(this.maxSubSteps) || this.maxSubSteps < 1) throw new Error('Maximum substeps must be a positive integer.');
  }

  advance(frameSeconds: number, onStep: FixedStepCallback): FixedStepAdvanceReport {
    const safeFrameSeconds = Number.isFinite(frameSeconds) && frameSeconds > 0 ? frameSeconds : 0;
    const acceptedFrameSeconds = Math.min(safeFrameSeconds, this.maxFrameSeconds);
    let droppedSeconds = safeFrameSeconds - acceptedFrameSeconds;
    this.timelineSeconds += droppedSeconds;
    this.accumulatorSeconds += acceptedFrameSeconds;

    const epsilon = this.stepSeconds * 1e-9;
    const availableSteps = Math.floor((this.accumulatorSeconds + epsilon) / this.stepSeconds);
    const executedSteps = Math.min(availableSteps, this.maxSubSteps);
    for (let index = 0; index < executedSteps; index += 1) {
      this.timelineSeconds += this.stepSeconds;
      onStep(this.stepSeconds, this.totalSteps, this.timelineSeconds);
      this.totalSteps += 1;
    }
    this.accumulatorSeconds -= executedSteps * this.stepSeconds;

    const overflowSteps = Math.floor((this.accumulatorSeconds + epsilon) / this.stepSeconds);
    if (overflowSteps > 0) {
      const overflowSeconds = overflowSteps * this.stepSeconds;
      this.accumulatorSeconds -= overflowSeconds;
      droppedSeconds += overflowSeconds;
      this.timelineSeconds += overflowSeconds;
    }
    if (this.accumulatorSeconds < epsilon) this.accumulatorSeconds = 0;
    this.totalDroppedSeconds += droppedSeconds;
    if (droppedSeconds > 0) this.overloadFrames += 1;

    return {
      executedSteps,
      acceptedFrameSeconds,
      droppedSeconds,
      interpolationAlpha: this.accumulatorSeconds / this.stepSeconds,
    };
  }

  /** Discards a partial tick when gameplay is paused, hidden, or QA-frozen. */
  resetAccumulator(timelineSeconds = this.timelineSeconds): void {
    if (!Number.isFinite(timelineSeconds)) throw new Error('Fixed-step timeline must be finite.');
    this.accumulatorSeconds = 0;
    this.timelineSeconds = timelineSeconds;
  }

  snapshot(): FixedStepSnapshot {
    return {
      stepSeconds: this.stepSeconds,
      maxFrameSeconds: this.maxFrameSeconds,
      maxSubSteps: this.maxSubSteps,
      accumulatorSeconds: this.accumulatorSeconds,
      interpolationAlpha: this.accumulatorSeconds / this.stepSeconds,
      totalSteps: this.totalSteps,
      simulatedSeconds: this.totalSteps * this.stepSeconds,
      totalDroppedSeconds: this.totalDroppedSeconds,
      overloadFrames: this.overloadFrames,
      timelineSeconds: this.timelineSeconds,
    };
  }
}
