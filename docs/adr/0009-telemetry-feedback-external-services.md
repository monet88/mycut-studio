# ADR 0009: Telemetry, feedback và dịch vụ ngoài trong bản build lại

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-23
- **Ticket quyết định:** [Chốt chính sách telemetry, feedback và hạ tầng dịch vụ ngoài](https://github.com/monet88/mycut-studio/issues/12)
- **Bằng chứng:** `research/parity-baseline` (commit `43bdc4b`), `src/backend/server.cjs`

## Bối cảnh

Bản gốc bật telemetry mặc định, không có toggle UI; feedback/telemetry gửi tới worker của CatCut. Một số tính năng phụ thuộc dịch vụ ngoài (Edge TTS, ElevenLabs, YouTube/InnerTube/yt-dlp, Google Fonts, Gemini cho AI ẩn, Supabase cho auth tùy chọn, R2 catalog/update). Repo đích là private, và bản build lại không nên âm thầm gửi dữ liệu tới hạ tầng của bên thứ ba chỉ vì kế thừa code cũ.

## Quyết định

### 1. Mặc định không gửi telemetry/feedback

- Trong bản private build lại, telemetry và feedback **tắt mặc định**; không tự gọi worker telemetry/feedback của CatCut khi không có cấu hình rõ ràng.
- Giữ code path tương ứng để bảo toàn khả năng bật lại khi cần, nhưng đưa endpoint/bật-tắt vào cấu hình trung tâm (ví dụ settings/env `CATCUT_TELEMETRY`, `CATCUT_FEEDBACK_URL`, `CATCUT_TELEMETRY_URL`) và mặc định an toàn là tắt.
- Không gửi dữ liệu dự án, đường dẫn người dùng, API key hay log chi tiết trong mọi trường hợp; test/CI không được phát sinh request telemetry/feedback ra ngoài.

### 2. Dịch vụ ngoài chỉ chạy khi người dùng chủ động/có cấu hình

- Các tính năng cần mạng (TTS edge/ElevenLabs, Footage Finder/YouTube, tải model/runtime, Google Fonts, OAuth Supabase, AI ẩn nếu sau này bật) được phép hoạt động khi người dùng thực sự gọi tính năng và cung cấp cấu hình/kết nối cần thiết; không tự động gọi khi khởi động hoặc khi không liên quan.
- Endpoint của các dịch vụ CatCut-specific (R2 catalog, updater manifest, auth, feedback/telemetry) phải cấu hình được để bản private trỏ hạ tầng riêng hoặc tắt; mặc định không dùng bucket/worker của CatCut gốc nếu chưa được cấu hình cho bản build này.
- Updater theo ADR 0004 chỉ trỏ tới manifest được cấu hình; model/native theo ADR 0006 dùng manifest có checksum.
- Auth Google/Supabase là tùy chọn, tắt mặc định đến khi có cấu hình; không chặn các tính năng local khác.
- Không lưu/log secret (API key, access token) trong tài liệu, log hoặc fixture test.

### 3. Ảnh hưởng đến parity và test

- Destination “full parity” được hiểu là các tính năng local vẫn hoạt động tương đương; riêng telemetry/feedback mặc định tắt và endpoint hạ tầng cấu hình được là sai lệch có chủ đích vì privacy của bản private. Ghi rõ trong parity matrix và tài liệu phát hành.
- Test tự động: assert không có outbound request telemetry/feedback mặc định; với tính năng mạng dùng mock/fake hoặc biến môi trường bật rõ ràng; kiểm tra UI/API không rò rỉ secret vào log.
- Khi có yêu cầu phát hành công khai, cần rà soát lại chính sách/terms của từng dịch vụ bên thứ ba và license (xem ADR 0006).

## Hệ quả

- Người dùng bản private không bị gửi dữ liệu âm thầm; muốn dùng tính năng online phải cấu hình/bật tương ứng.
- Cần thêm bước cấu hình endpoint khi triển khai, nhưng không làm hỏng các luồng local cốt lõi; CI/test ổn định và không phụ thuộc mạng.
- Một số hành vi mặc định khác bản gốc (telemetry on) được ghi nhận là chủ đích, không bị coi là regression parity.
