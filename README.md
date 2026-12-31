# Sports Technique Coach

Dự án độc lập kiểm tra một số tiêu chí tư thế trong bóng chuyền và bóng rổ. Không import hoặc cần chạy FightWatch. Đây là nền tảng demo, **chưa phải hệ thống chấm đúng/sai toàn bộ kỹ thuật**.

## Ba nội dung khởi đầu

| Nội dung từ giáo trình | Prototype kiểm tra | Chưa kiểm tra |
|---|---|---|
| Tư thế chuẩn bị bóng chuyền | Độ rộng chân, góc gối | Trọng tâm thật, hướng nhìn, bước chân theo chiều sâu |
| Đệm bóng hai tay | Khuỷu duỗi, hai cổ tay gần nhau, vị trí tay dưới vai | Tiếp xúc bóng, mặt phẳng cẳng tay 3D, lực, đường bóng |
| Chuyền bóng rổ hai tay trước ngực | Tư thế chuẩn bị hoặc duỗi tay, độ cao tay | Ngón tay/cổ tay chi tiết, bóng rời tay, phối hợp chân và độ chính xác đường chuyền |

Chọn bài và pha **thủ công**, một người trong ảnh. Demo trước với mô phỏng không bóng, camera cố định trước người/hơi chếch, thấy đủ chân/tay; không coi mô phỏng là đã đạt kỹ thuật có bóng. Góc quay sai hoặc khớp thiếu phải thu lại video thay vì hạ ngưỡng tùy tiện.

## Core được tái sử dụng

- Chỉ sao chép checkpoint pretrained `YOLOv8n-pose` từ dự án cũ: tìm 17 khớp cơ thể.
- Phần đánh giá tư thế và giữ kết quả ổn định là code mới, chỉ phụ thuộc thư viện chuẩn ở lớp đánh giá.
- Không mang SlowOnly/Faster R-CNN, head đánh/chạy/ngã/vật, LSTM, extension vũ khí, notebook cũ, log, video hay `.venv` sang.
- Checkpoint pose chưa được fine-tune cho thể dục và **không tự biết động tác đúng/sai**.

## Cài riêng

Cần Python 3.10–3.12. Ví dụ khi máy có Python 3.11:

```powershell
git clone https://github.com/tuanvu118/Sport-technique-coach.git
cd Sport-technique-coach
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Không copy môi trường từ dự án cũ. Cài thư viện có thể tải PyTorch dung lượng lớn; chưa tự cài trong đợt khởi tạo này. `models/yolov8n-pose.pt` đã có local, không cần lấy từ repo cũ lúc chạy.

Repository đã kèm checkpoint `models/yolov8n-pose.pt` và hai giáo trình `.doc` trong `references/`; clone bình thường là có các file này, không cần Git LFS hay truy cập dự án cũ. Nguồn và SHA-256 checkpoint được ghi trong `models/provenance.json`. Giáo trình chỉ cần khi đối chiếu tiêu chí, không cần để chạy chương trình. Môi trường Python và thư viện vẫn cần cài bằng lệnh trên; cần webcam hoặc video của bạn để chạy demo. Chưa kèm video mẫu.

Trên Linux/macOS, tạo môi trường bằng `python3.11 -m venv .venv`, rồi dùng `.venv/bin/python` thay cho `.\\.venv\\Scripts\\python.exe` trong các lệnh. Cần môi trường desktop để hiển thị cửa sổ; khi xử lý file video không có màn hình, thêm `--no-window`.

## Chạy thử

```powershell
.\.venv\Scripts\python.exe -m sportcoach.cli --exercise volleyball_ready --source 0
.\.venv\Scripts\python.exe -m sportcoach.cli --exercise volleyball_forearm --source "D:\video.mp4"
.\.venv\Scripts\python.exe -m sportcoach.cli --exercise basketball_chest --phase prepare --source 0
```

Nhấn Q để dừng. `--phase extend` thử riêng pha duỗi tay chuyền trước ngực. Có thể thêm `--device cuda:0` sau khi môi trường CUDA tương thích; CPU là mặc định. Không tự mở camera khi import/chạy test. Chưa có giao diện web hay pipeline đồng bộ AI/video riêng ở bản khởi tạo.

Kết quả: `posture_matches_prototype` (khớp tiêu chí thử nghiệm), `needs_adjustment` (tiêu chí chưa khớp), `insufficient` (thiếu khớp/nhiều người/không thấy người), `collecting_posture` (chờ kết quả ổn định). Chỉ lưu thay đổi trạng thái vào `outputs/session_*.json`, không tự ghi video.

## Cấu trúc gọn

```text
sportcoach/       # pose.py, assessment.py, cli.py
tests/            # kiểm thử toán học và tính ổn định, không cần model
models/           # một checkpoint pose + nguồn/checksum
references/       # hai giáo trình gốc và ghi chú tiêu chí
data/             # dữ liệu gán nhãn sau này, không đưa Git
outputs/          # báo cáo phiên, không đưa Git
requirements.txt
pyproject.toml
```

Kiểm thử: `python -m unittest discover -s tests -v` (không cần cài Ultralytics cho test thuần toán). Không xóa tests: chúng ngăn lỗi thiếu khớp hoặc đổi công thức gây chấm sai. Bản đầu chưa có độ chính xác thực nghiệm để công bố.

## Để đạt mục tiêu chấm kỹ thuật thật

1. Giảng viên xác nhận ba nội dung và rubric; xem `references/CRITERIA.md`.
2. Thu clip đúng/sai cụ thể, nhiều người, đúng góc quay; chia train/test theo người, không theo frame.
3. Gán pha chuẩn bị/thực hiện/kết thúc và từng lỗi, thêm bóng/bàn tay nếu rubric cần.
4. Đo từng lỗi và tỷ lệ từ chối khi ảnh không đủ; so video upload với camera. Chỉ fine-tune khi có nhãn đủ tốt.

Hai giáo trình được đưa vào theo yêu cầu của người cung cấp; quyền sở hữu vẫn thuộc tác giả/đơn vị phát hành, không mặc nhiên được cấp phép tái sử dụng hay phân phối tiếp. Checkpoint thuộc nguồn Ultralytics, xem `models/provenance.json` và [điều khoản upstream](https://github.com/ultralytics/ultralytics/blob/main/LICENSE). Không áp dụng một giấy phép chung cho giáo trình và checkpoint. Môi trường, cache, video cá nhân và báo cáo phiên không đưa lên Git.
