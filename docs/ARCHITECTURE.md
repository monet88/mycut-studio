# Kiến trúc CatCut 1.0.3

Tài liệu này mô tả kiến trúc hybrid TypeScript của bản mã nguồn đang chạy trong repo. Quy trình reverse, hash gốc và bằng chứng kiểm chứng ban đầu nằm ở [ANALYSIS.md](../ANALYSIS.md).

## Sơ đồ runtime

```text
Electron main process  (src/main/** → out/main/index.js)
├─ BrowserWindow / renderer
│  ├─ Dashboard v2 và Editor v2 mặc định trên / và /project/:id (out/runtime/ui-next hoặc app.asar/ui-next)
│  ├─ Legacy SPA cho /?legacy=1, /project/:id?legacy=1, /trdemo (out/runtime/dist hoặc app.asar/ui)
│  └─ preload (src/preload/** → out/preload/index.js) → window.catcut / window.electronAPI
│       ├─ IPC invoke/send ───────────────→ main process (Zod + origin guard)
│       └─ fetch("/api/...") ── same-origin ─→ backend
│
├─ utilityProcess ──→ Backend Express TypeScript (out/backend/server.cjs, 2.89 MiB, 177 routes)
│  ├─ HTTP 127.0.0.1:<cổng 6500..6599> + HTTP security headers + strict nonce CSP
│  ├─ 100% TypeScript routers: core, projects, media, catalog, export, system, debug-log, broll, update, auth, dashboard-reads, feedback, telemetry, voice, footage, captions, reverse, ai
│  ├─ parentPort RPC: duyệt thư mục export & ủy quyền safeStorage từ main process
│  └─ static UI + API + project files + FFmpeg / Python wrappers (legacy-server.cjs chỉ có ở unpackaged opt-in)
│
└─ HotUpdater (src/main/updater/) ──→ state.json, Apps\<version>, manifest + gói cập nhật
```

Runtime đang dùng: Electron `45.5.0`, Chromium `156.0.8078.109`, Node `24.22.3`. Kiến trúc gồm bốn phần chính: main process, preload, hybrid backend Express và UI React. Native resources (FFmpeg, Python `.pyd`, model) nằm ngoài `app.asar` trong thư mục `resources`.

## Các lớp và trách nhiệm

| Lớp | Nguồn canonical | Trách nhiệm |
| --- | --- | --- |
| Main process | `src/main/index.ts`, `src/main/{bootstrap,backend,ipc,logging,paths,updater,window}/**` | Tạo cửa sổ, chọn cổng, sinh session token, chạy backend (`utilityProcess` mặc định), inject header xác thực, IPC có Zod + origin guard, cấp quyền thư mục export và `safeStorage` qua `parentPort`, hot-update và dọn tiến trình con. |
| Preload | `src/preload/index.ts`, `src/preload/{api,bridge}/**` | `contextBridge` expose API an toàn cho renderer; không bật `nodeIntegration`, không giữ session token. |
| Backend (TypeScript) | `src/backend/{app,auth,broll,catalog,core,dashboard-reads,debug-log,export,feedback,footage,jobs,media,platform,projects,reverse,system,telemetry,update,voice}/**` | Biên dịch thành một file `out/backend/server.cjs` (`2.89 MiB`, 177/177 routes, không kèm `node_modules` trong `app.asar`). |
| Backend fallback (unpackaged only) | `src/backend/server.cjs` → `out/runtime/dist-server/legacy-server.cjs` | Nạp lười chỉ khi bật opt-in `CATCUT_ALLOW_LEGACY_FALLBACK=1` ở môi trường dev unpackaged; không đóng gói vào `app.asar`. |
| UI (Dashboard v2 & Editor v2) | `src/renderer/` → `out/renderer/` | React 19 + TypeScript UI mặc định cho `/`, `/index.html` và `/project/:projectId`, chạy dưới strict per-response nonce CSP; đóng gói vào `out/runtime/ui-next` và `resources/app.asar/ui-next`. |
| UI (legacy fallback & shared assets) | `catcut-clone/dist/` | `out/runtime/dist` phục vụ `/?legacy=1`, `/project/:projectId?legacy=1`, `/trdemo`, `CATCUT_UI_*_V2=0` khi dev; `resources/app.asar/ui` chỉ giữ fonts, sfx, logos, icons và animation previews. |
| Native resources | `native/bin/`, `catcut-clone/{server,scripts}/` | FFmpeg/ffprobe và DLL, wrapper `.py` gọi module `.pyd` CPython 3.12. |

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

