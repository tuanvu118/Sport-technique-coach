import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import time
import uuid

from sportcoach.assessment import EXERCISES, StableAssessment, assess


def main():
    parser = argparse.ArgumentParser(description='Visible posture prototype, not full technique grading')
    parser.add_argument('--exercise', choices=EXERCISES, required=True)
    parser.add_argument('--phase', choices=['prepare', 'extend'], default='prepare')
    parser.add_argument('--source', default='0')
    parser.add_argument('--device', default='cpu')
    parser.add_argument('--no-window', action='store_true')
    args = parser.parse_args()
    import cv2
    from sportcoach.pose import PoseEstimator
    root = Path(__file__).resolve().parents[1]
    estimator = PoseEstimator(root / 'models/yolov8n-pose.pt', args.device)
    source = int(args.source) if args.source.isdecimal() else str(Path(args.source).resolve())
    capture = cv2.VideoCapture(source)
    if not capture.isOpened():
        raise RuntimeError('Cannot open source; check camera or video path')
    policy = StableAssessment()
    report = {'exercise': args.exercise, 'phase': args.phase, 'scope': 'visible_posture_only',
              'rules_validated_by_teacher': False, 'recorded_at': datetime.now(timezone.utc).isoformat(),
              'transitions': []}
    previous_signature = None
    started = time.monotonic()
    index = 0
    fps = capture.get(cv2.CAP_PROP_FPS)
    fps = fps if 0 < fps <= 240 else 25
    try:
        while True:
            ok, frame = capture.read()
            if not ok:
                break
            timestamp = time.monotonic() - started if isinstance(source, int) else index / fps
            index += 1
            person = estimator.observe(frame)
            result = assess(person['points'], args.exercise, args.phase) if person else {'status': 'insufficient', 'checks': [], 'scope': 'visible_posture_only'}
            result = policy.update(result, timestamp)
            failed = [item['name'] for item in result['checks'] if not item['matches']]
            signature = (result['status'], result['confirmed'], tuple(failed))
            if signature != previous_signature:
                report['transitions'].append({'time': round(timestamp, 3), 'status': result['status'],
                                              'confirmed': result['confirmed'], 'checks': result['checks']})
                previous_signature = signature
            color = (0, 190, 0) if result['confirmed'] and result['status'] == 'posture_matches_prototype' else (0, 190, 230)
            if person:
                left, top, right, bottom = map(int, person['box'])
                cv2.rectangle(frame, (left, top), (right, bottom), color, 2)
            label = result['status'] if result['confirmed'] or result['status'] == 'insufficient' else 'collecting_posture'
            cv2.putText(frame, label, (15, 30), cv2.FONT_HERSHEY_SIMPLEX, .6, color, 2)
            for offset, name in enumerate(failed[:4]):
                cv2.putText(frame, name, (15, 60 + 25 * offset), cv2.FONT_HERSHEY_SIMPLEX, .5, color, 1)
            if not args.no_window:
                cv2.imshow('Sports technique - prototype posture only; Q to stop', frame)
                if cv2.waitKey(1) & 0xFF == ord('q'):
                    break
    finally:
        capture.release()
        if not args.no_window:
            cv2.destroyAllWindows()
        output = root / 'outputs'
        output.mkdir(exist_ok=True)
        path = output / f'session_{uuid.uuid4().hex[:12]}.json'
        path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
        print(f'Saved posture report: {path}')


if __name__ == '__main__':
    main()
