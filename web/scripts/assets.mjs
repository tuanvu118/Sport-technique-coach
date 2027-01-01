// Puts the pose engine and models in public/, so the site never depends on another host at run time.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const path = (relative) => fileURLToPath(new URL(relative, root));
const MODELS = {
  full: '5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1',
  heavy: '64437af838a65d18e5ba7a0d39b465540069bc8aae8308de3e318aad31fcbc7b',
};
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

await mkdir(path('public/mediapipe'), { recursive: true });
await mkdir(path('public/models'), { recursive: true });
for (const file of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  await copyFile(path(`node_modules/@mediapipe/tasks-vision/wasm/${file}`), path(`public/mediapipe/${file}`));
}
await Promise.all(Object.entries(MODELS).map(async ([name, expected]) => {
  const target = path(`public/models/pose_landmarker_${name}.task`);
  const existing = await readFile(target).catch(() => null);
  if (existing && sha256(existing) === expected) return;
  const url = `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${name}/float16/1/pose_landmarker_${name}.task`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (sha256(data) !== expected) throw new Error(`Checksum mismatch for ${name}`);
  await writeFile(`${target}.part`, data);
  await rename(`${target}.part`, target);
  console.log(`Downloaded ${name} (${(data.length / 1e6).toFixed(1)} MB)`);
}));
