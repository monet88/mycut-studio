# Kiểm chứng, Test tự động và CI

Repo sử dụng **Vitest** cho kiểm thử unit/characterization/integration và **Playwright (`_electron`)** cho E2E smoke test trên Windows, chạy tự động trên GitHub Actions (`.github/workflows/ci-windows.yml`).

## 1. Bộ test tự động & CI

### Lệnh chạy cục bộ

```powershell
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm test:e2e
# hoặc chạy trọn bộ unpackaged:
pnpm verify

# đóng gói & kiểm chứng Windows packaged MyCut.exe:
pnpm run package
pnpm run test:packaged
pnpm run test:e2e:packaged
# hoặc chạy trọn bộ packaged:
pnpm run verify:packaged
```

| Suite | Vị trí | Nội dung kiểm tra |
| --- | --- | --- |
| Lint & Invariants | `.oxlintrc.json`, `scripts/check-invariants.mjs` | Kiểm tra oxlint (`--deny-warnings`) và invariant ADR 0004/0005/0006/0010 (gồm cấm top-level `electron` trong `src/backend/**` và kiểm tra AST bundle `out/backend/server.cjs`). |
| Typecheck | `tsconfig.json`, `tsconfig.node.json` | Kiểm tra type cho renderer, main, preload, backend và shared contracts. |
| Characterization | `tests/characterization/legacy-surface.test.ts`, `compiled-surface.test.ts`, `backend-surface.test.ts`, `http-auth.test.ts` | Khớp 177 route registrations (155 unique `/api/*` paths) với `tests/snapshots/legacy-routes.snapshot.json`; 29 main IPC channels + 1 preload-only hook (30 total) và 4 preload globals (21 members) trên cả nguồn legacy và bundle compiled TS (`out/main/index.js`, `out/preload/index.js`); kiểm chứng hybrid host `createApp`, `legacy-bridge`, `CATCUT_FORBID_LEGACY_LOAD=1`, bundle require AST và xác thực `x-catcut-session` (403 khi thiếu/sai token, 200 khi hợp lệ, miễn trừ `GET /api/auth/callback`). |
| Backend Unit & Integration | `tests/backend/{captions-reverse-ai,core-services,dual-ui-serving,export-cache-and-zip,footage-router,jobs-and-export,media-and-catalog,media-ffmpeg,projects,satellite-routers,video-export,voice-routers}.test.ts` | Kiểm thử thuần Node cho toàn bộ 177 route TypeScript (`core`, `platform`, `jobs`/`export`/`video-export`, `media`/`proxy`/`ffprobe`/FFmpeg thật, `catalog`, `projects`, `voice`, `footage`, `captions`/`reverse`/`ai`, `dual-ui-serving`, 7 router vệ tinh) với `CATCUT_FORBID_LEGACY_LOAD=1`. |
| Contracts | `tests/contracts/contracts.test.ts` | Kiểm tra schema Zod v4 cho project config (`unknown` pass-through), `UpdateManifestSchema` (`.exe`/`.zip` paired hash guard), `HotUpdaterStateSchema` (`baseFactoryVersion`) và IPC/preload boundary. |
| Preload & Main Unit | `tests/preload/preload-bridge.test.ts`, `tests/main/{paths-and-switches,logging-and-cleanup,backend-supervisor,ipc-handlers,hot-updater,window-and-lifecycle}.test.ts` | Kiểm thử đơn vị cho bridge preload sandbox, resolve paths, startup switches, logging/cleanup, backend supervisor, IPC handlers + Zod/origin guard, HotUpdater (`resolveUpdateUrl`, credential rejection, `.exe`/`.zip` isolation, staging symlink guard, non-destructive hardlink clone, `baseFactoryVersion` NSIS reset, 2-boot rollback), cửa sổ và lifecycle. |
| Renderer Unit & UI Guards | `tests/renderer/*.test.tsx`, `tests/renderer/*.test.ts` (16 suite) | Kiểm thử Dashboard shell, `ErrorBoundary`, Projects workspace, Settings/ProjectSettings modals, Voice Studio, Footage Finder, Editor shell/player/timeline/inspector/catalogs/modals, stores, API client và 14 namespace `i18n` (13 core trong `I18N_NAMESPACES` + `editor` standalone). |
| Persistence | `tests/integration/project-persistence.test.ts` | Round-trip fixtures trong `tests/fixtures/projects/` (defaults, unknown keys, disk-first media assets, multi-timeline, imported subtitle file sync, `allowEmptyTimeline` wipe protection). |
| Native, Scaffold & Budgets | `tests/native/native-fetch.test.ts`, `tests/scaffold/{invariants-ui-strings,release-manifest,renderer-bundle-budget,staged-runtime}.test.ts` | Kiểm tra `native:fetch` (hash/cache/offline/public release/redirect), UI i18n AST guard, `generate-release-manifest` (`SHA256SUMS.txt`/`version.json`/`version-beta.json`), ngân sách bundle (`/` JS gzip `<= 260 KiB`, `EditorShell` JS gzip `<= 200 KiB`, zero `EditorShell` trong HTML khởi động `/`) và `out/runtime/`. |
| Packaged Artifacts | `tests/packaged/packaged-artifacts.test.ts` (`vitest.packaged.config.mts`) | Xác minh `release/MyCut-Setup-1.0.3.exe`, `release/MyCut-1.0.3-win.zip`, `SHA256SUMS.txt`, `version.json`, `release/win-unpacked/MyCut.exe`, cả 7 fuse ADR 0004 qua `@electron/fuses`, `resources/app.asar` (`<= 10 MiB`, zero `node_modules`/`legacy-server.cjs`/legacy JS/CSS/HTML/`.map`, đủ `ui-next/v2-assets/`), `resources/{bin,server,scripts}`, chặn `ELECTRON_RUN_AS_NODE=1` và `--catcut-verify-ota`. |
| E2E (Unpackaged) | `tests/e2e/{smoke,dashboard,phase4,editor}.spec.ts` (`--project=unpackaged`) | Khởi chạy `out/main/index.js` với `CATCUT_FORBID_LEGACY_LOAD=1`, kiểm tra Dashboard v2, CRUD/import ZIP, `SettingsModal` 8 tab, Voice Studio, Footage Finder, Editor v2 (media, text, split, undo/redo, xuất FFmpeg thật MP4/MP3/PNG, cảnh báo `MASK_MATTE_UNAVAILABLE`), strict nonce CSP, ảnh chụp `1280×720`/`1440×900`/`1920×1080` và dọn port `9223`. |
| E2E (Packaged) | `tests/e2e/packaged-smoke.spec.ts` (`--project=packaged`) | Khởi chạy trực tiếp `release/win-unpacked/MyCut.exe` với `CATCUT_FORBID_LEGACY_LOAD=1`, kiểm tra `isPackaged: true`, security headers (`nosniff`, `no-referrer`, `DENY`), strict nonce CSP trên `/` và `/project/:id`, auth 403, preload 4 globals / 21 members, seed `legacy-unknown-fields.json` vào Editor v2 + thêm text + autosave bảo toàn 100% legacy unknown fields, xuất thực Still Frame PNG (`size > 0`), offline `checkForUpdates()`, zero `pageErrors`/request ngoài và đóng sạch. |

