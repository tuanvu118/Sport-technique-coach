import { exerciseById } from '../core/exercises';
import type { AnalysisResult, CriterionResult, Verdict } from '../core/types';

const VERDICT: Record<Verdict, string> = { pass: 'Đạt', fail: 'Cần sửa', unclear: 'Không nhìn rõ' };
const VIEW = { side: 'ngang người', oblique: 'chếch', front: 'phía trước', back: 'phía sau' };
const ORDER: Verdict[] = ['fail', 'pass', 'unclear'];

const Criterion = ({ item }: { item: CriterionResult }) => (
  <li className={`criterion ${item.verdict}`}>
    <div className="criterion-head"><h3>{item.title}</h3><span className="verdict">{VERDICT[item.verdict]}</span></div>
    {item.advice && <p className="advice">{item.advice}</p>}
    <p className="values">
      {item.measured && <>Đo được <b>{item.measured}</b>, </>}{item.source === 'textbook' ? 'giáo trình yêu cầu' : 'mức tham khảo'} {item.target}
    </p>
    <details><summary>Giáo trình viết gì</summary><blockquote>{item.quote}</blockquote><small>{item.page}</small></details>
  </li>
);

export function Result({ result, image }: { result: AnalysisResult; image: string | null }) {
  const exercise = exerciseById(result.exercise)!;
  const items = ORDER.flatMap((v) => result.criteria.filter((c) => c.verdict === v));
  const count = (v: Verdict) => result.criteria.filter((c) => c.verdict === v).length;
  return (
    <div className="result">
      <div className="result-main">
        {image && <img className="result-picture" src={image} alt="Khung hình được chấm, có vẽ khung xương" />}
        {result.status === 'ok' ? (
          <div className="score">
            <strong>{result.score}%</strong>
            <div>
              <h2>{exercise.name}</h2>
              <p>{count('pass')} đạt, {count('fail')} cần sửa, {count('unclear')} không nhìn rõ</p>
              <p>Góc quay {VIEW[result.view!]}{result.repetitions > 0 && `, ${result.repetitions} lần thực hiện`}</p>
            </div>
          </div>
        ) : <div className="notice"><h2>Chưa chấm được</h2><p>{result.reason}</p></div>}
        {result.status === 'ok' && result.reason && <p className="notice">{result.reason}</p>}
        {result.status === 'ok' && <p className="scope">Chỉ chấm tư thế, chưa chấm đường bóng.</p>}
      </div>
      {items.length > 0 && <ul className="criteria">{items.map((c) => <Criterion key={c.id} item={c} />)}</ul>}
    </div>
  );
}
