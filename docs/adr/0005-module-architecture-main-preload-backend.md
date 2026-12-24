# ADR 0005: Kiến trúc module đích cho main, preload và backend

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-23
- **Ticket quyết định:** [Chốt kiến trúc module đích cho main, preload và backend](https://github.com/monet88/mycut-studio/issues/7)
- **Tài liệu nghiên cứu:** nhánh `research/backend-module-map`, `docs/wayfinder/research/backend-module-map.md` (commit `582c2a6`)

## Bối cảnh

Ba runtime boundary hiện tại là main process (`src/main/main.cjs`, ~1.533 dòng), preload (`src/preload/preload.cjs`, 65 dòng) và backend Express bundle (`src/backend/server.cjs`, 111.460 dòng, ~51,4% là vendor nhúng). Backend có 19 router (18 con + root), 177 đăng ký route (165 `/api` + 12 static GET), 155 unique API path; main có 29 kênh IPC và 11 method invoke có alias `fox:*`. Nhiều global/job map, path freeze lúc import và router trộn nhiều tính năng khiến việc tách module phải có thứ tự và characterization tests.

## Quyết định

### 1. Giữ ba runtime boundary, tách module bên trong

Không tách monorepo; vẫn một package root (ADR 0004). Tổ chức source đích:

```text
src/shared/contracts/        # types + hằng số dùng chung, không import Electron/Node
src/main/
  index.ts
  bootstrap/                 # khởi động, single-instance, lifecycle
  paths/                     # userData, resources, active dist, app version
  logging/                   # log file/perf log
  window/                    # BrowserWindow, splash, security, input/devtools
  backend/                   # utilityProcess, port, session token, health/shutdown
  updater/                   # HotUpdater, manifest, tải/verify/rollback
  ipc/                       # đăng ký handler, kiểm tra origin
src/preload/
  index.ts
  index.d.ts                 # khai báo window.catcut/electronAPI
  api/{window,app,updater}.ts
src/backend/
  server.ts (giai đoạn 0 vẫn là server.cjs)
  app/{createApp,startServer,cleanup}
  core/{paths,settings,http-auth,errors}
  platform/runtime            # resolve FFmpeg/Python/PYTHON_PATH
  media/{ffprobe,proxy,url,router,static-routes}
  catalog/{r2,sealed-data}
  stt/{models,native,language,progress}
  export/{runner,jobs,ffmpeg-builders,progress-router,gl-seam-router,timeline-zip-router,cache-upload-router,render-router,benchmark-router,cleanup-router}
  footage/{youtube,router}
  projects/{store,router,history-router,static-routes}
  telemetry/
  voice/, voice-clone/, voice-studio/
  tts/{edge-tts,python-runtime}
  ai/{clipping-router,recap-router,gemini,preview-scripts}
  system/, broll/, update/, auth/, feedback/
  vendor/                    # code thư viện bên thứ ba nếu buộc phải giữ
```

- Tên module có thể điều chỉnh khi tách nhưng phải giữ các nhóm trách nhiệm trên. `shared/contracts` chứa type/hằng số IPC, HTTP request/response, domain model (Project, MediaAsset, Segment, OverlayClip, Timeline, ExportJob, Settings) và schema validation; không chứa implementation.
- Main/preload/backend vẫn được bundle thành CJS artifact (electron-vite/esbuild). Backend vẫn là một artifact CJS duy nhất; các module con chỉ là tổ chức source, không phải package runtime độc lập.

### 2. Hợp đồng tương thích bắt buộc

- Giữ nguyên tên kênh IPC, 4 global preload (`catcut`, `catcutStudio`, `foxStudio`, `electronAPI`), method signature và kiểu trả về đã ghi trong `docs/contracts/ipc.md`.
- Giữ nguyên route path/method, error shape `{ error: string }`, prefix được bảo vệ, cơ chế `x-catcut-session`, bind loopback, dải cổng `6500..6599` và env override hiện có (`FFMPEG_PATH`, `FFPROBE_PATH`, `PYTHON_PATH`, `TTS_DEVICE`, `CATCUT_*`).
- Giữ nguyên format `project_config.json`, dữ liệu voice/footage/settings và đường dẫn tương đối quan trọng của HotUpdater (`CatCut.exe`, `resources/app.asar`, `resources/bin|scripts|server`, `User Data`).
- Mỗi bước tách phải giữ 177 đăng ký route và 29 kênh IPC như characterization baseline; route/kênh mới phải được thêm vào danh mục kiểm thử.

### 3. Xử lý các điểm coupling đã biết

- `globalThis.__catcutApprovedExportDirs` hiện được main ghi nhưng backend đọc; ở utility process hai không gian bộ nhớ khác nhau. Khi tách backend phải thay bằng kiểm tra trong backend hoặc truyền tường minh qua IPC/route nội bộ; không dựa vào global xuyên process.
- Các job map toàn cục (`ts`, `Zs`, `Iw`, `If`, `ud`, `Cf`, `jk`, `Qs`, `G1`, ...) phải có chủ sở hữu module rõ ràng; cân nhắc một `jobs`/`process registry` dùng chung thay vì nhiều Map rời.
- Không đọc env/path/port ở top-level module; gom vào `core/settings` và `platform/runtime`, truyền context vào router để test được. Loại bỏ dần tình trạng freeze `ut`, `cn`, `Pu`, settings lúc import.
- Backend chỉ dùng `require("electron")` cho `safeStorage` ở vài nhánh; bọc lazy/guard để test Node thuần và chạy ngoài Electron không vỡ.
- Hợp nhất logic ffprobe trùng lặp (`yre`/`Cg` và `nr`), tách `import()` động còn lại khi bundle, và không để timer nền giữ tiến trình sống nếu không cần (`unref`).
- Router bị trộn (`jh`, `em`, `Lo`, `no`) được tách dần sau khi characterization tests bao phủ; `dd` gắn các router con `yf`/`xz`/`Y0`/`p7`/`em`/`su` phải được tách theo biên giới rõ ràng.

### 4. Thứ tự tách an toàn

1. `shared/contracts` + build esbuild + characterization tests route/IPC/auth/project schema.
2. Main process: HotUpdater → bootstrap/logger/paths → backend supervisor → window → IPC/lifecycle.
3. Preload thành các module nhỏ + type declaration.
4. Tách vendor ra khỏi code app (`gl-transitions`, `@google/genai`, Express stack/ws/google-auth) khỏi bundle backend.
5. Backend core: paths, settings, runtime, ffprobe, R2 catalog.
6. STT/TTS/AI/catalog runtime và export runner/jobs.
7. Router vệ tinh: feedback, update, broll, captions, auth.
8. Projects, media, footage, telemetry.
9. AI Clipping/Recap và tách router `no`.
10. Export `dd`/gl-seam/cache/router con, cuối cùng `app/createApp`, `startServer`, cleanup.

Mỗi bước là một phase độc lập, chỉ chuyển sang bước sau khi build xanh và test tương ứng đạt; không viết lại toàn bộ backend trong một lần. Việc tái cấu trúc UI/React là quyết định riêng (prototype UI và ADR sau).

## Hệ quả

- Có bản đồ module rõ ràng, cho phép tách nguồn backend/main/preload mà không đổi hành vi quan sát từ renderer hay project cũ.
- Các module mới có thể test bằng Vitest không cần khởi động Electron cho phần logic thuần; tích hợp vẫn test qua app thật.
- Việc tách là công việc nhiều phase; trước khi hoàn tất, backend legacy vẫn là nguồn chạy chính trong khi code mới được đối chiếu bằng characterization tests.
- Một số lỗi tiềm ẩn của bản gốc (global xuyên process, freeze cấu hình) sẽ được sửa khi tách; các sửa đổi đó phải được ghi nhận và test như sai lệch có chủ đích nếu ảnh hưởng hành vi.
