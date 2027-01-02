import { exerciseById, hiddenFromSide, type Exercise } from './exercises';
import { speakingTime } from './recordings';
import type { AnalysisResult } from './types';

const ADVICE_EVERY = 5000;
const SAME_ADVICE_EVERY = 9000;
const PROMPT_AFTER = 5000;
const PRAISE_HOLD_EVERY = 6000;
export const COUNT = ['', 'Một', 'Hai', 'Ba', 'Bốn', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Mười', 'Mười một', 'Mười hai', 'Mười ba', 'Mười bốn', 'Mười lăm',
  'Mười sáu', 'Mười bảy', 'Mười tám', 'Mười chín', 'Hai mươi'];

export const introduction = (exercise: Exercise) => `Vào vị trí. ${exercise.cue}`;

export function summary(result: AnalysisResult): string {
  if (result.status !== 'ok') return `Chưa chấm được. ${result.reason}`;
  const wrong = result.criteria.filter((c) => c.verdict === 'fail').slice(0, 2).map((c) => c.advice);
  const hidden = result.view === 'side' ? hiddenFromSide(exerciseById(result.exercise)!).map((c) => c.title) : [];
  return [
    result.reason, `Đã chấm xong. Bạn đạt ${result.score} phần trăm.`,
    wrong.length ? `Cần sửa: ${wrong.join(' ')}` : 'Không thấy lỗi cần sửa.',
    hidden.length && `Muốn chấm thêm mục ${hidden.join(', ')}, hãy quay thêm một lần đứng chéo 45 độ.`,
  ].filter(Boolean).join(' ');
}

/** Decides what to say during one recording. Never starts a sentence while the last one is being read. */
export function createCoach(exercise: Exercise, start: number) {
  let quietUntil = start + speakingTime('Bắt đầu');
  let counted = 0;
  let lastAdvice = -Infinity, lastPrompt = start, lastPraise = start;
  const advised = new Map<string, number>();

  return {
    /** `live` is the analysis of the latest repetition. Times in milliseconds. */
    next(live: AnalysisResult, now: number): string | null {
      const isNew = live.repetitions > counted;
      counted = Math.max(counted, live.repetitions);
      if (now < quietUntil) return null;
      const say = (...parts: string[]) => {
        const text = parts.filter(Boolean).join(' ');
        quietUntil = now + speakingTime(text);
        return text;
      };
      if (live.status !== 'ok') {
        if (now - lastPrompt < PROMPT_AFTER) return null;
        lastPrompt = now;
        return say(live.reason);
      }
      lastPrompt = now;

      const count = isNew ? `${COUNT[counted] ?? counted}.` : '';
      const fixed = live.criteria.find((c) => c.verdict === 'pass' && advised.has(c.id));
      if (fixed) {
        advised.delete(fixed.id);
        return say(count, `Tốt. ${fixed.title} đã đúng.`);
      }
      const failing = live.criteria.filter((c) => c.verdict === 'fail');
      if (now - lastAdvice >= ADVICE_EVERY) {
        const said = (id: string) => advised.get(id) ?? -Infinity;
        const wrong = failing.filter((c) => now - said(c.id) >= SAME_ADVICE_EVERY)
          .sort((a, b) => (said(a.id) === said(b.id) ? 0 : said(a.id) - said(b.id)))[0];
        if (wrong) {
          advised.set(wrong.id, now);
          lastAdvice = now;
          return say(count, wrong.advice);
        }
      }
      if (count) return say(count, failing.length ? '' : 'Tốt!');
      if (!exercise.signal && !failing.length && now - lastPraise >= PRAISE_HOLD_EVERY) {
        lastPraise = now;
        return say('Tốt, tiếp tục giữ yên.');
      }
      return null;
    },
  };
}