### Windows CI & Release Workflows

- **CI (`.github/workflows/ci-windows.yml`):** chạy trên `windows-2025` cho `push` (`main`, `integration/**`), `pull_request` (`main`) và `workflow_dispatch` (tuỳ chọn `run_heavy_tests` truyền `CATCUT_RUN_HEAVY_TESTS`).
- Cache `.cache/electron` (`pnpm-lock.yaml`), `.cache/native-assets` (`native-assets.manifest.json`) và `ELECTRON_BUILDER_CACHE` (`${{ github.workspace }}\.cache\electron-builder`).
- Thứ tự bước: `pnpm install --frozen-lockfile` → `pnpm run verify:electron` → `pnpm native:fetch` → `pnpm lint` → `pnpm typecheck` → `pnpm build` → `pnpm test` → `pnpm test:e2e` → `pnpm run package` → `pnpm run test:packaged` → `pnpm run test:e2e:packaged`, sau đó upload `playwright-e2e-report` (`if: always()`) và `catcut-windows-x64-release` trên `main`/`workflow_dispatch`.
- **Release (`.github/workflows/release-windows.yml`):** chạy khi push tag `v*` (kiểm tra khớp `package.json.version`, đặt `CATCUT_RELEASE_BASE_URL`, chạy `pnpm verify` + `pnpm run verify:packaged`, upload artifact và tạo/cập nhật Draft GitHub Release idempotent).

