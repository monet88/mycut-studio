# Kiến trúc CatCut 1.0.3

Tài liệu này mô tả kiến trúc của bản mã nguồn đã bóc và đang chạy trong repo. Quy trình reverse, hash gốc và bằng chứng kiểm chứng ban đầu nằm ở [ANALYSIS.md](../ANALYSIS.md).

## Sơ đồ runtime

```text
Electron main process  (src/main/main.cjs)
├─ BrowserWindow / renderer  (catcut-clone/dist hoặc app.asar/ui)
│  ├─ React SPA + Vite bundle
│  └─ preload (src/preload/preload.cjs) → window.catcut / window.electronAPI
│       ├─ IPC invoke/send ───────────────→ main process
│       └─ fetch("/api/...") ── same-origin ─→ backend
│
├─ utilityProcess ──→ Express backend (src/backend/server.cjs)
│  ├─ HTTP 127.0.0.1:<cổng 6500..6599>
│  ├─ static UI + API + project files
│  └─ FFmpeg / Python wrappers / model downloads
│
└─ HotUpdater ──→ state.json, Apps\<version>, manifest + gói cập nhật
```

Runtime đang dùng: Electron `45.5.0`, Chromium `156.0.8078.109`, Node `24.22.3`. Kiến trúc gồm bốn phần chính: main process, preload, backend Express và UI React. Native resources (FFmpeg, Python `.pyd`, model) nằm ngoài `app.asar` trong thư mục `resources`.

## Các lớp và trách nhiệm

| Lớp | Nguồn canonical | Trách nhiệm |
| --- | --- | --- |
| Main process | `src/main/main.cjs` | Tạo cửa sổ, chọn cổng, sinh session token, chạy backend, inject header xác thực, IPC, quản lý file/dialog/cache, hot-update và dọn tiến trình con. |
| Preload | `src/preload/preload.cjs` | `contextBridge` expose API an toàn cho renderer; không bật `nodeIntegration`. |
| Backend | `src/backend/server.cjs` | Express bundle kín: API dự án, media, export, TTS/voice clone, footage, AI, catalog, settings, static UI. |
| UI | `catcut-clone/dist/` | React SPA đã format lại từ Vite bundle; asset/font/icon nằm cùng thư mục. |
| Native resources | `catcut-clone/bin/`, `server/`, `scripts/` | FFmpeg/ffprobe và DLL, wrapper `.py` gọi module `.pyd` CPython 3.12. |

Chi tiết vị trí code UI: [docs/UI-MAP.md](UI-MAP.md). Hợp đồng dữ liệu dự án: [docs/contracts/project-format.md](contracts/project-format.md). Hợp đồng IPC: [docs/contracts/ipc.md](contracts/ipc.md).

## Chuỗi khởi động

1. Main tính thư mục dữ liệu từ `LOCALAPPDATA` (launcher cô lập bằng cách đổi biến môi trường này), đặt `app.setPath("userData", ...)`, tạo các thư mục `Apps`, `User Data`, `Videos`, `Audios`.
2. Main dò cổng trống đầu tiên trong dải `6500..6599`.
3. Main sinh session token `randomBytes(32).toString("hex")`, chuẩn bị env cho backend (`APP_DATA_DIR`, `RESOURCES_DIR`, `PORT`, `CATCUT_ACTIVE_DIST`, `CATCUT_ACTIVE_VERSION`, `CATCUT_SESSION_TOKEN`, `NODE_PATH`).
4. Backend chạy bằng `utilityProcess.fork` (mặc định). Chế độ dev có thể ép in-process bằng `CATCUT_SERVER_MODE=inprocess` hoặc `FOX_SERVER_MODE=inprocess`; launcher hiện dùng utility process.
5. Main poll `GET /api/system/paths` kèm header `x-catcut-session` đến khi backend trả 200, rồi nạp URL backend vào cửa sổ.
6. Trước khi gửi request từ cửa sổ, main dùng `session.defaultSession.webRequest.onBeforeSendHeaders` để tự thêm `x-catcut-session` cho đúng origin backend. Renderer không cầm token.
7. Backend phục vụ UI tĩnh và API trên cùng origin; UI gọi `fetch("/api/...")` bình thường.
8. Khi thoát, main kết thúc tiến trình backend, các tiến trình con đã spawn và server HTTP nội bộ.

Khi chạy dev, main bật `remote-debugging-port=9223`; khi chạy packaged thì không.

## Dev và packaged khác nhau ở đâu

