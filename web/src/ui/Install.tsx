import { useSyncExternalStore, type ReactNode } from 'react';

type InstallPrompt = Event & { prompt: () => Promise<unknown> };

// Chrome and Edge send this once, soon after loading, so it is caught before the page is opened.
let waiting: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const set = (next: InstallPrompt | null) => { waiting = next; listeners.forEach((f) => f()); };
addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); set(event as InstallPrompt); });
addEventListener('appinstalled', () => set(null));
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** True when the page was opened from its home screen icon. */
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches
  || (navigator as { standalone?: boolean }).standalone === true;

const ShareIcon = () => (
  <svg className="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m0 0L8 7m4-4 4 4M7 11H5v10h14V11h-2" /></svg>
);

// Button names follow the Vietnamese help pages of Apple (Safari) and Google (Chrome).
const GUIDES: { id: string; title: string; steps: ReactNode[] }[] = [
  {
    id: 'ios', title: 'iPhone, iPad',
    steps: [
      <>Mở trang này bằng <b>Safari</b>, không mở trong Zalo hay Messenger.</>,
      <>Chạm nút <b>Chia sẻ</b> <ShareIcon />. Nếu không thấy, chạm nút menu cạnh thanh địa chỉ rồi chọn <b>Chia sẻ</b>.</>,
      <>Cuộn xuống, chọn <b>Thêm vào Màn hình chính</b>.</>,
      <>Nếu có mục <b>Mở dưới dạng ứng dụng web</b> thì bật lên, rồi chạm <b>Thêm</b>.</>,
    ],
  },
  {
    id: 'android', title: 'Android',
    steps: [
      <>Mở trang này bằng <b>Chrome</b>, không mở trong Zalo hay Messenger.</>,
      <>Chạm nút <b>⋮</b> ở bên phải thanh địa chỉ.</>,
      <>Chọn <b>Cài đặt và tạo lối tắt</b>. Một số máy ghi là <b>Thêm vào màn hình chính</b>.</>,
      <>Chọn <b>Cài đặt</b>.</>,
    ],
  },
];

export function Install() {
  const prompt = useSyncExternalStore(subscribe, () => waiting);
  const guides = /Android/i.test(navigator.userAgent) ? [...GUIDES].reverse() : GUIDES;
  return (
    <section className="section wrap">
      <div className="heading"><h2>Cài lên điện thoại</h2></div>
      {prompt && (
        <p className="install-now">
          <button className="button" onClick={() => { set(null); void prompt.prompt(); }}>Cài ngay trên máy này</button>
        </p>
      )}
      <div className="installs">
        {guides.map((g) => (
          <div key={g.id}><h3>{g.title}</h3><ol>{g.steps.map((s, i) => <li key={i}>{s}</li>)}</ol></div>
        ))}
      </div>
    </section>
  );
}
