# Phát triển CatCut 1.0.3

Sổ tay thao tác hằng ngày cho workspace CatCut 1.0.3. Kiến trúc tổng quát nằm ở [ARCHITECTURE.md](ARCHITECTURE.md), danh sách route ở [API-MAP.md](../API-MAP.md), vị trí code UI ở [UI-MAP.md](UI-MAP.md), ma trận parity ở [PARITY-MATRIX.md](PARITY-MATRIX.md), và các quyết định kiến trúc tại [ADR 0004–0012](adr/0004-build-toolchain-workspace-packaging.md).

## 1. Cần có gì trên máy

- **Hệ điều hành:** Windows 10/11 x64, PowerShell.
- **Node.js & pnpm:** Node 24.x và pnpm `12.30.1` (dùng `corepack pnpm` nếu `pnpm` global khác phiên bản).
- **Quyền tải artifact:** `pnpm native:fetch` tải trực tiếp từ public release `monet88/mycut-studio@native-assets-v1` không cần token; tuỳ chọn chạy `gh auth login` hoặc đặt `GH_TOKEN`/`GITHUB_TOKEN` (quyền `contents: read`) để tránh rate-limit API GitHub.
- **Electron 45.5.0:** tự động tải qua `postinstall` (`install-electron` với `allowBuilds.electron: true` trong `pnpm-workspace.yaml`) và kiểm tra bằng `corepack pnpm run verify:electron`.
- **Native assets:** FFmpeg/ffprobe bắt buộc được `corepack pnpm native:fetch` tải vào `native/bin/` và `stage-runtime.mjs` copy sang `out/runtime/bin/`. Python `.pyd` đã track trong `catcut-clone/server/` và `catcut-clone/scripts/`; model AI và Python 3.12 runtime tải theo nhu cầu (xem [NATIVE-RUNTIME.md](NATIVE-RUNTIME.md)).

## 2. Nguồn nào là chuẩn & quyền sở hữu

| Thành phần | Sửa ở đây | Output / bản sao tự động (gitignore) |
| --- | --- | --- |
| Main process (TypeScript) | `src/main/index.ts`, `src/main/{bootstrap,backend,ipc,logging,paths,updater,window}/**` | `out/main/index.js` (build bởi `electron-vite`) |
| Preload (TypeScript) | `src/preload/index.ts`, `src/preload/{api,bridge,index.d.ts}` | `out/preload/index.js` (build bởi `electron-vite`) |
| Renderer / Shared contracts (TypeScript) | `src/renderer/**`, `src/shared/contracts/**` | `out/renderer/`, `out/runtime/ui-next/`, `app.asar/ui-next/` |
| Backend (TypeScript, 177 routes) | `src/backend/index.ts`, `src/backend/{app,auth,broll,catalog,core,dashboard-reads,debug-log,export,feedback,footage,jobs,media,platform,projects,reverse,system,telemetry,update,voice}/**`, `scripts/build-backend.mjs` | `out/backend/server.cjs` (`2.89 MiB`), `out/runtime/dist-server/server.cjs`, `app.asar/backend/server.cjs` |
| Backend fallback (unpackaged only) | `src/backend/server.cjs` | `out/runtime/dist-server/legacy-server.cjs` (không đóng gói vào `app.asar`) |
| Legacy UI / shared assets | `catcut-clone/dist/**` | `out/runtime/dist/**`; `app.asar/ui/**` chỉ giữ fonts, sfx, logos, icons, animation previews |
| Legacy main/preload (đối chiếu & rollback) | `src/main/main.cjs`, `src/preload/preload.cjs` | Dùng bởi launcher rollback `catcut-clone\run.cmd` |
| Native `.pyd` & `.dat` | `catcut-clone/{server,scripts}/**`, `extracted/backend/data/*.dat` | `out/runtime/{server,scripts}/`, `out/runtime/{dist-server,server}/data/*.dat`, `release/win-unpacked/resources/{server,scripts}/` |
| Native manifest & notices | `native-assets.manifest.json`, `THIRD_PARTY_NOTICES.md` | `native/bin/` → `out/runtime/bin/`, `release/win-unpacked/resources/bin/` |
| Đóng gói Windows | `electron-builder.yml`, `scripts/package-win.mjs`, `scripts/generate-release-manifest.mjs` | `release/MyCut-Setup-1.0.3.exe`, `release/MyCut-1.0.3-win.zip`, `release/win-unpacked/MyCut.exe`, `release/SHA256SUMS.txt`, `release/version.json` |

