import { describe, expect, it } from 'vitest';
import { analyze } from '../src/core/analyze';
import { belongs, createArea, createFollower, distinct, guideTo, handRaised, pickPerson, searchWindows } from '../src/core/people';
import { DIG_LOW, DIG_TOP, frame, mix, READY, type Pose } from '../src/core/reference';
import type { ExerciseId, Frame } from '../src/core/types';

const ASPECT = 16 / 9, FPS = 12;
const STANDING: Pose = { ...READY, knee: 176, lean: 2, elbow: 170, armPitch: -80, stagger: 0.02 };
const wave = (t: number) => (1 - Math.cos((t / 2.5) * 2 * Math.PI)) / 2;
const digging = (t: number) => frame(mix(DIG_LOW, DIG_TOP, wave(t)), 90, t);
const idle = (t: number) => frame(STANDING, 90, t);

/** Puts a body with its hips at (x, y); `size` is the height of an upright person as a share of the picture. */
function at(f: Frame, x: number, size = 0.7, y = 0.55): Frame {
  const k = size / 1.75, hx = (f.image[23].x + f.image[24].x) / 2, hy = (f.image[23].y + f.image[24].y) / 2;
  return { ...f, image: f.image.map((p) => ({ ...p, x: x + (p.x - hx) * k, y: y + (p.y - hy) * k })) };
}
function handUp(f: Frame): Frame {
  const nose = f.image[0];
  return { ...f, image: f.image.map((p, i) => (i === 15 ? { ...p, x: nose.x, y: nose.y - 0.12 } : p)) };
}
const middle = (f: Frame) => (f.image[23].x + f.image[24].x) / 2;
const times = (from: number, to: number) => Array.from({ length: Math.round((to - from) * FPS) }, (_, i) => from + i / FPS);

describe('several people in the picture', () => {
  it('opens on a crowd: the raised hand decides, and the lock stays on that person', () => {
    const follower = createFollower();
    const crowd = (t: number, me: Frame) => [at(idle(t), 0.89, 0.85), at(me, 1.5, 0.6), at(idle(t), 0.3, 0.7)];
    for (const t of times(0, 1.5)) expect(middle(follower.follow(crowd(t, idle(t)), t, ASPECT, false)!)).toBeCloseTo(0.89);
    expect(follower.many(1.4)).toBe(true);
    expect(follower.chosenByPerson()).toBe(false);
    for (const t of times(1.5, 2.3)) follower.follow(crowd(t, handUp(idle(t))), t, ASPECT, false);
    expect(follower.chosenByPerson()).toBe(true);
    const graded: Frame[] = [];
    for (const t of times(2.3, 14)) {
      // Everybody else raises a hand later; after the lock that must change nothing.
      const others = crowd(t, digging(t)).map((f, i) => (i !== 1 && t > 6 ? handUp(f) : f));
      const mine = follower.follow(others, t, ASPECT, t > 4)!;
      expect(middle(mine)).toBeCloseTo(1.5);
      if (t > 4) graded.push(mine);
    }
    const alone = analyze(times(2.3, 14).filter((t) => t > 4).map(digging), 'volleyball_forearm');
    const inCrowd = analyze(graded, 'volleyball_forearm');
    expect([inCrowd.score, inCrowd.repetitions]).toEqual([alone.score, alone.repetitions]);
  });

  it('takes the central, complete person when nobody raises a hand', () => {
    const t = 0, cut = at(idle(t), 0.9, 1.1, 0.8);
    cut.image = cut.image.map((p) => (p.y > 1 ? { ...p, visibility: 0 } : p));
    expect(middle(createFollower().follow([cut, at(idle(t), 1.0, 0.6), at(idle(t), 0.2, 0.6)], t, ASPECT, false)!)).toBeCloseTo(1.0);
  });

  it('lets somebody touch a person to pick them', () => {
    const follower = createFollower(), people = [at(idle(0), 0.9), at(idle(0), 1.5)];
    follower.follow(people, 0, ASPECT, false);
    expect(follower.choose({ x: 1.48, y: 0.3 }, people, 0)).toBe(true);
    expect(middle(follower.follow(people, 0.1, ASPECT, false)!)).toBeCloseTo(1.5);
    expect(follower.choose({ x: 0.3, y: 0.5 }, people, 0.1)).toBe(false);
  });

  it.each([1, -1])('ignores somebody who walks past and hides the person for a moment (direction %i)', (way) => {
    const follower = createFollower();
    follower.follow([at(digging(0), 0.9)], 0, ASPECT, false);
    let wrong = 0, missed = 0;
    for (const t of times(0.1, 10)) {
      const x = 0.9 + way * (t - 5) * 0.45;
      const hidden = Math.abs(x - 0.9) < 0.12;
      const mine = follower.follow([at(idle(t), x, 0.8), ...(hidden ? [] : [at(digging(t), 0.9)])], t, ASPECT, true);
      if (!mine) missed += 1;
      else if (Math.abs(middle(mine) - 0.9) > 0.13) wrong += 1;
    }
    expect(wrong).toBe(0);
    expect(missed).toBeLessThan(5);
  });

  it('does not grade a bystander after the person has left', () => {
    const follower = createFollower();
    follower.follow([at(digging(0), 0.9), at(idle(0), 1.5)], 0, ASPECT, false);
    follower.follow([at(digging(0.1), 0.9), at(idle(0.1), 1.5)], 0.1, ASPECT, true);
    for (const t of times(0.2, 8)) expect(follower.follow([at(idle(t), 1.5)], t, ASPECT, true)).toBeNull();
  });

  it('follows a long step forward', () => {
    const follower = createFollower();
    follower.follow([at(digging(0), 0.8)], 0, ASPECT, false);
    for (const t of times(0.1, 3)) expect(follower.follow([at(digging(t), 0.8 + 0.2 * Math.min(1, t / 0.6))], t, ASPECT, true)).not.toBeNull();
  });

  it('drops a second skeleton of the same body but keeps two people side by side', () => {
    const one = at(idle(0), 0.9), twin = at(idle(0), 0.91);
    expect(distinct([one, twin])).toHaveLength(1);
    expect(distinct([one, at(idle(0), 1.1)])).toHaveLength(2);
  });

  it('takes one hand above the head, not an exercise, as the sign', () => {
    expect(handRaised(at(handUp(idle(0)), 0.9))).toBe(true);
    for (const t of times(0, 3)) expect(handRaised(at(digging(t), 0.9))).toBe(false);
    expect(handRaised(at(frame(READY, 90, 0), 0.9))).toBe(false);
  });
});

