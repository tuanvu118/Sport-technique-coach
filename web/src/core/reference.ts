/** Reference poses built from the textbook's description; drawn as the guide figure and used by the tests. */
import type { Frame, Point } from './types';

export type Pose = {
  knee: number; lean: number; elbow: number; armPitch: number;
  /** Front-back ankle distance in metres (foot length is 0.25 m). */
  stagger: number; width: number; wristGap: number; hipForward: number;
};

const rad = (d: number) => (d * Math.PI) / 180;
const THIGH = 0.42, SHANK = 0.42, TRUNK = 0.5, UPPER = 0.3, FORE = 0.26, FOOT = 0.25, SHOULDER = 0.38, HIP = 0.24;

/** Joint where two bones of length a and b meet, bending towards `sign`, in the y/z plane. */
function joint(p: number[], q: number[], a: number, b: number, sign: number): number[] {
  const dy = q[1] - p[1], dz = q[2] - p[2], d = Math.hypot(dy, dz);
  const along = (a * a - b * b + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, a * a - along * along)) * sign;
  return [(p[0] + q[0]) / 2, p[1] + (dy * along) / d - (dz * off) / d, p[2] + (dz * along) / d + (dy * off) / d];
}

/** Body facing +z, y up, in metres; then turned by yaw and projected. yaw 0 = facing camera. */
export function frame(pose: Pose, yaw: number, time: number, noise = 0, random = Math.random): Frame {
  const p: number[][] = Array.from({ length: 33 }, () => [0, 0, 0]);
  const legLength = Math.sqrt(THIGH ** 2 + SHANK ** 2 - 2 * THIGH * SHANK * Math.cos(rad(pose.knee)));
  const reachZ = pose.stagger / 2;
  const hipY = Math.sqrt(Math.max(0.01, legLength ** 2 - reachZ ** 2));
  const hipZ = pose.hipForward;
  const shoulderY = hipY + TRUNK * Math.cos(rad(pose.lean));
  const shoulderZ = hipZ + TRUNK * Math.sin(rad(pose.lean));
  const armLength = Math.sqrt(UPPER ** 2 + FORE ** 2 - 2 * UPPER * FORE * Math.cos(rad(pose.elbow)));
  for (const [s, side] of [[0, 1], [1, -1]] as const) {
    p[11 + s] = [(side * SHOULDER) / 2, shoulderY, shoulderZ];
    p[23 + s] = [(side * HIP) / 2, hipY, hipZ];
    p[27 + s] = [(side * pose.width * SHOULDER) / 2, 0, side * reachZ];
    p[25 + s] = joint(p[23 + s], p[27 + s], THIGH, SHANK, -1);
    p[29 + s] = [p[27 + s][0], -0.05, p[27 + s][2] - 0.06];
    p[31 + s] = [p[27 + s][0], -0.05, p[27 + s][2] - 0.06 + FOOT];
    p[15 + s] = [(side * pose.wristGap * SHOULDER) / 2, shoulderY + armLength * Math.sin(rad(pose.armPitch)),
      shoulderZ + armLength * Math.cos(rad(pose.armPitch))];
    p[13 + s] = joint(p[11 + s], p[15 + s], UPPER, FORE, 1);
  }
  p[0] = [0, shoulderY + 0.25, shoulderZ + 0.1];
  const c = Math.cos(rad(yaw)), q = Math.sin(rad(yaw));
  const jitter = () => (random() - 0.5) * 2 * noise;
  // MediaPipe axes: x right, y down, z away from the camera. Facing the camera puts the left side on the right.
  const world: Point[] = p.map(([x, y, z]) => ({
    x: x * c + z * q + jitter(), y: -y + jitter(), z: -(z * c - x * q) + jitter(), visibility: 0.95,
  }));
  return { time, world, image: world.map((w) => ({ ...w, x: w.x + 1, y: w.y + 2 })) };
}

export const READY: Pose = { knee: 110, lean: 22, elbow: 85, armPitch: -20, stagger: 0.15, width: 1.2, wristGap: 0.6, hipForward: 0 };
export const DIG_LOW: Pose = { knee: 110, lean: 30, elbow: 172, armPitch: -65, stagger: 0.3, width: 1.1, wristGap: 0.15, hipForward: 0 };
export const DIG_TOP: Pose = { ...DIG_LOW, knee: 130, armPitch: -15, hipForward: 0.05 };
export const PASS_START: Pose = { knee: 140, lean: 8, elbow: 75, armPitch: -48, stagger: 0.3, width: 1, wristGap: 0.5, hipForward: -0.04 };
export const PASS_END: Pose = { ...PASS_START, knee: 155, lean: 15, elbow: 172, armPitch: 2, hipForward: 0.08 };

export const mix = (a: Pose, b: Pose, t: number) =>
  Object.fromEntries(Object.keys(a).map((k) => [k, a[k as keyof Pose] * (1 - t) + b[k as keyof Pose] * t])) as Pose;

export function clip(from: Pose, to: Pose, yaw: number, reps = 3, noise = 0, random = Math.random): Frame[] {
  const fps = 12, period = 2;
  return Array.from({ length: reps * period * fps + 1 }, (_, i) =>
    frame(mix(from, to, (1 - Math.cos((2 * Math.PI * i) / (fps * period))) / 2), yaw, i / fps, noise, random));
}
