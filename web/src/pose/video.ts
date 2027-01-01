import type { Frame } from '../core/types';
import { drawPose } from './draw';
import type { PoseEngine } from './engine';

export const SAMPLE_FPS = 12;
export const MAX_SECONDS = 60;

const once = (target: HTMLVideoElement, event: string) => new Promise<void>((resolve, reject) => {
  const done = () => { clean(); resolve(); };
  const fail = () => { clean(); reject(new Error('Trình duyệt không đọc được video này. Hãy thử video MP4.')); };
  const clean = () => { target.removeEventListener(event, done); target.removeEventListener('error', fail); };
  target.addEventListener(event, done);
  target.addEventListener('error', fail);
});

async function seek(video: HTMLVideoElement, time: number) {
  if (Math.abs(video.currentTime - time) < 1e-4 && video.readyState >= 2) return;
  const ready = once(video, 'seeked');
  video.currentTime = time;
  await ready;
}

export async function loadVideo(file: Blob): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const ready = once(video, 'loadeddata');
  video.src = URL.createObjectURL(file);
  video.load();
  await ready;
  if (!Number.isFinite(video.duration)) {
    // Recordings made by a browser have no duration until the end has been reached.
    await seek(video, 1e7);
    await seek(video, 0);
  }
  return video;
}

/** Same frames every time, whatever the speed of the device. */
export async function readPoses(
  video: HTMLVideoElement, engine: PoseEngine, onProgress: (share: number) => void, signal: AbortSignal,
): Promise<{ frames: Frame[]; seen: number; total: number }> {
  const aspect = video.videoWidth / video.videoHeight;
  const total = Math.max(1, Math.floor(Math.min(video.duration, MAX_SECONDS) * SAMPLE_FPS));
  const frames: Frame[] = [];
  for (let i = 0; i < total; i += 1) {
    signal.throwIfAborted();
    const time = i / SAMPLE_FPS;
    await seek(video, time);
    const frame = engine.detect(video, time, aspect);
    if (frame) frames.push(frame);
    onProgress((i + 1) / total);
  }
  return { frames, seen: frames.length, total };
}

export function snapshot(source: HTMLVideoElement, frame: Frame | undefined, maxSize = 720): string {
  const scale = Math.min(1, maxSize / Math.max(source.videoWidth, source.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.videoWidth * scale);
  canvas.height = Math.round(source.videoHeight * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  if (frame) drawPose(ctx, frame.image, source.videoWidth / source.videoHeight);
  return canvas.toDataURL('image/jpeg', 0.8);
}

export async function snapshotAt(video: HTMLVideoElement, frames: Frame[], time: number): Promise<string> {
  const frame = frames.reduce((a, b) => (Math.abs(b.time - time) < Math.abs(a.time - time) ? b : a));
  await seek(video, frame.time);
  return snapshot(video, frame);
}
