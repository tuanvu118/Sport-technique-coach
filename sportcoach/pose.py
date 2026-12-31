from pathlib import Path


class PoseEstimator:
    def __init__(self, weights, device='cpu'):
        from ultralytics import YOLO
        path = Path(weights)
        if not path.is_file():
            raise FileNotFoundError(f'Missing local pose checkpoint: {path}')
        self.model = YOLO(str(path))
        self.device = device

    def observe(self, frame):
        output = self.model.predict(frame, imgsz=640, conf=.4, device=self.device, verbose=False)[0]
        if output.keypoints is None or output.boxes is None or len(output.boxes) != 1:
            return None
        return {'points': output.keypoints.data[0].cpu().numpy().tolist(),
                'box': output.boxes.xyxy[0].cpu().numpy().tolist()}
