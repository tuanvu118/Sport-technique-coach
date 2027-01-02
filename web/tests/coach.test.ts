import { describe, expect, it } from 'vitest';
import { analyze } from '../src/core/analyze';
import { createCoach, introduction, summary } from '../src/core/coach';
import { speakingTime } from '../src/core/recordings';
import { EXERCISES, exerciseById } from '../src/core/exercises';
import { DIG_LOW, DIG_TOP, frame, mix, PASS_END, PASS_START, READY, type Pose } from '../src/core/reference';
import type { ExerciseId, Frame } from '../src/core/types';

/** Plays 20 s at 12 fps the way the camera view does; each repetition lasts 2.5 s. */
function session(id: ExerciseId, poses: (time: number) => [Pose, Pose]) {
  const coach = createCoach(exerciseById(id)!, 0);
  const frames: Frame[] = [];
  const said: { at: number; text: string }[] = [];
  for (let i = 1; i <= 240; i += 1) {
    const time = i / 12;
    const [low, high] = poses(time);
    frames.push(frame(mix(low, high, (1 - Math.cos((time / 2.5) * 2 * Math.PI)) / 2), 90, time));
    if (i % 7) continue;
    const text = coach.next(analyze(frames, id, true), time * 1000);
    if (text) said.push({ at: time * 1000, text });
  }
  return { said, all: said.map((s) => s.text).join(' | '), frames };
}
const neverOverlaps = (said: { at: number; text: string }[]) =>
  said.every((s, i) => !i || s.at >= said[i - 1].at + speakingTime(said[i - 1].text));

describe('spoken coach', () => {
  it('fits the introduction in the 10 second countdown', () => {
    for (const e of EXERCISES) expect(speakingTime(introduction(e))).toBeLessThan(9500);
  });
  it('counts and praises correct repetitions', () => {
    for (const [id, a, b] of [['volleyball_forearm', DIG_LOW, DIG_TOP], ['basketball_chest', PASS_START, PASS_END]] as const) {
      const { said, all } = session(id, () => [a, b]);
      expect(all).toMatch(/Một\. Tốt!.*Hai\. Tốt!.*Ba\. Tốt!/);
      expect(all).not.toMatch(/gập|thẳng|Chưa/);
      expect(neverOverlaps(said)).toBe(true);
    }
  });
  it('names a mistake, then says when it has been corrected', () => {
    const { said, all } = session('volleyball_forearm', (t) => {
      const elbow = t < 7.5 ? 120 : 172;
      return [{ ...DIG_LOW, elbow }, { ...DIG_TOP, elbow }];
    });
    expect(all).toMatch(/Khuỷu tay bị gập.*Tốt\. Hai tay duỗi thẳng đã đúng/);
    // The arms are straight from 7.5 s on, so the third peak at 8.75 s and later ones must not be corrected.
    expect(said.filter((s) => s.at > 9000 && s.text.includes('bị gập'))).toEqual([]);
    expect(said.find((s) => s.text.includes('đã đúng'))!.at).toBeLessThan(10500);
    expect(neverOverlaps(said)).toBe(true);
  });
  it('asks for movement instead of correcting somebody who has not started', () => {
    for (const [id, pose] of [['volleyball_forearm', DIG_LOW], ['basketball_chest', PASS_START]] as const) {
      const { said } = session(id, () => [pose, pose]);
      expect(said.length).toBeGreaterThan(0);
      for (const s of said) expect(s.text).toMatch(/^Chưa thấy/);
    }
  });
  it('encourages a correct still pose without counting', () => {
    const { all } = session('volleyball_ready', () => [READY, READY]);
    expect(all).toContain('Tốt, tiếp tục giữ yên.');
    expect(all).not.toMatch(/Một|Chưa/);
  });
  it('suggests standing diagonally only for what is hidden side-on', () => {
    const ending = (id: ExerciseId, a: Pose, b: Pose) => summary(analyze(session(id, () => [a, b]).frames, id));
    expect(ending('volleyball_forearm', DIG_LOW, DIG_TOP)).toMatch(/Hai bàn tay chắp lại, .*đứng chéo 45 độ/);
    expect(ending('volleyball_ready', READY, READY)).toMatch(/Hai chân rộng bằng vai, .*đứng chéo 45 độ/);
    expect(ending('basketball_chest', PASS_START, PASS_END)).not.toContain('đứng chéo');
  });
  it('ends with the score and at most two corrections', () => {
    const bad = analyze(session('volleyball_forearm', () => [{ ...DIG_LOW, elbow: 120, knee: 170 }, { ...DIG_TOP, elbow: 120, knee: 170 }]).frames, 'volleyball_forearm');
    expect(summary(bad)).toMatch(/Bạn đạt \d+ phần trăm\. Cần sửa: .*Khuỷu tay bị gập/);
    expect(summary(analyze(session('volleyball_ready', () => [READY, READY]).frames, 'volleyball_ready'))).toContain('100 phần trăm. Không thấy lỗi cần sửa.');
    expect(summary(analyze([], 'volleyball_ready'))).toMatch(/^Chưa chấm được\. Không thấy rõ toàn thân/);
  });
});
