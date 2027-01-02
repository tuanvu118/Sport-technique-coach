import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { analyze } from '../core/analyze';
import { createCoach, introduction, summary } from '../core/coach';
import type { Exercise } from '../core/exercises';
import { framingProblem } from '../core/measure';
import { createArea, createFollower } from '../core/people';
import type { AnalysisResult, CriterionResult, Frame } from '../core/types';
import { drawChosen, drawOther, drawPose } from '../pose/draw';
import { createEngine, type PoseEngine } from '../pose/engine';
import { lightMode, markCamera } from '../pose/recovery';
import { SAMPLE_FPS, snapshot } from '../pose/video';
import { STAND_SHORT } from './Standing';
import { canSpeakVietnamese, hush, speak } from './voice';

const COUNTDOWN = 8;
/** Longer when somebody first has to raise a hand to be picked out. */
const COUNTDOWN_MANY = 14;
const RECORD_SECONDS = 20;
const LIVE_SECONDS = 8;
const STALLED_AFTER = 3000;
/** How long the start waits for somebody who is not fully in the picture yet. */
const WAIT_FOR_BODY = 12000;

type Phase = { name: 'loading'; percent?: number } | { name: 'ready' } | { name: 'countdown'; left: number } | { name: 'waiting' } | { name: 'recording'; left: number };

function cameraError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (!navigator.mediaDevices) return 'Camera chỉ hoạt động khi mở trang bằng HTTPS.';
  if (name === 'NotAllowedError') return 'Bạn chưa cho phép dùng camera. Mở quyền camera trong trình duyệt rồi thử lại.';
  if (name === 'NotFoundError') return 'Không tìm thấy camera trên thiết bị này.';
  if (name === 'NotReadableError') return 'Camera đang được ứng dụng khác sử dụng.';
  return 'Không mở được camera. Bạn có thể tải video lên.';
}

export type Facing = 'environment' | 'user';

