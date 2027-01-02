import { exerciseById, type Criterion, type Exercise } from './exercises';
import { measure, median, viewOf, type Measures } from './measure';
import type { AnalysisResult, CriterionResult, ExerciseId, Frame, Verdict, View } from './types';

const MIN_FRAMES = 8;
const MIN_VISIBLE_SHARE = 0.5;
const HOLD_SECONDS = 0.8;
const HOLD_KNEE_RANGE = 14;
const PHASE_HALF_WINDOW = 0.13;
/** A peak counts as finished once the hands have stopped going further for this long, in seconds. */
const PEAK_SETTLED = 0.25;
const LATEST_HOLD_SECONDS = 3;

/** In a natural squat the thigh takes at least this share of the knee bend. */
const THIGH_SHARE = 0.35;
const NO_LEGS = 'Không thấy đủ hai chân nên chưa thể cho điểm. Lùi ra xa để thấy từ đầu đến bàn chân.';

const NUMERIC = ['yaw', 'knee', 'thigh', 'elbow', 'lean', 'armPitch', 'handHeight', 'reach', 'stagger',
  'weight', 'stanceWidth', 'wristGap'] as const;

/** Median of every measurement; a value seen in under half of the frames is dropped. */
function summarise(items: Measures[]): Measures {
  const result = { ...items[items.length >> 1] };
  for (const key of NUMERIC) {
    const known = items.map((m) => m[key]).filter((v): v is number => v !== null);
    (result as Record<string, unknown>)[key] = known.length * 2 >= items.length ? median(known) : null;
  }
  result.yaw ??= 0;
  return result;
}

const around = (items: Measures[], time: number, half: number) =>
  items.filter((m) => Math.abs(m.time - time) <= half + 1e-6);

type Attempt = { prepare: Measures; peak: Measures };

/** Low-to-high swings of the signal that are at least `prominence` tall. */
export function findSwings(values: { time: number; value: number }[], prominence: number) {
  const swings: { low: number; high: number }[] = [];
  if (!values.length) return swings;
  let low = values[0];
  let high = values[0];
  let rising = false;
  for (const point of values) {
    if (rising) {
      if (point.value > high.value) high = point;
      else if (high.value - point.value >= prominence) {
        swings.push({ low: low.time, high: high.time });
        rising = false;
        low = point;
      }
    } else if (point.value <= low.value) low = point;
    else if (point.value - low.value >= prominence) {
      rising = true;
      high = point;
    }
  }
  if (rising) swings.push({ low: low.time, high: high.time });
  return swings;
}

function findAttempts(items: Measures[], exercise: Exercise): Attempt[] {
  const values = items.flatMap((m) => {
    const near = around(items, m.time, PHASE_HALF_WINDOW)
      .map((n) => exercise.signal!(n)).filter((v): v is number => v !== null);
    const value = median(near);
    return value === null ? [] : [{ time: m.time, value }];
  });
  return findSwings(values, exercise.prominence).map(({ low, high }) => ({
    prepare: summarise(around(items, low, PHASE_HALF_WINDOW)),
    peak: summarise(around(items, high, PHASE_HALF_WINDOW)),
  }));
}

/** The still moment to grade: the most bent knees, or the furthest hands for a held platform. */
function findHold(items: Measures[], rank: (m: Measures) => number): Measures | null {
  let best: Measures | null = null;
  for (const first of items) {
    const window = items.filter((m) => m.time >= first.time && m.time <= first.time + HOLD_SECONDS + 1e-6);
    if (window[window.length - 1].time - first.time < HOLD_SECONDS * 0.8 || window.length < 4) continue;
    const knees = window.map((m) => m.knee).filter((v): v is number => v !== null);
    if (knees.length && Math.max(...knees) - Math.min(...knees) > HOLD_KNEE_RANGE) continue;
    const summary = summarise(window);
    if (!best || rank(summary) < rank(best)) best = summary;
  }
  return best;
}

const format = (value: number, unit: Criterion['unit']) =>
  unit === '°' || unit === '%' ? `${Math.round(value)}${unit}` : `${value.toFixed(1).replace('.', ',')} ${unit}`;

