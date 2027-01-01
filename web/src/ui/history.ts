import type { AnalysisResult } from '../core/types';

export type Session = { id: string; at: string; result: AnalysisResult; image: string | null };

const KEY = 'sport-coach-history';
const LIMIT = 30;

export function readHistory(): Session[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** Newest first. Old pictures are dropped first when the browser's storage is full. */
export function saveSession(session: Session) {
  const all = [session, ...readHistory()].slice(0, LIMIT);
  for (let withImage = all.length; withImage >= 0; withImage -= 1) {
    try {
      localStorage.setItem(KEY, JSON.stringify(all.map((s, i) => (i < withImage ? s : { ...s, image: null }))));
      return;
    } catch {
      // Storage is full: try again with one picture fewer.
    }
  }
}

export const clearHistory = () => localStorage.removeItem(KEY);
