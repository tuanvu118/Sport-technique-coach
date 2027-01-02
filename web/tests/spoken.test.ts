import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { summary } from '../src/core/coach';
import { EXERCISES } from '../src/core/exercises';
import { allRecordings, recordingsOf, sentences, speakingTime } from '../src/core/recordings';
import { allSentences } from '../src/core/spoken';
import type { AnalysisResult } from '../src/core/types';

const source = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

describe('recorded voice', () => {
  it('has a recording for everything the app can say', () => {
    expect(allSentences().filter((s) => !recordingsOf(s))).toEqual([]);
    for (const file of allRecordings()) expect(existsSync(new URL(`../public/voice/${file}.mp3`, import.meta.url)), file).toBe(true);
    expect(readdirSync(new URL('../public/voice', import.meta.url)).length).toBe(allRecordings().length);
  });

  it('knows the sentences written in other files', () => {
    const texts = [
      ...[...source('core/analyze.ts').matchAll(/refuse\('([^']+)'|NO_LEGS = '([^']+)'/g)],
      ...[...source('core/measure.ts').matchAll(/return '([^']{20,})'/g)],
      ...[...source('core/coach.ts').matchAll(/say\((?:count, )?'([^']+)'/g)],
      ...[...source('ui/Camera.tsx').matchAll(/interrupt\('([^']+)'|speak\('([^']+)'|\? '(Có nhiều người trong[^']+)'/g)],
      ...[...source('ui/Standing.tsx').matchAll(/STAND_SPOKEN = '([^']+)'/g)],
    ].map((m) => m.slice(1).find(Boolean)!);
    expect(texts.length).toBeGreaterThan(14);
    expect(texts.filter((t) => !recordingsOf(t))).toEqual([]);
  });

  it('can read every summary', () => {
    for (const e of EXERCISES) for (let wrong = 0; wrong < 2 ** e.criteria.length; wrong += 1) for (const side of ['tooLow', 'tooHigh'] as const) {
      const criteria = e.criteria.map((c, i) => ({ ...c, verdict: (wrong >> i) & 1 ? 'fail' : 'pass', advice: c[side] }));
      const passed = criteria.filter((c) => c.verdict === 'pass').length;
      const result = {
        exercise: e.id, status: 'ok', view: 'side', repetitions: 3, keyTime: 1, criteria,
        reason: 'Camera bị điện thoại ngắt giữa chừng. Kết quả tính trên phần đã quay.', score: Math.round((passed / criteria.length) * 100),
      } as unknown as AnalysisResult;
      const text = summary(result);
      expect(recordingsOf(text), text).not.toBeNull();
    }
  });

  it('splits into sentences and allows for their length and pauses', () => {
    expect(sentences('Cần sửa: Chân còn thẳng. Thu chân lại.')).toEqual(['Cần sửa:', 'Chân còn thẳng.', 'Thu chân lại.']);
    const [a, b] = [speakingTime('Một.'), speakingTime('Chân còn thẳng.')];
    expect(speakingTime('Một. Chân còn thẳng.')).toBeCloseTo(a + b - 250 + 420);
    expect(recordingsOf('Câu này chưa thu.')).toBeNull();
  });
});
