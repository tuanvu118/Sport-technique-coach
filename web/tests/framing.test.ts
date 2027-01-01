import { describe, expect, it } from 'vitest';
import { analyze } from '../src/core/analyze';
import { framingProblem } from '../src/core/measure';
import { clip, DIG_LOW, DIG_TOP, PASS_END, PASS_START, READY, type Pose } from '../src/core/reference';
import type { ExerciseId, Frame } from '../src/core/types';

const YAWS = [30, 45, 60, 75, 90, 105, 120, -45, -90, -120];
const withoutLowerLegs = (frames: Frame[]) => frames.map((f) => ({
  ...f, image: f.image.map((p, i) => (i >= 27 ? { ...p, visibility: 0 } : p)),
}));
const CASES: [ExerciseId, Pose, Pose][] = [
  ['volleyball_ready', READY, READY], ['volleyball_forearm', DIG_LOW, DIG_TOP], ['basketball_chest', PASS_START, PASS_END],
];

describe('lower legs out of the picture', () => {
  it.each(YAWS)('gives no score, and does not call bent knees straight, at yaw %i', (yaw) => {
    for (const [id, a, b] of CASES) {
      const result = analyze(withoutLowerLegs(clip(a, b, yaw)), id);
      expect(result.status).toBe('insufficient');
      expect(result.score).toBeNull();
      expect(result.reason).toContain('hai chân');
      expect(result.criteria.find((c) => c.id === 'knee')!.verdict).toBe('unclear');
    }
  });
  it.each(YAWS)('still notices upright thighs at yaw %i', (yaw) => {
    for (const [id, a, b] of CASES.slice(0, 2)) {
      const straight = { knee: 176, stagger: 0.02 };
      const knee = analyze(withoutLowerLegs(clip({ ...a, ...straight }, { ...b, ...straight }, yaw)), id).criteria.find((c) => c.id === 'knee')!;
      expect(knee.verdict).toBe('fail');
      expect(knee.measured).toContain('thẳng đứng');
    }
  });
  it('tells the person how to get into the picture', () => {
    const [f] = clip(READY, READY, 90);
    expect(framingProblem(f)).toBeNull();
    expect(framingProblem(withoutLowerLegs([f])[0])).toContain('bàn chân');
    expect(framingProblem(null)).toContain('Chưa thấy người');
  });
});
