// A phone may kill the page while the camera runs. No code runs at that moment, so the camera leaves a mark
// while it is open; finding the mark after loading means the page was killed, and the lighter mode is used.
const OPEN = 'sport-coach-camera-open';
const LIGHT = 'sport-coach-light';

const store = (key: string, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* Storage is off. */ }
};
const read = (key: string) => {
  try { return localStorage.getItem(key); } catch { return null; }
};

export const markCamera = (open: boolean) => store(OPEN, open ? '1' : null);
/** Runs the model on the CPU with a smaller picture, which needs less graphics memory. */
export const lightMode = () => read(LIGHT) === '1';

/** True once after the page was killed with the camera open. */
export function wasKilled(): boolean {
  if (read(OPEN) !== '1') return false;
  markCamera(false);
  store(LIGHT, '1');
  return true;
}
