# ADR 0003: Backend bundle kín và xác thực localhost

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-23
- **Liên quan:** `docs/ARCHITECTURE.md`, `docs/contracts/ipc.md`, `src/backend/server.cjs`, `src/main/main.cjs`

## Bối cảnh

Backend của CatCut là một Express server đã bundle sẵn mọi thư viện (Express, ws, iconv-lite, SDK Google GenAI, dữ liệu GL transitions...). Server nghe trên loopback để renderer gọi API, nhưng bất kỳ tiến trình nào trên máy cũng có thể thử gọi cổng đó. Đồng thời project chứa đường dẫn file, API key người dùng, lịch sử TTS và các thao tác ghi/xoá file nên không thể phơi API không xác thực.

## Quyết định

- Giữ backend là một bundle JS duy nhất (`src/backend/server.cjs`), không tách thành nhiều package/node_modules; dev dùng utility process như bản gốc.
- Chỉ listen `127.0.0.1`; cổng chọn động trong `6500..6599`.
- Main sinh `CATCUT_SESSION_TOKEN` ngẫu nhiên 32 byte hex mỗi lần chạy và truyền cho backend qua env.
- Middleware backend bảo vệ các prefix `/api/`, `/projects/`, `/uploads/`, `/cloned-voices/`, `/public/`, `/voice-previews/`, `/audio/`, `/promo/`, `/notifications/`, `/support/`, `/stickers/` bằng header `x-catcut-session`, so sánh timing-safe. Ngoại lệ: `GET /api/auth/callback` (OAuth redirect).
- Main inject header này bằng `webRequest.onBeforeSendHeaders` cho đúng origin backend; renderer không giữ token.
- Mọi IPC handler kiểm tra origin của `senderFrame.url`; cửa sổ bật contextIsolation, tắt nodeIntegration, bật sandbox.
- Router nghiệp vụ được mount sau middleware xác thực/parser body; error handler cuối trả JSON `{ error: string }`.

## Hệ quả

- Gọi `curl`/trình duyệt ngoài vào backend sẽ nhận 403; đây là hành vi đúng, không phải bug. Muốn test API phải gọi trong renderer hoặc gửi header phiên.
- Route mới thêm vào router con hiện có mặc nhiên được bảo vệ; nếu đăng ký trực tiếp trên app Express phải đặt sau middleware xác thực/body parser và trước error handler.
- Trạng thái in-memory (job export, cache, connection) không dùng chung giữa nhiều tiến trình backend; chỉ chạy một backend cho mỗi cửa sổ app.
- Việc tách backend thành package rời hoặc mở thêm bind ra ngoài là thay đổi kiến trúc có chủ đích, cần ADR mới và rà soát xác thực.