| Mục | Dev (`catcut-clone/run.cmd`) | Packaged (`catcut-portable/`) |
| --- | --- | --- |
| `app.isPackaged` | `false` | `true` |
| Thư mục làm việc | Bắt buộc là `catcut-clone` | Không phụ thuộc cwd |
| UI | `<cwd>/dist` | `resources/app.asar/ui` |
| Backend entry | `<cwd>/dist-server/server.cjs` (fallback `<cwd>/dist/server.cjs`) | `resources/app.asar/backend/server.cjs` |
| Native resources | `<cwd>/` (`bin`, `scripts`, `server`) | `resources/` |
| Electron binary | `catcut-clone/runtime/electron.exe` (chung, chính thức) | `catcut-portable/CatCut.exe` (cũng từ Electron chung, đã đổi tên) |
| DevTools | Tự mở detached, có debug port 9223 | Tắt; chỉ mở khi truyền cờ debug thủ công |
| Log main | Ghi vào `<userData>/logs/catcut-main.log` | Chỉ ghi khi đặt `CATCUT_DEBUG_LOG=1` |
| Phiên bản | Đọc `catcut-clone/package.json` | Đọc `package.json` trong asar |

`src/main/main.cjs` dùng `process.cwd()` cho các đường dẫn dev, nên phải chạy qua `catcut-clone/run.ps1` hoặc đặt đúng working directory. Launcher cũng xoá `ELECTRON_RUN_AS_NODE` để Electron chung không khởi động nhầm thành Node.

## Xác thực và cách ly

