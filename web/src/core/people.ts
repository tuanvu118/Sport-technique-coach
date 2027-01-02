import { analyze } from './analyze';
import { framingProblem, LM } from './measure';
import type { ExerciseId, Frame } from './types';

/** Distances are in trunk lengths of the person followed, so they work at any distance from the camera. */
const REACH = 0.8;
const REACH_PER_LOST_SECOND = 0.4;
const MAX_REACH = 1.6;
const SCALE = Math.log(1.6);
const FOLLOW = 0.12;
const HAND_UP_SECONDS = 0.4;
const FORGET_CHOICE_AFTER = 3;
const MANY_SECONDS = 0.8;
/** Somebody standing still is not found in every picture. */
const FORGET_MANY_AFTER = 2;

type Body = { x: number; y: number; trunk: number; height: number };

function bodyOf({ image }: Frame): Body | null {
  const seen = (ids: readonly number[]) => Math.max(...ids.map((i) => image[i].visibility)) >= 0.5;
  if (!seen(LM.shoulder) || !seen(LM.hip)) return null;
  const mid = ([a, b]: readonly number[]) => [(image[a].x + image[b].x) / 2, (image[a].y + image[b].y) / 2];
  const [sx, sy] = mid(LM.shoulder), [x, y] = mid(LM.hip);
  const trunk = Math.hypot(sx - x, sy - y);
  const ys = image.filter((p) => p.visibility >= 0.5).map((p) => p.y);
  return trunk < 0.02 ? null : { x, y, trunk, height: Math.max(...ys) - Math.min(...ys) };
}

/** Cost of `to` being the same person as `from`, or null when that is not possible. */
function match(from: Body, to: Body, reach: number): number | null {
  const distance = Math.hypot(from.x - to.x, from.y - to.y) / from.trunk;
  const scale = Math.abs(Math.log(to.trunk / from.trunk));
  return distance <= reach && scale <= SCALE ? distance + scale : null;
}

const surest = (f: Frame) => f.image.reduce((sum, p) => sum + p.visibility, 0);

/** The model sometimes finds one person twice; keeps the surer of two bodies in the same place. */
export function distinct(people: Frame[]): Frame[] {
  const kept: { frame: Frame; body: Body }[] = [];
  for (const frame of [...people].sort((a, b) => surest(b) - surest(a))) {
    const body = bodyOf(frame);
    if (body && !kept.some((k) => (match(k.body, body, 0.3) ?? 1) < 0.5)) kept.push({ frame, body });
  }
  return kept.map((k) => k.frame);
}

/** Part of the picture, in the units of `Frame.image` (the height of the picture is 1). */
export type Area = { x: number; y: number; w: number; h: number };
/** An area to search, and the strip of it where the hips of somebody found must be to count. */
export type Window = Area & { along: 'x' | 'y'; from: number; to: number };

/**
 * The model was made for one person and misses most of a group. Overlapping squares along the long side each show it
 * fewer and larger people. Every person belongs to the square they are most central in, so nobody is cut or found twice.
 */
export function searchWindows(aspect: number): Window[] {
  const side = Math.min(aspect, 1), long = Math.max(aspect, 1), step = (long - side) / 2;
  const along = aspect >= 1 ? 'x' : 'y';
  if (step < 0.1 * side) return [{ x: 0, y: 0, w: aspect, h: 1, along, from: -Infinity, to: Infinity }];
  return [0, 1, 2].map((i) => {
    const at = i * step, middle = at + side / 2;
    return {
      x: along === 'x' ? at : 0, y: along === 'y' ? at : 0, w: side, h: side, along,
      from: i === 0 ? -Infinity : middle - step / 2, to: i === 2 ? Infinity : middle + step / 2,
    };
  });
}

export function belongs(frame: Frame, window: Window): boolean {
  const body = bodyOf(frame);
  return !!body && body[window.along] >= window.from && body[window.along] < window.to;
}

