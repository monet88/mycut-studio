# CatCut 1.0.3 — Hồ sơ reverse & bản clone chạy được

## 1. Xác thực nguồn

- Upstream: `https://github.com/datnvpnp/CatCut` (nhánh `main`, commit `e7dfb7b32ab0958757003c8987336f2dbe0d1f45`). Repo công khai chỉ có README và ảnh assets, không có mã nguồn.
- Bộ cài tại workspace: `CatCut-Setup-1.0.3.exe`, 135.419.651 bytes.
- SHA-256 bộ cài: `d1ae82eaa71914e34cafbf44afca19da89a3fe397cc5e559383ed5512b7abd98` — khớp đúng checksum ghi trong README upstream.
- Bản cài đang chạy: `%LOCALAPPDATA%\CatCut\Apps\1.0.3`.
- SHA-256 `resources\app.asar` gốc: `97ba1638b37dafaa900c3296d42b29f9d77149b69d85b45268a6dcc6ef31830b`.
- Runtime: Electron `45.5.0`, Chromium `156.0.8078.109`, Node `24.22.3` (lấy từ log boot và chuỗi version trong executable).

## 2. Cây kết quả

| Đường dẫn | Vai trò |
| --- | --- |
| `extracted/` | Toàn bộ 113 file bên trong `app.asar` gốc, bóc nguyên trạng không sửa. |
| `src/main/main.cjs`, `src/preload/preload.cjs`, `src/backend/server.cjs` | Mã nguồn chính (canonical) đã giải mã và format: main 1.533 dòng, preload, backend 111.460 dòng. Hai file `*.deob.cjs` là bản thô một dòng của bước giải mã, không đưa vào git. |
| `catcut-clone/` | Bản dev chạy được: `dist/` UI đã format, `bin/`, `scripts/`, `server/`, runtime Electron 45.5.0 chính thức trong `runtime/`, script chạy. `dist-electron/` và `dist-server/` là bản copy runtime do `run.cmd` đồng bộ từ `src/`. |
| `catcut-portable/` | Bản packaged chạy được: Electron 45.5.0 đổi tên `CatCut.exe`, `resources/app.asar` dựng lại từ mã đã giải mã, kèm native resources. |
| `build/app/`, `build/app.asar` | Staging và asar packaged mới nhất. |
| `tools/` | Script bóc asar, giải mã, đóng gói asar, rebuild portable. |
| `refs/` | README upstream (EN/VI) dùng đối chiếu. |
| `API-MAP.md` | 156 route `/api/*` trích từ backend, chia nhóm. |

## 3. Quy trình bóc tách

1. `tools/extract-asar.mjs` đọc header asar, giải nén 113 file (13.741.040 bytes payload), giữ nguyên bản gốc trong `extracted/`.
2. Main và backend bị làm rối bằng bảng chuỗi + giải mã runtime. `tools/deobfuscate.mjs` nạp riêng hàm giải mã vào `node:vm`, chạy vòng xoay bảng chuỗi, rồi thay từng lời gọi `b(n,"khoá")` bằng chuỗi gốc:
   - `main.cjs`: giải mã 1.816 lời gọi, 0 lỗi; bảng chuỗi dùng base64 + RC4 + xoay vòng.
   - `server.cjs`: giải mã 101.656 lời gọi, 0 lỗi; bảng chuỗi base64 không xoay vòng.
   - Cả hai file sau khi thay chuỗi đều qua `node --check` trước khi format.
3. Format bằng Prettier 3.6.2, `printWidth=120`.
4. UI gồm 20 chunk JS Vite (tổng 5.365.192 bytes), không có source map. Các chunk đã được format trực tiếp trong `catcut-clone/dist/assets/`; tên file hash giữ nguyên để `index.html` và dynamic import tiếp tục hoạt động.
5. Preload được format lại; logic giữ nguyên.

## 4. Kiến trúc ứng dụng

### Main process (`src/main/main.cjs`, runtime `dist-electron/main.cjs`)

