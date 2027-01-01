import type { Frame, Point, View } from './types';

export const LM = {
  nose: 0, shoulder: [11, 12], elbow: [13, 14], wrist: [15, 16], hip: [23, 24],
  knee: [25, 26], ankle: [27, 28], heel: [29, 30], toe: [31, 32],
} as const;

const MIN_VISIBILITY = 0.5;
const SIDE_FROM = 55;
const FRONT_BELOW = 25;
/** Usual adult proportion of foot length to shoulder-to-hip length. */
const FOOT_PER_TRUNK = 0.52;

export type Measures = {
  time: number;
  /** 0 = facing or back to the camera, 90 = exact side view. */
  yaw: number;
  facesCamera: boolean;
  knee: number | null;
  /** Thigh tilt from vertical, degrees. Known even when the lower legs are out of the picture. */
  thigh: number | null;
  elbow: number | null;
  /** Forward trunk lean from vertical, degrees. */
  lean: number | null;
  /** Shoulder-to-wrist line relative to horizontal; positive = hand above shoulder. */
  armPitch: number | null;
  /** Hand height on the trunk: 0 = hip, 1 = shoulder. */
  handHeight: number | null;
  /** Hand distance in front of the shoulder, in trunk lengths. */
  reach: number | null;
  /** Front-back distance between the ankles, in foot lengths. */
  stagger: number | null;
  /** Hip position ahead of the rear ankle, in trunk lengths. */
  weight: number | null;
  /** Ankle distance across the body, in shoulder widths. */
  stanceWidth: number | null;
  /** Distance between wrists, in shoulder widths. */
  wristGap: number | null;
};

type Vec = [number, number, number];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mid = (a: Vec, b: Vec): Vec => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const size = (a: Vec) => Math.hypot(...a);
const degrees = (r: number) => (r * 180) / Math.PI;
const vec3 = (p: Point): Vec => [p.x, p.y, p.z];

