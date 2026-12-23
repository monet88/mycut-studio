# CatCut Glossary

Thuật ngữ dùng trong repo này. Khi viết issue, ADR, tên test hoặc mô tả thay đổi, dùng đúng thuật ngữ dưới đây.

| Thuật ngữ | Ý nghĩa trong CatCut |
| --- | --- |
| **Project** | Một bản dựng video, lưu thành thư mục riêng với file `project_config.json` và các thư mục media/cache con. |
| **Project ID** | Khóa của Project, thường có dạng `cc_<epoch-ms>` do backend sinh khi tạo mới. |
| **DraftsDir** | Thư mục cha chứa các thư mục Project; mặc định `User Data/Projects`, có thể đổi qua settings. `draftsDir` trong config là thư mục cha của Project hiện tại. |
| **MediaAsset** | Một file media được quản lý trong Project (video, audio, ảnh), có `id`, `url`/`originalUrl`, tùy chọn `proxyUrl`, poster, kích thước và metadata. |
| **Segment** | Clip trên timeline chính; backend lưu object trong mảng `segments`, schema mở rộng theo loại clip. |
| **OverlayClip** | Clip phủ lên timeline như text, ảnh, sticker, video, hiệu ứng; lưu trong `overlayClips`. |
| **Timeline** | Tập hợp clip theo thời gian để dựng/xuất. Project có timeline chính (`segments`, `overlayClips`) và có thể có mảng `timelines` cho nhiều tab. |
| **Proxy** | Bản media nhẹ hơn dùng cho preview/timeline mượt; đường dẫn nằm ở `proxyUrl`, trạng thái ở `proxyStatus`. |
| **Export Job** | Một lần chạy `/api/export-video`, có `jobId`/`projectId`, tiến độ đọc qua `/api/export-progress/:jobId` và có thể huỷ bằng `/api/export-cancel`. |
| **Session token** | Chuỗi ngẫu nhiên 32 byte (hex) main sinh mỗi lần chạy; gửi qua header `x-catcut-session` để bảo vệ API localhost và được main tự inject cho renderer. |
| **Main process** | Tiến trình Electron chính, mã tại `src/main/main.cjs`; quản lý cửa sổ, backend, IPC, updater. |
| **Preload** | Script cầu nối sandbox tại `src/preload/preload.cjs`; expose `window.catcut`, `catcutStudio`, `foxStudio`, `electronAPI`. |
| **Renderer / UI** | React SPA trong BrowserWindow, mã build tại `catcut-clone/dist/`. |
| **Backend / CatCut Server** | Express bundle tại `src/backend/server.cjs`, chạy dạng utility process (mặc định), phục vụ static UI + API trên `127.0.0.1`. |
| **Voice Studio** | Khu tạo giọng đọc trong Dashboard: TTS, voice clone, lịch sử/draft, tải model và engine. |
| **TTS** | Text-to-Speech. Các engine hiện có trong mã: `edge`, `zero`, `vieneu`, `audio8`; vài engine cần model/runtime tải riêng. |
| **Voice Clone** | Nhân bản giọng từ mẫu âm thanh; backend lưu trong `User Data/voice_studio`, một số engine native dùng speaker encoder ONNX. |
| **Footage Finder** | Công cụ tìm/cắt cảnh từ video nguồn; dữ liệu lưu ở `User Data/Footage Projects`, có API riêng `/api/footage/*`. |
| **R2 catalog** | Bộ catalog tĩnh (âm thanh, hiệu ứng, chuyển cảnh, sticker, model, thông báo...) tải từ R2/CDN và cache trong `User Data/Cache/r2-catalog`. |
| **Hot update / OTA** | Luồng tự cập nhật trong main process: kiểm tra manifest, tải bundle/installer, xác minh hash, ghi `state.json`, rollback nếu boot lỗi. |
| **Canonical source** | File được phép sửa: `src/main/main.cjs`, `src/preload/preload.cjs`, `src/backend/server.cjs`, UI trong `catcut-clone/dist/`. Các bản copy trong `dist-electron/`/`dist-server/` là file sinh tự động. |
| **Runtime layout** | Thư mục `catcut-clone/` ở chế độ dev, nơi Electron/backend đọc `dist`, `dist-electron`, `dist-server`, `bin`, `scripts`, `server`. |
| **Packaged / Portable** | Bản đóng gói trong `catcut-portable/`: Electron chung 45.5.0 đổi tên `CatCut.exe`, UI + backend nằm trong `resources/app.asar`, native resources nằm cạnh asar. |
| **Native runtime** | FFmpeg/ffprobe và Python 3.12 runtime/model dùng cho TTS/voice clone/xử lý media; xem `docs/NATIVE-RUNTIME.md`. |