| Mục | Dev (`pnpm dev`) | Packaged (`release/win-unpacked/MyCut.exe`) |
| --- | --- | --- |
| `app.isPackaged` | `false` | `true` |
| Thư mục làm việc | Không phụ thuộc cwd (`scripts/dev-launch.mjs` cô lập data vào `.cache/dev-data`) | Không phụ thuộc cwd |
| UI (Dashboard v2 mặc định) | `out/runtime/ui-next` | `resources/app.asar/ui-next` |
| UI (legacy / shared assets) | `out/runtime/dist` | `resources/app.asar/ui` (chỉ fonts/sfx/logos/icons/animation previews) |
| Backend entry | `out/runtime/dist-server/server.cjs` (companion `legacy-server.cjs`) | `resources/app.asar/backend/server.cjs` (tinh gọn, không kèm `legacy-server.cjs`) |
| Native resources | `out/runtime/` (`bin`, `scripts`, `server`) | `resources/` |
| Electron binary | `node_modules/electron/dist/electron.exe` | `release/win-unpacked/MyCut.exe` (7 fuses + ASAR integrity) |
| DevTools | Tự mở detached, có debug port 9223 | Tắt; chỉ mở khi truyền cờ debug thủ công |
| Log main | Ghi vào `<userData>/logs/catcut-main.log` | Chỉ ghi khi đặt `CATCUT_DEBUG_LOG=1` |
| Phiên bản | Đọc `package.json` | Đọc `package.json` trong asar |

Đường rollback legacy vẫn được giữ nguyên qua `catcut-clone/run.cmd` (dev, bắt buộc cwd là `catcut-clone`) và `catcut-portable/` (portable dựng từ `tools/build-portable.ps1` chạy các file `.cjs` legacy).

## Xác thực và cách ly