export function angleAt(a: Vec, b: Vec, c: Vec): number | null {
  const u = sub(a, b);
  const v = sub(c, b);
  const length = size(u) * size(v);
  if (length < 1e-9) return null;
  return degrees(Math.acos(Math.max(-1, Math.min(1, dot(u, v) / length))));
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

export function viewOf(yaw: number, facesCamera: boolean): View {
  if (yaw >= SIDE_FROM) return 'side';
  if (yaw >= FRONT_BELOW) return 'oblique';
  return facesCamera ? 'front' : 'back';
}

/** What to tell somebody who does not fit in the picture, or null when head to feet are visible. */
export function framingProblem(frame: Frame | null): string | null {
  const any = (ids: readonly number[]) => !!frame && ids.some((i) => frame.image[i].visibility >= MIN_VISIBILITY);
  if (!any(LM.shoulder) || !any(LM.hip)) return 'Chưa thấy người tập. Hãy đứng vào giữa khung hình.';
  if (!any(LM.knee) || !any(LM.ankle)) return 'Chưa thấy bàn chân. Hãy lùi ra xa hơn.';
  return null;
}

/**
 * Body measurements of one frame, or null when the body is not visible enough.
 *
 * From the side the movement lies in the image plane, so the image points are used directly:
 * they do not depend on the model's guessed depth. Otherwise the 3D points are used.
 */
export function measure(frame: Frame): Measures | null {
  const { image, world } = frame;
  if (image.length !== 33 || world.length !== 33) return null;
  if ([...image, ...world].some((p) => !Number.isFinite(p.x + p.y + p.z))) return null;

  const shoulders = LM.shoulder.map((i) => vec3(world[i]));
  const hips = LM.hip.map((i) => vec3(world[i]));
  // Left-to-right body axis, flattened onto the ground plane.
  const across = [0, 2].map((k) => shoulders[0][k] - shoulders[1][k] + hips[0][k] - hips[1][k]);
  const acrossLength = Math.hypot(across[0], across[1]);
  if (acrossLength < 1e-6) return null;
  const yaw = degrees(Math.atan2(Math.abs(across[1]), Math.abs(across[0])));
  const side = yaw >= SIDE_FROM;

  // The limb nearer to the camera is the one that is not hidden by the body.
  const seen = (ids: readonly number[]) => Math.min(...ids.map((i) => image[i].visibility));
  const armIds = [0, 1].map((s) => [LM.shoulder[s], LM.elbow[s], LM.wrist[s]]);
  const legIds = [0, 1].map((s) => [LM.hip[s], LM.knee[s], LM.ankle[s]]);
  const near = across[1] < 0 ? 0 : 1;
  const sides = side ? [near] : [0, 1];
  const arms = sides.filter((s) => seen(armIds[s]) >= MIN_VISIBILITY);
  const legs = sides.filter((s) => seen(legIds[s]) >= MIN_VISIBILITY);
  if (!arms.length && !legs.length) return null;

  // Turning away from an exact side view shortens the image horizontally by sin(yaw); undo that.
  const stretch = 1 / Math.sin((yaw * Math.PI) / 180);
  const at = (i: number): Vec => (side ? [image[i].x * stretch, image[i].y, 0] : vec3(world[i]));
  const shoulder = side ? at(LM.shoulder[near]) : mid(at(11), at(12));
  const hip = side ? at(LM.hip[near]) : mid(at(23), at(24));
  const trunk = size(sub(shoulder, hip));
  if (trunk < 1e-6) return null;

  // Unit vector pointing where the person faces. The toes give its sign, the trunk axis its line.
  const feet = [0, 1].filter((s) => seen([LM.heel[s], LM.toe[s]]) >= MIN_VISIBILITY);
  const footVector = (s: number) => sub(at(LM.toe[s]), at(LM.heel[s]));
  const line: Vec = side ? [1, 0, 0] : [across[1] / acrossLength, 0, -across[0] / acrossLength];
  const pointing = feet.length
    ? feet.reduce((total, s) => total + dot(footVector(s), line), 0)
    : dot(sub(at(LM.nose), shoulder), line);
  const forward = line.map((v) => v * (pointing < 0 ? -1 : 1)) as Vec;
  const lateral: Vec = [across[0] / acrossLength, 0, across[1] / acrossLength];

  const thighs = sides.filter((s) => seen([LM.hip[s], LM.knee[s]]) >= MIN_VISIBILITY);

  const mean = (values: (number | null)[]) => {
    const known = values.filter((v): v is number => v !== null);
    return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
  };
  const perArm = (f: (s: number) => number | null) => mean(arms.map(f));
  const up = (from: Vec, to: Vec) => from[1] - to[1];
  const ankles = [0, 1].map((s) => at(LM.ankle[s]));
  const anklesSeen = seen(LM.ankle) >= MIN_VISIBILITY;
  // Feet are apart both along and across the body, so their gap needs the 3D axes even from the side.
  const ahead: Vec = [-across[1] / acrossLength, 0, across[0] / acrossLength];
  const ground = (i: number) => vec3(world[i]);
  const ankleGap = sub(ground(LM.ankle[0]), ground(LM.ankle[1]));
  // The model's heel-to-toe distance is too noisy to be a ruler, so the foot is taken from the trunk.
  const footLength = FOOT_PER_TRUNK * size(sub(mid(shoulders[0], shoulders[1]), mid(hips[0], hips[1])));
  const shoulderWidth = size(sub(shoulders[0], shoulders[1]));
  const wrists = LM.wrist.map((i) => vec3(world[i]));

  return {
    time: frame.time,
    yaw,
    facesCamera: across[0] > 0,
    knee: mean(legs.map((s) => angleAt(at(LM.hip[s]), at(LM.knee[s]), at(LM.ankle[s])))),
    thigh: mean(thighs.map((s) => {
      const thigh = sub(at(LM.knee[s]), at(LM.hip[s]));
      return degrees(Math.atan2(Math.hypot(thigh[0], thigh[2]), thigh[1]));
    })),
    elbow: perArm((s) => angleAt(at(LM.shoulder[s]), at(LM.elbow[s]), at(LM.wrist[s]))),
    lean: degrees(Math.atan2(dot(sub(shoulder, hip), forward), up(hip, shoulder))),
    armPitch: perArm((s) => {
      const arm = sub(at(LM.wrist[s]), at(LM.shoulder[s]));
      return degrees(Math.atan2(-arm[1], Math.hypot(arm[0], arm[2])));
    }),
    handHeight: perArm((s) => up(hip, at(LM.wrist[s])) / Math.max(1e-6, up(hip, shoulder))),
    reach: perArm((s) => dot(sub(at(LM.wrist[s]), at(LM.shoulder[s])), forward) / trunk),
    stagger: anklesSeen && footLength > 1e-6
      ? Math.abs(dot(ankleGap, ahead)) / footLength : null,
    weight: anklesSeen ? Math.max(...ankles.map((a) => dot(sub(hip, a), forward))) / trunk : null,
    stanceWidth: !side && anklesSeen && shoulderWidth > 1e-6
      ? Math.abs(dot(ankleGap, lateral)) / shoulderWidth : null,
    wristGap: !side && arms.length === 2 && shoulderWidth > 1e-6
      ? size(sub(wrists[0], wrists[1])) / shoulderWidth : null,
  };
}
