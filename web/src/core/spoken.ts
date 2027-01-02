import { COUNT, introduction } from './coach';
import { EXERCISES, hiddenFromSide } from './exercises';
import { sentences } from './recordings';

/** Sentences written elsewhere in the code; tests/spoken.test.ts fails when one is missing here. */
const FIXED = [
  'Dựng điện thoại thẳng đứng. Bạn đứng xoay ngang, một vai hướng về điện thoại, rồi lùi ra đến khi thấy cả bàn chân.',
  'Có nhiều người trong khung hình. Người tập hãy giơ một tay lên cao.', 'Đã chọn người tập.', 'Bắt đầu',
  'Chưa thấy người tập. Hãy đứng vào giữa khung hình.', 'Chưa thấy bàn chân. Hãy lùi ra xa hơn.',
  'Không thấy rõ toàn thân người tập. Lùi camera để thấy từ đầu đến bàn chân.',
  'Không thấy đủ hai chân nên chưa thể cho điểm. Lùi ra xa để thấy từ đầu đến bàn chân.',
  'Chưa thấy động tác. Bạn hãy bắt đầu tập.',
  'Chưa thấy động tác đẩy tay về trước. Bắt đầu với tay trước bụng rồi duỗi thẳng tay.',
  'Chưa thấy tư thế được giữ yên. Giữ tư thế ít nhất 2 giây.',
  'Góc quay này không đủ để chấm. Hãy đứng xoay ngang, một vai hướng về điện thoại.',
  'Camera đã dừng vì bạn rời khỏi trang hoặc màn hình bị tắt.', 'Camera bị điện thoại ngắt giữa chừng.',
  'Kết quả tính trên phần đã quay.',
  'Tốt! Tốt. Tốt, tiếp tục giữ yên.', 'Chưa chấm được. Đã chấm xong. Cần sửa: Không thấy lỗi cần sửa.',
];

const scores = (criteria: number) => Array.from({ length: criteria }, (_, n) => n + 1)
  .flatMap((of) => Array.from({ length: of + 1 }, (_, passed) => `Bạn đạt ${Math.round((passed / of) * 100)} phần trăm.`));

/** Everything the app can say. The recordings are made from this list. */
export function allSentences(extra: string[] = []): string[] {
  const texts = [
    ...FIXED, ...extra, ...COUNT.slice(1).map((n) => `${n}.`),
    ...EXERCISES.flatMap((e) => [
      introduction(e), ...scores(e.criteria.length),
      ...e.criteria.flatMap((c) => [c.tooLow, c.tooHigh, `${c.title} đã đúng.`]),
      hiddenFromSide(e).length ? `Muốn chấm thêm mục ${hiddenFromSide(e).map((c) => c.title).join(', ')}, hãy quay thêm một lần đứng chéo 45 độ.` : '',
    ]),
  ];
  return [...new Set(texts.flatMap(sentences))];
}
