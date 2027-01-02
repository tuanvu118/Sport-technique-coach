import { useEffect, useRef, useState } from 'react';
import { analyze } from '../core/analyze';
import type { Exercise } from '../core/exercises';
import type { AnalysisResult, Frame } from '../core/types';
import { createEngine } from '../pose/engine';
import { wasKilled } from '../pose/recovery';
import { loadVideo, MAX_SECONDS, readPoses, snapshotAt } from '../pose/video';
import { CameraView, type Facing } from './Camera';
import { Figure } from './Figure';
import { saveSession } from './history';
import { Result } from './Result';
import { STAND_SPOKEN, Standing } from './Standing';
import { speak } from './voice';

type State =
  | { step: 'guide'; error?: string }
  | { step: 'camera'; facing: Facing }
  | { step: 'loading'; share: number }
  | { step: 'reading'; share: number }
  | { step: 'result'; result: AnalysisResult; image: string | null };

/** Phones and tablets have a front and a back camera; a computer usually has one webcam. */
const isTouch = () => matchMedia('(pointer: coarse)').matches;

export function Practice({ exercise }: { exercise: Exercise }) {
  const [state, setState] = useState<State>(() => ({
    step: 'guide',
    error: wasKilled() ? 'Điện thoại đã tự tải lại trang khi đang quay. Web vừa chuyển sang chế độ nhẹ hơn, bạn hãy mở camera lại.' : undefined,
  }));
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const openCamera = (facing: Facing) => {
    // Spoken inside the tap, which iPhone requires before a page may make sound.
    speak(STAND_SPOKEN);
    setState({ step: 'camera', facing });
  };

  const finish = (result: AnalysisResult, image: string | null) => {
    if (result.status === 'ok') {
      saveSession({ id: Date.now().toString(36), at: new Date().toISOString(), result, image });
    }
    setState({ step: 'result', result, image });
    scrollTo(0, 0);
  };

  const readFile = async (file: File) => {
    const controller = new AbortController();
    abort.current = controller;
    setState({ step: 'loading', share: 0 });
    let video: HTMLVideoElement | undefined;
    try {
      video = await loadVideo(file);
      const engine = await createEngine('heavy', 'search', (share) => { if (!controller.signal.aborted) setState({ step: 'loading', share }); });
      let frames: Frame[], many: boolean, total: number;
      try {
        ({ frames, many, total } = await readPoses(video, engine, exercise.id, (share) => setState({ step: 'reading', share }), controller.signal));
      } finally {
        engine.close();
      }
      const result = analyze(frames, exercise.id);
      if (many && result.status === 'ok') result.reason = 'Trong video có nhiều người. Kết quả tính cho người được vẽ khung xương trong ảnh.';
      if (frames.length * 2 < total && result.status === 'ok') {
        Object.assign(result, {
          status: 'insufficient', score: null,
          reason: 'Hơn nửa video không thấy người tập. Cắt bớt video hoặc quay lại với toàn thân trong khung hình.',
        });
      }
      const image = frames.length ? await snapshotAt(video, frames, result.keyTime ?? frames[frames.length >> 1].time) : null;
      if (!controller.signal.aborted) finish(result, image);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error(error);
      setState({ step: 'guide', error: error instanceof Error ? error.message : 'Không đọc được video.' });
    } finally {
      if (video) URL.revokeObjectURL(video.src);
    }
  };

  if (state.step === 'camera') {
    return <CameraView exercise={exercise} startFacing={state.facing} onDone={finish} onCancel={(error) => setState({ step: 'guide', error })} />;
  }
  return (
    <section className="section wrap">
      <a className="back" href="#/bai-tap">Tất cả bài tập</a>
      {state.step === 'result' && (
        <>
          <Result result={state.result} image={state.image} />
          <button className="button" onClick={() => setState({ step: 'guide' })}>Tập lại</button>
        </>
      )}
      {(state.step === 'loading' || state.step === 'reading') && (
        <div className="reading" role="status">
          <h2>{state.step === 'reading' ? 'Đang phân tích video' : 'Đang tải'}</h2>
          <progress value={state.share || undefined} max={1} />
          <p>{Math.round(state.share * 100)}%</p>
          <button className="button ghost" onClick={() => { abort.current?.abort(); setState({ step: 'guide' }); }}>Hủy</button>
        </div>
      )}
      {state.step === 'guide' && (
        <div className="guide">
          <div>
            <span className="tag">{exercise.sport}</span>
            <h1>{exercise.name}</h1>
            <p className="lead">{exercise.summary}</p>
            {state.error && <p className="notice" role="alert">{state.error}</p>}
            <Standing exercise={exercise} />
            <div className="actions">
              {isTouch() ? (
                <>
                  <button className="button" onClick={() => openCamera('environment')}>Mở camera sau</button>
                  <button className="button" onClick={() => openCamera('user')}>Mở camera trước</button>
                </>
              ) : (
                <button className="button" onClick={() => openCamera('user')}>Mở camera</button>
              )}
              <label className="button ghost">
                Tải video lên
                <input type="file" accept="video/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); }} />
              </label>
            </div>
            <p className="hint">Chấm tối đa {MAX_SECONDS} giây đầu của video.</p>
            <h2>Cách thực hiện</h2>
            <ol>{exercise.steps.map((s) => <li key={s}>{s}</li>)}</ol>
            {exercise.mistakes.length > 0 && <><h2>Lỗi thường gặp</h2><ul>{exercise.mistakes.map((m) => <li key={m}>{m}</li>)}</ul></>}
          </div>
          <aside className="placement">
            <Figure id={exercise.id} moving />
          </aside>
        </div>
      )}
    </section>
  );
}