Quy ước này tuân theo [ADR 0001](adr/0001-canonical-source-layout.md), [ADR 0004](adr/0004-build-toolchain-workspace-packaging.md) và [ADR 0005](adr/0005-module-architecture-main-preload-backend.md). Không sửa trực tiếp các file trong `out/`, `release/` hoặc `catcut-clone/dist-{electron,server}/`; giữ nguyên `catcut-clone/`, `extracted/` và các file legacy `.cjs` làm đối chiếu và đường rollback.

## 3. Lệnh chuẩn và launcher rollback legacy

### Lệnh chuẩn (khuyên dùng)

```powershell
pnpm install --frozen-lockfile
pnpm run verify:electron
pnpm native:fetch
pnpm lint
pnpm typecheck
pnpm build
pnpm dev
pnpm test
pnpm test:e2e
pnpm verify
pnpm run package
pnpm run test:packaged
pnpm run test:e2e:packaged
pnpm run verify:packaged
```

- `pnpm build` chạy `verify:electron`, biên dịch main/preload/renderer TypeScript qua `electron-vite` (`out/main/index.js`, `out/preload/index.js`, `out/renderer/`), đóng gói backend TypeScript qua `scripts/build-backend.mjs` (`out/backend/server.cjs`), và gọi `scripts/stage-runtime.mjs` để dựng `out/runtime/` gồm UI bundle, `server.cjs` + companion `legacy-server.cjs`, `.dat` catalogs (`dist-server/data/` và `server/data/`), Python wrappers và `native/bin/` FFmpeg.
- `pnpm dev` (`scripts/dev-launch.mjs`) làm mới `out/`, xoá `ELECTRON_RUN_AS_NODE` và `TEST_RUNNER`, cô lập `LOCALAPPDATA`/`APPDATA` vào `.cache/dev-data` (hoặc `CATCUT_DATA_ROOT`) rồi khởi chạy Electron trực tiếp với entry `out/main/index.js` và `out/preload/index.js`.
- `pnpm native:fetch` (`scripts/native-fetch.mjs`) tải và xác minh SHA-256 cho nhóm `ffmpeg` (bắt buộc) vào `native/bin/` với cache dùng chung `%LOCALAPPDATA%\catcut-native-cache` (hoặc `CATCUT_NATIVE_CACHE`).
- `pnpm run package` chạy `pnpm build` rồi `scripts/package-win.mjs` (xoá `ELECTRON_RUN_AS_NODE`/`TEST_RUNNER`, gọi `electron-builder` theo `electron-builder.yml` và `scripts/generate-release-manifest.mjs`) để đóng gói `release/MyCut-Setup-1.0.3.exe`, `release/MyCut-1.0.3-win.zip`, `release/win-unpacked/MyCut.exe`, `release/SHA256SUMS.txt` và `release/version.json` với native `electronFuses` và ASAR integrity (ADR 0004). Dùng `node scripts/package-win.mjs --dir-only` khi chỉ cần `win-unpacked`.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e` chạy oxlint + kiểm tra invariant (`scripts/check-invariants.mjs`, gồm AST check cấm top-level `electron` trong `src/backend/**` và cấm rò `require()` npm ngoài trong `out/backend/server.cjs`), TypeScript check, Vitest (Node/jsdom, chạy cả `tests/backend/*.test.ts`) và Playwright `_electron` smoke test với `CATCUT_FORBID_LEGACY_LOAD=1` (`--project=unpackaged`); `pnpm verify` chạy nối tiếp toàn bộ cổng này.
- `pnpm run test:packaged`, `pnpm run test:e2e:packaged` và `pnpm run verify:packaged` xác minh artifact đóng gói, 7 fuses, nội dung `app.asar`, chặn `ELECTRON_RUN_AS_NODE=1` và chạy Playwright smoke trên `release/win-unpacked/MyCut.exe` với `CATCUT_FORBID_LEGACY_LOAD=1` (`--project=packaged`). Pipeline CI đầy đủ nằm tại `.github/workflows/ci-windows.yml`.

### Biến môi trường an toàn khi chạy local/CI

- `CATCUT_FORBID_LEGACY_LOAD=1`: chặn nạp lười `legacy-server.cjs` (trả `503`); dùng mặc định trong E2E smoke và các suite kiểm tra zero-legacy boot.
- `CATCUT_ALLOW_LEGACY_FALLBACK=1`: opt-in cho phép `legacy-bridge.ts` nạp `legacy-server.cjs` ở môi trường unpackaged (mặc định tắt).
- `CATCUT_UPDATE_URL`: mặc định bỏ trống để updater ở chế độ offline (ADR 0009); nếu bỏ trống biến này, updater fallback sang field `updateUrl` trong `<User Data>/server_config.json`. Chỉ chấp nhận URL HTTPS hợp lệ (hoặc loopback `http://127.0.0.1` trong kiểm thử/unpackaged), không chứa userinfo/credentials.
- `CATCUT_RELEASE_BASE_URL`: URL gốc dùng khi `scripts/generate-release-manifest.mjs` sinh `bundleUrl` / `fullInstallerUrl` trong `release/version.json`.
- `CATCUT_RUN_HEAVY_TESTS`: đặt `true` (qua `workflow_dispatch` trong CI hoặc env local) để bật các bài test tích hợp nặng tùy chọn.
- `CATCUT_FEEDBACK_URL`: mặc định bỏ trống để `/api/feedback` chỉ lưu cục bộ trong `<User Data>/feedback/` (ADR 0009), không gửi dữ liệu ra worker upstream.
- `CATCUT_TELEMETRY` / `CATCUT_TELEMETRY_URL`: mặc định tắt; chỉ hoạt động khi cả cờ lẫn URL được cấu hình rõ ràng.
- `CATCUT_LEGACY_PURGE_SIBLINGS=1`: mặc định tắt; chỉ bật khi muốn dọn thư mục anh em lạ dưới `<LOCALAPPDATA>/CatCut/` sau 3,5 giây trong `src/main/bootstrap/cleanup.ts`.

### Launcher rollback legacy

```powershell
catcut-clone\run.cmd
```

- Launcher đồng bộ ba file trong `src/` sang layout Electron mong đợi, xoá biến `ELECTRON_RUN_AS_NODE` nếu shell đang đặt, rồi chạy `runtime\electron.exe .` với working directory là `catcut-clone`.
- Dữ liệu mặc định được cô lập ở `catcut-clone\.data\LocalAppData\CatCut\...` và `.data\Roaming`. Thêm `-SharedData` nếu muốn dùng `%LOCALAPPDATA%\CatCut` thật; khi app gốc đang mở, single-instance lock có thể làm lệnh mới chỉ focus app cũ.
- Có thể đặt `-DataRoot <đường-dẫn>` để dùng vùng dữ liệu test riêng.
- App tự mở DevTools detached ở chế độ dev và mở remote debugging port `9223`.
- Log main: `catcut-clone\.data\LocalAppData\CatCut\User Data\logs\catcut-main.log`; log hiệu năng: `catcut-perf.log` trong cùng thư mục.

Cổng backend là cổng trống đầu tiên trong dải `6500..6599` (bản gốc hoặc instance khác có thể giữ `6500`). Log có dòng `Open UI: http://127.0.0.1:<port>` để biết cổng thực tế.

## 4. Vòng lặp sửa code

### Sửa UI

- Dashboard v2 và Editor v2 nằm hoàn toàn trong `src/renderer/src/` (React 19 + TypeScript + `i18n` 14 namespace [13 core trong `I18N_NAMESPACES` + `editor` standalone] `en`/`vi` + token CSS tại `src/renderer/src/styles/`).
- Mọi chuỗi hiển thị trong `src/renderer/src/**/*.tsx` phải đi qua hàm dịch `t(...)`; `pnpm lint` kiểm tra tự động qua `findHardcodedUiStrings` trong `scripts/check-invariants.mjs`.
- Chạy unit test UI nhanh bằng `pnpm exec vitest run tests/renderer/` và kiểm tra ngân sách bundle bằng `pnpm exec vitest run tests/scaffold/renderer-bundle-budget.test.ts`.
- Khi cần đối chiếu hoặc chỉnh UI legacy fallback (chỉ dùng cho unpackaged `/?legacy=1` / `/trdemo`), mở `catcut-clone/dist/assets/index-JcJKhAqs.js` và kiểm tra cú pháp ESM bằng `node --check`.

### Sửa main, preload hoặc backend

1. Sửa module TypeScript trong `src/main/`, `src/preload/`, `src/backend/`, hoặc `src/shared/contracts/`.
2. Chạy test nhắm mục tiêu nhanh, ví dụ `pnpm exec vitest run tests/backend/satellite-routers.test.ts` hoặc `pnpm test`.
3. Đóng cửa sổ CatCut đang chạy (cùng data root sẽ bị single-instance lock giữ), rồi chạy `pnpm build && pnpm dev`.

Nếu cần chạy backend trong cùng tiến trình để debug, đặt `CATCUT_SERVER_MODE=inprocess` (chỉ có hiệu lực ở chế độ unpackaged); mặc định `utilityProcess` cô lập crash và ghi log `[server]` vào log main. Launcher rollback legacy là `catcut-clone\run.cmd` (chạy bản `src/main/main.cjs` / `src/preload/preload.cjs` giữ nguyên).

### Sửa tài liệu/script

- Tài liệu người dùng: `README.md`.
- Tài liệu kiến trúc, hợp đồng, ADR: `docs/`.
- Script bóc/đóng gói: `tools/`. Không chạy lại `tools/deobfuscate.mjs` đè lên `src/` sau khi đã sửa tay trừ khi muốn làm lại từ `extracted/dist-electron/main.cjs` và `extracted/backend/server.cjs`.

## 5. Thêm tính năng xuyên lớp

### 5.1 Thêm HTTP API

- Tạo router TypeScript theo tính năng trong `src/backend/<feature>/router.ts` (ví dụ `system`, `broll`, `update`, `auth`, `feedback`, `telemetry`, `projects`, `media`, `catalog`, `export`) và mount trong `src/backend/app/createApp.ts` sau middleware xác thực `x-catcut-session` và bộ lọc path nhạy cảm, nhưng trước `legacyBridge`.
- Gắn body parser (`express.json({ limit: "..." })`) **theo từng route**, không gắn toàn cục trên app Express để các route upload nhị phân thô chưa tách vẫn nhận nguyên `IncomingMessage`.
- Tái sử dụng helper chung trong `src/backend/core/` (`errors.ts`, `paths.ts`, `settings.ts`) và `src/shared/contracts/validation/`.

Khung tối thiểu:

```ts
import express, { type Router } from "express";
import { errorMessage, sendError } from "../core/errors";

