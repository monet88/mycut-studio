# ADR 0008: Hành vi export clip có mask khi thiếu `render_mask_matte.py`

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-23
- **Ticket quyết định:** [Chốt cách xử lý export clip có mask khi thiếu render_mask_matte.py](https://github.com/monet88/mycut-studio/issues/11)
- **Bằng chứng:** `research/parity-baseline` (commit `43bdc4b`) và khảo sát `src/backend/server.cjs` các nhánh export overlay/mask

## Bối cảnh

Bản cài CatCut 1.0.3 không có `scripts/render_mask_matte.py` trong resources. Trong khi đó backend export có gọi script này ở các nhánh xử lý mask (khoảng dòng 91.084–91.131, 105.271, 105.915 của `server.cjs` đã format) và bắt lỗi trả `null`/bỏ qua thay vì làm hỏng toàn bộ export. Preview mask trong editor vẫn là một phần UI đang có.

Đây là hành vi của bản gốc, không phải lỗi mới do quá trình bóc mã. Chưa có bằng chứng E2E ghi lại kết quả export mask trên bản cài gốc; kết luận hiện dựa trên code + kiểm tra file cài đặt.

## Quyết định

Chọn **phương án A — giữ hành vi tương thích với CatCut 1.0.3 trong effort parity**:

- Không viết mới `render_mask_matte.py` hay pipeline matte trong phạm vi tái cấu trúc parity này.
- Giữ nhánh gọi script + fallback an toàn (log cảnh báo, không crash export); các clip có mask khi export có thể mất hiệu ứng mask giống bản gốc.
- Ghi đây là **known limitation** trong parity matrix/TESTING: tính năng mask preview vẫn phải được port/giữ; phần export mask không được tuyên bố “hoàn thành” và test tự động chỉ assert export không crash + có cảnh báo, không assert mask đúng.
- Nếu sau này muốn sửa lỗi (phương án B) hoặc loại mask hoàn toàn khỏi sản phẩm (phương án C), mở ticket/ADR mới; việc đó là bugfix/feature ngoài destination hiện tại.

## Hệ quả

- Giữ đúng mục tiêu full parity với hành vi 1.0.3, tránh mở rộng scope sang phát triển renderer matte native mới.
- Người dùng bản clone cần biết giới hạn export mask; ghi rõ trong tài liệu phát hành/known issues.
- Characterization test không được làm fail vì thiếu script; cần test rằng lỗi được xử lý mềm và không phá job export chung.
- Nếu phát hiện E2E rằng bản gốc thực tế có mask đúng qua đường khác, mở lại quyết định này với bằng chứng mới.