/** The part of the picture around one person, with room for arms, steps and bending. */
function areaOf(body: Body, aspect: number): Area {
  const size = Math.max(body.height, 3.2 * body.trunk);
  const w = Math.min(aspect, 1.4 * size), h = Math.min(1, 1.5 * size);
  const inside = (middle: number, length: number, total: number) => Math.min(total - length, Math.max(0, middle - length / 2));
  return { x: inside(body.x, w, aspect), y: inside(body.y, h, 1), w, h };
}

/** Keeps the area still, because the model follows a person from picture to picture, until they near its side. */
export function createArea(aspect: number) {
  let area: Area | null = null;
  return (body: Body): Area => {
    if (!area || Math.abs(body.x - area.x - area.w / 2) > 0.2 * area.w || Math.abs(body.y - area.y - area.h / 2) > 0.2 * area.h) {
      const next = areaOf(body, aspect);
      // Against the border of the picture the person is never in the middle; do not move for nothing.
      if (!area || Math.hypot(next.x - area.x, next.y - area.y) > 0.05) area = next;
    }
    return area;
  };
}

/** One wrist clearly above the head. Both hands up is more likely part of an exercise or a stretch. */
export function handRaised(frame: Frame): boolean {
  const body = bodyOf(frame);
  if (!body) return false;
  const up = LM.wrist.filter((i) => frame.image[i].visibility >= 0.5 && frame.image[i].y < frame.image[LM.nose].y - 0.15 * body.trunk);
  return up.length === 1;
}

/** Follows the person who exercises and ignores everybody else. */
export function createFollower() {
  let anchor: Body | null = null;
  let lastSeen = -Infinity;
  let chosenByPerson = false;
  let manySince: number | null = null;
  let lastMany = -Infinity;
  let raising: { body: Body; since: number } | null = null;

  const take = (body: Body, time: number) => { anchor = body; lastSeen = time; };
  const nearest = (from: Body, people: { frame: Frame; body: Body }[], reach: number) => people
    .map((p) => ({ ...p, cost: match(from, p.body, reach) }))
    .filter((p) => p.cost !== null).sort((a, b) => a.cost! - b.cost!)[0];

  return {
    chosenByPerson: () => chosenByPerson,
    /** Where the person followed is now. */
    body: () => anchor,
    many: (time: number) => manySince !== null && time - manySince >= MANY_SECONDS && time - lastMany < FORGET_MANY_AFTER,

    /** Picks the person at this point of the picture (in the units of `Frame.image`). */
    choose(point: { x: number; y: number }, people: Frame[], time: number): boolean {
      const hit = people.flatMap((frame) => {
        const body = bodyOf(frame);
        return body ? [{ body, far: Math.abs(point.x - body.x) / body.trunk + Math.max(0, Math.abs(point.y - body.y) / body.trunk - 1.8) }] : [];
      }).filter((p) => p.far < 1).sort((a, b) => a.far - b.far)[0];
      if (!hit) return false;
      take(hit.body, time);
      chosenByPerson = true;
      return true;
    },

    /**
     * The person to grade in this picture, or null when they are not seen. Until `locked`, somebody can take over by
     * raising a hand, and without a choice the most complete, largest and most central person is taken.
     * Once locked it never moves on to another person. Times in seconds.
     */
    follow(frames: Frame[], time: number, aspect: number, locked: boolean): Frame | null {
      const people = frames.flatMap((frame) => { const body = bodyOf(frame); return body ? [{ frame, body }] : []; });
      if (time - lastMany >= FORGET_MANY_AFTER) manySince = null;
      if (people.length > 1) { manySince ??= time; lastMany = time; }

      if (!locked) {
        const hand = people.find((p) => handRaised(p.frame) && (!raising || match(raising.body, p.body, REACH) !== null))
          ?? people.find((p) => handRaised(p.frame));
        if (!hand) raising = null;
        else if (!raising || match(raising.body, hand.body, REACH) === null) raising = { body: hand.body, since: time };
        else if (time - raising.since >= HAND_UP_SECONDS) { take(hand.body, time); chosenByPerson = people.length > 1 || chosenByPerson; }
        if (chosenByPerson && time - lastSeen > FORGET_CHOICE_AFTER) chosenByPerson = false;
        if (!chosenByPerson) {
          const score = (p: { frame: Frame; body: Body }) => (framingProblem(p.frame) ? 0 : 1) + p.body.height
            + 0.6 * (1 - Math.abs(p.body.x - aspect / 2) / (aspect / 2))
            + (anchor && match(anchor, p.body, REACH) !== null ? 0.3 : 0);
          const best = [...people].sort((a, b) => score(b) - score(a))[0];
          if (best) take(best.body, time);
          return best?.frame ?? null;
        }
      }
      if (!anchor) return null;
      const found = nearest(anchor, people, Math.min(MAX_REACH, REACH + REACH_PER_LOST_SECOND * Math.max(0, time - lastSeen)));
      if (!found) return null;
      // The anchor moves slowly: somebody exercising stays in place, somebody walking past does not pull it along.
      const ease = (from: number, to: number) => from + (to - from) * FOLLOW;
      take({
        x: ease(anchor.x, found.body.x), y: ease(anchor.y, found.body.y),
        trunk: ease(anchor.trunk, found.body.trunk), height: found.body.height,
      }, time);
      return found.frame;
    },
  };
}