function grade(criterion: Criterion, attempts: Attempt[], view: View): CriterionResult {
  const values = attempts
    .map((a) => criterion.value(criterion.phase === 'prepare' ? a.prepare : a.peak, a.prepare))
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const value = criterion.views.includes(view) ? median(values) : null;
  let verdict: Verdict = 'unclear';
  let advice = criterion.views.includes(view)
    ? criterion.views.includes('side') ? 'Chưa nhìn rõ phần cơ thể này. Lùi ra xa để thấy đủ người.'
      : 'Phần này đang bị che. Xoay mặt thêm về phía điện thoại.'
    : view === 'side' ? 'Khó thấy khi đứng ngang. Muốn chấm mục này, quay thêm một lần đứng chéo 45°, mặt hơi hướng về điện thoại.'
      : 'Cần đứng xoay ngang, một vai hướng về điện thoại, để chấm.';
  if (value !== null) {
    const low = value < criterion.min - criterion.tolerance;
    const high = value > criterion.max + criterion.tolerance;
    verdict = low || high ? 'fail' : 'pass';
    advice = low ? criterion.tooLow : high ? criterion.tooHigh : '';
  }
  let measured = value === null ? null : format(value, criterion.unit);
  if (value === null && criterion.id === 'knee' && criterion.views.includes(view)) {
    // Without the ankle there is no knee angle, but an upright thigh already shows that the knee is not bent.
    const thigh = median(attempts.map((a) => (criterion.phase === 'prepare' ? a.prepare : a.peak).thigh).filter((v) => v !== null));
    if (thigh !== null && thigh < (180 - criterion.max - criterion.tolerance) * THIGH_SHARE) {
      verdict = 'fail';
      advice = criterion.tooHigh;
      measured = 'đùi gần như thẳng đứng';
    }
  }
  return {
    id: criterion.id, title: criterion.title, verdict, advice,
    measured,
    target: criterion.target, source: criterion.source, quote: criterion.quote, page: criterion.page,
  };
}

/**
 * Grades a recording. With `latest`, only the last finished repetition (or the pose of the last seconds) is graded,
 * for spoken comments while the person is still moving; `repetitions` still counts all of them.
 */
export function analyze(frames: Frame[], id: ExerciseId, latest = false): AnalysisResult {
  const exercise = exerciseById(id);
  if (!exercise) throw new Error(`Unknown exercise: ${id}`);
  const refuse = (reason: string, view: View | null = null): AnalysisResult => ({
    exercise: id, status: 'insufficient', reason, view, repetitions: 0, score: null, criteria: [], keyTime: null,
  });

  const items = frames.map(measure).filter((m): m is Measures => m !== null);
  if (items.length < MIN_FRAMES || items.length < frames.length * MIN_VISIBLE_SHARE) {
    return refuse('Không thấy rõ toàn thân người tập. Lùi camera để thấy từ đầu đến bàn chân.');
  }
  const facing = items.filter((m) => m.facesCamera).length * 2 >= items.length;
  const view = viewOf(median(items.map((m) => m.yaw))!, facing);

  const legsSeen = items.filter((m) => m.knee !== null).length * 2 >= items.length;
  if (latest && !legsSeen) return refuse('Chưa thấy bàn chân. Hãy lùi ra xa hơn.', view);

  let attempts: Attempt[] = [];
  const end = items[items.length - 1].time;
  if (exercise.signal) attempts = findAttempts(items, exercise);
  if (latest) attempts = attempts.filter((a) => a.peak.time <= end - PEAK_SETTLED);
  const repetitions = attempts.length;
  if (latest && exercise.signal) {
    if (!repetitions) return refuse('Chưa thấy động tác. Bạn hãy bắt đầu tập.', view);
    attempts = attempts.slice(-1);
  }
  if (!attempts.length) {
    if (id === 'basketball_chest') {
      return refuse('Chưa thấy động tác đẩy tay về trước. Bắt đầu với tay trước bụng rồi duỗi thẳng tay.', view);
    }
    const held = latest ? items.filter((m) => m.time >= end - LATEST_HOLD_SECONDS) : items;
    const hold = findHold(held, id === 'volleyball_ready' ? (m) => m.knee ?? 180 : (m) => -(m.reach ?? 0));
    if (!hold) return refuse('Chưa thấy tư thế được giữ yên. Giữ tư thế ít nhất 2 giây.', view);
    attempts = [{ prepare: hold, peak: hold }];
  }

  const criteria = exercise.criteria.map((c) => grade(c, attempts, view));
  const graded = criteria.filter((c) => c.verdict !== 'unclear');
  if (!legsSeen) return { ...refuse(NO_LEGS, view), criteria };
  // A score from a few leftover criteria would look like a verdict on the whole technique.
  if (graded.length * 2 < criteria.length) {
    return { ...refuse('Góc quay này không đủ để chấm. Hãy đứng xoay ngang, một vai hướng về điện thoại.', view), criteria };
  }
  return {
    exercise: id, status: 'ok', reason: '', view, repetitions, criteria,
    score: Math.round((graded.filter((c) => c.verdict === 'pass').length / graded.length) * 100),
    keyTime: attempts[attempts.length >> 1].peak.time,
  };
}