- Backend chỉ listen `127.0.0.1`; không bind ra mạng ngoài.
- Token được sinh mới mỗi lần chạy, so sánh bằng `crypto.timingSafeEqual`. Token rỗng thì middleware bị bỏ qua (dùng cho một số chế độ chạy độc lập); launcher Electron luôn sinh token.
- Các prefix được bảo vệ: `/api/`, `/projects/`, `/uploads/`, `/cloned-voices/`, `/public/`, `/voice-previews/`, `/audio/`, `/promo/`, `/notifications/`, `/support/`, `/stickers/`. Ngoại lệ duy nhất là `GET /api/auth/callback`.
- Request thiếu/sai header trả `403 {"error":"Forbidden"}`. Vì vậy gọi API bằng trình duyệt hoặc `curl` bên ngoài sẽ bị chặn dù cổng đang mở; hãy gọi trong renderer (fetch cùng origin) hoặc gửi đúng token khi test.
- Mọi IPC handler trong main kiểm tra `event.senderFrame.url` cùng origin với backend trước khi xử lý.
- Cửa sổ dùng `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.

Chi tiết các kênh IPC: [docs/contracts/ipc.md](contracts/ipc.md). Quy tắc thêm route mới: [docs/DEVELOPMENT.md](DEVELOPMENT.md).

## Dữ liệu và đường dẫn

Thư mục gốc mặc định là `%LOCALAPPDATA%\MyCut`. Hai launcher rollback legacy đổi `LOCALAPPDATA` sang `<repo>/.data/LocalAppData` để không đụng bản cài thật.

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

## Backend (Hybrid TypeScript)

- `scripts/build-backend.mjs` đóng gói `src/backend/index.ts` qua `esbuild` cùng Express `4.22.3` (pin trong `devDependencies`) thành một file CJS duy nhất `out/backend/server.cjs`, không cần `node_modules` lúc runtime và không chứa top-level `require("electron")` (chỉ `src/backend/platform/adapters.ts` nạp lười bên trong hàm).
- Trong chế độ `utilityProcess` mặc định, `safeStorage` không có sẵn trong tiến trình backend nên `SecretStore` gọi RPC bất đồng bộ (`readJsonAsync`/`writeJsonAsync`) qua `process.parentPort`; tương tự, thư mục export do người dùng chọn qua hộp thoại được main đồng bộ tường minh qua thông điệp `parentPort`.
- Middleware xác thực `x-catcut-session` và bộ lọc file nhạy cảm (`.cjs`, `.map`, `.env*`) chạy trước mọi router. Body parser (`express.json` / `urlencoded`) gắn **theo từng route** để các route upload luồng nhị phân thô chưa tách vẫn nhận nguyên `IncomingMessage`.
- **Các module đã chạy 100% trên TypeScript:**
  - `core/` (`paths`, `settings`, `http-auth`, `errors`), `platform/` (`runtime`, `adapters`), `jobs/registry.ts`, `app/` (`createApp`, `startServer`, `cleanup`, `legacy-bridge`).
  - `projects/` (`store`, `import-zip`, `history-router`, `router`, `static-routes`), `media/` (`url`, `direct-links`, `ffprobe`, `proxy`, `router`, `static-routes`), `catalog/` (`sealed`, `r2`, `router`).
  - `export/` (`approved-dirs`, `jobs`, `runner`, `progress-router`, `cleanup-router`, `still-frame-router`).
  - Router vệ tinh & Dashboard boot: `system/router.ts`, `debug-log/router.ts`, `broll/router.ts`, `update/router.ts`, `auth/router.ts`, `feedback/router.ts`, `telemetry/router.ts`, và `dashboard-reads/router.ts` (6 GET đọc khởi động Dashboard: `/api/cloned-voices`, `/api/voice-studio/{draft-state,history,engines,models/status}`, `/api/footage/projects` cùng `POST /api/voice-studio/draft-state` do Dashboard auto-save 400ms sau khi mount; riêng `models/status` tự delegate sang `legacyBridge` nếu legacy đã nạp để giữ tiến độ tải live).
- **Cầu nối fallback opt-in (`src/backend/app/legacy-bridge.ts`):** Toàn bộ 177 route đều chạy 100% trên TypeScript; `legacy-server.cjs` mặc định **không** được nạp (`CATCUT_ALLOW_LEGACY_FALLBACK` tắt mặc định). Khi đặt `CATCUT_FORBID_LEGACY_LOAD=1`, backend từ chối nạp legacy với HTTP `503`. Chỉ khi bật tường minh `CATCUT_ALLOW_LEGACY_FALLBACK=1` (và không đặt `CATCUT_FORBID_LEGACY_LOAD=1`) thì route fallback mới có thể nạp lười `legacy-server.cjs` một lần với timer đã `.unref()` và chặn bind cổng thứ hai.
- **Mặc định privacy/offline (ADR 0009):** telemetry và feedback tắt mặc định (feedback chỉ lưu cục bộ nếu chưa cấu hình `CATCUT_FEEDBACK_URL`, không gọi worker upstream), `update` và `R2` không phát request mạng khi chưa cấu hình URL, `auth` trả `configured: false` khi thiếu `SUPABASE_URL`/`SUPABASE_ANON_KEY`, secret luôn được mask/redact.
- Tổng số đăng ký route khi hợp nhất TS + legacy giữ nguyên **177 đăng ký** (165 `/api` + 12 static GET, 155 path `/api` duy nhất). Danh sách đường dẫn tĩnh: [API-MAP.md](../API-MAP.md).

## Dual-UI serving, OTA precedence và Strict Nonce CSP

Logic phân luồng UI nằm trong `src/backend/app/ui-serving.ts` và được mount tại `src/backend/app/createApp.ts`:

- **Bảo mật HTTP toàn cục (`createApp.ts`):** Mọi response từ backend đều gắn `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`.
- **Chế độ mặc định & SPA fallback (`ui-serving.ts`):** Khi `CATCUT_UI_DASHBOARD_V2 !== "0"`, các request `GET`/`HEAD` tới `/` và `/index.html` (sau khi chuẩn hoá qua `normalizeUiRequestPath`) phục vụ `ui-next/index.html`; khi `CATCUT_UI_EDITOR_V2 !== "0"`, `/project/:projectId` phục vụ `ui-next/index.html`. Trong bản packaged `app.asar` tinh gọn (khi `activeDistDir/index.html` không tồn tại), SPA fallback phục vụ `ui-next/index.html` kèm strict nonce CSP thay vì lỗi 404. Ở dev unpackaged, `?legacy=1`, `/trdemo`, hoặc `CATCUT_UI_*_V2=0` trả về legacy `index.html`.
- **Thứ tự ưu tiên OTA (`resolveUiNextDir`):** Ưu tiên `<activeDist>/ui-next` trước. Chỉ cho phép sibling `../ui-next` khi tên thư mục của `activeDist` là `ui` hoặc `dist` (tránh thoát ra khỏi bản OTA phẳng `Apps/<version>` hoặc thư mục temp anh em), đồng thời chặn symlink thoát vùng qua `resolveContainedPath`.
- **Asset & cache:** `/v2-assets` được mount trước `activeDistDir` (`maxAge: "1y", immutable: true`; riêng `boot.js` không hash đặt `Cache-Control: no-cache`; asset thiếu dưới `/v2-assets/*` trả `404` thay vì rơi về HTML). Font `Inter` `.woff2`, logo và favicon tiếp tục rơi xuống `activeDistDir` để không nhân bản file trong ASAR. Hai HTML cache (`legacyHtmlCache`, `uiNextHtmlCache`) tách riêng theo `mtimeMs` và `size`.
- **Strict per-response nonce CSP (chỉ `ui-next/index.html`):** Mỗi response sinh nonce ngẫu nhiên 16 byte base64 (`createCspNonce`), gắn header `default-src 'self'; script-src 'self' 'nonce-<nonce>'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'` và chèn `<script nonce="<nonce>">window.__CATCUT_BOOT_PREFS__=...</script>` trước `</head>` (escape `<`, `U+2028`, `U+2029`).
- **Zod v4 CSP-safe:** `src/renderer/src/csp-init.ts` gọi `z.config({ jitless: true })` trước khi bất kỳ schema nào khởi tạo (import đầu tiên từ cả `main.tsx` và `api/client.ts`) để loại bỏ `new Function("")` dưới strict CSP; điều kiện thứ tự AST DFS post-order trên đồ thị ESM tĩnh và ngân sách bundle (`1.10×` legacy `/` JS gzip) được kiểm tra tự động bởi `tests/scaffold/renderer-bundle-budget.test.ts`.
- **Kiến trúc Dashboard v2 Phase 4:** `src/renderer/src/main.tsx` lazy-load `SettingsModal` (8 tab, `VoiceModelsTab`), `VoiceStudioWorkspace` (`TtsPanel`, `VoiceClonePanel`) và `FootageFinderWorkspace` (`FootageProjectList`, `FootageEditorView`) thành các chunk riêng dưới `v2-assets/`; các module standalone Phase 5 (`features/catalogs/`, `features/editor-modals/`, `ProjectSettingsModal.tsx`) dùng chung 14 namespace `i18n` (13 core namespaces trong `I18N_NAMESPACES` + `editor` standalone, `en`/`vi`). Mọi URL media/download đi qua các guard an toàn `isSafeVoiceAudioUrl`, `isSafeLocalImageUrl`, `isSafeStreamCutUrl`, `isSafeZipDownloadUrl` (cùng `isSafeExternalUrl`, `isSafeAuthUrl`, `isSafeProjectThumbnailUrl`, `isSafeSameOriginAudioUrl`, `isSafeStickerThumbnailUrl`).
- **Kiểm chứng E2E và packaged chunks:** `tests/e2e/phase4.spec.ts` và `tests/e2e/editor.spec.ts` chạy dưới `CATCUT_FORBID_LEGACY_LOAD=1`, `TZ=UTC` và DPI `1×` để xác minh Dashboard v2, SettingsModal, Voice Studio, Voice Clone, Footage Finder, Editor v2 (media, text, split, undo/redo, round-trip, xuất FFmpeg MP4/MP3/Still Frame/ADR 0008 mask warning), strict nonce CSP và baseline ảnh chụp `1280×720`/`1440×900`/`1920×1080`. `tests/packaged/packaged-artifacts.test.ts` xác nhận toàn bộ entry và lazy chunk JS/CSS (`SettingsModal`, `VoiceStudioWorkspace`, `VoiceModelsTab`, `FootageFinderWorkspace`, `EditorShell`, `settings`) dưới `ui-next/v2-assets/` tồn tại trong cả `out/runtime/` lẫn `resources/app.asar`.
- **Legacy SPA (`catcut-clone/dist/`):** Giữ nguyên bản đồ ký hiệu ở [docs/UI-MAP.md](UI-MAP.md) cho `/?legacy=1`, `/project/:projectId?legacy=1`, `/trdemo` và cờ `CATCUT_UI_DASHBOARD_V2=0` / `CATCUT_UI_EDITOR_V2=0`.

## Quy trình build

1. `pnpm build` chạy `verify:electron`, biên dịch main/preload/renderer (`out/renderer/` với `assetsDir: "v2-assets"`, `copyPublicDir: false`, `boot-<hash>.js`) qua `electron-vite`, chạy `scripts/build-backend.mjs` (`esbuild` → `out/backend/server.cjs`), rồi gọi `scripts/stage-runtime.mjs` để dựng `out/runtime/` gồm `dist`, `ui-next`, `server.cjs`, companion `legacy-server.cjs`, `.dat` catalogs, Python wrappers và `native/bin/` FFmpeg.
2. `pnpm run package` (`scripts/package-win.mjs` + `electron-builder.yml` + `scripts/generate-release-manifest.mjs`) đóng gói `release/MyCut-Setup-1.0.3.exe` (`146.6 MiB` NSIS per-user), `release/MyCut-1.0.3-win.zip` (`185.3 MiB`), `release/win-unpacked/MyCut.exe`, `release/SHA256SUMS.txt` và `release/version.json` với `resources/app.asar` tinh gọn (`8.68 MiB`, zero `node_modules`, zero `legacy-server.cjs`, zero legacy JS/CSS/HTML/`.map`), đầy đủ `resources/{bin,server,scripts}`, ASAR integrity và cả 7 `electronFuses` (ADR 0004).
3. Các tệp legacy (`src/main/main.cjs`, `src/preload/preload.cjs`, `src/backend/server.cjs`, `catcut-clone/`, `extracted/`, `tools/`) được giữ nguyên làm mốc đối chiếu và rollback.

Chi tiết thao tác và checklist: [docs/DEVELOPMENT.md](DEVELOPMENT.md). Lý do dùng Electron chung thay vì executable gốc: [docs/adr/0002-electron-runtime-and-asar.md](adr/0002-electron-runtime-and-asar.md).

## Cập nhật phần mềm (hot update)

`src/main/updater/` (`hot-updater.ts`, `network.ts`) quản lý cập nhật an toàn:

- `resolveUpdateUrl` kiểm tra `CATCUT_UPDATE_URL`, fallback sang `updateUrl` trong `<User Data>/server_config.json`, giữ mặc định offline `null` khi bỏ trống (ADR 0009), từ chối URL chứa credentials và bắt buộc `https:` khi packaged.
- Kiểm tra manifest `version.json` / `version-beta.json` (`UpdateManifestSchema`), tách biệt nghiêm ngặt metadata `.exe` (`installerSize` / `installerSha256`) và `.zip` (`bundleSize` / `sha256`).
- Giải nén `tar.exe -xf` vào `stagingDir` sạch và chạy `assertNoSymlinks` trước khi `cloneWithHardlinks` (bỏ qua file đích đã tồn tại để không ghi đè ngược vào `execDir` qua hardlink), chạy probe `--catcut-verify-ota`, và rollback sau 2 lần boot lỗi.
- Theo dõi `baseFactoryVersion` trong `state.json` để tự động reset trạng thái OTA cũ khi cài bản NSIS mới hoặc cùng phiên bản ngoài `Apps/`.

## Giới hạn đã biết

- Native `.pyd` là hộp đen, chỉ tái sử dụng qua wrapper; xem [docs/NATIVE-RUNTIME.md](NATIVE-RUNTIME.md).
- ADR 0008 giữ cơ chế warning `MASK_MATTE_UNAVAILABLE` khi thiếu `scripts/render_mask_matte.py`.
- Các luồng phụ thuộc mạng ngoài/tài khoản thật/phần cứng GPU nằm trong checklist QA thủ công tại [docs/RELEASE.md](RELEASE.md) (§7) và [docs/TESTING.md](TESTING.md).