export function createExampleRouter(): Router {
  const router = express.Router();
  const jsonParser = express.json({ limit: "1mb" });

  router.get("/api/example/:id", jsonParser, (req, res) => {
    try {
      const id = String(req.params.id || "");
      if (!id) {
        sendError(res, 400, "Missing id");
        return;
      }
      res.json({ ok: true, id });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to handle example request"));
    }
  });

  return router;
}
```

Quy ước hiện có: JSON thành công trả object trực tiếp; lỗi trả `{ error: string }` với status 4xx/5xx (hoặc `{ ok: false, error }` ở route dạng `ok`, dùng `sendOkError`). Route mount sau middleware auth tự động được bảo vệ bởi `x-catcut-session`. Bổ sung test trong `tests/backend/` và cập nhật `tests/snapshots/legacy-routes.snapshot.json` nếu thay đổi tập route.

### 5.2 Thêm IPC channel

1. Định nghĩa tên kênh trong `src/shared/contracts/ipc/channels.ts`, schema Zod trong `src/shared/contracts/ipc/schemas.ts`, và kiểu method trong `src/shared/contracts/ipc/bridge.ts`.
2. Đăng ký handler trong `src/main/ipc/handlers/{app,window,update}.ts`, gọi `assertTrustedIpcSender(event, getTrustedOrigin())` đầu tiên và parse tham số qua Zod.
3. Thêm method gọi `ipcRenderer.invoke` / `send` / `on` trong `src/preload/api/` và nối vào `src/preload/bridge.ts`.
4. Cập nhật [contracts/ipc.md](contracts/ipc.md) cùng `tests/main/ipc-handlers.test.ts` / `tests/preload/preload-bridge.test.ts`, rồi chạy `pnpm verify`.

### 5.3 Thêm field vào project hoặc timeline

1. Khai báo kiểu/schema Zod trong `src/shared/contracts/domain/project.ts` (và validator liên quan trong `src/shared/contracts/validation/project.ts`), giữ pass-through để không làm mất field lạ theo [ADR 0010](adr/0010-typed-contracts-and-project-migration.md).
2. Cập nhật giá trị mặc định, logic đọc/lưu và migration thuần (nếu cần) trong `src/backend/projects/store.ts` cùng handler liên quan trong `src/backend/projects/router.ts`.
3. Luôn đọc có fallback cho project cũ (field thiếu phải có default), không đổi nghĩa các field đang có. Với `segments`, `overlayClips`, `duration`, `timelines`, giữ nguyên luật chống xoá timeline rỗng trừ khi gửi `allowEmptyTimeline: true`.
4. Cập nhật [contracts/project-format.md](contracts/project-format.md), thêm kiểm tra round-trip create → save → get trong `tests/integration/project-persistence.test.ts` hoặc `tests/backend/projects.test.ts`.

### 5.4 Thêm hoặc sửa UI

- Xác định component/store theo [UI-MAP.md](UI-MAP.md) trong `src/renderer/src/`.
- Gọi API bằng URL tương đối same-origin qua `src/renderer/src/api/client.ts` và validate bằng schema Zod v4 trong `src/shared/contracts/` (lưu ý giữ `src/renderer/src/csp-init.ts` là import đầu tiên để tương thích strict nonce CSP).
- Thêm khóa dịch vào cả `en` và `vi` trong `src/renderer/src/i18n/namespaces/` để vượt qua AST hard-coded string guard trong `pnpm lint`.
- Nếu cần hàm main mới, làm theo mục 5.2; không gọi Node API trực tiếp từ renderer vì `nodeIntegration` đang tắt và `contextIsolation` bật.

## 6. Đóng gói Windows (`electron-builder` & rollback legacy)

```powershell
pnpm run package
pnpm run verify:packaged
```

- `pnpm run package` (`electron-builder.yml` + `scripts/package-win.mjs` + `scripts/generate-release-manifest.mjs`) build `release/MyCut-Setup-1.0.3.exe` (`146.6 MiB` NSIS per-user), `release/MyCut-1.0.3-win.zip` (`185.3 MiB`), `release/win-unpacked/MyCut.exe`, `release/SHA256SUMS.txt` và `release/version.json`. Gói `resources/app.asar` tinh gọn (`8.68 MiB`, `<= 10 MiB` budget) với zero `node_modules`, zero `legacy-server.cjs`, zero legacy JS/CSS/HTML/source map, đầy đủ `resources/{bin,server,scripts}`, ASAR integrity resource và 7 fuse theo [ADR 0004](adr/0004-build-toolchain-workspace-packaging.md).
- `pnpm run verify:packaged` chạy nối tiếp `package`, `test:packaged` (kiểm tra fuse wire, ASAR, `extraResources`, chặn `ELECTRON_RUN_AS_NODE=1`) và `test:e2e:packaged` (Playwright smoke `MyCut.exe`).
- Chi tiết quy trình phát hành GitHub Release, R2 OTA, cơ chế rollback 2 lần boot và checklist QA thủ công xem tại [RELEASE.md](RELEASE.md).
- Lưu ý cấu hình `electron-builder`: mục `files` dạng FileSet phải đặt `from` là thư mục kèm `filter` (ví dụ `from: out/backend`, `filter: ["server.cjs"]`); trỏ `from` thẳng vào một file đơn lẻ sẽ âm thầm làm thiếu file đó trong `app.asar`.

**Rollback legacy (`catcut-portable/`):**

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\build-portable.ps1
catcut-portable\run-portable.cmd
```

