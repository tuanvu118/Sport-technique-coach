import type { Point } from '../core/types';

export const BONES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32],
];

/** Somebody who is not graded: a faint skeleton without joints. */
export function drawOther(ctx: CanvasRenderingContext2D, image: Point[], aspect: number) {
  const { width, height } = ctx.canvas;
  ctx.lineWidth = Math.max(2, height / 220);
  ctx.strokeStyle = 'rgb(200 206 220 / 0.55)';
  ctx.beginPath();
  for (const [a, b] of BONES) {
    if (Math.min(image[a].visibility, image[b].visibility) < 0.5) continue;
    ctx.moveTo((image[a].x / aspect) * width, image[a].y * height);
    ctx.lineTo((image[b].x / aspect) * width, image[b].y * height);
  }
  ctx.stroke();
}

/** Frame around the person who is graded, drawn when there are others. */
export function drawChosen(ctx: CanvasRenderingContext2D, image: Point[], aspect: number) {
  const { width, height } = ctx.canvas;
  const seen = image.filter((p) => p.visibility >= 0.5);
  if (!seen.length) return;
  const xs = seen.map((p) => (p.x / aspect) * width), ys = seen.map((p) => p.y * height);
  const pad = height * 0.03;
  ctx.lineWidth = Math.max(3, height / 130);
  ctx.strokeStyle = '#BC2626';
  ctx.strokeRect(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad);
}

export function drawPose(ctx: CanvasRenderingContext2D, image: Point[], aspect: number) {
  const { width, height } = ctx.canvas;
  const at = (i: number): [number, number] => [(image[i].x / aspect) * width, image[i].y * height];
  ctx.lineWidth = Math.max(2, height / 160);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#FFFFFF';
  for (const [a, b] of BONES) {
    if (Math.min(image[a].visibility, image[b].visibility) < 0.5) continue;
    ctx.beginPath();
    ctx.moveTo(...at(a));
    ctx.lineTo(...at(b));
    ctx.stroke();
  }
  ctx.fillStyle = '#BC2626';
  for (const i of new Set(BONES.flat())) {
    if (image[i].visibility < 0.5) continue;
    ctx.beginPath();
    ctx.arc(...at(i), Math.max(3, height / 120), 0, Math.PI * 2);
    ctx.fill();
  }
}
