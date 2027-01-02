// Chrome may drop a sentence whose object is no longer referenced, so the current one is kept here.
let current: SpeechSynthesisUtterance | null = null;

const voices = () => ('speechSynthesis' in window ? speechSynthesis.getVoices() : []);
const vietnamese = () => voices().find((v) => /^vi/i.test(v.lang));

/** False only when the device lists its voices and none is Vietnamese; some phones list nothing. */
export const canSpeakVietnamese = () => 'speechSynthesis' in window && (!voices().length || !!vietnamese());

export const hush = () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); };

export function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  current = new SpeechSynthesisUtterance(text);
  current.lang = 'vi-VN';
  current.voice = vietnamese() ?? null;
  speechSynthesis.speak(current);
}
