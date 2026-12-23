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
# hoặc chạy trọn bộ:
pnpm verify
```

| Suite | Vị trí | Nội dung kiểm tra |
| --- | --- | --- |
| Lint & Invariants | `.oxlintrc.json`, `scripts/check-invariants.mjs` | Kiểm tra oxlint (`--deny-warnings`) và invariant ADR 0004/0005/0006/0010. |
| Typecheck | `tsconfig.json`, `tsconfig.node.json` | Kiểm tra type cho renderer, main, preload và shared contracts. |
| Characterization | `tests/characterization/legacy-surface.test.ts`, `http-auth.test.ts` | Khớp 177 route registrations (155 unique `/api/*` paths) với `tests/snapshots/legacy-routes.snapshot.json`; 29 main IPC channels + 1 preload-only hook (30 total) và 4 preload globals (21 members) với `tests/snapshots/legacy-ipc-preload.snapshot.json`; xác thực `x-catcut-session` (403 khi thiếu/sai token, 200 khi hợp lệ, miễn trừ `GET /api/auth/callback`). |
| Contracts | `tests/contracts/contracts.test.ts` | Kiểm tra schema Zod v4 cho project config và IPC/preload boundary. |
| Persistence | `tests/integration/project-persistence.test.ts` | Round-trip fixtures trong `tests/fixtures/projects/` (defaults, unknown keys, disk-first media assets, multi-timeline, imported subtitle file sync, `allowEmptyTimeline` wipe protection). |
| Native & Runtime | `tests/native/native-fetch.test.ts`, `tests/scaffold/staged-runtime.test.ts` | Kiểm tra `native:fetch` (hash/cache/offline/redirect) và cấu trúc `out/runtime/` (UI, main, preload, backend, `.dat`, `bin/`, Python wrappers) thuần Node/Vitest (không mở Electron). |
| E2E Smoke | `tests/e2e/smoke.spec.ts` | Khởi chạy cả `out/runtime/` và root entry `out/main/index.js` qua Playwright `_electron`, cô lập mạng ngoài/dữ liệu người dùng và đính kèm log khi fail. |

### Windows CI (`.github/workflows/ci-windows.yml`)

- Chạy trên `windows-2025` cho push lên `main`/`integration/**`, pull request vào `main` và `workflow_dispatch`.
- Cache `.cache/electron` (theo `pnpm-lock.yaml`) và `.cache/native-assets` (theo `native-assets.manifest.json`).
- Thứ tự bước: `pnpm install --frozen-lockfile` → `pnpm run verify:electron` → `pnpm native:fetch` (với `GH_TOKEN`) → `pnpm lint` → `pnpm typecheck` → `pnpm build` → `pnpm test` → `pnpm test:e2e`, sau đó upload `playwright-report` và `test-results`.

### Cô lập môi trường trong E2E smoke (`tests/e2e/smoke.spec.ts`)

- Xoá `ELECTRON_RUN_AS_NODE` và `TEST_RUNNER` khỏi env tiến trình con; đặt `NODE_ENV=production` để backend phục vụ static UI thay vì dynamic `import("vite")`.
- Tạo `LOCALAPPDATA` và `APPDATA` tạm riêng cho mỗi lần chạy nhằm tránh timer `qe()` (`main.cjs:735-756`, chạy sau 3,5 giây) xoá nhầm thư mục anh em trong `%LOCALAPPDATA%\CatCut`.
- Pre-seed `<User Data>\server_config.json` với `{"telemetryEnabled": false}`, đặt `R2_PUBLIC_DOMAIN=off`, `VOICE_PREVIEWS_CDN_URL=off`, `CATCUT_UPDATE_URL=http://127.0.0.1:0/disabled`, và chặn toàn bộ request HTTP/WS ngoài loopback bằng Playwright route guard.
- Kiểm tra port `9223` rảnh trước khi launch (`workers: 1`), truyền cờ WebGL phần mềm cho CI (`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --disable-gpu-sandbox`), lọc cửa sổ chính theo `/^http:\/\/127\.0\.0\.1:\d+\//` để tránh chọn nhầm cửa sổ splash/DevTools detached.
- Xác nhận Dashboard render, `#app-splash` biến mất, `__CATCUT_BOOT_PREFS__`, 4 preload globals (21 members), `window.catcut.getAppInfo()`/`getAppVersion()`, tạo project ghi `project_config.json`, đóng app sạch và giải phóng port `9223`.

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
| `src/{main,preload,renderer,shared}/*.ts(x)` | `corepack pnpm typecheck`, `corepack pnpm test`. |
| `catcut-clone/dist/assets/*` | `corepack pnpm build`, `corepack pnpm test:e2e`, kiểm tra Console không lỗi cú pháp/runtime. |
| Project schema / contracts | `corepack pnpm test` (`tests/contracts/`, `tests/integration/project-persistence.test.ts`). |
| `native-assets.manifest.json`, `scripts/native-fetch.mjs` | `corepack pnpm native:fetch`, `corepack pnpm test` (`tests/native/`). |
| `tools/pack-asar.mjs`, `tools/build-portable.ps1` | Chạy `tools\build-portable.ps1` và so SHA-256 `build/app.asar` với `catcut-portable/resources/app.asar`. |

## 5. Dọn dữ liệu test

- Dữ liệu dev Phase 0 nằm trong `.cache/dev-data` (hoặc `CATCUT_DATA_ROOT`); dữ liệu E2E nằm trong thư mục tạm `os.tmpdir()/catcut-e2e-smoke-*` và được dọn sau khi test đóng.
- Không xoá `%LOCALAPPDATA%\CatCut` thật nếu chưa chủ đích — đó là dữ liệu bản cài người dùng.
- Không kill tiến trình theo tên `CatCut.exe` chung chung; xác định đúng PID/đường dẫn executable của phiên test.

## 6. Phạm vi chưa test E2E (thuộc `A-U` trong Parity Matrix)

Chi tiết phân loại `A-S` / `A-U` / `B` / `C` / `X` và tiêu chí nghiệm thu xem tại [PARITY-MATRIX.md](PARITY-MATRIX.md). Các luồng sâu chuyển sang kiểm chứng ở Phase 1+:

- Render/export video thật qua FFmpeg (nhiều track, hiệu ứng, phụ đề, xuất ảnh, mask export — xem [ADR 0008](adr/0008-mask-matte-export-parity.md)).
- Tải model VieNeu/Audio8/Whisper và chạy TTS/voice clone/denoise/auto captions native.
- Google OAuth, AI Clipping/Recap gọi dịch vụ ngoài, Footage Finder tải video mạng, feedback/telemetry thật (xem [ADR 0009](adr/0009-telemetry-feedback-external-services.md)).
- Hot update thật và rollback (Phase 6).
