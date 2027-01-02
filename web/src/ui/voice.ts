import { allRecordings, PAUSE, recordingsOf, type Recording } from '../core/recordings';

let context: AudioContext | null = null;
let playing: AudioBufferSourceNode[] = [];
/** Increases with every text, so that one still loading is not played after a newer one. */
let turn = 0;
const files = new Map<string, Promise<ArrayBuffer>>();

// Chrome may drop a sentence whose object is no longer referenced, so the current one is kept here.
let current: SpeechSynthesisUtterance | null = null;

function speakWithDevice(text: string) {
  if (!('speechSynthesis' in window)) return;
  current = new SpeechSynthesisUtterance(text);
  current.lang = 'vi-VN';
  current.voice = speechSynthesis.getVoices().find((v) => /^vi/i.test(v.lang)) ?? null;
  speechSynthesis.speak(current);
}

function load(file: string): Promise<ArrayBuffer> {
  let data = files.get(file);
  if (!data) {
    data = fetch(new URL(`voice/${file}.mp3`, document.baseURI)).then((r) => {
      if (!r.ok) throw new Error(`voice/${file}: HTTP ${r.status}`);
      return r.arrayBuffer();
    });
    files.set(file, data);
    // Try again next time instead of remembering a failed download.
    data.catch(() => files.delete(file));
  }
  return data;
}

/** Fetches every sentence ahead, so that comments come without delay during the exercise. */
export const prepareVoice = () => { for (const file of allRecordings()) void load(file).catch(() => undefined); };

export function hush() {
  turn += 1;
  for (const source of playing) { try { source.stop(); } catch { /* It has already ended. */ } }
  playing = [];
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

async function play(audio: AudioContext, parts: Recording[], mine: number) {
  const buffers = await Promise.all(parts.map(async (p) => audio.decodeAudioData((await load(p.file)).slice(0))));
  if (mine !== turn) return;
  let at = audio.currentTime + 0.03;
  playing = buffers.map((buffer, i) => {
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.start(at);
    at += parts[i].seconds + PAUSE;
    return source;
  });
}

/** The first call must come from a tap: phones allow sound only after that. */
export function speak(text: string) {
  hush();
  const mine = turn;
  const parts = recordingsOf(text);
  if (!parts || !('AudioContext' in window)) return speakWithDevice(text);
  if (!context) {
    context = new AudioContext();
    // Otherwise an iPhone with the ring switch on silent plays nothing.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
  }
  if (context.state !== 'running') void context.resume().catch(() => undefined);
  play(context, parts, mine).catch((error) => {
    console.error(error);
    if (mine === turn) speakWithDevice(text);
  });
}
