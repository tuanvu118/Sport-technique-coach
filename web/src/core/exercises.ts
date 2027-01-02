import type { Measures } from './measure';
import type { ExerciseId, LimitSource, View } from './types';

export type Criterion = {
  id: string;
  title: string;
  /** hold: still pose. prepare / peak: start and end of one repetition. */
  phase: 'hold' | 'prepare' | 'peak';
  value: (m: Measures, start: Measures) => number | null;
  min: number;
  max: number;
  /** Measuring error allowed outside min/max before the criterion fails. */
  tolerance: number;
  unit: '°' | '%' | 'bàn chân' | 'vai' | 'thân';
  target: string;
  /** textbook: the number is printed there. derived: our number for the textbook's words or figure. */
  source: LimitSource;
  quote: string;
  page: string;
  tooLow: string;
  tooHigh: string;
  views: View[];
};

export type Exercise = {
  id: ExerciseId;
  sport: 'Bóng chuyền' | 'Bóng rổ';
  name: string;
  summary: string;
  /** Read aloud while the person takes position, so it must fit in the countdown. */
  cue: string;
  steps: string[];
  mistakes: string[];
  /** Signal that rises once per repetition; null for a still pose. */
  signal: ((m: Measures) => number | null) | null;
  prominence: number;
  criteria: Criterion[];
};

const SAGITTAL: View[] = ['side', 'oblique'];
const ACROSS: View[] = ['front', 'back', 'oblique'];
const ANY: View[] = ['side', 'oblique', 'front', 'back'];

const VOLLEYBALL = 'Giáo trình Bóng chuyền BAS 1106';
const BASKETBALL = 'Giáo trình Bóng rổ BAS 1107';