Script legacy dựng `build/app.asar` và ghi đè `catcut-portable/resources/app.asar` bằng Electron 45.5.0 chung đổi tên `CatCut.exe` (không copy đè asar lên executable bản cài gốc đã ghim hash; xem [ADR 0002](adr/0002-electron-runtime-and-asar.md)).

## 7. Bẫy thường gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| Electron chung thoát ngay, stderr `Cannot find module 'electron'` | Shell đặt `ELECTRON_RUN_AS_NODE=1` | Dùng `pnpm dev` / `run.cmd` (đã tự xoá biến) hoặc `Remove-Item Env:ELECTRON_RUN_AS_NODE` trước khi chạy. |
| `fetch('/api/...')` từ trình duyệt/curl trả 403 | Thiếu hoặc sai header `x-catcut-session`; token 32-byte chỉ được main inject cho renderer | Test API qua renderer/DevTools hoặc `tests/characterization/http-auth.test.ts`; ngoại lệ duy nhất là `GET /api/auth/callback`. |
| E2E / dev báo port `9223` đang bận hoặc chọn nhầm cửa sổ | Ở chế độ unpackaged, `src/main/bootstrap/switches.ts` bật `--remote-debugging-port=9223` và mở DevTools detached (packaged không bật cổng này) | Đóng instance dev đang chạy trước khi chạy `pnpm test:e2e`; Playwright chạy `workers: 1` và lọc cửa sổ theo `/^http:\/\/127\.0\.0\.1:\d+\//`. |
| Thư mục anh em trong dữ liệu app bị xoá sau ~3,5 giây | Khi chạy launcher rollback legacy hoặc đặt `CATCUT_LEGACY_PURGE_SIBLINGS=1`, cleanup dọn thư mục lạ trong `<LOCALAPPDATA>/CatCut/` sau 3,5 giây | Luôn cấp `LOCALAPPDATA`/`APPDATA` tạm riêng biệt (như `pnpm dev`, `smoke.spec.ts` và `packaged-smoke.spec.ts`), không trỏ vào thư mục chứa dữ liệu thật; mặc định TS main tắt xoá thư mục anh em. |
| Static UI test cố nạp Vite dev server và báo thiếu `vite` | `NODE_ENV !== "production"` kích hoạt `import("vite")` (`server.cjs:111342`) | Đặt `NODE_ENV=production` và `CATCUT_EMBEDDED=1` (đồng thời xoá `TEST_RUNNER`) khi chạy backend tĩnh. |
| Renderer crash/trắng màn hình trên Windows CI không có GPU | Thiếu WebGL phần mềm trên runner | Truyền `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --disable-gpu-sandbox` khi launch Electron (đã cấu hình trong `tests/e2e/smoke.spec.ts`). |
| E2E fail `assertNoUnexpectedExternalRequests` chỉ trên máy cá nhân dù CI xanh | Proxy lọc HTTPS / trình chặn quảng cáo desktop trên host chèn thẻ `<script>` ngoài vào HTML loopback cho `electron.exe` / `MyCut.exe` | Thêm ngoại lệ cho `electron.exe` và `MyCut.exe` trong công cụ lọc mạng cục bộ; giữ nguyên assertion E2E. |
| Bản portable legacy crash `EXCEPTION_BREAKPOINT`, log `Integrity check failed` | Đang chạy asar dựng lại bằng executable CatCut gốc đã ghim hash | Dùng `catcut-portable\CatCut.exe` (Electron chung) hoặc `pnpm dev`; không copy đè asar lên executable gốc. |
| Sửa `src/` nhưng hành vi không đổi | Chưa restart, sửa nhầm bản copy trong `out/runtime/`, hoặc instance cũ giữ single-instance lock | Đóng app, sửa file trong `src/` hoặc `catcut-clone/dist/`, chạy lại `pnpm dev`. |
| Log packaged trống | Packaged chỉ ghi log khi bật debug | Chạy với `CATCUT_DEBUG_LOG=1`. |
| Cổng 6501 thay vì 6500 | Cổng 6500 đang bận | Đọc `Open UI: http://127.0.0.1:<port>` trong log; không hard-code cổng. |
| Lỗi import `.pyd` hoặc engine TTS không chạy | Sai Python runtime/phiên bản hoặc model chưa tải | Xem [NATIVE-RUNTIME.md](NATIVE-RUNTIME.md); xoá `User Data/runtime/python` để app tải lại runtime CPython 3.12. |

## 8. Trước khi commit

- Chỉ commit source/docs/tests/tools; không commit `out/`, `release/`, `native/`, `.cache/`, `coverage/`, `test-results/`, `playwright-report/`, `catcut-portable/`, `build/`, `.data/`, `*.deob.cjs` hoặc log.
- Chạy xác minh đầy đủ trước khi kết thúc thay đổi code: `Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue; pnpm verify` và (khi đổi đóng gói/main/preload/resources) `pnpm run verify:packaged`.
- Giữ nguyên legacy files (`src/main/main.cjs`, `src/preload/preload.cjs`, `src/backend/server.cjs`, `catcut-clone/`, `extracted/`, `tools/`) làm mốc đối chiếu và rollback.
- Quy trình đóng gói phát hành và checklist QA thủ công cho các luồng `A-U` nằm tại [RELEASE.md](RELEASE.md) và [TESTING.md](TESTING.md).