describe('uploaded video', () => {
  it('grades the one who exercises, even when others are larger and central', () => {
    for (const [id, doing] of [['volleyball_forearm', digging], ['volleyball_ready', (t: number) => frame(READY, 90, t)]] as [ExerciseId, (t: number) => Frame][]) {
      const picked = pickPerson(times(0, 8).map((t) => [at(idle(t), 0.89, 0.9), at(doing(t), 1.45, 0.6), at(idle(t), 0.3, 0.7)]), id);
      expect(picked.many).toBe(true);
      expect(picked.frames.every((f) => Math.abs(middle(f) - 1.45) < 0.01)).toBe(true);
      expect(analyze(picked.frames, id).status).toBe('ok');
    }
  });
  it('keeps every picture of a single person who moves around', () => {
    const picked = pickPerson(times(0, 8).map((t) => [at(digging(t), 0.3 + t * 0.15)]), 'volleyball_forearm');
    expect(picked).toMatchObject({ many: false });
    expect(picked.frames).toHaveLength(96);
  });
});

describe('looking at parts of the picture', () => {
  it.each([16 / 9, 4 / 3, 1, 3 / 4, 9 / 16])('finds everybody exactly once (aspect %f)', (aspect) => {
    const windows = searchWindows(aspect);
    for (const w of windows) {
      expect(Math.min(w.x, w.y)).toBeGreaterThanOrEqual(0);
      expect(w.x + w.w).toBeLessThanOrEqual(aspect + 1e-9);
      expect(w.y + w.h).toBeLessThanOrEqual(1 + 1e-9);
    }
    for (let x = 0.01; x < aspect; x += 0.03) for (let y = 0.1; y < 1; y += 0.05) {
      const owners = windows.filter((w) => belongs(at(idle(0), x, 0.5, y), w));
      expect(owners).toHaveLength(1);
      expect(x).toBeGreaterThanOrEqual(owners[0].x - 1e-9);
      expect(x).toBeLessThanOrEqual(owners[0].x + owners[0].w + 1e-9);
    }
  });

  it.each([[16 / 9, 0.3], [16 / 9, 0.9], [9 / 16, 0.28]])('keeps the whole exercise inside a still area (aspect %f, x %f)', (aspect, x) => {
    const follower = createFollower(), area = createArea(aspect);
    follower.follow([at(digging(0), x, 0.5)], 0, aspect, false);
    const seen = new Set<string>();
    for (const t of times(0.1, 8)) {
      const f = at(digging(t), x, 0.5), a = area(follower.body()!);
      for (const p of f.image) {
        if (p.x < 0 || p.x > aspect) continue;
        expect(p.x).toBeGreaterThanOrEqual(a.x); expect(p.x).toBeLessThanOrEqual(a.x + a.w);
        expect(p.y).toBeGreaterThanOrEqual(a.y); expect(p.y).toBeLessThanOrEqual(a.y + a.h);
      }
      seen.add(JSON.stringify(a));
      follower.follow([f], t, aspect, true);
    }
    expect(seen.size).toBe(1);
  });

  it('moves the area along with somebody who walks', () => {
    const follower = createFollower(), area = createArea(ASPECT);
    follower.follow([at(idle(0), 0.4, 0.5)], 0, ASPECT, false);
    for (const t of times(0.1, 8)) {
      const x = 0.4 + 0.12 * t, a = area(follower.body()!);
      expect(x).toBeGreaterThan(a.x + 0.1); expect(x).toBeLessThan(a.x + a.w - 0.1);
      expect(follower.follow([at(idle(t), x, 0.5)], t, ASPECT, true)).not.toBeNull();
    }
  });

  it('still knows about the group when the others are missed now and then', () => {
    const follower = createFollower();
    const group = (t: number, n: number) => follower.follow([at(idle(t), 0.9), at(idle(t), 1.5)].slice(0, n), t, ASPECT, false);
    for (const t of times(0, 3)) group(t, Math.floor(t * 2) % 2 ? 1 : 2);
    expect(follower.many(3)).toBe(true);
    for (const t of times(3, 6)) group(t, 1);
    expect(follower.many(6)).toBe(false);
  });

  it('takes a second look at the same person of an uploaded group', () => {
    const coarse = Array.from({ length: 48 }, (_, i) => i / 6).map((t) => [at(idle(t), 0.5, 0.7), at(digging(t), 1.2, 0.6)]);
    const guide = guideTo(pickPerson(coarse, 'volleyball_forearm').frames, ASPECT);
    for (const t of times(0, 8)) expect(middle(guide.find([at(idle(t), 0.5, 0.7), at(digging(t), 1.2, 0.6)], t)!)).toBeCloseTo(1.2);
    expect(guide.find([at(idle(1), 0.5, 0.7)], 1)).toBeNull();
  });
});