### Cô lập môi trường trong E2E smoke (`tests/e2e/smoke.spec.ts`, `tests/e2e/packaged-smoke.spec.ts`)

- Xoá `ELECTRON_RUN_AS_NODE`, `TEST_RUNNER` và `CATCUT_UPDATE_URL` khỏi env tiến trình con (ADR 0009 offline default); đặt `NODE_ENV=production` để backend phục vụ static UI thay vì dynamic `import("vite")`.
- Tạo `LOCALAPPDATA` và `APPDATA` tạm riêng cho mỗi lần chạy qua `tests/helpers/electron-test-utils.ts` (`launchIsolatedElectron` cho unpackaged và `launchPackagedElectron` cho `MyCut.exe`).
- Pre-seed `<User Data>\server_config.json` với `{"telemetryEnabled": false}`, đặt `CATCUT_FORBID_LEGACY_LOAD=1`, `R2_PUBLIC_DOMAIN=off`, `VOICE_PREVIEWS_CDN_URL=off`, và chặn toàn bộ request HTTP/WS ngoài loopback bằng Playwright route guard.
- Trên máy Windows có proxy lọc HTTPS / trình chặn quảng cáo desktop, công cụ cục bộ có thể chèn script ngoài vào HTML loopback và làm `assertNoUnexpectedExternalRequests` báo lỗi giả trên `electron.exe` / `MyCut.exe`; hãy loại trừ hai executable này trong cấu hình công cụ lọc thay vì nới lỏng assertion E2E.
- Truyền cờ WebGL phần mềm cho CI (`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --disable-gpu-sandbox`), chạy `workers: 1`, lọc cửa sổ chính theo `/^http:\/\/127\.0\.0\.1:\d+\//` để tránh chọn nhầm cửa sổ splash/DevTools detached; riêng bản unpackaged kiểm tra thêm port `9223` rảnh trước khi launch.
- Xác nhận Dashboard render, `#app-splash` biến mất, `__CATCUT_BOOT_PREFS__`, 4 preload globals (21 members), `window.catcut.getAppInfo()`/`getAppVersion()`/`checkForUpdates()`, auth 403, tạo project ghi `project_config.json`, đóng app sạch và giải phóng port backend.

## 2. Smoke test thủ công (tùy chọn)

Khi cần kiểm tra tương tác trực tiếp bằng `corepack pnpm dev` (hoặc script rollback `catcut-clone\run.cmd`):

1. Đảm bảo không còn instance cũ giữ cùng vùng dữ liệu hoặc port `9223`.
2. Đọc log `<dataRoot>\LocalAppData\CatCut\User Data\logs\catcut-main.log` để lấy cổng backend thực tế (`Open UI: http://127.0.0.1:<port>`, dải `6500..6599`).
3. Kiểm tra HTTP gốc trả `200`; gọi `/api/*` trực tiếp thiếu `x-catcut-session` phải trả `403 {"error":"Forbidden"}`.
4. Trong DevTools Console của app, kiểm tra `typeof window.catcut === "object"`, `typeof window.electronAPI === "object"`, và các API qua renderer (`fetch("/api/system/paths")`, `fetch("/api/projects")`, `fetch("/api/projects/create", ...)`).

