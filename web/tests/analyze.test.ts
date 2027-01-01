import { describe, expect, it } from 'vitest';
import { analyze, findSwings } from '../src/core/analyze';
import { measure } from '../src/core/measure';
import type { ExerciseId, Point } from '../src/core/types';
import figure8 from './fixtures/chest-pass-figure-8.json';
import { clip, DIG_LOW, DIG_TOP, frame, PASS_END, PASS_START, READY, type Pose } from '../src/core/reference';

const correct: Record<ExerciseId, [Pose, Pose]> = {
  volleyball_ready: [READY, READY],
  volleyball_forearm: [DIG_LOW, DIG_TOP],
  basketball_chest: [PASS_START, PASS_END],
};
const SIDES = [60, 75, 90, 105, 120, -60, -75, -90, -105, -120];
const OBLIQUE = [30, 45, 135, 150, -30, -45, -135, -150];
const failed = (id: ExerciseId, a: Pose, b: Pose, yaw: number) =>
  analyze(clip(a, b, yaw), id).criteria.filter((c) => c.verdict === 'fail').map((c) => c.id);

describe('measurements', () => {
  it.each([...SIDES, ...OBLIQUE])('recovers joint angles at yaw %i', (yaw) => {
    const m = measure(frame(READY, yaw, 0))!;
    expect(m.knee).toBeGreaterThan(104);
    expect(m.knee).toBeLessThan(118);
    expect(m.lean).toBeGreaterThan(17);
    expect(m.lean).toBeLessThan(28);
    expect(m.reach).toBeGreaterThan(0);
  });
  it('rejects broken or hidden bodies', () => {
    const f = frame(READY, 90, 0);
    expect(measure({ ...f, image: f.image.slice(1) })).toBeNull();
    expect(measure({ ...f, image: f.image.map((p) => ({ ...p, visibility: 0.1 })) })).toBeNull();
    expect(measure({ ...f, world: f.world.map((p) => ({ ...p, x: NaN })) })).toBeNull();
  });
});

describe('correct technique passes from every side and oblique angle', () => {
  for (const [id, [a, b]] of Object.entries(correct) as [ExerciseId, [Pose, Pose]][]) {
    it.each([...SIDES, ...OBLIQUE])(`${id} at yaw %i`, (yaw) => {
      const result = analyze(clip(a, b, yaw), id);
      expect(result.status).toBe('ok');
      expect(result.criteria.filter((c) => c.verdict === 'fail')).toEqual([]);
      if (id !== 'volleyball_ready') expect(result.repetitions).toBe(3);
    });
  }
});

describe('each mistake is reported by its own criterion', () => {
  const both = (id: ExerciseId, change: Partial<Pose>) => correct[id].map((p) => ({ ...p, ...change })) as [Pose, Pose];
  const cases: [ExerciseId, string, Partial<Pose>][] = [
    ['volleyball_ready', 'knee', { knee: 165 }],
    ['volleyball_ready', 'knee', { knee: 65 }],
    ['volleyball_ready', 'lean', { lean: -5 }],
    ['volleyball_ready', 'stagger', { stagger: 0 }],
    ['volleyball_forearm', 'elbow', { elbow: 120 }],
    ['volleyball_forearm', 'knee', { knee: 165 }],
    ['volleyball_forearm', 'stagger', { stagger: 0 }],
    ['basketball_chest', 'knee', { knee: 176 }],
    ['basketball_chest', 'weight', { hipForward: 0 }],
  ];
  it.each(cases)('%s: %s', (id, criterion, change) => {
    for (const yaw of [90, -90, 78]) expect(failed(id, ...both(id, change), yaw)).toContain(criterion);
  });
  it('flags an arm swing that is too high and a pass that does not extend', () => {
    expect(failed('volleyball_forearm', DIG_LOW, { ...DIG_TOP, armPitch: 50 }, 90)).toContain('pitch');
    expect(failed('basketball_chest', PASS_START, { ...PASS_END, elbow: 130 }, 90)).toContain('elbow');
  });
});

describe('refusals', () => {
  it('does not grade knees from the front and asks for a side view', () => {
    const result = analyze(clip(READY, READY, 0), 'volleyball_ready');
    expect(result).toMatchObject({ status: 'insufficient', score: null });
    const knee = result.criteria.find((c) => c.id === 'knee')!;
    expect(knee.verdict).toBe('unclear');
    expect(knee.advice).toContain('quay ngang');
  });
  it('refuses an empty clip, a hidden body, and a chest pass without movement', () => {
    expect(analyze([], 'volleyball_ready').status).toBe('insufficient');
    const hidden = clip(READY, READY, 90).map((f) => ({ ...f, image: f.image.map((p) => ({ ...p, visibility: 0 })) }));
    expect(analyze(hidden, 'volleyball_ready').status).toBe('insufficient');
    expect(analyze(clip(PASS_START, PASS_START, 90), 'basketball_chest').status).toBe('insufficient');
  });
  it('grades the crouch, not the standing before it', () => {
    const standing = { ...READY, knee: 175, lean: 0 };
    const frames = Array.from({ length: 72 }, (_, i) => frame(i < 42 ? standing : READY, 90, i / 12));
    expect(analyze(frames, 'volleyball_ready').criteria.find((c) => c.id === 'knee')!.verdict).toBe('pass');
  });
});

it('finds swings and ignores small wobble', () => {
  const values = [0, 0.05, 0, 0.5, 1, 0.95, 1, 0.4, 0, 0.1, 0.9].map((value, time) => ({ time, value }));
  expect(findSwings(values, 0.3)).toEqual([{ low: 2, high: 4 }, { low: 8, high: 10 }]);
});

it('stays stable with 1.5 cm landmark noise', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [id, [a, b]] of Object.entries(correct) as [ExerciseId, [Pose, Pose]][]) {
    const result = analyze(clip(a, b, 85, 4, 0.015, random), id);
    expect(result.criteria.filter((c) => c.verdict === 'fail').map((c) => c.id)).toEqual([]);
  }
});

it('passes the chest pass drawn in the textbook (figure 8), read by the real pose model', () => {
  const unpack = (rows: number[][]): Point[] => rows.map(([x, y, z, visibility]) => ({ x, y, z, visibility }));
  const poses = figure8.map((f) => ({ image: unpack(f.image), world: unpack(f.world) }));
  const frames = [0, 1].flatMap((rep) => poses.flatMap((pose, i) =>
    [0, 1, 2, 3].map((k) => ({ ...pose, time: (rep * poses.length * 4 + i * 4 + k) / 12 }))));
  const result = analyze(frames, 'basketball_chest');
  expect(result.view).toBe('side');
  expect(result.repetitions).toBe(2);
  expect(result.criteria.filter((c) => c.verdict !== 'pass')).toEqual([]);
});
