import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { Frame } from '../core/types';

export type ModelName = 'full' | 'heavy';
export type PoseEngine = {
  /** Detects the largest person. Times must increase from call to call. */
  detect: (source: HTMLVideoElement | HTMLCanvasElement, time: number, aspect: number) => Frame | null;
  close: () => void;
};

const url = (path: string) => new URL(path, document.baseURI).href;

const height = (points: NormalizedLandmark[]) => {
  const ys = points.map((p) => p.y);
  return Math.max(...ys) - Math.min(...ys);
};

export async function createEngine(model: ModelName): Promise<PoseEngine> {
  const fileset = await FilesetResolver.forVisionTasks(url('mediapipe'));
  const create = (delegate: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: url(`models/pose_landmarker_${model}.task`), delegate },
    runningMode: 'VIDEO', numPoses: 2,
  });
  const landmarker = await create('GPU').catch(() => create('CPU'));
  return {
    detect(source, time, aspect) {
      const result = landmarker.detectForVideo(source, Math.round(time * 1000));
      if (!result.landmarks.length) return null;
      const best = result.landmarks.reduce((top, points, i) =>
        (height(points) > height(result.landmarks[top]) ? i : top), 0);
      const visible = (p: NormalizedLandmark) => p.visibility ?? 0;
      return {
        time,
        // Scaled by the aspect ratio so that one unit is the same length in x and y.
        image: result.landmarks[best].map((p) => ({ x: p.x * aspect, y: p.y, z: 0, visibility: visible(p) })),
        world: result.worldLandmarks[best].map((p, i) => ({
          x: p.x, y: p.y, z: p.z, visibility: visible(result.landmarks[best][i]),
        })),
      };
    },
    close: () => landmarker.close(),
  };
}