## 3. Kiểm tra qua CDP & bản portable legacy

- Ở chế độ dev, Electron mở `http://127.0.0.1:9223/json/list`. Bản portable legacy (`catcut-portable\run-portable.cmd` dựng từ `tools\build-portable.ps1`) không mở cổng này mặc định; có thể truyền `--remote-debugging-port=9224` và đặt `$env:CATCUT_DEBUG_LOG='1'` khi cần xem log.
- Kiểm chứng asar legacy: `(Get-FileHash build\app.asar -Algorithm SHA256).Hash -eq (Get-FileHash catcut-portable\resources\app.asar -Algorithm SHA256).Hash`.

## 4. Checklist theo loại thay đổi

| Sửa gì | Cần kiểm tra tối thiểu |
| --- | --- |
| `src/main/main.cjs`, `src/preload/preload.cjs`, `src/backend/server.cjs` | `corepack pnpm typecheck`, `corepack pnpm build`, `corepack pnpm test`, `corepack pnpm test:e2e`. |
| `src/{main,preload,renderer,backend,shared}/*.ts(x)` | `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:e2e` (và `pnpm run verify:packaged` nếu chạm đóng gói/main/preload/resources). |
| `src/renderer/src/**` | `pnpm lint` (UI string AST guard), `pnpm typecheck`, `pnpm exec vitest run tests/renderer/ tests/scaffold/renderer-bundle-budget.test.ts`, `pnpm test:e2e`. |
| `electron-builder.yml`, `scripts/package-win.mjs`, `scripts/generate-release-manifest.mjs` | `pnpm run verify:packaged` (`tests/scaffold/release-manifest.test.ts`, `tests/packaged/packaged-artifacts.test.ts`, `packaged-smoke.spec.ts`). |
| Project schema / contracts | `corepack pnpm test` (`tests/contracts/`, `tests/integration/project-persistence.test.ts`). |
| `native-assets.manifest.json`, `scripts/native-fetch.mjs` | `corepack pnpm native:fetch`, `corepack pnpm test` (`tests/native/`). |
| `tools/pack-asar.mjs`, `tools/build-portable.ps1` | Chạy `tools\build-portable.ps1` và so SHA-256 `build/app.asar` với `catcut-portable/resources/app.asar`. |

## 5. Dọn dữ liệu test

- Dữ liệu dev nằm trong `.cache/dev-data` (hoặc `CATCUT_DATA_ROOT`); dữ liệu E2E nằm trong thư mục tạm `os.tmpdir()/catcut-e2e-smoke-*` / `catcut-packaged-e2e-*` và được dọn sau khi test đóng.
- Không xoá `%LOCALAPPDATA%\MyCut` hoặc `%LOCALAPPDATA%\CatCut` thật nếu chưa chủ đích — đó là dữ liệu bản cài người dùng.
- Không kill tiến trình theo tên `MyCut.exe` hoặc `CatCut.exe` chung chung; xác định đúng PID/đường dẫn executable của phiên test.

## 6. Phạm vi QA thủ công (`A-U` trong Parity Matrix)

Chi tiết phân loại `A-S` / `A-U` / `A-U*` / `B` / `C` / `X` xem tại [PARITY-MATRIX.md](PARITY-MATRIX.md) và checklist thao tác tại [RELEASE.md](RELEASE.md) (§7):

- Render/export phần cứng GPU (NVENC/AMF/QSV), WebM/4K/8K, cancel giữa chừng và mask export (`MASK_MATTE_UNAVAILABLE` theo [ADR 0008](adr/0008-mask-matte-export-parity.md)).
- Tải model VieNeu/Audio8/Whisper qua mạng thật và chạy TTS/voice clone/denoise/auto captions native.
- Google OAuth (Supabase), YouTube Footage Finder mạng, feedback webhook/telemetry thật ([ADR 0009](adr/0009-telemetry-feedback-external-services.md)).
- Nâng cấp OTA R2 live, rollback 2 lần boot và cài đè NSIS trên dữ liệu người dùng thật.
