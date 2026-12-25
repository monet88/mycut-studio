# MyCut Glossary

Thuật ngữ dùng trong repo này. Khi viết issue, ADR, tên test hoặc mô tả thay đổi, dùng đúng thuật ngữ dưới đây.

| Thuật ngữ | Ý nghĩa trong MyCut |
| --- | --- |
| **Project** | Một bản dựng video, lưu thành thư mục riêng với file `project_config.json` và các thư mục media/cache con. |
| **Project ID** | Khóa của Project, thường có dạng `cc_<epoch-ms>` do backend sinh khi tạo mới. |
| **DraftsDir** | Thư mục cha chứa các thư mục Project; mặc định `User Data/Projects`, có thể đổi qua settings. `draftsDir` trong config là thư mục cha của Project hiện tại. |
| **MediaAsset** | Một file media được quản lý trong Project (video, audio, ảnh), có `id`, `url`/`originalUrl`, tùy chọn `proxyUrl`, poster (`thumbnails/`), kích thước (`width`, `height`, `fps`, `duration`) và metadata. |
| **Segment** | Clip trên timeline chính; backend lưu object trong mảng `segments`, schema mở rộng theo loại clip. |
| **OverlayClip** | Clip phủ lên timeline như text, ảnh, sticker, video, hiệu ứng; lưu trong `overlayClips`. |
| **Timeline** | Tập hợp clip theo thời gian để dựng/xuất. Project có timeline chính (`segments`, `overlayClips`) và có thể có mảng `timelines` cho nhiều tab. |
| **Proxy** | Bản media nhẹ hơn dùng cho preview/timeline mượt; đường dẫn nằm ở `proxyUrl`, trạng thái ở `proxyStatus`. |
| **Export Job** | Một lần chạy `/api/export-video`, có `jobId`/`projectId`, tiến độ đọc qua `/api/export-progress/:jobId` và có thể huỷ bằng `/api/export-cancel`. |
| **Session token** | Chuỗi ngẫu nhiên 32 byte (hex) main sinh mỗi lần chạy; gửi qua header `x-catcut-session` để bảo vệ API localhost và được main tự inject cho renderer. |
| **Main process** | Tiến trình Electron chính, mã nguồn TypeScript tại `src/main/` (`index.ts` và các module `paths`, `logging`, `bootstrap`, `backend`, `updater`, `ipc`, `window`), build ra `out/main/index.js`; quản lý cửa sổ, backend, IPC, updater. `src/main/main.cjs` là bản legacy đối chiếu/rollback. |
| **Preload** | Script cầu nối sandbox TypeScript tại `src/preload/` (`index.ts`, `bridge.ts`, `api/`), build ra `out/preload/index.js`; expose `window.catcut`, `catcutStudio`, `foxStudio`, `electronAPI`. `src/preload/preload.cjs` là bản legacy đối chiếu/rollback. |
| **Renderer / UI** | React 19 + TypeScript SPA (`ui-next`) tại `src/renderer/src/`, build ra `out/renderer/`. `catcut-clone/dist/` là UI legacy chỉ dùng làm fallback unpackaged (`/?legacy=1`). |
| **Backend / MyCut Server** | Express TypeScript backend tại `src/backend/` (`app/`, `projects/`, `media/`, `export/`, `catalog/`, `system/`, v.v.), build qua `esbuild` ra `out/backend/server.cjs`, chạy dạng utility process (mặc định) trên `127.0.0.1`. `src/backend/server.cjs` là bản legacy đối chiếu/rollback. |
| **Voice Studio** | Khu tạo giọng đọc trong Dashboard: TTS, voice clone, lịch sử/draft, tải model và engine. |
| **TTS** | Text-to-Speech. Các engine hiện có trong mã: `edge`, `zero`, `vieneu`, `audio8`; vài engine cần model/runtime tải riêng. |
| **Voice Clone** | Nhân bản giọng từ mẫu âm thanh; backend lưu trong `User Data/voice_studio`, một số engine native dùng speaker encoder ONNX. |
| **Footage Finder** | Công cụ tìm/cắt cảnh từ video nguồn; dữ liệu lưu ở `User Data/Footage Projects`, có API riêng `/api/footage/*`. |
| **R2 catalog** | Bộ catalog tĩnh (âm thanh, hiệu ứng, chuyển cảnh, sticker, model, thông báo...) tải từ R2/CDN và cache trong `User Data/Cache/r2-catalog`. |
| **Hot update / OTA** | Luồng tự cập nhật trong main process: kiểm tra manifest, tải bundle/installer, xác minh hash, ghi `state.json`, rollback nếu boot lỗi. |
| **Canonical source** | File mã nguồn chính: `src/main/`, `src/preload/`, `src/shared/contracts/`, `src/renderer/`, `src/backend/` (TypeScript). Các file trong `out/`, `release/` và `catcut-clone/dist-{electron,server}/` là artifact sinh tự động. |
| **Runtime layout** | Thư mục `out/runtime/` do `scripts/stage-runtime.mjs` dựng cho chế độ dev/unpackaged (gồm `dist`, `ui-next`, `dist-server`, `bin`, `scripts`, `server`, kèm `package.json` tối giản); `out/main/index.js` và `out/preload/index.js` chạy trực tiếp từ root `package.json`. |
| **Packaged / Portable** | Bản đóng gói chuẩn Windows x64 tại `release/win-unpacked/` (`MyCut.exe`, cài đặt `MyCut-Setup-<version>.exe` + archive `.zip`) build bằng `electron-builder` (`electron-builder.yml`, `scripts/package-win.mjs`) với native `electronFuses` và ASAR integrity (ADR 0004): main/preload/backend/data/UI nằm trong `resources/app.asar`, native resources nằm trong `resources/{bin,server,scripts}`. |
| **Native runtime** | FFmpeg/ffprobe và Python 3.12 runtime/model dùng cho TTS/voice clone/xử lý media; xem `docs/NATIVE-RUNTIME.md`. |
| **Workspace** | Khung làm việc chính của trình dựng, gồm 4 **Pane** co giãn ngăn bởi **Splitter** (Thư viện trái, Khung xem giữa, Inspector phải, **Timeline** dưới). |
| **Pane** | Một vùng chức năng độc lập trong **Workspace**, nổi bo góc trên nền tối với **Pane Header** đồng chiều cao (`44px`) và vùng cuộn riêng. |
| **Splitter** | Thanh chia co giãn giữa các **Pane** trong **Workspace**, ẩn trong rãnh `8px` và sáng màu accent khi hover/kéo; tỉ lệ lưu trong `server_config.json` (`editorPanelSizes`). |
| **Track Lane** | Một làn ngang riêng biệt trên **Timeline** (**Main Track** `trackIndex === 1` cho video chính, **Overlay Lane** `trackIndex >= 2` cho lớp phủ/chữ/sticker không đè nhau, **Audio Track** `trackIndex <= 0` mặc định `-1` cho âm thanh) gắn với một **Track Header**. |
| **Media Kind** | Phân loại trực quan của **MediaAsset** và clip trên **Timeline** (Video, Audio, Image, Text, Sticker/Effect), dùng chung một cặp màu nhận diện giữa Media Bin và **Track Lane**. |