- Lớp `Y` (HotUpdater): đọc/ghi `%LOCALAPPDATA%\CatCut\User Data\state.json`, kiểm tra manifest cập nhật từ R2, tải bản OTA/installer, xác minh SHA-256, giải nén bằng `tar.exe`, hardlink runtime cũ, rollback nếu boot thất bại 2 lần.
- Chọn port trống trong dải `6500..6599`; tạo `x-catcut-session` ngẫu nhiên 32 byte (hex) mỗi lần chạy.
- Backend chạy như `utilityProcess.fork` (mặc định) hoặc in-process khi dev qua `CATCUT_SERVER_MODE=inprocess`; chờ `/api/system/paths` trả 200 rồi mới nạp UI.
- Chặn IPC nếu `senderFrame.url` khác origin backend; inject header phiên vào request của cửa sổ app.
- Tạo cửa sổ frameless ẩn, splash SVG, maximize, tự reload khi renderer crash, chặn devtools/phím tắt khi packaged.
- Đăng ký IPC: điều khiển cửa sổ, mở file/folder, show item, mở URL, xoá cache, thông tin cache, version, check/start update, relaunch, boot-verified.
- Chế độ dev yêu cầu `<cwd>/dist`, `<cwd>/dist-server/server.cjs` (hoặc `<cwd>/dist/server.cjs`) và native resources ngay tại `<cwd>/bin|scripts|server`. `run.cmd` tự đồng bộ main/preload/backend từ `src/` vào layout này.
- Chế độ packaged đọc `backend/server.cjs` và `ui/` từ trong `app.asar`, native resources từ `process.resourcesPath`.

### Preload (`src/preload/preload.cjs`, runtime `dist-electron/preload.cjs`)

- `contextBridge` expose `window.catcut`, `window.catcutStudio`, `window.foxStudio` (cùng một API) và `window.electronAPI`.
- Gồm điều khiển cửa sổ, `getAppInfo`, `openFileDialog`, `openFolderDialog`, `showItemInFolder`, `openExternal`, `clearAppCache`, `getAppCacheInfo`, update API và callback tiến độ.

### Backend (`src/backend/server.cjs`, runtime `dist-server/server.cjs`)

- Express 4 bundle kín (không cần `node_modules` khi chạy), bind `127.0.0.1`; JSON/urlencoded limit 2000 MB.
- Middleware kiểm tra `x-catcut-session` bằng `crypto.timingSafeEqual` cho `/api/*`, `/projects/*`, `/uploads/*`, `/cloned-voices/*`, `/public/*`, `/voice-previews/*`, `/audio/*`, `/promo/*`, `/notifications/*`, `/support/*`, `/stickers/*`.
- Phục vụ UI tĩnh từ `CATCUT_ACTIVE_DIST`, chèn `window.__CATCUT_BOOT_PREFS__` (ngôn ngữ, FPS mặc định, thời lượng ảnh mặc định, RAM) vào `index.html`.
- Nghiệp vụ chính: quản lý project và timeline, cache kịch bản/voice, cắt ảnh filmstrip/waveform, xuất video qua FFmpeg/GPU pipeline, proxy, đảo video, auto captions, TTS/voice clone (audio8, vieneu, edge-tts, zero-tts), Footage Finder (YouTube/heatmap/cuts), AI Clipping/Recap (SDK `@google/genai` nhúng sẵn), catalog R2, tải runtime/model, telemetry/feedback.
- Thư viện nhúng đáng chú ý: Express, ws, iconv-lite, `@google/genai` 2.4.1-preview.4, dữ liệu GLSL của `gl-transitions`, SDK Google APIs, logic tải `yt-dlp`.
- Endpoint tiêu biểu: `/api/projects*` (dòng 82.584+), `/api/voice-studio/*` (68.434+), `/api/export-video` (103.604), `/api/system/paths` (66.860), middleware phiên (110.993+). Danh sách đầy đủ xem `API-MAP.md`.

### UI (`dist/assets/*.js`)

- React SPA + Vite; `index-JcJKhAqs.js` là bundle chính, `vendor-react`, `vendor-gl`, `gpuFrameCompositor` là compositor GPU cho timeline.
- Chunk tính năng: `AiClippingPanel`, `AiClippingModal`, `ExportModal`, `CropModal`, `ProjectSettingsModal`, `ReplaceMediaModal`, `ReverseModal`, `EffectsCatalogPanel`, `VideoEffectsCatalogPanel`, `TransitionsCatalogPanel`, `StickersCatalogPanel`, `AudioCatalogPanel`, `AudioDiagnosisPanel`, `TransitionDemoPage`, `r2AssetCacheStore`.
- Giao diện quan sát được khi chạy: Dashboard CatCut (Home, Voice Studio, Footage Finder, Create project), editor nhiều lớp, timeline, export modal.

### Native resources (`bin/`, `scripts/`, `server/`)

