import { describe, expect, it } from 'vitest';
import { FrameTimeSampler } from './qualityProbe';

describe('FrameTimeSampler', () => {
  it('reports stable frame percentiles and ignores invalid samples', () => {
    const sampler = new FrameTimeSampler(4);
    sampler.record(Number.NaN);
    sampler.record(-1);
    [10, 20, 30, 40].forEach((sample) => sampler.record(sample));

    expect(sampler.snapshot()).toEqual({
      sampleCount: 4,
      averageMs: 25,
      medianMs: 25,
      p95Ms: 38.5,
      worstMs: 40,
      estimatedFps: 40,
      onePercentLowFps: 25,
    });
  });

  it('keeps only the configured rolling window and can reset it', () => {
    const sampler = new FrameTimeSampler(2);
    sampler.record(10);
    sampler.record(20);
    sampler.record(40);
    expect(sampler.snapshot().averageMs).toBe(30);

    sampler.reset();
    expect(sampler.snapshot().sampleCount).toBe(0);
  });
});