/** Finds who exercises in a finished video: the person with the most repetitions, then the best visible one. */
export function pickPerson(samples: Frame[][], id: ExerciseId): { frames: Frame[]; many: boolean } {
  const largest = (people: Frame[]) => people.reduce((a, b) => ((bodyOf(b)?.height ?? 0) > (bodyOf(a)?.height ?? 0) ? b : a));
  const filled = samples.filter((s) => s.length);
  if (filled.filter((s) => s.length > 1).length * 10 < filled.length) return { frames: filled.map(largest), many: false };

  const tracks: { frames: Frame[]; body: Body; height: number }[] = [];
  for (const people of filled) {
    const free = new Set(tracks);
    for (const frame of people) {
      const body = bodyOf(frame);
      if (!body) continue;
      const best = [...free].map((t) => ({
        t, cost: match(t.body, body, Math.min(MAX_REACH, REACH + REACH_PER_LOST_SECOND * (frame.time - t.frames[t.frames.length - 1].time))),
      })).filter((c) => c.cost !== null).sort((a, b) => a.cost! - b.cost!)[0];
      if (!best) { tracks.push({ frames: [frame], body, height: body.height }); continue; }
      free.delete(best.t);
      best.t.frames.push(frame);
      best.t.body = body;
      best.t.height += body.height;
    }
  }
  const ranked = tracks.filter((t) => t.frames.length * 4 >= filled.length).map((t) => {
    const result = analyze(t.frames, id);
    const passed = result.criteria.filter((c) => c.verdict === 'pass').length;
    return { t, rank: [result.status === 'ok' ? 1 : 0, result.repetitions, id === 'volleyball_ready' ? passed : 0, t.height] };
  }).sort((a, b) => { const i = a.rank.findIndex((v, k) => v !== b.rank[k]); return i < 0 ? 0 : b.rank[i] - a.rank[i]; });
  return ranked.length ? { frames: ranked[0].t.frames, many: true } : { frames: filled.map(largest), many: true };
}

/** For a second, closer look at the person picked: where they were at a given moment. */
export function guideTo(picked: Frame[], aspect: number) {
  const area = createArea(aspect);
  const known = picked.flatMap((frame) => { const body = bodyOf(frame); return body ? [{ time: frame.time, body }] : []; });
  const at = (time: number) => known.reduce((a, b) => (Math.abs(b.time - time) < Math.abs(a.time - time) ? b : a)).body;
  return {
    area: (time: number) => area(at(time)),
    find: (people: Frame[], time: number): Frame | null => people
      .map((frame) => { const body = bodyOf(frame); return { frame, cost: body && match(at(time), body, REACH) }; })
      .filter((p) => p.cost !== null).sort((a, b) => a.cost! - b.cost!)[0]?.frame ?? null,
  };
}
