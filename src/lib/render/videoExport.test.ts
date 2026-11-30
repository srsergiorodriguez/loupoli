import { describe, expect, it } from 'vitest';
import { MAX_VIDEO_FRAMES, planVideoLoops } from './videoExport';

describe('video loop planning', () => {
  it('repeats short source ranges', () => {
    const plan = planVideoLoops(48, 3);
    expect(plan.repeats).toBe(3);
    expect(plan.outputFrames).toBe(144);
    expect(plan.limited).toBe(false);
  });

  it('clamps repeats to the output-frame budget', () => {
    const plan = planVideoLoops(700, 20);
    expect(plan.repeats).toBe(1);
    expect(plan.outputFrames).toBe(700);
    expect(plan.limited).toBe(true);
  });

  it('never plans more than the hard output cap', () => {
    for (const source of [1, 48, 600, 1200]) {
      const plan = planVideoLoops(source, 20);
      expect(plan.outputFrames).toBeLessThanOrEqual(MAX_VIDEO_FRAMES);
      expect(plan.sourceFrames).toBe(source);
    }
  });
});
