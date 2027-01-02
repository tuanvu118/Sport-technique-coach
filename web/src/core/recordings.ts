import recorded from './voice.json';

/** Silence after a sentence, in seconds. Shorter, "Hai. Tay chưa duỗi hết." sounds like "Hai tay...". */
export const PAUSE = 0.42;

export type Recording = { file: string; seconds: number };

/** One recording per sentence, so the pauses between them are set by the app. */
export const sentences = (text: string): string[] => text.split(/(?<=[.!?:])\s+/).map((s) => s.trim()).filter(Boolean);

/** The recordings that make up a text, or null when one of its sentences was never recorded. */
export function recordingsOf(text: string): Recording[] | null {
  const found = sentences(text).map((sentence) => {
    const entry = (recorded as unknown as Record<string, [string, number]>)[sentence];
    return entry && { file: entry[0], seconds: entry[1] };
  });
  return found.every(Boolean) ? (found as Recording[]) : null;
}

export const allRecordings = (): string[] => [...new Set(Object.values(recorded as unknown as Record<string, [string, number]>).map((r) => r[0]))];

/** Milliseconds needed to say a text. Without recordings: about four syllables a second. */
export function speakingTime(text: string): number {
  const parts = recordingsOf(text);
  if (!parts) return 400 + text.split(/\s+/).length * 260;
  return 250 + 1000 * (parts.reduce((sum, p) => sum + p.seconds, 0) + PAUSE * (parts.length - 1));
}
