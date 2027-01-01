import { useEffect, useState } from 'react';
import { DIG_LOW, DIG_TOP, frame, mix, PASS_END, PASS_START, READY } from '../core/reference';
import type { ExerciseId } from '../core/types';
import { BONES } from '../pose/draw';

const POSES = {
  volleyball_ready: [READY, READY],
  volleyball_forearm: [DIG_LOW, DIG_TOP],
  basketball_chest: [PASS_START, PASS_END],
} as const;

/** Side-view figure of the reference movement. */
export function Figure({ id, moving = false }: { id: ExerciseId; moving?: boolean }) {
  const [phase, setPhase] = useState(moving ? 0 : 1);
  useEffect(() => {
    if (!moving || matchMedia('(prefers-reduced-motion: reduce)').matches) { setPhase(1); return; }
    let request = 0;
    const tick = (now: number) => {
      setPhase((1 - Math.cos(now / 480)) / 2);
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [moving]);
  const { image } = frame(mix(...POSES[id], phase), 90, 0);
  const at = (i: number) => ({ x: (image[i].x - 1) * 100, y: (image[i].y - 2) * 100 });
  const head = at(0);
  return (
    <svg className="figure" viewBox="-75 -165 175 180" role="img" aria-label="Hình minh họa tư thế nhìn ngang">
      <line className="ground" x1="-65" x2="85" y1="8" y2="8" />
      {BONES.map(([a, b]) => {
        const p = at(a), q = at(b);
        return <line key={`${a}-${b}`} className={a % 2 ? 'limb near' : 'limb'} x1={p.x} y1={p.y} x2={q.x} y2={q.y} />;
      })}
      <circle className="head" cx={head.x - 4} cy={head.y} r="11" />
    </svg>
  );
}
