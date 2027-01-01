import { useEffect, useState } from 'react';
import { EXERCISES, exerciseById } from '../core/exercises';
import { Figure } from './Figure';
import { clearHistory, readHistory, type Session } from './history';
import { Install, isInstalled } from './Install';
import { Practice } from './Practice';
import { Result } from './Result';

const useRoute = () => {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => { setHash(location.hash); scrollTo(0, 0); };
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return hash.replace(/^#\/?/, '').split('/');
};

const NAV = [['', 'Trang chủ'], ['bai-tap', 'Bài tập'], ['lich-su', 'Lịch sử'], ['cai-app', 'Cài app']] as const;

export function App() {
  const [page, id] = useRoute();
  const exercise = id ? exerciseById(id) : undefined;
  const links = NAV.filter(([path]) => path !== 'cai-app' || !isInstalled()).map(([path, label]) => (
    <a key={path} href={`#/${path}`} aria-current={page === path ? 'page' : undefined}>{label}</a>
  ));
  return (
    <>
      <header className="header">
        <div className="wrap">
          <a className="brand" href="#/">
            <img src="./icon.svg" alt="" width="40" height="40" />
            <strong>PTIT SPORT COACH</strong>
          </a>
          <nav className="nav" aria-label="Menu chính">{links}</nav>
        </div>
      </header>
      <main>
        {page === 'tap' && exercise ? <Practice key={exercise.id} exercise={exercise} />
          : page === 'lich-su' ? <History id={id} />
          : page === 'cai-app' ? <Install />
          : page === 'bai-tap' ? <section className="section wrap"><Exercises /></section>
          : <Home />}
      </main>
      <nav className="tabbar" aria-label="Menu dưới">{links}</nav>
    </>
  );
}

const Heading = ({ title }: { title: string }) => <div className="heading"><h2>{title}</h2></div>;

function Home() {
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div>
            <h1>Nhận xét kỹ thuật bóng chuyền, bóng rổ</h1>
            <p>Quay hoặc tải lên một video ngắn để biết động tác của bạn cần sửa chỗ nào.</p>
            <a className="button light" href="#/bai-tap">Chọn bài tập</a>
          </div>
          <Figure id="basketball_chest" moving />
        </div>
      </section>
      <section className="section wrap"><Exercises /></section>
    </>
  );
}

function Exercises() {
  return (
    <>
      <Heading title="Chọn động tác" />
      <div className="cards">
        {EXERCISES.map((e) => (
          <a className="card" key={e.id} href={`#/tap/${e.id}`}>
            <div className="card-picture"><Figure id={e.id} /></div>
            <span className="tag">{e.sport}</span>
            <h3>{e.name}</h3>
            <p>{e.summary}</p>
          </a>
        ))}
      </div>
    </>
  );
}

function History({ id }: { id?: string }) {
  const [sessions, setSessions] = useState<Session[]>(readHistory);
  const open = sessions.find((s) => s.id === id);
  if (open) {
    return (
      <section className="section wrap">
        <a className="back" href="#/lich-su">Quay lại lịch sử</a>
        <Result result={open.result} image={open.image} />
      </section>
    );
  }
  return (
    <section className="section wrap">
      <Heading title="Lịch sử tập" />
      {!sessions.length && <p className="empty">Chưa có lần tập nào. <a href="#/bai-tap">Chọn một bài tập</a> để bắt đầu.</p>}
      <ul className="sessions">
        {sessions.map((s) => (
          <li key={s.id}>
            <a href={`#/lich-su/${s.id}`}>
              {s.image ? <img src={s.image} alt="" /> : <span className="no-picture" />}
              <span><strong>{exerciseById(s.result.exercise)?.name}</strong><small>{new Date(s.at).toLocaleString('vi-VN')}</small></span>
              <b>{s.result.score}%</b>
            </a>
          </li>
        ))}
      </ul>
      {sessions.length > 0 && (
        <button className="button ghost" onClick={() => {
          if (confirm('Xóa toàn bộ lịch sử trên máy này?')) { clearHistory(); setSessions([]); }
        }}>Xóa lịch sử</button>
      )}
    </section>
  );
}
