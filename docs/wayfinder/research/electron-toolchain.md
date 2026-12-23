# Khảo sát toolchain: Electron 45.5.0 + React + TypeScript + Vite + backend Node trên Windows x64

- **Ticket:** [monet88/catcut#3](https://github.com/monet88/catcut/issues/3) — Wayfinder research (`wayfinder:research`), nhánh `research/electron-toolchain`.
- **Ngày khảo sát:** 2026-12-23 (Asia/Saigon).
- **Trạng thái:** Research hoàn tất, chờ grilling quyết định. Tài liệu không thay đổi mã nguồn ứng dụng.
- **Phương pháp:** đối chiếu tài liệu chính thức, release notes và metadata registry (`npm view`) truy cập cùng ngày; các con số version là snapshot ngày 2026-12-23. Các đoạn cấu hình trong tài liệu là **phác thảo để thảo luận**, chưa được build thực tế trong ticket này.

## 1. Kết luận nhanh

Khuyến nghị một **package duy nhất** (không monorepo), dùng **pnpm 12** để cài dependency, **electron-vite 6** để build `main`/`preload`/`renderer`, **esbuild** (hoặc copy nguyên trạng ở giai đoạn 0) cho backend bundle CJS, **electron-builder 26** để đóng gói NSIS/portable/zip và bật fuses + ASAR integrity, **Vitest 5** cho unit/integration, **Playwright 1.66** cho UI smoke, **GitHub Actions `windows-2025`** cho CI. Giữ **HotUpdater R2 tự viết** ở giai đoạn đầu; chưa thay bằng `electron-updater`.

| Lớp | Khuyến nghị | Version pin (2026-12-23) | Lý do ngắn |
| --- | --- | --- | --- |
| Runtime | `electron` | `45.5.0` đúng bản gốc; theo dõi `45.8.2` | Giữ parity với bản đang chạy; 45.x còn được hỗ trợ (chính sách 3 major) |
| Ngôn ngữ | `typescript` | `6.0.3` | `typescript-eslint` 8.77 chưa nhận TS 7 (`<6.1.0`); TS 6.0 là cầu nối API-compatible với 5.9 và là nền của TS 7 |
| UI | `react`, `react-dom` | `19.3.1` | Template `create-electron` hiện dùng 19.3 |
| Bundler | `vite` + `@vitejs/plugin-react` | `8.4.5` + `6.4.0` | Vite 8 dùng Rolldown/Oxc; plugin-react 6 bỏ Babel |
| Orchestrator | `electron-vite` | `6.0.0` | Một config cho 3 target, HMR renderer, hot reload main/preload, `?modulePath` cho utilityProcess |
| Backend | bundle CJS bằng `esbuild` (hoặc giữ nguyên file hiện tại) | `esbuild 0.28.2` | Backend hiện đã self-contained, chỉ require Node builtin ở top-level |
| Package manager | `pnpm`, 1 package, không workspace | `pnpm 12.30.1` | Nhanh, strict, lockfile; đóng gói không phụ thuộc symlink vì không ship `node_modules` |
| Đóng gói | `electron-builder` | `26.18.0` | NSIS + portable + zip, `extraResources`, `electronFuses`, ASAR integrity |
| Unit/integration | `vitest` (+ `jsdom` 31.3.0) | `5.1.2` | Cùng hệ Vite; `test.projects` tách node/jsdom |
| UI smoke | `@playwright/test` (`_electron`) | `1.66.1` | Electron v32+; yêu cầu fuse `nodeCliInspect` **không** bị tắt |
| CI | GitHub Actions `windows-2025` | `checkout@v7.0.1`, `setup-node@v7.2.0`, `pnpm/action-setup@v6.1.1`, `upload-artifact@v7.0.2` | Runner có sẵn Node 22.24.0/24.24.0, VS 2022 |
| Updater | Giữ **HotUpdater R2** hiện có | — | OTA full-package + rollback 2 lần boot; `electron-updater` cần NSIS + `latest.yml`, không có rollback |

**Ba quyết định kiến trúc quan trọng nhất**

1. **`package.json` không đặt `"type": "module"`.** Preload chạy trong renderer `sandbox: true` bắt buộc là **một file CJS duy nhất**; Electron 45 còn bỏ hẳn các shim `events`/`timers`/`url` và `Buffer`/`setImmediate`/`clearImmediate` khỏi preload sandbox. Để electron-vite phát CJS cho main/preload là đường ít ma sát nhất; renderer vẫn là ESM do Vite build.
2. **Đóng gói zero `node_modules`.** Main/preload/backend đều bundle sẵn; asar chỉ chứa `out/**`, `package.json` và data `.dat`. Nhờ vậy toàn bộ ma sát pnpm ↔ electron-builder (symlink `.pnpm`) biến mất.
3. **ASAR integrity + `onlyLoadAppFromAsar` chỉ bật khi OTA luôn ship trọn bộ `CatCut.exe` + `resources/app.asar`.** Đây đúng là mô hình HotUpdater đang làm (kiểm tra cả hai file trước khi kích hoạt), và tránh tái diễn lỗi `Integrity check failed` ở ADR 0002. Cấm mọi vá asar-only về sau.

## 2. Bối cảnh CatCut và ràng buộc thực tế

Đọc từ [README.md](../../../README.md), [docs/ARCHITECTURE.md](../../ARCHITECTURE.md), [docs/DEVELOPMENT.md](../../DEVELOPMENT.md), [ADR 0001](../../adr/0001-canonical-source-layout.md), [ADR 0002](../../adr/0002-electron-runtime-and-asar.md), [docs/NATIVE-RUNTIME.md](../../NATIVE-RUNTIME.md), [catcut-clone/package.json](../../../catcut-clone/package.json), [tools/build-portable.ps1](../../../tools/build-portable.ps1), [tools/pack-asar.mjs](../../../tools/pack-asar.mjs) và đối chiếu trực tiếp `src/main/main.cjs`, `src/preload/preload.cjs`, `src/backend/server.cjs`:

- **Runtime gốc:** Electron `45.5.0`, Chromium `156.0.8078.109`, Node `24.22.3`, V8 `15.6.75.63-electron` ([releases.electronjs.org](https://releases.electronjs.org/release/v45.5.0), phát hành 2026-11-25). Registry hiện có `45.8.2` (latest) và `46.0.0-beta.7`; chính sách Electron chỉ hỗ trợ 3 stable gần nhất ([electron-timelines](https://www.electronjs.org/docs/latest/tutorial/electron-timelines)).
- **Main (`src/main/main.cjs`, 1.533 dòng, CJS):**
  - Bật `remote-debugging-port=9223` khi chưa packaged (dòng 646); `BrowserWindow` dùng `preload: join(__dirname, "preload.cjs")`, `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` (dòng 1025–1034).
  - Sinh token `randomBytes(32)` mỗi lần chạy (dòng 639), truyền cho backend qua env `CATCUT_SESSION_TOKEN`, inject header `x-catcut-session` bằng `webRequest.onBeforeSendHeaders` cho đúng origin backend (theo ARCHITECTURE §Xác thực).
  - Backend chạy bằng `utilityProcess.fork(entry, [], { env, cwd: RESOURCES_DIR, stdio: "pipe", serviceName })` (dòng 888–893); entry là `join(app.getAppPath(), "backend", "server.cjs")` khi packaged (dòng 850), `dist-server/server.cjs` khi dev.
  - UI do **backend Express phục vụ cùng origin** từ `CATCUT_ACTIVE_DIST`: packaged là `join(app.getAppPath(), "ui")` (dòng 757–760); renderer gọi `fetch("/api/...")` tương đối.
  - `RESOURCES_DIR` packaged = `process.resourcesPath`, dev = `process.cwd()` (dòng 847); backend tự tìm `bin/ffmpeg.exe`, `server/`, `scripts/` cạnh `RESOURCES_DIR`.
  - Monkeypatch `child_process` (`spawn`/`exec`/`execFile`/`fork` và `http.createServer`) để dọn tiến trình con khi thoát (dòng 923–936); có nhánh `require("original-fs")` (dòng 35) và `require(entry)` in-process cho `CATCUT_SERVER_MODE=inprocess`.
  - **HotUpdater:** manifest `version.json`/`version-beta.json` từ R2 public domain (override `R2_PUBLIC_DOMAIN`), tải installer hoặc OTA zip, kiểm tra size + SHA-256, giải nén bằng `tar.exe`, `cloneWithHardlinks`, ghi `state.json` (`activeVersion`/`previousStableVersion`/`verified`/`bootAttempts`), rollback sau 2 lần boot thất bại, cờ `--catcut-verify-ota`. OTA zip hợp lệ phải có `CatCut.exe` (>1 MB) **và** `resources/app.asar` (>100 KB) (dòng 511–520).
- **Preload (`src/preload/preload.cjs`, 65 dòng):** chỉ `require("electron")`; dùng `ipcRenderer.invoke/send/on`, `webUtils.getPathForFile`, `contextBridge.exposeInMainWorld` cho 4 tên `catcut`, `catcutStudio`, `foxStudio`, `electronAPI`; không dùng Node builtin nào khác.
- **Backend (`src/backend/server.cjs`, 5,19 MB / 111.460 dòng):** bundle CJS tự chứa; top-level `require` chỉ gồm Node builtin (`fs`, `path`, `child_process`, `util`, `os`, `crypto`, `stream`, `http`, `buffer`, `https`, `net`, `events`, `tty`, `zlib`, `url`); có 2 lời gọi `import()` động; phát tín hiệu ready bằng `process.parentPort?.postMessage({ type: "ready", port })` (dòng 111435); đọc data seed bằng `join(__dirname, "data", "<name>.dat")` (dòng 66700) → `preview_scripts.dat` và `voices.dat` phải nằm cạnh file bundle backend.
- **Native:** FFmpeg/ffprobe + DLL (~89,5 MB) nằm ở `bin/` **không track git**; wrapper `.py` + `.pyd` CPython 3.12 Windows x64 (~4,3 MB) track trong `catcut-clone/server`, `catcut-clone/scripts`; model AI, Python runtime (~119 MB), `yt-dlp.exe` tải lúc chạy vào `<userData>`. `FFMPEG_PATH`/`PYTHON_PATH`/`TTS_DEVICE` là các override đã có.
- **Build hiện tại:** `run.cmd` copy 3 file `src/*` sang `dist-electron`/`dist-server` rồi chạy Electron; `build-portable.ps1` stage `build/app/` (UI vào `ui/`, main/preload vào `dist-electron/`, backend vào `backend/server.cjs`, 2 file `.dat` vào `backend/data/`) rồi gọi `pack-asar.mjs` (tự viết) và chép đè `catcut-portable/resources/app.asar`.

Các ràng buộc rút ra cho toolchain mới: giữ nguyên tên kênh IPC, tên biến env, dải cổng `6500..6599`, mô hình token same-origin, layout native `resources/{bin,server,scripts}`, đường dẫn dữ liệu `%LOCALAPPDATA%\\CatCut\\...` và định dạng OTA full-package. Các hợp đồng này nằm rải rác trong `src/main/main.cjs` và được mô tả ở [docs/contracts/ipc.md](../../contracts/ipc.md), [docs/contracts/project-format.md](../../contracts/project-format.md).

## 3. Package manager và layout workspace

### 3.1 Số liệu registry

- `pnpm` latest `12.30.1` (máy local đang có `11.22.0`); `npm` đi kèm Node local `11.21.2`; `node` local/Electron `24.22.3`.
- `pnpm@12` đọc hầu hết cấu hình từ `pnpm-workspace.yaml` (không còn từ `.npmrc`): docs [pnpm.io/settings](https://pnpm.io/settings) ghi rõ chỉ auth/registry/TLS/proxy/`local-address` mới đọc từ `.npmrc`; `nodeLinker` mặc định `isolated`, nhận `isolated|hoisted|pnp|loaded`; `allowBuilds` là map package → `true/false` cho phép/chặn script lifecycle ([nguồn docs](https://raw.githubusercontent.com/pnpm/pnpm/main/pnpm/docs/settings/build.md)). Nếu `packages` bị bỏ trong `pnpm-workspace.yaml`, chỉ root package thuộc workspace ([pnpm.io/workspaces](https://pnpm.io/workspaces)).
- `packageManager: "pnpm@12.30.1"` trong `package.json` để pnpm tự chuyển đúng version; `devEngines.packageManager` cho phép khai báo range và `onFail`.
- `electron@45.5.0` **không có script `postinstall`**; nó cung cấp bin `install-electron` (`install.js` tải artifact qua `@electron/get`). Template `create-electron` hiện chạy `install-electron` trong `postinstall` của project. Vì pnpm ≥10 mặc định chặn script dependency, cần khai báo `allowBuilds` cho các package có build step thật (ví dụ `esbuild`) và chạy `install-electron` tường minh.
- `electron-builder@26.18.0`. Lịch sử tương tác pnpm: [#6289](https://github.com/electron-userland/electron-builder/issues/6289) (thiếu dependency do symlink `.pnpm`), [#8881](https://github.com/electron-userland/electron-builder/issues/8881) / PR [#8885](https://github.com/electron-userland/electron-builder/pull/8885) (xử lý `node-linker=hoisted`), [#9025](https://github.com/electron-userland/electron-builder/issues/9025) (lỗi symlink khi copy native module), [#9654](https://github.com/electron-userland/electron-builder/issues/9654) (mất dependency trong monorepo pnpm, cập nhật 2026-06). Kết luận: đường an toàn nhất là **không để electron-builder thu thập `node_modules`**.

### 3.2 So sánh

| Phương án | Ưu | Nhược |
| --- | --- | --- |
| npm + 1 package | Có sẵn với Node, không thêm tool; `npm ci` quen thuộc | Chậm hơn, ổ đĩa tốn hơn; không lock chặt peer |
| pnpm + 1 package | Nhanh, tiết kiệm đĩa, lockfile chặt, `allowBuilds` rõ ràng | Phải cài pnpm trên máy dev/CI; cần hiểu cấu hình chuyển sang `pnpm-workspace.yaml` |
| pnpm workspaces (apps/desktop, packages/backend…) | Tách package có ranh giới | Release chung một nhịp nên lợi ích thấp; electron-builder gặp ma sát monorepo pnpm; tăng boilerplate `package.json`/tsconfig cho thứ tự build |

### 3.3 Khuyến nghị

**Một package duy nhất ở root repo, pnpm 12.30.1.** Không tạo workspace. Lý do: ứng dụng có một nhịp phát hành, main/preload/renderer/backend chia sẻ type và hợp đồng IPC; tách package không mở ra ranh giới triển khai nào. Backend được bundle thành file CJS duy nhất nên pnpm chỉ quản lý dependency build-time. Hai file cấu hình tối thiểu:

```yaml
# pnpm-workspace.yaml — không có "packages" ⇒ chỉ root package
allowBuilds:
  esbuild: true
  # electron: không cần — project tự chạy "install-electron" ở postinstall
```

```json
// package.json (trích)
{
  "name": "catcut",
  "private": true,
  "version": "1.0.3",
  "packageManager": "pnpm@12.30.1",
  "main": "out/main/index.js",
  "scripts": {
    "postinstall": "install-electron",
    "dev": "electron-vite dev",
    "typecheck": "tsc -p tsconfig.node.json && tsc -p tsconfig.web.json",
    "build": "pnpm typecheck && electron-vite build && node scripts/build-backend.mjs && node scripts/copy-legacy-ui.mjs",
    "test": "vitest run",
    "test:e2e": "playwright test",
    "dist:win": "pnpm build && electron-builder --win"
  }
}
```

## 4. Build/bundling cho main, preload, renderer, backend

### 4.1 Các lựa chọn

| Lựa chọn | Bằng chứng | Đánh giá cho CatCut |
| --- | --- | --- |
| **electron-vite 6.0.0** | [guide](https://electron-vite.org/guide/), [CHANGELOG v6.0.0 (2026-10-15)](https://github.com/alex8088/electron-vite/blob/master/CHANGELOG.md): nâng Vite 8/Rolldown, hỗ trợ target Electron 42–44, `?modulePath`, `build.externalizeDeps` (từ v5), `build.bytecode` | Hợp nhất: 1 config `main/preload/renderer`, HMR renderer + hot reload main/preload (`--watch`), tài liệu riêng cho sandbox preload. **Chọn.** |
| Electron Forge 8.1.2 + `@electron-forge/plugin-vite` 8.1.2 | [Vite plugin docs](https://github.com/electron/forge/blob/main/docs/config/plugins/vite.mdx), [fuses plugin](https://github.com/electron/forge/blob/main/docs/config/plugins/fuses.mdx); engines Node `>=22.13.0` | Viable nhưng mỗi target một file Vite config; output luôn CJS `.vite/build/main.cjs`; makers Windows chỉ có Squirrel/MSI/AppX/MSIX/ZIP ([danh mục makers](https://github.com/electron/forge/tree/main/docs/config/makers)) — không có NSIS; auto-update theo hướng Squirrel/update.electronjs.org. Lệch với HotUpdater R2 hiện tại. |
| Vite thuần + esbuild/tsup tự viết script cho main/preload | `tsup 9.0.0`, `esbuild 0.28.2` | Tự dựng lại watcher, HMR `ELECTRON_RENDERER_URL`, xử lý preload CJS, asset. Nhiều việc thủ công không đổi lại giá trị gì so với electron-vite. |

### 4.2 Vì sao electron-vite 6 là lựa chọn

- **Một config ba miền.** electron-vite tự tìm entry mặc định `src/main/{index|main}`, `src/preload/{index|preload}`, `src/renderer/index.html`; output mặc định `out/{main,preload,renderer}` ([Dev](https://electron-vite.org/guide/dev), [Build](https://electron-vite.org/guide/build)).
- **HMR và hot reload.** Renderer có HMR qua Vite dev server; `electron-vite dev --watch` rebuild và restart Electron khi main đổi, rebuild + reload renderer khi preload đổi ([HMR & Hot Reloading](https://electron-vite.org/guide/hmr-and-hot-reloading)). Đây là bước nhảy từ "sửa file → F5" hiện tại.
- **Dependency handling.** Mặc định `electron` + Node builtin là external với main/preload; dependency trong `dependencies` bị external ở main/preload nhưng được bundle vào renderer; `build.externalizeDeps: false` để bundle tất cả — docs nói rõ đây là điều kiện cần cho preload sandbox ([Dependency Handling](https://electron-vite.org/guide/dependency-handling)).
- **Utility process.** electron-vite hỗ trợ `import childPath from './x?modulePath'` để `utilityProcess.fork(childPath)` hoặc `child_process.fork` ([Dev §Utility Process](https://electron-vite.org/guide/dev)).
- **Vite 8.4.5** là bản hiện hành: Rolldown thay Rollup+esbuild, Oxc thay transform cũ; Node ^20.19 || >=22.12 ([Announcing Vite 8](https://vite.dev/blog/announcing-vite8)). `@vitejs/plugin-react@6.4.0` dùng Oxc cho React Refresh, không còn Babel; peer `vite@^8.0.0` (registry). React 19.3.1 + react-dom 19.3.1 (registry; template hiện hành `^19.3.0`).
- **Lưu ý tài liệu:** site electron-vite đang hiển thị docs v5.0.0 trong khi npm đã `6.0.0`; các thay đổi v6 (Vite 8, `rolldownOptions`, bytecode compile bằng Electron main process) đọc từ CHANGELOG. Template `create-electron` react-ts hiện pin `electron-vite ^6.0.0`, `vite ^8.3.4`, `electron ^44.7.2`, `typescript ^5.9.3`, `electron-builder ^26.15.3`.

### 4.3 Backend bundle

Backend hiện là một file CJS tự chứa, chỉ require Node builtin ở top-level (đã kiểm tra bằng regex trên `src/backend/server.cjs`). Vì vậy:

- **Giai đoạn 0 (khuyến nghị):** copy nguyên `src/backend/server.cjs` → `out/backend/server.cjs`, copy `extracted/backend/data/*.dat` → `out/backend/data/`. Không cần bundler cho backend lúc mới chuyển; hành vi backend giữ nguyên 100%.
- **Khi tách backend sang TS:** bundle bằng `esbuild` (`platform: "node"`, `format: "cjs"`, `target: "node24"`, `bundle: true`, `outfile: "out/backend/server.cjs"`). Lý do chọn esbuild thay vì `?modulePath` của electron-vite: output path cố định, `__dirname` ổn định để `join(__dirname, "data", ...)` tiếp tục tìm thấy `.dat`, và tách rời nhịp build với main. `?modulePath` là phương án dự phòng nếu muốn một tool duy nhất, nhưng phải xác minh vị trí output của chunk con để đặt đúng thư mục `data/`.
- Hai lời gọi `import()` động trong bundle backend và các require động tiềm ẩn phải được rà khi bật `bundle: true`; nếu esbuild không resolve được, giữ `server.cjs` nguyên trạng và extract dần từng nhóm route.
- Backend giữ CJS: đơn giản nhất, `process.parentPort.postMessage({ type: "ready", port })` và Express giữ nguyên. Không cần `"type": "module"`.

```ts
// electron.vite.config.ts (phác thảo)
import { resolve } from "node:path";
import { defineConfig } from "electron-vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  main: {
    build: {
      rollupOptions: { input: { index: resolve(__dirname, "src/main/index.ts") } },
    },
  },
  preload: {
    build: {
      externalizeDeps: false, // preload sandbox: bundle mọi thứ
      rollupOptions: { input: { index: resolve(__dirname, "src/preload/index.ts") } },
    },
  },
  renderer: {
    resolve: { alias: { "@renderer": resolve("src/renderer/src") } },
    plugins: [react()],
  },
});
```

### 4.4 Cấu trúc thư mục mục tiêu (phác thảo)

```text
package.json
pnpm-lock.yaml
pnpm-workspace.yaml
electron.vite.config.ts
tsconfig.json / tsconfig.node.json / tsconfig.web.json
vitest.config.ts
playwright.config.ts
electron-builder.yml
scripts/build-backend.mjs
src/
  main/index.ts + modules (window, backend, auth, updater, ipc, paths)
  preload/index.ts (+ index.d.ts khai báo window.catcut…)
  renderer/index.html + src/** (React + TS; giai đoạn 0 có thể chỉ chứa bundle cũ)
  backend/server.cjs (nguồn hiện tại, sau này là server.ts + modules)
  shared/** (type IPC, hằng số kênh, schema)
native/bin/{ffmpeg.exe,ffprobe.exe,*.dll}   (không track git)
resources/server/**, resources/scripts/**    (hoặc giữ catcut-clone/server|scripts)
out/{main,preload,renderer,backend}
release/**                                   (output electron-builder, gitignore)
```

## 5. TypeScript và ràng buộc module với preload sandbox

### 5.1 Ràng buộc từ Electron 45

- **Preload sandbox không có ESM.** Bảng tổng hợp của Electron: renderer sandboxed → ESM loader cho preload là "Unsupported"; preload ESM bắt buộc `sandbox: false` và đuôi `.mjs` ([ESM in Electron](https://www.electronjs.org/docs/latest/tutorial/esm)).
- **Electron 45 bỏ shim Node trong preload sandbox.** Breaking changes 45.0: `require('events'|'timers'|'url')` không còn, `Buffer`, `setImmediate`, `clearImmediate` không còn trong scope; `require` chỉ còn `electron`/`electron/renderer`/`electron/common`; `process` và `global` vẫn có; muốn dùng polyfill thì phải bundle vào preload ([Breaking Changes](https://www.electronjs.org/docs/latest/breaking-changes)). `preload.cjs` hiện tại chỉ dùng `require("electron")` nên **không bị ảnh hưởng**, nhưng quy tắc mới là: preload chỉ import `electron` + type, mọi thứ khác là devDependency được bundle.
- **electron-vite và `"type": "module"`:** nếu package.json có `"type": "module"` và Electron ≥28, main + preload được phát dạng ESM đuôi `.mjs` — trái với preload sandbox. Vì vậy **không đặt `"type": "module"`**; khi đó electron-vite phát CJS cho main/preload (đuôi `.js`/`.cjs`), còn source TS vẫn viết bằng cú pháp ESM (`import`) bình thường. electron-vite có tương thích `__dirname`, `require` trong output CJS ([Dev §ESM Support](https://electron-vite.org/guide/dev)).

### 5.2 TypeScript 6.0.3 hay 7.1.2?

- Registry: `typescript` latest `7.1.2`; các dòng ổn định gần đây gồm `5.9.3`, `6.0.3`, `7.0.2`, `7.1.2`.
- TS 7.0 (2026-07-08) là bản port native bằng Go, nhanh 8–12×, nhưng "does not ship with an API" cho tới khi 7.1 có API mới; các tool nhúng compiler (typescript-eslint, Volar…) cần API đó ([Announcing TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)).
- `typescript-eslint@8.77.0` (latest) khai báo peer `typescript >=4.8.4 <6.1.0` (registry) → **chưa dùng được TS 7** cho typed linting.
- TS 6.0 (2026-03-23) đổi mặc định đáng kể: `strict` true, `module` `esnext`, `types` mặc định `[]` (phải khai báo `["node"]`/`["vite/client"]`), `rootDir` mặc định `.`, `baseUrl`/`moduleResolution node`/`esModuleInterop false` bị deprecated; TS 7 sẽ hard-error với các flag deprecated này ([Announcing TypeScript 6.0](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/)).

**Khuyến nghị:** pin `typescript@6.0.3` (viết tsconfig theo mặc định mới, không dựa vào preset cũ), `@types/node@24.x` (khớp Node 24 của Electron; registry latest 26.x chỉ dùng khi chạy Node 26). Không dùng `@electron-toolkit/tsconfig` mặc định vì nó có thể còn cấu hình theo thói quen TS 5; tự viết tsconfig tối giản:

```jsonc
// tsconfig.node.json — main, preload, backend, config, scripts (chỉ typecheck, không emit)
{
  "include": ["electron.vite.config.ts", "vitest.config.ts", "playwright.config.ts",
              "src/main/**/*", "src/preload/**/*", "src/backend/**/*", "src/shared/**/*"],
  "compilerOptions": {
    "target": "ES2024", "module": "ESNext", "moduleResolution": "Bundler",
    "strict": true, "noEmit": true, "types": ["node", "electron-vite/node"],
    "skipLibCheck": true, "verbatimModuleSyntax": true, "isolatedModules": true
  }
}
```

```jsonc
// tsconfig.web.json — renderer React
{
  "include": ["src/renderer/src/**/*", "src/preload/index.d.ts", "src/shared/**/*"],
  "compilerOptions": {
    "target": "ES2024", "lib": ["ES2024", "DOM", "DOM.Iterable"],
    "module": "ESNext", "moduleResolution": "Bundler", "jsx": "react-jsx",
    "strict": true, "noEmit": true, "types": ["vite/client"],
    "skipLibCheck": true, "verbatimModuleSyntax": true, "isolatedModules": true
  }
}
```

`tsconfig.json` gốc chỉ là solution file (`"files": []`, `"references"` tới hai file trên). Vite/electron-vite không dùng `tsc` để transpile (Vite 8 dùng Oxc/Rolldown; electron-vite bundle bằng Rolldown), nên `tsc --noEmit` chỉ làm nhiệm vụ typecheck — đây là lý do TS 7 sẽ hấp dẫn sau này mà không ảnh hưởng pipeline build.

**Bẫy chuyển đổi cần nhớ:** `src/main/main.cjs` monkeypatch `require("node:child_process")` và `require("node:http")` (dòng 923–936) cùng `require("original-fs")` (dòng 35). Nếu chuyển sang TS/ESM import, bundler có thể tạo namespace wrapper chỉ-đọc khiến việc gán đè `child_process.spawn = …` không có tác dụng. Giữ các đoạn này trong module CJS (`.cts` hoặc `createRequire(import.meta.url)("node:child_process")`), hoặc tốt hơn: refactor để tự quản lý danh sách child process thay vì patch builtin.

## 6. Dev workflow: HMR so với mô hình same-origin + token hiện tại

Đây là điểm tích hợp khó nhất giữa electron-vite và CatCut.

- electron-vite dev chạy Vite dev server ở origin riêng (ví dụ `http://localhost:5173`) và truyền cho main qua env `ELECTRON_RENDERER_URL`; main chọn `loadURL(process.env.ELECTRON_RENDERER_URL)` khi dev, `loadFile`/backend URL khi production ([HMR](https://electron-vite.org/guide/hmr-and-hot-reloading)).
- CatCut hiện **không** nạp file HTML: backend Express phục vụ UI ở `http://127.0.0.1:<port>` và renderer gọi `fetch("/api/...")` tương đối; main tự chèn `x-catcut-session` cho đúng origin backend bằng `webRequest.onBeforeSendHeaders`. Token sinh ngẫu nhiên trong main, renderer không giữ token.
- Nếu dev nạp thẳng `ELECTRON_RENDERER_URL`, `fetch("/api/...")` sẽ bắn vào Vite (404) chứ không tới backend; còn nếu renderer gọi tuyệt đối `http://127.0.0.1:<port>/api` thì thành cross-origin, kèm preflight do header tùy chỉnh `x-catcut-session`.

Ba hướng:

| Hướng | Cách làm | Đánh đổi |
| --- | --- | --- |
| **A. Giữ backend phục vụ UI, reload thủ công (giai đoạn 0)** | Main vẫn nạp `http://127.0.0.1:<port>` như hiện tại; UI build bằng `vite build --watch` (hoặc `electron-vite build --watch`) vào `out/renderer` mà `CATCUT_ACTIVE_DIST` trỏ tới; F5 để nạp lại | Ít rủi ro nhất, không đụng token/origin; **không có HMR** renderer (nhưng main/preload vẫn có thể dùng hot reload của electron-vite nếu chạy kèm watcher) |
| **B. HMR thật qua Vite proxy (khuyến nghị cho giai đoạn 1)** | Đặt cổng dev cố định + token dev qua env (`CATCUT_DEV_PORT`, `CATCUT_DEV_SESSION_TOKEN`) cho cả tiến trình `electron-vite dev` và main; Vite `server.proxy` cho `/api`, `/projects`, `/uploads`, `/cloned-voices`, `/public`, `/voice-previews`, `/audio`, `/promo`, `/notifications`, `/support`, `/stickers` tới `http://127.0.0.1:<CATCUT_DEV_PORT>` và tự thêm header `x-catcut-session`; main nạp `ELECTRON_RENDERER_URL` khi có | Có HMR; chỉ thay đổi hành vi xác thực ở môi trường dev; phải giữ danh sách prefix proxy đồng bộ với danh sách prefix được bảo vệ trong backend (ARCHITECTURE liệt kê đủ) |
| C. Bỏ same-origin, renderer gọi tuyệt đối + CORS | Không khuyến nghị | Phải nới CORS/preflight, lộ token cho renderer hoặc thêm cơ chế khác — phá hợp đồng bảo mật hiện tại |

```ts
// electron.vite.config.ts — phác thảo hướng B (chỉ bật khi có CATCUT_DEV_PORT)
const devPort = process.env.CATCUT_DEV_PORT;
const devToken = process.env.CATCUT_DEV_SESSION_TOKEN ?? "";
const target = devPort ? `http://127.0.0.1:${devPort}` : undefined;
const prefixes = ["/api", "/projects", "/uploads", "/cloned-voices", "/public",
  "/voice-previews", "/audio", "/promo", "/notifications", "/support", "/stickers"];
const proxy = target
  ? Object.fromEntries(prefixes.map((p) => [p, { target, headers: { "x-catcut-session": devToken } }]))
  : undefined;
// renderer: { server: { proxy } }
```

Phía main: khi dev có `CATCUT_DEV_PORT` thì dùng đúng cổng đó làm điểm bắt đầu dò; nếu có `CATCUT_DEV_SESSION_TOKEN` thì dùng token đó thay vì `randomBytes(32)` — **chỉ trong `!app.isPackaged`**. Đây là thay đổi nhỏ, có thể khóa bằng kiểm tra `app.isPackaged`.

## 7. Kiểm thử: unit, integration, UI smoke

### 7.1 Số liệu và ràng buộc

- `vitest@5.1.2` (latest): engines `node ^22.12.0 || ^24.0.0 || >=26.0.0`; peer `vite ^6.4.0 || ^7.0.0 || ^8.0.0`; `@vitest/coverage-v8@5.1.2` đi cùng version.
- `jsdom@31.3.0`: engines `node ^22.22.2 || ^24.15.0 || >=26.0.0` (khớp Node 24.22.3); thay thế `happy-dom@21.0.4`. `@testing-library/react@16.3.3`.
- Vitest khuyến nghị dùng `test.projects` (thay `workspace` đã deprecated từ 3.2) để chạy nhiều cấu hình trong một process; project inline kế thừa option từ root config từ Vitest 5.0 ([vitest.dev/guide/projects](https://vitest.dev/guide/projects)).
- `@playwright/test@1.66.1`: Electron automation là **experimental**, hỗ trợ Electron **v32+**; `electron.launch({ args: ['main.js'], env, cwd, executablePath, timeout })`; `electronApp.evaluate(({ app, dialog, ... }) => …)` chạy trong main process; có thể stub `dialog.showOpenDialog`/`showSaveDialog`/`showMessageBox`; `firstWindow()`, `close()` ([Playwright Electron](https://playwright.dev/docs/api/class-electron)). **Cảnh báo chính thức:** nếu launch timeout, kiểm tra fuse `EnableNodeCliInspectArguments` **không được đặt `false`**.

### 7.2 Chiến lược đề xuất

| Tầng | Công cụ | Nội dung |
| --- | --- | --- |
| Unit (Node) | Vitest `environment: "node"` | Logic thuần đã tách khỏi `electron`: chọn cổng, dựng env backend, kiểm tra origin IPC, so sánh version + chọn kênh `stable/beta`, state machine HotUpdater (bootAttempts, rollback, SHA-256), middleware token `timingSafeEqual`, helper đường dẫn `RESOURCES_DIR`. Với module còn import `electron`, dùng `vi.mock("electron", ...)`. |
| Unit/component (DOM) | Vitest `environment: "jsdom"` + `@testing-library/react` | Component React mới trong `src/renderer`; cấu hình project thứ hai trong cùng `vitest.config.ts`. |
| Integration backend | Vitest (Node) | Chạy `out/backend/server.cjs` (hoặc `in-process`/`utilityProcess`) với `PORT` cố định tạm, `CATCUT_SESSION_TOKEN`, `APP_DATA_DIR` trỏ thư mục tạm, `RESOURCES_DIR` trỏ fixture; gọi `/api/system/paths` không token → 403, có token → 200; tạo project → đọc `project_config.json`; dọn tiến trình sau test. |
| UI smoke | Playwright `_electron` | Launch Electron dev/unpacked với `env.LOCALAPPDATA` trỏ thư mục tạm (main đọc `process.env.LOCALAPPDATA`, dòng 663–668) để cô lập dữ liệu; chờ `firstWindow()`, đợi Dashboard render, kiểm tra `window.catcut.isElectron === true`, gọi thử `window.catcut.getAppInfo()`/`getAppVersion()`, thao tác tạo project, chụp screenshot khi fail. Stub dialog bằng `electronApp.evaluate`. |
| Packaged smoke | Playwright với `executablePath: release/win-unpacked/CatCut.exe` | Chỉ chạy khi bản build giữ fuse `nodeCliInspect`; nếu quyết định tắt fuse này ở production thì smoke packaged chuyển sang kiểm tra boot bằng log/tiến trình, còn Playwright chỉ chạy trên bản `--dir`/dev. |

`playwright.config.ts` chỉ cần một project `electron` (không cần browser download; `pnpm exec playwright install` không cần thiết cho `_electron`), `workers: 1` vì app dùng single-instance lock và dải cổng `6500..6599` (các instance song song sẽ đẩy nhau sang cổng kế tiếp và tranh chấp `userData` nếu không cô lập).

## 8. Windows CI (GitHub Actions)

### 8.1 Số liệu

- Runner `windows-2025` (đang là alias của `windows-latest`): Windows Server 2025 x64, cài sẵn Node `22.24.0` và `24.24.0`, Visual Studio Enterprise 2022 17.14, Windows SDK ([runner-images Windows2025 Readme](https://github.com/actions/runner-images/blob/main/images/windows/Windows2025-Readme.md), [README mapping](https://github.com/actions/runner-images/blob/main/README.md)).
- Action hiện hành (release API, 2026-12-23): `actions/checkout@v7.0.1` (2026-07-20), `actions/setup-node@v7.2.0` (2026-12-02; v6 bật cache mặc định cho npm, với pnpm phải khai báo `cache: pnpm` và cài pnpm trước; v5+ chạy trên Node 24), `pnpm/action-setup@v6.1.1` (2026-11-03; hỗ trợ pnpm ≤12, đọc `version` từ `packageManager` nếu bỏ trống; có thể thay bằng `pnpm/setup@v1` cho pnpm 11+), `actions/upload-artifact@v7.0.2`, `actions/download-artifact@v8.0.2`, `actions/cache@v6.1.0`, `softprops/action-gh-release@v3.1.0` (2026-12-19).
- Template `create-electron` dùng `electron-builder --win` sau `electron-vite build` và `typecheck`.

### 8.2 Workflow đề xuất

```yaml
# .github/workflows/ci.yml (phác thảo)
name: ci
on:
  push: { branches: [main] }
  pull_request:
  workflow_dispatch:
jobs:
  windows:
    runs-on: windows-2025
    timeout-minutes: 45
    steps:
      - uses: actions/checkout@v7.0.1
      - uses: pnpm/action-setup@v6.1.1
        with: { version: 12.30.1, run_install: false }
      - uses: actions/setup-node@v7.2.0
        with: { node-version: 24.22.3, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm typecheck
      - run: pnpm exec vitest run --reporter=default
      - run: pnpm build
      - run: pnpm exec electron-builder --win --dir --publish never
      - run: pnpm exec playwright test
      - run: pnpm exec electron-builder --win --publish never
      - uses: actions/upload-artifact@v7.0.2
        with:
          name: catcut-win-x64
          path: |
            release/*.exe
            release/*.zip
            release/*.blockmap
            release/latest*.yml
          if-no-files-found: warn
```

Ghi chú CI:

- `pnpm install` cần `postinstall` chạy `install-electron` để tải binary Electron 45.5.0 (~100+ MB) — nên cache thư mục cache của `@electron/get` (`%LOCALAPPDATA%\electron\Cache`) cùng pnpm store; tổng thời gian lần đầu sẽ lâu.
- Không có `bin/` FFmpeg trong git: pipeline trên chỉ tạo được bản **app-only** trừ khi bước trước `electron-builder` tải artifact native đã pin SHA-256 (từ R2 riêng) vào `native/bin`. Nếu chưa có nguồn đó, giữ job release trên máy có sẵn `bin` và chỉ chạy test/build ở CI.
- Runner không có GPU rời: smoke test chỉ nên kiểm tra boot/Dashboard/IPC/API; các luồng export GPU, WebGL, preview nặng không đại diện được trên runner hosted.
- `--publish never` tường minh cho đến khi quyết định kênh phát hành; không đưa token R2 vào nhánh PR từ fork.

## 9. Đóng gói ASAR, installer, integrity và fuses

### 9.1 electron-builder 26.18.0

Các tính năng cần dùng (đối chiếu docs v26 vì site mặc định đang hiển thị v27-next chưa phát hành):

- **Target Windows:** `nsis` (mặc định), `portable` (exe đơn, tự giải nén), `zip`, `dir` để test ([win](https://www.electron.build/v26/docs/win)). NSIS hỗ trợ `oneClick`, `perMachine`, `allowToChangeInstallationDirectory`, `artifactName`, `shortcutName`, `uninstallDisplayName`, `differentialPackage` (`boolean | "compressed" | "store-asar"`) ([nsis](https://www.electron.build/v26/docs/nsis)).
- **Nội dung gói:** `files` (glob tương đối app dir), `extraResources` (copy vào `resources/`), `asarUnpack` (giải nén vào `app.asar.unpacked/` khi cần đường dẫn thật), `asar.smartUnpack` mặc định true ([contents](https://www.electron.build/v26/docs/contents)). Với CatCut: native đi bằng `extraResources`, không dùng `asarUnpack` cho `bin/`/`.pyd`; `files` chỉ còn `out/**` + `package.json` (và `.dat` nằm trong `out/backend/data`).
- **Fuses:** `electronFuses: FuseOptionsV1` dùng `@electron/fuses` phía sau ([v26 tutorial](https://www.electron.build/v26/docs/tutorials/adding-electron-fuses)).
- **ASAR integrity:** electron-builder tự chèn hash header ASAR; Electron ≥30 trên Windows kiểm tra resource `Integrity`/`ElectronAsar` khi fuse `EnableEmbeddedAsarIntegrityValidation` bật; chế độ này mặc định tắt trong Electron ([ASAR Integrity](https://www.electronjs.org/docs/latest/tutorial/asar-integrity)). Trong `app-builder-lib@26.18.0`, `platformPackager.js` tính `asarIntegrity` và truyền cho framework trừ khi `disableAsarIntegrity` bật ([source](https://unpkg.com/app-builder-lib@26.18.0/out/platformPackager.js)). Nếu không dùng electron-builder, `@electron/asar@4.3.4` + `@electron/packager@20.3.1` hoặc Forge `>=7.4.0` cũng tự làm; `tools/pack-asar.mjs` tự viết không còn cần thiết.

### 9.2 Cấu hình fuses đề xuất

| Fuse (`@electron/fuses` 2.1.3) | Giá trị | Lý do |
| --- | --- | --- |
| `RunAsNode` | `false` | App không dùng `ELECTRON_RUN_AS_NODE`; backend đã là `utilityProcess` (fuses docs khuyên dùng utility process thay `child_process.fork`) |
| `EnableNodeOptionsEnvironmentVariable` | `false` | Không cần `NODE_OPTIONS`/`NODE_EXTRA_CA_CERTS` ở bản phát hành |
| `EnableNodeCliInspectArguments` | **`true`** (mặc định) | Playwright Electron yêu cầu fuse này **khác false**; cũng là đường debug `--inspect` |
| `EnableEmbeddedAsarIntegrityValidation` | `true` | Chặn sửa `app.asar`; chỉ bật khi build qua electron-builder |
| `OnlyLoadAppFromAsar` | `true` | Không cho Electron rơi về thư mục `app/` chưa kiểm tra |
| `GrantFileProtocolExtraPrivileges` | `false` | UI phục vụ qua `http://127.0.0.1:<port>`, không dùng `file://` |
| `EnableCookieEncryption` | `false` (giai đoạn đầu) | Bật là một chiều: tắt lại sau đó làm hỏng cookie store ([fuses docs](https://www.electronjs.org/docs/latest/tutorial/fuses)); cân nhắc sau khi có code signing |
| `LoadBrowserProcessSpecificV8Snapshot` | `false` | Mặc định, không cần |

**Hệ quả với HotUpdater (bắt buộc ghi thành quy tắc release):**

- Mỗi bản OTA là một zip chứa `CatCut.exe` + toàn bộ `resources/` (kể cả `app.asar` mới). HotUpdater đã yêu cầu đúng như vậy (dòng 511–520). Không bao giờ phát hành patch chỉ thay `app.asar` dưới exe cũ — header hash nhúng trong exe sẽ lệch và app tự thoát.
- Vì vậy `tools/pack-asar.mjs` (chỉ thay asar) phải bị coi là công cụ legacy, không dùng cho bản phát hành có integrity. Quy trình build mới: `electron-vite build` → `electron-builder --win nsis portable zip` → lấy `release/win-unpacked` hoặc zip OTA đóng gói từ đó.
- `portable` target của electron-builder là exe tự giải nén ra thư mục tạm; không dùng làm kênh nhận HotUpdater (`Apps\<version>` nằm trong `%LOCALAPPDATA%\CatCut`). Xem portable như artifact test/repro, kênh cập nhật là bản cài NSIS.
- electron-builder cũng có thể sinh `latest.yml`/blockmap khi cấu hình `publish`; bỏ qua ở giai đoạn dùng HotUpdater.

```yaml
# electron-builder.yml (phác thảo)
appId: com.catcut.desktop
productName: CatCut
directories: { buildResources: build, output: release }
files:
  - out/**
  - package.json
extraResources:
  - { from: native/bin, to: bin }
  - { from: catcut-clone/server, to: server }
  - { from: catcut-clone/scripts, to: scripts }
npmRebuild: false
asar: true
win:
  executableName: CatCut
  target:
    - { target: nsis, arch: [x64] }
    - { target: portable, arch: [x64] }
    - { target: zip, arch: [x64] }
electronFuses:
  runAsNode: false
  enableNodeOptionsEnvironmentVariable: false
  enableNodeCliInspectArguments: true
  enableEmbeddedAsarIntegrityValidation: true
  onlyLoadAppFromAsar: true
  grantFileProtocolExtraPrivileges: false
  enableCookieEncryption: false
nsis:
  oneClick: false
  perMachine: false
  allowToChangeInstallationDirectory: true
  artifactName: CatCut-${version}-setup.${ext}
  shortcutName: CatCut
  uninstallDisplayName: CatCut
```

(Chưa chốt `oneClick`/`perMachine`; xem câu hỏi mở Q4. Không đặt `"type": "module"` trong `package.json` để electron-builder không phải suy luận main ESM.)

## 10. Native prebuilt: FFmpeg, Python `.pyd`, data `.dat`, model

- **Nguyên tắc:** mọi thứ cần đường dẫn thật để thực thi (`.exe`, `.dll`, `.pyd`) hoặc con trỏ `__dirname` đều phải nằm ngoài asar, dưới `resources/` qua `extraResources`. electron-vite docs cũng khuyến nghị đúng điều này: `child_process.spawn` không chạy được binary trong asar; native module/binary nên đặt ngoài ([Distribution](https://electron-vite.org/guide/distribution)).
- **Giữ layout cũ:** `extraResources` map `native/bin → resources/bin`, `server → resources/server`, `scripts → resources/scripts`. Backend đã dò `<RESOURCES_DIR>/bin/ffmpeg.exe`, `<RESOURCES_DIR>/python`, `server/`, `scripts/` (docs/NATIVE-RUNTIME.md §2) nên không phải sửa logic tìm kiếm; chỉ đổi nơi lấy nguồn khi build.
- **`.dat` seed:** `preview_scripts.dat` (220.408 bytes) và `voices.dat` (436.250 bytes) trong `extracted/backend/data/` phải được copy vào `out/backend/data/` trước khi electron-builder đóng gói, vì backend đọc `join(__dirname, "data", name + ".dat")` (dòng 66700). Nếu bỏ sót, voice/preset sẽ lỗi im lặng ở bản packaged.
- **Model/Python runtime/yt-dlp:** giữ nguyên cơ chế tải về `<userData>` (`models/`, `runtime/python/` có marker `.catcut-py312-ready`, `bin/yt-dlp.exe`); không đóng vào installer. Python `.pyd` là ABI CPython 3.12 x64, không phải Node native addon nên `@electron/rebuild` không liên quan.
- **Nguồn FFmpeg cho CI/release:** `bin/` hiện không track git (~89,5 MB). Cần chọn: (a) artifact riêng trên R2/private release có SHA-256 pin sẵn, bước CI tải về khi build release; (b) chỉ build release trên máy dev có sẵn `bin`; (c) vendor có kiểm soát (chỉ khi rõ nguồn gốc giấy phép). Không đưa `runtime/`, `bin/`, `catcut-portable/`, `build/`, `release/`, `.data/` vào git (theo README và `.gitignore` hiện tại).

## 11. Updater/OTA: giữ HotUpdater R2 hay chuyển sang electron-updater?

### 11.1 Hiện trạng

HotUpdater trong `src/main/main.cjs` (khoảng dòng 40–630) là hệ thống hoàn chỉnh cho mô hình phân phối của CatCut:

- Manifest JSON tĩnh `version.json` / `version-beta.json` trên R2 public domain (`https://pub-105337751dc7470abf9b2a18d0032964.r2.dev`, override `R2_PUBLIC_DOMAIN`); hỗ trợ hai kênh stable/beta.
- Tải installer hoặc OTA zip; kiểm tra kích thước + SHA-256; giải nén `Apps\<version>`; hardlink runtime cũ; chạy thử `CatCut.exe --catcut-verify-ota`; `state.json` + rollback nếu 2 lần boot chưa xác nhận (`markBootVerified`); dọn bản cũ.
- Dữ liệu người dùng nằm ngoài thư mục phiên bản (`%LOCALAPPDATA%\CatCut\User Data`, `Videos`, `Audios`), nên đổi phiên bản không mất dữ liệu.

Lưu ý chưa được kiểm chứng end-to-end theo ARCHITECTURE §Cập nhật phần mềm; luồng thật chưa test trong đợt dựng clone. Tuy nhiên nó là code đã có và khớp với layout `Apps\<version>`; thay bằng cơ chế khác là dự án riêng.

### 11.2 electron-updater 6.8.11

- Chỉ hỗ trợ auto-update trên Windows với target **NSIS** (Squirrel.Windows không hỗ trợ); provider có sẵn: GitHub Releases, Amazon S3, DigitalOcean Spaces, Keygen, generic HTTP(S) ([Auto Update v26](https://www.electron.build/v26/docs/features/auto-update)).
- Cơ chế: `latest.yml` + installer + `.blockmap`; tải differential bằng HTTP Range; `app-update.yml` sinh tự động trong `resources/`; `electronUpdaterCompatibility` mặc định `>=2.15` ở v26.
- **R2 tương thích S3 API:** endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, region `auto` ([R2 S3 API compatibility](https://developers.cloudflare.com/r2/api/s3/api/), [R2 get started S3](https://developers.cloudflare.com/r2/get-started/s3/)). Provider `s3` của electron-builder v26 có `endpoint`, `forcePathStyle`, `region`, `acl: null` ([publish v26](https://www.electron.build/v26/docs/publish)) — cần `acl: null` vì R2 không hỗ trợ `x-amz-acl` trên `PutObject` (R2 GetObject có Range nên blockmap tải từng phần được). Provider `generic` chỉ cần URL, nhưng phải tự upload installer + `latest.yml`.
- **Chữ ký số:** `NsisUpdater.verifySignature()` trong `electron-updater@6.8.11` đọc `publisherName` từ `app-update.yml`; nếu `publisherName == null` thì trả `null` (bỏ qua kiểm tra chữ ký) ([source](https://unpkg.com/electron-updater@6.8.11/out/NsisUpdater.js)). Nghĩa là bản build không ký Authenticode vẫn auto-update được ở v6 nhờ SHA-512 trong manifest, nhưng không có xác thực nhà phát hành. Bản v27-next (chưa phát hành) dự kiến fail-closed với chữ ký manifest/publisherName ([security v27](https://www.electron.build/features/security)).
- electron-updater không có rollback `bootAttempts` như HotUpdater; NSIS tự thay thế bản cài và không giữ nhiều phiên bản song song.

### 11.3 Khuyến nghị

**Giai đoạn 1: giữ HotUpdater R2.** Lý do: không mất rollback, không phụ thuộc code signing, không phải chuyển sang mô hình cài NSIS ngay, ít thay đổi hành vi. Chỉ cần đảm bảo bước release đóng gói `CatCut.exe` + `resources/**` (đã có integrity) và cập nhật manifest R2 như quy trình cũ.

**Giai đoạn 2 (tuỳ chọn):** nếu muốn delta update hoặc bỏ code updater tự viết, dùng electron-builder `nsis` + `electron-updater` provider `generic` hoặc `s3` trỏ R2/custom domain, khi đó cần có Authenticode code signing (`win.publisherName`) và kế hoạch nâng lên v27 fail-closed. Không trộn cả hai updater cùng lúc. Dù chọn hướng nào, nên thêm chữ ký số (Authenticode) cho installer để giảm cảnh báo SmartScreen — đây là hạng mục ngân sách/chứng chỉ cần quyết định.

## 12. Hệ quả migration cho từng file hiện có

| Hiện tại | Đích đề xuất | Việc phải làm / bẫy |
| --- | --- | --- |
| `src/main/main.cjs` (60 KB, CJS) | `src/main/index.ts` + các module `window`, `backend`, `auth`, `updater`, `ipc`, `paths` | Giữ nguyên tên kênh IPC, hằng số cổng `6500..6599`, tên env, token logic. Đổi đường dẫn: UI packaged `join(app.getAppPath(), "out", "renderer")` (thay `app.getAppPath()/ui`); backend packaged `join(app.getAppPath(), "out", "backend", "server.cjs")` (thay `backend/server.cjs`); package.json vẫn `join(app.getAppPath(), "package.json")`; `RESOURCES_DIR` giữ `process.resourcesPath` (packaged) / thư mục resources của repo (dev); preload đổi thành `join(__dirname, "../preload/index.js")`. `utilityProcess.fork` giữ nguyên (env, cwd, stdio, serviceName). Devtools/`remote-debugging-port=9223` giữ ở nhánh `!app.isPackaged`. Cẩn thận monkeypatch `child_process`/`http` và `require("original-fs")` khi bundle (xem §5.2). Nên tách thành module để test Vitest không cần Electron. |
| `src/preload/preload.cjs` (65 dòng) | `src/preload/index.ts` + `src/preload/index.d.ts` | Bundle thành **một** file CJS; chỉ `import { contextBridge, ipcRenderer, webUtils } from "electron"`; giữ nguyên 4 global `catcut`, `catcutStudio`, `foxStudio`, `electronAPI` và toàn bộ method; thêm type cho `window.catcut` dùng chung với renderer. Electron 45 đã bỏ `Buffer`/`setImmediate`/shim Node trong preload sandbox — code hiện tại không dùng nên không vỡ, nhưng không thêm dependency runtime vào preload. |
| `src/backend/server.cjs` (5,19 MB, 111.460 dòng, bundle đã format) | Giai đoạn 0: giữ nguyên file, copy thành `out/backend/server.cjs`; giai đoạn sau: `src/backend/server.ts` + module con, bundle CJS bằng esbuild | Bắt buộc copy `extracted/backend/data/{preview_scripts,voices}.dat` → `out/backend/data/`. Giữ `process.parentPort.postMessage({ type: "ready", port })`, static UI theo `CATCUT_ACTIVE_DIST`, cách đọc `RESOURCES_DIR`, các override `FFMPEG_PATH`/`PYTHON_PATH`/`TTS_DEVICE`. Rà 2 lời gọi `import()` động khi đóng gói lại. Không cố dịch ngược toàn bộ 111k dòng trong một lần; tách dần theo nhóm route (API-MAP liệt kê 156 route tĩnh). |
| `catcut-clone/dist/**` (Vite bundle đã format, không source map) | Giai đoạn 0: copy nguyên vào `out/renderer` (hoặc để electron-vite renderer trỏ tới) làm asset tĩnh backend phục vụ; giai đoạn sau: `src/renderer` React 19 + TS dựng lại theo docs/UI-MAP | **Toolchain mới không tạo lại mã nguồn UI.** Đây là hạng mục công sức lớn nhất và là câu hỏi mở Q1. Có thể chạy song song: giữ bundle cũ làm fallback, dựng dần component TSX trong `src/renderer`, backend vẫn phục vụ `out/renderer` nên đường dẫn/token không đổi. Lưu ý `index.html` có boot prefetch `/api/projects` và backend chèn `window.__CATCUT_BOOT_PREFS__` — UI mới phải giữ hợp đồng này. |
| `catcut-clone/package.json` (`type: module`, `main: dist-electron/main.cjs`, 6 dependency runtime) | `package.json` ở root (CJS, `main: out/main/index.js`, version `1.0.3`, `packageManager: pnpm@12.30.1`) | Bỏ `"type": "module"`. Dependency runtime (`express`, `@google/genai`, `@huggingface/transformers`, `gl-transitions`, `mediabunny`, `dotenv`) trở thành devDependency phục vụ bundle backend (không ship `node_modules`); nếu giữ external thì phải quay lại bài toán pnpm + electron-builder. `install-electron` trong `postinstall`. |
| `tools/build-portable.ps1`, `tools/pack-asar.mjs` | Thay bằng script npm gọi `electron-builder` (`dist:win`, `dist:dir`) + config YAML | Giữ hai file cũ trong một thời gian để đối chiếu/rollback; `pack-asar.mjs` không dùng cho bản có integrity. `build-portable.ps1` đang stage `.dat` và UI vào đúng chỗ — logic đó chuyển vào build script (`copy-legacy-ui.mjs`, `build-backend.mjs`) trước khi electron-builder chạy. |
| `catcut-clone/run.cmd` / `run.ps1` (dev launcher, cô lập `.data`) | `pnpm dev` (electron-vite dev) + biến môi trường | Dev cần cô lập dữ liệu: main đọc `process.env.LOCALAPPDATA` (dòng 663–668), nên script dev có thể đặt `LOCALAPPDATA=<repo>/.data/LocalAppData` và `APPDATA=<repo>/.data/Roaming` (tương đương launcher cũ). Giữ cờ `-DataRoot`/`-SharedData` như tính năng dev nếu muốn parity. |

## 13. Rủi ro chính

1. **HMR vs mô hình token same-origin (rủi ro thiết kế, trung bình-cao).** Không xử lý đúng thì một là mất HMR, hai là nới CORS/lộ token. Hướng B (proxy + cổng/token dev cố định) giải quyết nhưng phải khóa chặt chỉ áp dụng khi `!app.isPackaged`.
2. **UI không có mã nguồn TS/TSX (rủi ro phạm vi, cao).** `catcut-clone/dist` là bundle đã format; toolchain hiện đại chỉ giúp từ bước dựng lại UI trở đi. Cần quyết định chiến lược (viết lại từ đầu, bóc dần, hay sống chung với bundle) trước khi đầu tư HMR/proxy và test component.
3. **Backend 111.460 dòng bundle (rủi ro kỹ thuật, cao).** Chuyển sang TS là dự án riêng; giai đoạn 0 nên wrap nguyên trạng. Bẫy esbuild với `import()` động và `process.parentPort`.
4. **ASAR integrity × OTA (rủi ro vận hành, cao nếu làm sai).** Mọi bản vá phải là full package `CatCut.exe` + `resources/`; `pack-asar.mjs` asar-only sẽ làm app crash ngay lập tức dưới exe đã ghim hash (bài học ADR 0002). Quy trình release và HotUpdater phải được khóa bằng test/checklist.
5. **Fuses × Playwright (rủi ro công cụ, trung bình).** Playwright Electron cần `EnableNodeCliInspectArguments != false`. Nếu tắt fuse này để hardening thì mất khả năng smoke trên bản packaged; chọn giữ `true` (khuyến nghị) và ghi rõ lý do trong ADR sau này.
6. **pnpm 12 × electron-builder (rủi ro thấp nếu zero node_modules).** Nếu tương lai bật lại external dependency/node_modules, phải xử lý `nodeLinker`, `allowBuilds`, symlink; pnpm 12 đã chuyển cấu hình sang `pnpm-workspace.yaml` nên các hướng dẫn cũ dùng `.npmrc` không còn đúng.
7. **Native prebuilt không tái tạo được từ nguồn (rủi ro chuỗi cung ứng).** FFmpeg `bin/` (~89,5 MB) không nằm trong git; `.pyd` là hộp đen CPython 3.12. CI muốn build bản phát hành đầy đủ phải có artifact pinned SHA-256. Chưa xác minh giấy phép/phân phối lại.
8. **Code signing chưa có (rủi ro phát hành).** SmartScreen cảnh báo người dùng; electron-updater v6 bỏ qua xác thực chữ ký nếu thiếu `publisherName`; v27 sẽ fail-closed. Nếu đi hướng electron-updater sớm phải tính chi phí chứng chỉ Authenticode/EV hoặc Azure Trusted Signing.
9. **TypeScript 6/7 chuyển tiếp (rủi ro thấp-trung bình).** TS 6 đổi mặc định (`types: []`, `strict` true, `baseUrl` deprecated); preset cũ như `@electron-toolkit/tsconfig` có thể không còn khớp; `typescript-eslint` chưa hỗ trợ TS 7. Chọn `6.0.3` và viết tsconfig tường minh.
10. **CI không GPU (rủi ro kiểm thử).** Hosted runner không đại diện cho pipeline export/GPU thật; smoke chỉ ở mức boot/Dashboard/IPC/API.
11. **Electron 45 breaking change với preload (rủi ro thấp).** Code hiện tại chỉ dùng `require("electron")`; bất kỳ helper mới nào cần `Buffer`/`events` phải bundle vào preload.
12. **Thiếu `electron` postinstall (rủi ro CI).** Electron 45.5.0 không tự tải binary khi cài; project phải chạy `install-electron`; pnpm ≥10 chặn script dependency mặc định nên cần cấu hình `allowBuilds` cho các package build thật.

## 14. Câu hỏi mở cho grilling

1. **Chiến lược UI:** dựng lại React/TSX từ đầu theo UI-MAP, bóc dần từng màn hình từ bundle đã format, hay giữ bundle cũ vô thời hạn và chỉ hiện đại hóa main/backend/toolchain? Điều này quyết định có đáng làm HMR/proxy và component test ngay không.
2. **Dev HMR:** chấp nhận Vite proxy + cổng/token dev cố định (hướng B) hay giữ backend phục vụ UI + F5 (hướng A) ở giai đoạn đầu?
3. **Backend:** giữ `server.cjs` nguyên trạng và extract dần nhóm route nào trước (projects/save? export? auth?), hay chấp nhận viết lại backend TS song song?
4. **Đóng gói:** chỉ NSIS hay cần thêm `portable`/`zip`? Cài per-user (`perMachine: false`) hay per-machine? Giữ `productName`/`executableName` `CatCut` và `appId` `com.catcut.desktop` (HotUpdater đang tìm đúng tên `CatCut.exe`)?
5. **Updater:** tiếp tục đầu tư HotUpdater R2 (full package + rollback) hay lên kế hoạch chuyển `electron-updater` (cần NSIS + code signing + `latest.yml`/`app-update.yml`)? Có ngân sách chứng chỉ Authenticode không?
6. **Nguồn native cho CI:** FFmpeg `bin/` lấy từ artifact nội bộ pinned SHA-256, từ bản cài CatCut gốc, hay chỉ build release trên máy dev? Có được phép redistribute FFmpeg build đó không?
7. **Fuses:** chấp nhận giữ `EnableNodeCliInspectArguments: true` để Playwright chạy được trên bản packaged, hay tắt ở production và chỉ test bản `--dir`/dev? Có bật `EnableCookieEncryption` ngay không (một chiều)?
8. **TypeScript/lint:** `6.0.3` (khuyến nghị) hay chấp nhận `7.1.2` và bỏ typed lint bằng `typescript-eslint`? Template hiện tại còn pin `5.9.3` — có cần theo template không?
9. **Package manager:** xác nhận pnpm 12 + một package, hay ưu tiên npm để máy dev/CI khỏi phụ thuộc thêm? Có cần hỗ trợ corepack (Node ≥25 không còn kèm corepack)?
10. **Version/Electron pin:** giữ `electron@45.5.0` cho tới khi parity xong rồi nhảy `45.8.2`, hay dùng ngay 45.8.2? Version app bắt đầu lại hay tiếp tục từ `1.0.3` (ảnh hưởng so sánh version của HotUpdater và kênh R2 `version.json`/`version-beta.json`)?
11. **Kênh phát hành:** CI tự upload R2 bằng S3 API (`provider: s3`, `acl: null`, `endpoint` R2) hay generic provider + script upload thủ công/Wrangler? Dùng domain `pub-...r2.dev` hiện tại hay custom domain?

## 15. Nguồn (truy cập 2026-12-23)

- Electron v45.5.0 release: <https://releases.electronjs.org/release/v45.5.0> (Chromium 156.0.8078.109, Node 24.22.3, phát hành 2026-11-25).
- Electron release cadence & support policy: <https://www.electronjs.org/docs/latest/tutorial/electron-timelines>.
- Electron Process Sandboxing: <https://www.electronjs.org/docs/latest/tutorial/sandbox>.
- Electron ESM: <https://www.electronjs.org/docs/latest/tutorial/esm>.
- Electron Breaking Changes (mục 45.0): <https://www.electronjs.org/docs/latest/breaking-changes>.
- Electron ASAR Integrity: <https://www.electronjs.org/docs/latest/tutorial/asar-integrity>.
- Electron Fuses: <https://www.electronjs.org/docs/latest/tutorial/fuses>.
- electron-vite guide: <https://electron-vite.org/guide/>, dev <https://electron-vite.org/guide/dev>, HMR <https://electron-vite.org/guide/hmr-and-hot-reloading>, dependency handling <https://electron-vite.org/guide/dependency-handling>, isolated build <https://electron-vite.org/guide/isolated-build>, distribution <https://electron-vite.org/guide/distribution>, TypeScript <https://electron-vite.org/guide/typescript>, changelog <https://github.com/alex8088/electron-vite/blob/master/CHANGELOG.md>.
- Template `create-electron` react-ts: <https://github.com/alex8088/quick-start/tree/master/packages/create-electron/playground/react-ts> (`package.json`, `electron.vite.config.ts`, `tsconfig.*.json`, `electron-builder.yml`).
- Electron Forge v8 docs (Vite plugin, Fuses plugin, Auto Update, Makers): <https://github.com/electron/forge/tree/main/docs/config/plugins>, <https://github.com/electron/forge/blob/main/docs/advanced/auto-update.mdx>, <https://forge.electronjs.org/>.
- electron-builder v26 docs: Auto Update <https://www.electron.build/v26/docs/features/auto-update>, Publish <https://www.electron.build/v26/docs/publish>, NSIS <https://www.electron.build/v26/docs/nsis>, Win <https://www.electron.build/v26/docs/win>, Contents <https://www.electron.build/v26/docs/contents>, Adding Electron Fuses <https://www.electron.build/v26/docs/tutorials/adding-electron-fuses>, Security (v27-next) <https://www.electron.build/features/security>.
- `electron-updater@6.8.11` `NsisUpdater.verifySignature`: <https://unpkg.com/electron-updater@6.8.11/out/NsisUpdater.js>.
- `electron@45.5.0` `install.js` (`install-electron` bin): <https://unpkg.com/electron@45.5.0/install.js>.
- Cloudflare R2 S3 API compatibility: <https://developers.cloudflare.com/r2/api/s3/api/>; R2 S3 getting started: <https://developers.cloudflare.com/r2/get-started/s3/>.
- Vite 8 announcement: <https://vite.dev/blog/announcing-vite8>.
- TypeScript 6.0: <https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/>; TypeScript 7.0: <https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/>.
- Vitest Test Projects: <https://vitest.dev/guide/projects>.
- Playwright Electron (experimental, Electron v32+): <https://playwright.dev/docs/api/class-electron>.
- pnpm workspaces: <https://pnpm.io/workspaces>; settings: <https://pnpm.io/settings>; docs nguồn: <https://github.com/pnpm/pnpm/blob/main/pnpm/docs/settings/build.md>, <https://github.com/pnpm/pnpm/blob/main/pnpm/docs/settings/node-modules.md>, <https://pnpm.io/package_json>.
- electron-builder × pnpm: issues <https://github.com/electron-userland/electron-builder/issues/6289>, <https://github.com/electron-userland/electron-builder/issues/8881>, PR <https://github.com/electron-userland/electron-builder/pull/8885>, issue <https://github.com/electron-userland/electron-builder/issues/9025>, issue <https://github.com/electron-userland/electron-builder/issues/9654>.
- GitHub Actions: runner image Windows 2025 <https://github.com/actions/runner-images/blob/main/images/windows/Windows2025-Readme.md>, mapping <https://github.com/actions/runner-images/blob/main/README.md>; release hiện hành truy vấn qua GitHub API ngày 2026-12-23: checkout v7.0.1, setup-node v7.2.0, pnpm/action-setup v6.1.1, upload-artifact v7.0.2, download-artifact v8.0.2, cache v6.1.0, softprops/action-gh-release v3.1.0.
- Version registry snapshot (npm `latest` ngày 2026-12-23): electron 45.5.0 (latest 45.8.2, beta 46.0.0-beta.7), electron-vite 6.0.0, vite 8.4.5, @vitejs/plugin-react 6.4.0, react/react-dom 19.3.1, typescript 7.1.2 (6.0.3, 5.9.3), vitest 5.1.2, @playwright/test 1.66.1, electron-builder 26.18.0, electron-updater 6.8.11, @electron-forge/cli/plugin-vite 8.1.2, @electron/fuses 2.1.3, @electron/asar 4.3.4, esbuild 0.28.2, tsup 9.0.0, pnpm 12.30.1, jsdom 31.3.0, typescript-eslint 8.77.0, eslint 10.17.0.
- Tài liệu repo: [README.md](../../../README.md), [docs/ARCHITECTURE.md](../../ARCHITECTURE.md), [docs/DEVELOPMENT.md](../../DEVELOPMENT.md), [docs/adr/0001-canonical-source-layout.md](../../adr/0001-canonical-source-layout.md), [docs/adr/0002-electron-runtime-and-asar.md](../../adr/0002-electron-runtime-and-asar.md), [docs/NATIVE-RUNTIME.md](../../NATIVE-RUNTIME.md), [catcut-clone/package.json](../../../catcut-clone/package.json), [tools/build-portable.ps1](../../../tools/build-portable.ps1), [tools/pack-asar.mjs](../../../tools/pack-asar.mjs), và mã nguồn `src/main/main.cjs`, `src/preload/preload.cjs`, `src/backend/server.cjs`.
