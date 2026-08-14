import type { WebGLRenderer } from 'three';
import type { FixedStepSnapshot } from '../gameplay/fixedStepClock';

export interface FrameTimeReport {
  sampleCount: number;
  averageMs: number;
  medianMs: number;
  p95Ms: number;
  worstMs: number;
  estimatedFps: number;
  onePercentLowFps: number;
}

export interface RendererInfoReport {
  frame: number;
  calls: number;
  triangles: number;
  points: number;
  lines: number;
  geometries: number;
  textures: number;
  programs: number;
}

export type QaGameState = 'title' | 'playing' | 'paused' | 'victory';

export interface RobozQaSnapshot {
  state: QaGameState;
  frozen: boolean;
  elapsedSeconds: number;
  playerPosition: [number, number, number];
  playerVelocity: [number, number, number];
  grounded: boolean;
  collected: number;
  available: number;
  frameTimes: FrameTimeReport;
  simulation: FixedStepSnapshot;
  renderer: RendererInfoReport;
}

export interface RobozQaApi {
  snapshot(): RobozQaSnapshot;
  freeze(): void;
  unfreeze(): void;
  resetFrameMetrics(): void;
  activateCheckpoint(): void;
  triggerDamage(): void;
  triggerVictory(): void;
}

declare global {
  interface Window {
    __ROBOZ_QA__?: RobozQaApi;
  }
}

/** Bounded, allocation-light frame sampler used by the browser quality harness. */
export class FrameTimeSampler {
  private readonly samples: number[];
  private count = 0;
  private cursor = 0;

  constructor(private readonly capacity = 600) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new Error('Frame sample capacity must be a positive integer.');
    this.samples = new Array<number>(capacity);
  }

  record(milliseconds: number): void {
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return;
    this.samples[this.cursor] = milliseconds;
    this.cursor = (this.cursor + 1) % this.capacity;
    this.count = Math.min(this.count + 1, this.capacity);
  }

  reset(): void {
    this.count = 0;
    this.cursor = 0;
  }

  snapshot(): FrameTimeReport {
    if (this.count === 0) {
      return { sampleCount: 0, averageMs: 0, medianMs: 0, p95Ms: 0, worstMs: 0, estimatedFps: 0, onePercentLowFps: 0 };
    }

    const currentSamples = this.samples.slice(0, this.count);
    const sorted = [...currentSamples].sort((left, right) => left - right);
    const averageMs = currentSamples.reduce((total, sample) => total + sample, 0) / currentSamples.length;
    const slowFrameCount = Math.max(1, Math.ceil(sorted.length * 0.01));
    const slowFrameAverage = sorted.slice(-slowFrameCount).reduce((total, sample) => total + sample, 0) / slowFrameCount;
    return {
      sampleCount: this.count,
      averageMs: round(averageMs),
      medianMs: round(percentile(sorted, 0.5)),
      p95Ms: round(percentile(sorted, 0.95)),
      worstMs: round(sorted[sorted.length - 1] ?? 0),
      estimatedFps: round(1000 / averageMs),
      onePercentLowFps: round(1000 / slowFrameAverage),
    };
  }
}

export function readRendererInfo(renderer: WebGLRenderer): RendererInfoReport {
  const { render, memory, programs } = renderer.info;
  return {
    frame: render.frame,
    calls: render.calls,
    triangles: render.triangles,
    points: render.points,
    lines: render.lines,
    geometries: memory.geometries,
    textures: memory.textures,
    programs: programs?.length ?? 0,
  };
}

function percentile(sorted: readonly number[], quantile: number): number {
  const lastIndex = sorted.length - 1;
  if (lastIndex <= 0) return sorted[0] ?? 0;
  const position = lastIndex * quantile;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const weight = position - lower;
  return (sorted[lower] ?? 0) * (1 - weight) + (sorted[upper] ?? 0) * weight;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