export function CameraView({ exercise, startFacing, onDone, onCancel }: {
  exercise: Exercise;
  startFacing: Facing;
  onDone: (result: AnalysisResult, image: string | null) => void;
  onCancel: (error?: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [facing, setFacing] = useState<Facing>(startFacing);
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });
  const [live, setLive] = useState<AnalysisResult | null>(null);
  const [crowd, setCrowd] = useState<'none' | 'choose' | 'chosen'>('none');
  const scene = useRef<{ people: Frame[]; time: number; follower: ReturnType<typeof createFollower> }>(null);
  const [framing, setFraming] = useState<string | null>(null);
  const [voice, setVoice] = useState(true);
  const voiceOn = useRef(voice);
  voiceOn.current = voice;
  // The frame loop reads these; they must not restart it.
  const clock = useRef<{ start: number | null; end: number }>({ start: null, end: 0 });
  const callbacks = useRef({ onDone, onCancel });
  callbacks.current = { onDone, onCancel };

  useEffect(() => {
    let stopped = false;
    let request = 0;
    let stream: MediaStream | undefined;
    let engine: PoseEngine | undefined;
    let lock: WakeLockSentinel | undefined;
    let frames: Frame[] = [];
    let pictures: { time: number; url: string }[] = [];
    let coach: ReturnType<typeof createCoach> | undefined;
    const follower = createFollower();
    scene.current = { people: [], time: 0, follower };
    let announced = false;
    let areaOf: ReturnType<typeof createArea> | undefined;
    let locked = false;
    let lastFramed = -Infinity, lastAsked = -Infinity;
    let lastPlayed = -1, lastMoved = performance.now();
    let nextSample = 0, lastLive = 0, lastPicture = 0, sampled = 0;
    clock.current = { start: null, end: 0 };
    setPhase({ name: 'loading' });

    const finish = (interrupted = '') => {
      const seenEnough = frames.length * 2 >= sampled;
      const result = analyze(seenEnough ? frames : [], exercise.id);
      if (interrupted && result.status !== 'ok') return callbacks.current.onCancel(interrupted);
      if (interrupted) result.reason = `${interrupted} Kết quả tính trên phần đã quay.`;
      const time = result.keyTime ?? 0;
      const picture = pictures.length
        ? pictures.reduce((a, b) => (Math.abs(b.time - time) < Math.abs(a.time - time) ? b : a)).url : null;
      if (voiceOn.current) speak(summary(result));
      callbacks.current.onDone(result, picture);
    };

    /** The camera stopped by itself: grade what was recorded, or say what happened. */
    const interrupt = (message: string) => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(request);
      finish(message);
    };
    const onHidden = () => {
      if (document.hidden && stream) interrupt('Camera đã dừng vì bạn rời khỏi trang hoặc màn hình bị tắt.');
    };
    const onLeave = () => markCamera(false);
    document.addEventListener('visibilitychange', onHidden);
    addEventListener('pagehide', onLeave);

    const loop = () => {
      if (stopped) return;
      request = requestAnimationFrame(loop);
      const source = video.current, canvas = overlay.current;
      const now = performance.now();
      const track = stream?.getVideoTracks()[0];
      const running = track?.readyState === 'live' && !track.muted;
      if (running && source && source.currentTime !== lastPlayed) { lastPlayed = source.currentTime; lastMoved = now; }
      else if (now - lastMoved > STALLED_AFTER) return interrupt('Camera bị điện thoại ngắt giữa chừng.');
      else if (source?.paused) void source.play().catch(() => undefined);
      if (!source || !canvas || !engine || source.readyState < 2 || now < nextSample) return;
      nextSample = now + 1000 / SAMPLE_FPS - 4;
      const aspect = source.videoWidth / source.videoHeight;
      if (canvas.width !== source.videoWidth) { canvas.width = source.videoWidth; canvas.height = source.videoHeight; }
      const body = follower.body();
      const people = engine.detect(source, now / 1000, aspect, areaOf && body ? areaOf(body) : undefined);
      // Searching takes longer; leave the phone time for everything else.
      if (!locked) nextSample = Math.max(nextSample, performance.now() + Math.min(250, performance.now() - now));
      const frame = follower.follow(people, now / 1000, aspect, locked);
      const many = follower.many(now / 1000);
      scene.current = { people, time: now / 1000, follower };
      setCrowd(!many ? 'none' : follower.chosenByPerson() ? 'chosen' : 'choose');
      if (many && follower.chosenByPerson() && !announced && !locked) { announced = true; if (voiceOn.current) speak(`Đã chọn người tập. ${exercise.cue}`); }
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const other of people) if (other !== frame) drawOther(ctx, other.image, aspect);
      if (frame) drawPose(ctx, frame.image, aspect);
      if (frame && people.length > 1) drawChosen(ctx, frame.image, aspect);
      const problem = framingProblem(frame);
      if (!problem) lastFramed = now;
      const framed = now - lastFramed < 600;
      setFraming(framed ? null : problem);

      const { start } = clock.current;
      if (start === null) return;
      if (now < start) {
        setPhase({ name: 'countdown', left: Math.ceil((start - now) / 1000) });
        // Nobody raised a hand: the person in the red frame still has to hear how to stand.
        if (many && !announced && start - now < 6000) { announced = true; if (voiceOn.current) speak(`Vào vị trí. ${exercise.cue}`); }
        return;
      }
      if (!coach && !framed && now < start + WAIT_FOR_BODY) {
        setPhase({ name: 'waiting' });
        if (voiceOn.current && problem && now - lastAsked > 4000) { lastAsked = now; speak(problem); }
        return;
      }
      if (!locked) {
        // From here on only this person counts. In a group the model gets to see just the part of the picture around them.
        locked = true;
        if (many) areaOf = createArea(aspect);
        nextSample = Infinity;
        engine.setMode('follow').catch(console.error).finally(() => { nextSample = 0; });
        return;
      }
      if (!coach) clock.current.end = now + RECORD_SECONDS * 1000;
      if (!coach) { coach = createCoach(exercise, now); if (voiceOn.current) speak('Bắt đầu'); }
      if (now >= clock.current.end) { stopped = true; cancelAnimationFrame(request); finish(); return; }
      setPhase({ name: 'recording', left: Math.ceil((clock.current.end - now) / 1000) });
      sampled += 1;
      if (frame) {
        frames.push(frame);
        if (now - lastPicture > 250) {
          lastPicture = now;
          pictures.push({ time: frame.time, url: snapshot(source, frame, 480) });
        }
      }
      if (now - lastLive > 600) {
        lastLive = now;
        const inView = frames.length > 0 && now / 1000 - frames[frames.length - 1].time < 1.5;
        const result = analyze(frames.filter((f) => f.time > now / 1000 - LIVE_SECONDS), exercise.id);
        setLive(result);
        const words = coach.next(analyze(inView ? frames : [], exercise.id, true), now);
        if (voiceOn.current && words) speak(words);
      }
    };

    (async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('insecure');
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false, video: { facingMode: facing, width: { ideal: lightMode() ? 640 : 1280 }, height: { ideal: lightMode() ? 480 : 720 } },
        });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        markCamera(true);
        stream.getVideoTracks()[0].addEventListener('ended', () => interrupt('Camera bị điện thoại ngắt giữa chừng.'));
        video.current!.srcObject = stream;
        await video.current!.play();
      } catch (error) {
        if (!stopped) callbacks.current.onCancel(cameraError(error));
        return;
      }
      try {
        const loaded = await createEngine('full', 'search', (share) => {
          const percent = Math.round(share * 100);
          if (!stopped) setPhase((p) => (p.name === 'loading' && p.percent !== percent ? { name: 'loading', percent } : p));
        });
        if (stopped) return loaded.close();
        engine = loaded;
      } catch (error) {
        console.error(error);
        if (!stopped) callbacks.current.onCancel('Không tải được dữ liệu cần để chấm. Kiểm tra mạng rồi thử lại.');
        return;
      }
      lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
      if (stopped) { void lock?.release(); return; }
      setPhase({ name: 'ready' });
      lastMoved = performance.now();
      request = requestAnimationFrame(loop);
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(request);
      document.removeEventListener('visibilitychange', onHidden);
      removeEventListener('pagehide', onLeave);
      markCamera(false);
      stream?.getTracks().forEach((t) => t.stop());
      engine?.close();
      void lock?.release();
      frames = []; pictures = [];
    };
  }, [exercise.id, facing]);

  const seconds = crowd === 'choose' ? COUNTDOWN_MANY : COUNTDOWN;
  const begin = () => {
    const choosing = crowd === 'choose';
    const start = performance.now() + seconds * 1000;
    clock.current = { start, end: start + RECORD_SECONDS * 1000 };
    // Speaking inside the tap also unlocks sound on iPhone.
    if (voice) speak(choosing ? 'Có nhiều người trong khung hình. Người tập hãy giơ một tay lên cao.' : introduction(exercise));
  };
  /** Touching somebody in the picture picks them, until the recording starts. */
  const pick = (event: MouseEvent<HTMLDivElement>) => {
    const source = video.current;
    if (!scene.current || !source?.videoWidth || phase.name === 'recording') return;
    const box = source.getBoundingClientRect();
    const scale = Math.min(box.width / source.videoWidth, box.height / source.videoHeight);
    let x = (event.clientX - box.left - (box.width - source.videoWidth * scale) / 2) / (source.videoHeight * scale);
    const y = (event.clientY - box.top - (box.height - source.videoHeight * scale) / 2) / (source.videoHeight * scale);
    if (facing === 'user') x = source.videoWidth / source.videoHeight - x;
    const { follower, people, time } = scene.current;
    if (people.length > 1) follower.choose({ x, y }, people, time);
  };
  const stopEarly = () => { clock.current.end = performance.now(); };
  const shown: CriterionResult[] = live?.criteria.filter((c) => c.verdict !== 'unclear') ?? [];

  return (
    <section className="camera">
      <div className="stage">
        <div className={facing === 'user' ? 'feed mirrored' : 'feed'} onClick={pick}>
          <video ref={video} playsInline muted />
          <canvas ref={overlay} />
        </div>
        <div className="camera-top">
          <button onClick={() => { hush(); onCancel(); }}>Thoát</button>
          <strong>{exercise.name}</strong>
          <button aria-pressed={voice} onClick={() => { if (voice) hush(); setVoice(!voice); }}>{voice ? 'Tắt tiếng' : 'Bật tiếng'}</button>
        </div>
        {phase.name === 'loading' && (
          <div className="big-message" role="status">
            {phase.percent === undefined ? 'Đang mở camera...' : phase.percent < 100 ? `Đang tải ${phase.percent}%` : 'Đang chuẩn bị...'}
            {phase.percent !== undefined && <progress value={phase.percent} max={100} />}
          </div>
        )}
        {crowd !== 'none' && !framing && (phase.name === 'ready' || phase.name === 'countdown') && (
          <p className="framing" role="status">{crowd === 'chosen' ? 'Đã chọn người trong khung đỏ.' : 'Có nhiều người. Người tập giơ một tay lên cao, hoặc chạm vào người tập.'}</p>
        )}
        {framing && (phase.name === 'ready' || phase.name === 'countdown' || phase.name === 'waiting') && <p className="framing" role="status">{framing}</p>}
        {phase.name === 'countdown' && <p className="count">{phase.left}</p>}
        <div className="camera-bottom">
          {phase.name === 'ready' && (
            <button className="button" onClick={begin}>Bắt đầu sau {seconds} giây</button>
          )}
          {(phase.name === 'loading' || phase.name === 'ready') && (
            <button onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}>
              {facing === 'user' ? 'Dùng camera sau' : 'Dùng camera trước'}
            </button>
          )}
          {phase.name === 'recording' && <><span className="left">Còn {phase.left} giây</span><button className="button" onClick={stopEarly}>Chấm ngay</button></>}
        </div>
      </div>
      <aside className="live" aria-live="off">
        <h2>Nhận xét trực tiếp</h2>
        {phase.name !== 'recording' && <p>{STAND_SHORT}</p>}
        {phase.name === 'ready' && voice && !canSpeakVietnamese() && <p className="hint">Máy này chưa có giọng đọc tiếng Việt nên có thể không nghe được hướng dẫn.</p>}
        {phase.name === 'recording' && !shown.length && <p>{live?.reason || 'Đang theo dõi động tác...'}</p>}
        <ul>{shown.map((c) => <li key={c.id} className={c.verdict}><b>{c.title}</b>{c.advice && <span>{c.advice}</span>}</li>)}</ul>
      </aside>
    </section>
  );
}