export const EXERCISES: Exercise[] = [
  {
    id: 'volleyball_ready',
    sport: 'Bóng chuyền',
    name: 'Tư thế chuẩn bị',
    summary: 'Tư thế trung bình, tư thế cơ bản nhất khi chuyền bóng và đỡ phát bóng.',
    cue: 'Một chân trước, một chân sau. Khuỵu gối, tay co trước ngực, giữ yên.',
    steps: [
      'Hai chân mở rộng bằng vai hoặc hơn vai, chân trước cách chân sau nửa bàn chân.',
      'Đầu gối gập khoảng 90° - 125°, gót sau hơi kiễng.',
      'Thân trên hơi gập về phía trước, bụng hơi hóp.',
      'Hai khuỷu tay co tự nhiên, hai bàn tay hơi khum ở phía trước ngực.',
      'Giữ yên tư thế ít nhất 2 giây.',
    ],
    mistakes: [],
    signal: null,
    prominence: 0,
    criteria: [
      {
        id: 'knee', title: 'Độ gập gối', phase: 'hold', value: (m) => m.knee,
        min: 90, max: 125, tolerance: 8, unit: '°', target: '90° - 125°', source: 'textbook',
        quote: 'Đầu gối hơi gập lại khoảng từ 90° - 125°', page: `${VOLLEYBALL}, trang 40`,
        tooLow: 'Bạn đang ngồi quá thấp. Nâng hông lên một chút để di chuyển nhanh hơn.',
        tooHigh: 'Chân còn thẳng. Khuỵu gối sâu hơn và hạ thấp trọng tâm.', views: SAGITTAL,
      },
      {
        id: 'stagger', title: 'Chân trước, chân sau', phase: 'hold', value: (m) => m.stagger,
        min: 0.5, max: 2, tolerance: 0.15, unit: 'bàn chân', target: 'lệch khoảng nửa bàn chân trở lên',
        source: 'textbook', quote: 'Chân trước cách chân sau nửa bàn chân', page: `${VOLLEYBALL}, trang 41`,
        tooLow: 'Hai chân đang ngang nhau. Đưa một chân lên trước khoảng nửa bàn chân.',
        tooHigh: 'Hai chân cách nhau quá xa theo chiều trước sau. Thu chân sau lại.', views: SAGITTAL,
      },
      {
        id: 'lean', title: 'Thân hơi gập về trước', phase: 'hold', value: (m) => m.lean,
        min: 10, max: 45, tolerance: 5, unit: '°', target: 'nghiêng trước 10° - 45°', source: 'derived',
        quote: 'Thân trên hơi gập; thân người hơi nhô về phía trước', page: `${VOLLEYBALL}, trang 40 - 41`,
        tooLow: 'Thân đang quá thẳng. Hơi gập thân trên về phía trước.',
        tooHigh: 'Thân gập quá sâu. Nâng ngực lên để quan sát bóng.', views: SAGITTAL,
      },
      {
        id: 'elbow', title: 'Khuỷu tay co tự nhiên', phase: 'hold', value: (m) => m.elbow,
        min: 40, max: 130, tolerance: 10, unit: '°', target: '40° - 130°', source: 'derived',
        quote: 'Hai khuỷu tay co lại, nách mở tự nhiên', page: `${VOLLEYBALL}, trang 41`,
        tooLow: 'Tay gập quá chặt. Thả lỏng và mở khuỷu tay ra.',
        tooHigh: 'Tay đang duỗi. Co khuỷu tay lại tự nhiên.', views: SAGITTAL,
      },
      {
        id: 'hands', title: 'Bàn tay trước ngực', phase: 'hold', value: (m) => m.handHeight && m.handHeight * 100,
        min: 45, max: 125, tolerance: 10, unit: '%', target: 'ngang tầm ngực', source: 'derived',
        quote: 'Hai bàn tay hơi khum lại theo hình quả bóng phía trước ngực', page: `${VOLLEYBALL}, trang 41`,
        tooLow: 'Tay đang để thấp. Đưa hai bàn tay lên trước ngực.',
        tooHigh: 'Tay đang quá cao. Hạ hai bàn tay xuống trước ngực.', views: ANY,
      },
      {
        id: 'width', title: 'Hai chân rộng bằng vai', phase: 'hold', value: (m) => m.stanceWidth,
        min: 1, max: 2.2, tolerance: 0.15, unit: 'vai', target: 'bằng vai hoặc hơn vai', source: 'textbook',
        quote: 'Hai chân mở rộng bằng vai hoặc hơn vai', page: `${VOLLEYBALL}, trang 40`,
        tooLow: 'Hai chân đang hẹp. Mở rộng chân bằng vai.',
        tooHigh: 'Hai chân mở quá rộng, khó di chuyển. Thu chân lại.', views: ACROSS,
      },
    ],
  },
  {
    id: 'volleyball_forearm',
    sport: 'Bóng chuyền',
    name: 'Đệm bóng hai tay',
    summary: 'Chuyền bóng thấp tay, dùng khi phòng thủ hàng dưới và đỡ bóng tầm thấp.',
    cue: 'Khuỵu gối thấp. Hai tay duỗi thẳng, chắp lại, nâng lên ngang.',
    steps: [
      'Bước chân dài vào tầm bóng, khuỵu thấp, hạ vai.',
      'Hai cánh tay thẳng tự nhiên, hai bàn tay chắp lại.',
      'Dùng sức bả vai nâng cánh tay lên, tay gần song song với mặt sân.',
      'Điểm chạm bóng ở giữa khoảng bụng và ngực.',
      'Mô phỏng động tác nâng tay 3 - 5 lần, mỗi lần trở về tư thế thấp.',
    ],
    mistakes: ['Khuỷu tay bị gập nên bóng đi không chính xác, dễ phạm lỗi hai tiếng.', 'Điểm chạm bóng quá thấp hoặc quá cao.'],
    signal: (m) => m.handHeight,
    prominence: 0.25,
    criteria: [
      {
        id: 'elbow', title: 'Hai tay duỗi thẳng', phase: 'peak', value: (m) => m.elbow,
        min: 160, max: 180, tolerance: 10, unit: '°', target: 'từ 160°', source: 'derived',
        quote: 'Hai cánh tay thẳng tự nhiên', page: `${VOLLEYBALL}, trang 46`,
        tooLow: 'Khuỷu tay bị gập. Duỗi thẳng hai tay và nâng bằng bả vai.', tooHigh: '', views: SAGITTAL,
      },
      {
        id: 'pitch', title: 'Tay gần song song mặt sân', phase: 'peak', value: (m) => m.armPitch,
        min: -30, max: 15, tolerance: 8, unit: '°', target: 'lệch ngang từ -30° đến 15°', source: 'derived',
        quote: 'Khi chạm bóng thì gần như song song với mặt sân', page: `${VOLLEYBALL}, trang 46`,
        tooLow: 'Tay còn chúc xuống. Nâng cánh tay lên gần song song với mặt sân.',
        tooHigh: 'Tay vung quá cao. Dừng tay khi gần song song với mặt sân.', views: SAGITTAL,
      },
      {
        id: 'contact', title: 'Tầm tay giữa bụng và ngực', phase: 'peak', value: (m) => m.handHeight && m.handHeight * 100,
        min: 25, max: 105, tolerance: 10, unit: '%', target: 'giữa bụng và ngực', source: 'derived',
        quote: 'Điểm chạm bóng không thấp quá hoặc cao quá (giữa khoảng bụng và ngực)', page: `${VOLLEYBALL}, trang 47`,
        tooLow: 'Điểm đón bóng quá thấp. Đưa tay lên khoảng giữa bụng và ngực.',
        tooHigh: 'Điểm đón bóng quá cao. Hạ tay xuống giữa bụng và ngực.', views: ANY,
      },
      {
        id: 'knee', title: 'Khuỵu gối thấp', phase: 'prepare', value: (m) => m.knee,
        min: 70, max: 130, tolerance: 8, unit: '°', target: '70° - 130°', source: 'derived',
        quote: 'Chân bước dài, khuỵu thấp, vai hạ thấp', page: `${VOLLEYBALL}, trang 46`,
        tooLow: 'Bạn đang ngồi quá thấp, khó đứng lên đệm bóng.',
        tooHigh: 'Chân còn thẳng. Khuỵu gối thấp trước khi nâng tay.', views: SAGITTAL,
      },
      {
        id: 'stagger', title: 'Bước chân dài', phase: 'prepare', value: (m) => m.stagger,
        min: 0.8, max: 4, tolerance: 0.2, unit: 'bàn chân', target: 'lệch gần một bàn chân trở lên', source: 'derived',
        quote: 'Chân bước dài', page: `${VOLLEYBALL}, trang 46`,
        tooLow: 'Bước chân quá ngắn. Bước một chân dài hơn về phía bóng.',
        tooHigh: 'Bước chân quá dài, khó giữ thăng bằng.', views: SAGITTAL,
      },
      {
        id: 'hands', title: 'Hai bàn tay chắp lại', phase: 'peak', value: (m) => m.wristGap,
        min: 0, max: 0.5, tolerance: 0.1, unit: 'vai', target: 'cổ tay sát nhau', source: 'derived',
        quote: 'Bàn tay chấp lại', page: `${VOLLEYBALL}, trang 46`,
        tooLow: '', tooHigh: 'Hai tay đang tách nhau. Chắp hai bàn tay lại.', views: ACROSS,
      },
    ],
  },
  {
    id: 'basketball_chest',
    sport: 'Bóng rổ',
    name: 'Chuyền hai tay trước ngực',
    summary: 'Cách chuyền cơ bản, nhanh và chính xác ở khoảng cách gần hay trung bình.',
    cue: 'Khuỵu gối, tay trước bụng. Dồn người về trước, duỗi thẳng tay.',
    steps: [
      'Đứng chân trước chân sau, khoảng cách hai chân rộng bằng vai, gối khuỵu.',
      'Hai tay để trước bụng trên, cánh tay thả lỏng tự nhiên.',
      'Ngả người nhanh về trước, chân sau đạp đất.',
      'Đưa hai tay từ dưới lên thành vòng cung nhỏ rồi duỗi về hướng chuyền.',
      'Kết thúc: hai tay duỗi thẳng, trọng tâm dồn về trước. Lặp lại 3 - 5 lần.',
    ],
    mistakes: ['Không sử dụng được lực của cổ tay khi chuyền.', 'Phối hợp không nhịp nhàng giữa tay, chân và thân.'],
    signal: (m) => m.reach,
    // Above the wind-up dip drawn in figure 8, so that the dip is not counted as its own pass.
    prominence: 0.45,
    criteria: [
      {
        id: 'knee', title: 'Khuỵu gối khi chuẩn bị', phase: 'prepare', value: (m) => m.knee,
        min: 90, max: 155, tolerance: 8, unit: '°', target: '90° - 155°', source: 'derived',
        quote: 'Khoảng cách 2 chân rộng bằng vai, gối khuỵu', page: `${BASKETBALL}, trang 22`,
        tooLow: 'Bạn đang ngồi quá thấp. Nâng hông lên một chút.',
        tooHigh: 'Chân còn thẳng. Khuỵu gối để lấy lực từ chân.', views: SAGITTAL,
      },
      {
        id: 'stagger', title: 'Chân trước, chân sau', phase: 'prepare', value: (m) => m.stagger,
        min: 0.5, max: 5, tolerance: 0.15, unit: 'bàn chân', target: 'lệch từ nửa bàn chân', source: 'derived',
        quote: 'TTCB đứng chân trước, chân sau', page: `${BASKETBALL}, trang 22`,
        tooLow: 'Hai chân đang ngang nhau. Đưa một chân lên trước.',
        tooHigh: 'Hai chân cách nhau quá xa. Thu chân sau lại.', views: SAGITTAL,
      },
      {
        id: 'start', title: 'Tay ở trước bụng trên', phase: 'prepare', value: (m) => m.handHeight && m.handHeight * 100,
        min: 20, max: 85, tolerance: 10, unit: '%', target: 'ngang bụng trên', source: 'derived',
        quote: 'Cánh tay thả lỏng tự nhiên, bóng để ở trước bụng trên', page: `${BASKETBALL}, trang 22`,
        tooLow: 'Tay chuẩn bị quá thấp. Đưa tay lên trước bụng trên.',
        tooHigh: 'Tay chuẩn bị quá cao. Hạ tay xuống trước bụng trên.', views: ANY,
      },
      {
        id: 'elbow', title: 'Duỗi thẳng tay khi chuyền', phase: 'peak', value: (m) => m.elbow,
        min: 160, max: 180, tolerance: 10, unit: '°', target: 'từ 160°', source: 'derived',
        quote: 'Sau khi bóng dời khỏi tay, hai tay duỗi thẳng', page: `${BASKETBALL}, trang 22`,
        tooLow: 'Tay chưa duỗi hết. Đẩy tay thẳng về hướng chuyền.', tooHigh: '', views: SAGITTAL,
      },
      {
        id: 'pitch', title: 'Tay đẩy về hướng chuyền', phase: 'peak', value: (m) => m.armPitch,
        min: -20, max: 25, tolerance: 8, unit: '°', target: 'lệch ngang từ -20° đến 25°', source: 'derived',
        quote: 'Duỗi cánh tay về hướng chuyền', page: `${BASKETBALL}, trang 22 - 23 (hình 8)`,
        tooLow: 'Tay đẩy chúc xuống. Đẩy ngang tầm ngực về phía trước.',
        tooHigh: 'Tay đẩy quá cao. Đẩy ngang tầm ngực về phía trước.', views: SAGITTAL,
      },
      {
        id: 'weight', title: 'Dồn trọng tâm về trước', phase: 'peak',
        value: (m, start) => (m.weight === null || start.weight === null ? null : (m.weight - start.weight) * 100),
        min: 10, max: 150, tolerance: 3, unit: '%', target: 'hông tiến về trước', source: 'derived',
        quote: 'Ngả người nhanh về trước, chân sau đạp đất; trọng tâm dồn về hướng chuyền', page: `${BASKETBALL}, trang 22`,
        tooLow: 'Bạn mới chỉ dùng tay. Đạp chân sau và dồn người về trước khi chuyền.',
        tooHigh: 'Người lao về trước quá nhiều.', views: SAGITTAL,
      },
    ],
  },
];

/** Criteria that one limb hides from the other when the person stands side-on. */
export const hiddenFromSide = (exercise: Exercise) => exercise.criteria.filter((c) => !c.views.includes('side'));

export const exerciseById = (id: string) => EXERCISES.find((e) => e.id === id);