- Backend chỉ listen `127.0.0.1`; không bind ra mạng ngoài.
- Token được sinh mới mỗi lần chạy, so sánh bằng `crypto.timingSafeEqual`. Token rỗng thì middleware bị bỏ qua (dùng cho một số chế độ chạy độc lập); launcher Electron luôn sinh token.
- Các prefix được bảo vệ: `/api/`, `/projects/`, `/uploads/`, `/cloned-voices/`, `/public/`, `/voice-previews/`, `/audio/`, `/promo/`, `/notifications/`, `/support/`, `/stickers/`. Ngoại lệ duy nhất là `GET /api/auth/callback`.
- Request thiếu/sai header trả `403 {"error":"Forbidden"}`. Vì vậy gọi API bằng trình duyệt hoặc `curl` bên ngoài sẽ bị chặn dù cổng đang mở; hãy gọi trong renderer (fetch cùng origin) hoặc gửi đúng token khi test.
- Mọi IPC handler trong main kiểm tra `event.senderFrame.url` cùng origin với backend trước khi xử lý.
- Cửa sổ dùng `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.

Chi tiết các kênh IPC: [docs/contracts/ipc.md](contracts/ipc.md). Quy tắc thêm route mới: [docs/DEVELOPMENT.md](DEVELOPMENT.md).

## Dữ liệu và đường dẫn

Thư mục gốc mặc định là `%LOCALAPPDATA%\CatCut`. Hai launcher mặc định đổi `LOCALAPPDATA` sang `<repo>/.data/LocalAppData` để không đụng bản cài thật.

| Đường dẫn (tương đối) | Nội dung |
| --- | --- |
| `User Data/Projects/` | Thư mục dự án mặc định; mỗi dự án một folder chứa `project_config.json`. Có thể đổi qua settings (`draftsDir`). |
| `User Data/Footage Projects/` | Dữ liệu Footage Finder. |
| `User Data/jobs/`, `Cache/` | Artifact tạm của export và cache. |
| `User Data/models/` | Model AI tải về (`vieneu-tts-v3-turbo`, `audio8-tts-0.6b-int4`, ...). |
| `User Data/runtime/python/` | Python 3.12 runtime tự tải, có marker `.catcut-py312-ready`. |
| `User Data/voice_studio/` | Lịch sử/draft/cloned voices của Voice Studio. |
| `User Data/bin/yt-dlp.exe` | Binary tải media, tự tải khi cần. |
| `Videos/`, `Audios/`, `Footage Videos/` | Thư mục xuất media mặc định. |
| `User Data/logs/` | `catcut-main.log`, `catcut-perf.log` ở chế độ dev hoặc khi bật `CATCUT_DEBUG_LOG=1`. |

Schema chi tiết của dự án nằm ở [docs/contracts/project-format.md](contracts/project-format.md).

## Backend

- Là một file bundle duy nhất; các thư viện như Express, ws, iconv-lite, `@google/genai`, dữ liệu GLSL `gl-transitions` đã được bundle sẵn. Repo không cần `node_modules` để chạy backend.
- `express.json` và `urlencoded` nhận tới `2000mb`. Route công khai được gắn theo router; toàn bộ router được mount sau middleware xác thực, parser body và trước error handler cuối.
- Các nhóm route lớn: project và media, export/GPU pipeline, Voice Studio/TTS/voice clone, Footage Finder, AI Clipping/Recap, captions/video reverse, catalog R2, auth Google, hệ thống/settings/update/feedback.
- Vị trí route tiêu biểu trong bản formatted hiện tại: `/api/system/paths` khoảng dòng 66.860, `/api/voice-studio/generate` khoảng 68.434, `/api/projects` khoảng 82.584, `/api/export-video` khoảng 103.604, middleware phiên khoảng 110.993. Số dòng có thể lệch sau khi sửa.
- Danh sách 156 đường dẫn tĩnh: [API-MAP.md](../API-MAP.md).

Một số router con được gắn lồng vào router khác thay vì mount trực tiếp trên `Yn` (ví dụ `yf` được alias thành `oH` và gắn bằng `dd.use(oH)` trong router export). Khi thêm route, hãy tìm router đang được mount tương ứng thay vì chỉ dựa vào tên biến.

## UI

- Là Vite SPA đã build; chỉ còn bundle JS đã format, không có TS/TSX hoặc source map gốc.
- Chỉ có hai route URL chính: `/project/:projectId` và `/` (fallback); `/trdemo` dùng cho trang demo chuyển cảnh. Các mục Voice Studio, Voice Clone, Footage Finder là trạng thái tab trong Dashboard chứ không phải route riêng.
- `index-JcJKhAqs.js` chứa phần lớn ứng dụng và logic editor; các modal/catalog nặng được tách chunk bằng dynamic import. Xem bản đồ ký hiệu ở [docs/UI-MAP.md](UI-MAP.md).
- `dist/index.html` có boot prefetch `/api/projects`; backend chèn `window.__CATCUT_BOOT_PREFS__` trước khi trả HTML.

## Quy trình build

1. `catcut-clone/run.cmd` đồng bộ `src/main/main.cjs`, `src/preload/preload.cjs`, `src/backend/server.cjs` sang các đường dẫn runtime bị gitignore (`dist-electron/`, `dist-server/`) rồi mới chạy.
2. Khi đóng gói portable, `tools/build-portable.ps1` stage main/preload/backend, UI `catcut-clone/dist`, `package.json` và hai file `extracted/backend/data/*.dat` vào `build/app/`.
3. `tools/pack-asar.mjs` tạo `build/app.asar`, tính SHA-256 từng file và từng block 4 MiB, ghi header asar chuẩn Electron.
4. Script ghi đè `catcut-portable/resources/app.asar`. Thư mục runtime Win32 (Electron, DLL, locale, `bin`, `scripts`, `server`, `elevate.exe`) nằm cố định trong `catcut-portable` và bị gitignore.

Chi tiết thao tác và checklist: [docs/DEVELOPMENT.md](DEVELOPMENT.md). Lý do dùng Electron chung thay vì executable gốc: [docs/adr/0002-electron-runtime-and-asar.md](adr/0002-electron-runtime-and-asar.md).

## Cập nhật phần mềm (hot update)

Main có lớp updater riêng: đọc `state.json`, gọi manifest từ R2 (`version.json` hoặc `version-beta.json`), tải installer/OTA zip, kiểm tra kích thước và hash SHA-256, giải nén bằng `tar.exe`, hardlink runtime cũ khi cần rồi ghi trạng thái `activeVersion`/`verified`. Nếu bản mới không xác nhận boot sau 2 lần, updater rollback về bản trước. Dev không dùng luồng cập nhật thật trừ khi bật biến test qua `CATCUT_LOCAL_TEST_UPDATE`.

Đây là code kế thừa nguyên trạng từ bản gốc; các luồng cập nhật thật chưa được kiểm thử trong quá trình dựng clone.

## Giới hạn đã biết

- Không có type gốc, comment gốc hay cấu trúc module TS ban đầu; tên biến/hàm đã bị minify.
- Native `.pyd` là hộp đen, chỉ tái sử dụng qua wrapper; xem [docs/NATIVE-RUNTIME.md](NATIVE-RUNTIME.md).
- Các tính năng tải model AI, OAuth, dịch/recap trực tuyến và render video end-to-end chưa được xác minh trong đợt dựng clone; xem [docs/TESTING.md](TESTING.md).