- FFmpeg/ffprobe 89,5 MB cùng `avcodec-62`, `avformat`, `avfilter`, `avutil`, `swscale`, `swresample`... dùng trực tiếp.
- Module Python compiled `.pyd` cho CPython 3.12: `audio8`, `vieneu`, `vieneu_utils`, batch TTS, denoise audio, render overlay. Các file `.py` chỉ là wrapper mỏng import `.pyd`.
- Runtime Python, runtime speech, model TTS được tải theo nhu cầu từ `pub-105337751dc7470abf9b2a18d0032964.r2.dev` và `github.com/datnvpnp/catcut-models`; `yt-dlp.exe` được tải vào `User Data\bin`.

## 5. Chạy thử và rebuild

- Bản dev: chạy `catcut-clone\run.cmd`. Script copy `src\main\main.cjs`, `src\preload\preload.cjs`, `src\backend\server.cjs` vào `catcut-clone\dist-electron` và `dist-server`, dùng `catcut-clone\runtime\electron.exe` (Electron 45.5.0 chính thức), xoá biến `ELECTRON_RUN_AS_NODE` nếu môi trường đang bật, đặt `LOCALAPPDATA`/`APPDATA` vào `catcut-clone\.data` để không đụng dữ liệu bản cài thật. Thêm `-SharedData` nếu muốn dùng chung dữ liệu CatCut thật.
- Bản portable: chạy `catcut-portable\run-portable.cmd`; mặc định cô lập dữ liệu vào `catcut-portable\.data`. Có thể chạy trực tiếp `CatCut.exe` nếu muốn dùng `%LOCALAPPDATA%\CatCut` như bản gốc.
- Sau khi sửa `src\...` hoặc `catcut-clone\dist`, rebuild asar và cập nhật bản portable bằng:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\build-portable.ps1
```

- Script staging lại `build\app`, tính integrity SHA-256 từng block, đóng gói `build\app.asar` rồi ghi đè `catcut-portable\resources\app.asar`.

## 6. Kiểm chứng đã thực hiện

- Bản dev boot thành công trên Electron 45.5.0, backend là tiến trình utility riêng ở cổng 6501 (bản gốc đang mở giữ cổng 6500, không bị can thiệp).
- Log dev xác nhận `entry=catcut-clone\dist-server\server.cjs`, `RESOURCES_DIR=catcut-clone`, backend chạy, UI load và GPU pipeline FFmpeg khởi tạo.
- Kiểm tra DOM qua CDP: đúng title, giao diện Dashboard render đầy đủ; `window.catcut`, `window.catcutStudio`, `window.electronAPI` là object.
- Gọi API qua phiên renderer: `/api/system/paths`, `/api/settings`, `/api/projects`, `/api/tts/voices`, `/api/voice-studio/engines`, `/api/r2/catalog/status` trả 200; tạo project thử nghiệm trả 200 và file `project_config.json` được ghi trong vùng dữ liệu cô lập.
- Bản portable packaged boot thành công: `CatCut.exe` nạp `resources\app.asar\backend\server.cjs`, cổng 6501 trả HTTP 200, renderer đọc được `getAppVersion()` = `1.0.3`, tạo project thử nghiệm thành công.
- Toàn bộ dữ liệu test và tiến trình test đã dọn; ứng dụng gốc vẫn đang chạy bình thường.

## 7. Giới hạn và phần chưa khôi phục được

- Không có source map hay repo mã nguồn gốc. Phần thu được là JS bundle đã giải mã chuỗi và format, không phải mã TS/TSX gốc của tác giả; tên biến/hàm vẫn là tên rút gọn và cấu trúc module gốc không còn nguyên vẹn.
- Các file `.pyd` native được tái sử dụng nguyên trạng, chưa dịch ngược về Python/C.
- Bản portable dùng `electron.exe` chính thức 45.5.0 đổi tên thành `CatCut.exe`. Lý do: `CatCut.exe` gốc ghim integrity hash của header asar cũ trong executable; thay `app.asar` làm header hash đổi nên executable gốc dừng ngay ở kiểm tra integrity. Bản dùng Electron chung không ghim hash đó nên chạy được với asar dựng lại.
- Chưa kiểm thử end-to-end các tính năng cần tải model AI nặng, đăng nhập Google hoặc thoại trực tuyến; chúng phụ thuộc mạng, endpoint và khoá API như bản gốc.
- Chưa kiểm thử render/export một video thực tế trong bản clone; phần khởi động app, IPC, backend, project CRUD và render Dashboard đã được xác minh trực tiếp.
