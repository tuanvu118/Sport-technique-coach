# Nguồn giáo trình và rubric cần xác nhận

Đã đọc hai file `.doc` người dùng cung cấp bằng Word ở chế độ chỉ đọc, tắt macro. Bản gốc giữ nguyên tên trong thư mục này; không sửa nội dung. Chỉ trích nội dung chữ để chọn bài, chưa thẩm định các hình minh họa hoặc toàn bộ giáo án.

## Vị trí nội dung

- `BG BÓNG CHUYỀN BAS 1106 (nghiệm thu).doc`: mục **Tư thế chuẩn bị**, **Chuyền bóng thấp tay → 2.1 Đệm bóng**.
- `BG BÓNG RỔ BAS 1107 (nghiệm thu).doc`: mục **2.2.1 Kỹ thuật chuyền bóng hai tay trước ngực**.

## Nội dung dựa trên tài liệu

Tư thế chuẩn bị bóng chuyền có chân rộng bằng hoặc hơn vai, chân trước/sau, gối gập, thân hơi gập và tay tự nhiên. Phần chữ nêu khoảng góc gối 90–125 độ. Đệm bóng yêu cầu hạ thấp người, tay duỗi tự nhiên, hai bàn tay chấp lại và phối hợp chuyển động tay/thân. Chuyền bóng rổ trước ngực gồm tư thế chân, giữ bóng trước bụng trên và phối hợp đưa bóng/duỗi tay khi chuyền.

Các tiêu chí về ngón tay, tiếp xúc bóng, lực, trọng tâm thật hoặc đường bóng **không được suy ra chắc chắn từ 17 khớp COCO 2D**. Không đổi nhãn “khớp tư thế mẫu” thành “đúng kỹ thuật toàn bộ”.

## Tiêu chí của bản web

Nguồn duy nhất là `web/src/core/exercises.ts`; mỗi tiêu chí có câu trích, số trang và loại ngưỡng:

- **Số có trong sách** (`textbook`): góc gối 90-125 độ (bóng chuyền, trang 40), chân trước cách chân sau nửa bàn chân (trang 41), chân rộng bằng hoặc hơn vai (trang 40).
- **Dự án tự đặt** (`derived`): sách chỉ mô tả bằng lời, ví dụ "tay thẳng tự nhiên", "gần như song song với mặt sân", "gối khuỵu". Cần đối chiếu lại bằng video thật.

Hình 8 của giáo trình bóng rổ (trang 23) được mô hình đọc và đưa vào kiểm thử: chuỗi hình mẫu này phải đạt cả 6 tiêu chí. Hai bài bóng chuyền chưa có đối chứng tương tự, vì mô hình không nhận ra người trong hình 1.

## Ngưỡng của bản Python ban đầu, do kỹ sư đề xuất, chưa được giảng viên duyệt

| Bài/pha | Điều kiện thử nghiệm | Lý do/giới hạn |
|---|---|---|
| Chuẩn bị bóng chuyền | Độ rộng chân 0.8–1.8 lần độ rộng vai; góc gối ảnh 90–150 độ | Khoảng rộng là tolerance kỹ thuật, không phải số chuẩn chép từ giáo trình; góc 2D bị phối cảnh ảnh hưởng |
| Đệm bóng, tư thế tạo mặt phẳng tay | Góc khuỷu >=155 độ; khoảng cổ tay <=0.55 lần vai; cổ tay dưới vai theo tỷ lệ thân | Không đo được mặt phẳng cẳng tay 3D hay chạm bóng |
| Chuyền trước ngực, chuẩn bị | Khuỷu 45–130 độ; tay gần độ cao ngực | Không thấy được cầm bóng/ngón tay; chưa kiểm phối hợp chân |
| Chuyền trước ngực, duỗi | Khuỷu >=150 độ; tay gần độ cao ngực | Chấm riêng pha do người dùng chọn, chưa xác minh trọn chu kỳ chuyền |

Mọi khớp cần dùng phải có confidence >=0.5. Thiếu khớp hoặc nhiều người phải từ chối chấm. Cần giữ cùng trạng thái khoảng 0.5 giây; khoảng quan sát ngắt lớn hơn 0.35 giây thu lại. Chưa có tracking ID vì chỉ chấp nhận đúng một người; không bảo đảm liên tục nếu đổi người trong ảnh.

Các ngưỡng là baseline để thu phản hồi, không phải mô hình đã được huấn luyện/đánh giá đúng-sai. Bước tiếp theo là giảng viên duyệt rubric và clip đối chứng, không training ngay trên nhãn tự đoán.
