export type Point = { x: number; y: number; z: number; visibility: number };

/** One analysed video frame. `image` is in pixels-like units (aspect already corrected), y down. */
export type Frame = { time: number; image: Point[]; world: Point[] };

export type View = 'side' | 'oblique' | 'front' | 'back';
export type ExerciseId = 'volleyball_ready' | 'volleyball_forearm' | 'basketball_chest';
export type Verdict = 'pass' | 'fail' | 'unclear';

/** Where a limit comes from. Only `textbook` limits are numbers printed in the textbook. */
export type LimitSource = 'textbook' | 'derived';

export type CriterionResult = {
  id: string;
  title: string;
  verdict: Verdict;
  /** Human readable measured value, e.g. "112°". */
  measured: string | null;
  target: string;
  source: LimitSource;
  quote: string;
  page: string;
  advice: string;
};

export type AnalysisResult = {
  exercise: ExerciseId;
  status: 'ok' | 'insufficient';
  /** Why grading was refused, in Vietnamese. Empty when status is ok. */
  reason: string;
  view: View | null;
  repetitions: number;
  /** Share of gradable criteria that pass, 0-100. Null when nothing could be graded. */
  score: number | null;
  criteria: CriterionResult[];
  /** Timestamp of the frame that best shows the graded position. */
  keyTime: number | null;
};
