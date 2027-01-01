import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { Frame } from '../core/types';
import { lightMode } from './recovery';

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

/** Size of the unpacked wasm file, for when the server sends it compressed and the real total is unknown. */
const WASM_BYTES = 13.8e6;

async function download(path: string, onShare: (share: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(url(path));
  if (!response.ok || !response.body) throw new Error(`${path}: HTTP ${response.status}`);
  const total = response.headers.get('content-encoding') ? WASM_BYTES : Number(response.headers.get('content-length')) || WASM_BYTES;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    parts.push(part.value);
    size += part.value.length;
    onShare(Math.min(1, size / total));
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

/** `onProgress` gets 0 to 1 while the files are downloaded; they come from the device after the first time. */
export async function createEngine(model: ModelName, onProgress: (share: number) => void = () => undefined): Promise<PoseEngine> {
  const modelPath = `models/pose_landmarker_${model}.task`;
  const shares = [0, 0];
  const track = (i: number, weight: number) => (share: number) => { shares[i] = share * weight; onProgress(shares[0] + shares[1]); };
  const wasmWeight = model === 'full' ? 0.3 : 0.1;
  const [fileset, wasm, modelData] = await Promise.all([
    FilesetResolver.forVisionTasks(url('mediapipe')),
    download('mediapipe/vision_wasm_internal.wasm', track(0, wasmWeight)),
    download(modelPath, track(1, 1 - wasmWeight)),
  ]);
  const wasmUrl = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
  fileset.wasmBinaryPath = wasmUrl;
  const create = (delegate: 'GPU' | 'CPU', modelAssetBuffer: Uint8Array, canvas?: HTMLCanvasElement) => PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetBuffer, delegate },
    runningMode: 'VIDEO', numPoses: 2, canvas,
  });
  let closed = false, failures = 0;
  let landmarker: PoseLandmarker | null = null;
  // Phones can take the GPU away at any moment; the library then silently finds nobody. Continue on the CPU.
  const useCpu = async () => {
    if (!landmarker || closed) return;
    const old = landmarker;
    landmarker = null;
    try { old.close(); } catch { /* It is already broken. */ }
    const next = await create('CPU', await download(modelPath, () => undefined));
    if (closed) next.close(); else landmarker = next;
  };
  if (!lightMode()) {
    const canvas = document.createElement('canvas');
    canvas.addEventListener('webglcontextlost', () => { void useCpu().catch(console.error); });
    landmarker = await create('GPU', modelData.slice(), canvas).catch(() => null);
  }
  landmarker ??= await create('CPU', modelData);
  return {
    detect(source, time, aspect) {
      if (!landmarker) return null;
      let result;
      try {
        result = landmarker.detectForVideo(source, Math.round(time * 1000));
        failures = 0;
      } catch (error) {
        failures += 1;
        if (failures === 3) { console.error(error); void useCpu().catch(console.error); }
        return null;
      }
      if (!result.landmarks.length) return null;
      const best = result.landmarks.reduce((top, points, i) =>
        (height(points) > height(result.landmarks[top]) ? i : top), 0);
      // The model also guesses joints outside the picture; those were not seen.
      const visible = (p: NormalizedLandmark) =>
        (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 ? 0 : p.visibility ?? 0);
      return {
        time,
        // Scaled by the aspect ratio so that one unit is the same length in x and y.
        image: result.landmarks[best].map((p) => ({ x: p.x * aspect, y: p.y, z: 0, visibility: visible(p) })),
        world: result.worldLandmarks[best].map((p, i) => ({
          x: p.x, y: p.y, z: p.z, visibility: visible(result.landmarks[best][i]),
        })),
      };
    },
    close: () => { closed = true; landmarker?.close(); landmarker = null; URL.revokeObjectURL(wasmUrl); },
  };
}
