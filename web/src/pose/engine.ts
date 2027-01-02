import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { belongs, distinct, searchWindows, type Area } from '../core/people';
import type { Frame } from '../core/types';
import { lightMode } from './recovery';

/** Each person found costs extra time per picture, so the number is limited. */
const MAX_PEOPLE = 4;

export type ModelName = 'full' | 'heavy';
export type Mode = 'search' | 'follow';
export type PoseEngine = {
  /** Everybody in the picture, or in one area of it. Times must increase from call to call. */
  detect: (source: HTMLVideoElement, time: number, aspect: number, area?: Area) => Frame[];
  /** Searching finds more people of a group; following is steadier and faster for the one who is graded. */
  setMode: (mode: Mode) => Promise<void>;
  close: () => void;
};

const url = (path: string) => new URL(path, document.baseURI).href;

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
export async function createEngine(model: ModelName, mode: Mode, onProgress: (share: number) => void = () => undefined): Promise<PoseEngine> {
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
  const running = () => (mode === 'search' ? 'IMAGE' : 'VIDEO');
  const create = (delegate: 'GPU' | 'CPU', modelAssetBuffer: Uint8Array, canvas?: HTMLCanvasElement) => PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetBuffer, delegate },
    runningMode: running(), numPoses: lightMode() ? 2 : MAX_PEOPLE, canvas,
  });
  let closed = false, failures = 0;
  let landmarker: PoseLandmarker | null = null;
  let onCpu = false;
  const cut = document.createElement('canvas');
  // Phones can take the GPU away at any moment; the library then silently finds nobody. Continue on the CPU.
  const useCpu = async () => {
    if (!landmarker || closed) return;
    const old = landmarker;
    landmarker = null;
    onCpu = true;
    try { old.close(); } catch { /* It is already broken. */ }
    const next = await create('CPU', await download(modelPath, () => undefined));
    await next.setOptions({ runningMode: running() });
    if (closed) next.close(); else landmarker = next;
  };

  if (!lightMode()) {
    const canvas = document.createElement('canvas');
    canvas.addEventListener('webglcontextlost', () => { void useCpu().catch(console.error); });
    landmarker = await create('GPU', modelData.slice(), canvas).catch(() => null);
  }
  if (!landmarker) { onCpu = true; landmarker = await create('CPU', modelData); }

  // The first picture takes seconds while the GPU programs are built. Spend them now, on an empty one, and not when
  // the person is already told to start. The pause lets the page show its message first.
  await new Promise((resolve) => setTimeout(resolve, 60));
  try {
    cut.width = cut.height = 256;
    cut.getContext('2d')!.fillRect(0, 0, 256, 256);
    if (mode === 'search') landmarker?.detect(cut); else landmarker?.detectForVideo(cut, 0);
  } catch (error) { console.error(error); }

  const look = (source: HTMLVideoElement, time: number, aspect: number, area?: Area): Frame[] => {
    const { x, y, w, h } = area ?? { x: 0, y: 0, w: aspect, h: 1 };
    let picture: HTMLVideoElement | HTMLCanvasElement = source;
    if (area) {
      const scale = source.videoHeight;
      cut.width = Math.round(w * scale);
      cut.height = Math.round(h * scale);
      cut.getContext('2d')!.drawImage(source, x * scale, y * scale, w * scale, h * scale, 0, 0, cut.width, cut.height);
      picture = cut;
    }
    const result = mode === 'search' ? landmarker!.detect(picture) : landmarker!.detectForVideo(picture, Math.round(time * 1000));
    // The model also guesses joints outside the picture; those were not seen.
    const visible = (p: NormalizedLandmark) =>
      (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 ? 0 : p.visibility ?? 0);
    return result.landmarks.map((points, person) => ({
      time,
      // Scaled by the aspect ratio so that one unit is the same length in x and y.
      image: points.map((p) => ({ x: x + p.x * w, y: y + p.y * h, z: 0, visibility: visible(p) })),
      world: result.worldLandmarks[person].map((p, i) => ({
        x: p.x, y: p.y, z: p.z, visibility: visible(points[i]),
      })),
    }));
  };
  return {
    detect(source, time, aspect, area) {
      if (!landmarker) return [];
      try {
        // On the CPU several looks per picture would take too long.
        const people = mode === 'search' && !onCpu
          ? searchWindows(aspect).flatMap((w) => look(source, time, aspect, w).filter((f) => belongs(f, w)))
          : look(source, time, aspect, area);
        failures = 0;
        return distinct(people);
      } catch (error) {
        failures += 1;
        if (failures === 3) { console.error(error); void useCpu().catch(console.error); }
        return [];
      }
    },
    async setMode(next) {
      if (mode === next) return;
      mode = next;
      await landmarker?.setOptions({ runningMode: running() });
    },
    close: () => { closed = true; landmarker?.close(); landmarker = null; URL.revokeObjectURL(wasmUrl); },
  };
}
