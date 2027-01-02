import { hiddenFromSide, type Exercise } from '../core/exercises';

export const STAND_SPOKEN = 'Dựng điện thoại thẳng đứng. Bạn đứng xoay ngang, một vai hướng về điện thoại, rồi lùi ra đến khi thấy cả bàn chân.';
export const STAND_SHORT = 'Đứng xoay ngang, một vai hướng về điện thoại, thấy từ đầu đến bàn chân.';

/** Seen from above: the phone on the left, the person with one shoulder towards it. */
const FromAbove = () => (
  <svg className="from-above" viewBox="0 0 300 104" role="img" aria-label="Nhìn từ trên xuống: một vai hướng về điện thoại, mặt nhìn sang bên">
    <rect className="phone" x="14" y="40" width="9" height="36" rx="2" />
    <path className="distance" d="M34 58H198" />
    <text x="116" y="48">2,5 - 4 m</text>
    <text x="2" y="96">Điện thoại</text>
    <ellipse className="shoulders" cx="240" cy="58" rx="32" ry="12" />
    <circle className="head" cx="240" cy="55" r="11" />
    <path className="facing" d="M240 38V12m-8 9 8-9 8 9" />
    <text x="240" y="96">Người tập</text>
  </svg>
);

export function Standing({ exercise }: { exercise: Exercise }) {
  const hidden = hiddenFromSide(exercise);
  return (
    <div className="standing">
      <h2>Cách đứng</h2>
      <FromAbove />
      <ul>
        <li>Dựng điện thoại <b>thẳng đứng</b>, cao ngang hông.</li>
        <li>Đứng <b>xoay ngang</b>, một vai hướng về điện thoại.</li>
        <li>Lùi ra 2,5 - 4 m, đến khi thấy từ đầu đến bàn chân.</li>
        <li>Chỉ một người trong khung hình.</li>
        {hidden.map((c) => (
          <li key={c.id}>Mục <b>{c.title}</b> khó thấy khi đứng ngang. Muốn chấm mục này, quay thêm một lần <b>đứng chéo 45°</b>, mặt hơi hướng về điện thoại.</li>
        ))}
      </ul>
    </div>
  );
}
