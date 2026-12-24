# ADR 0004: Toolchain, workspace và pipeline build Windows

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-23
- **Ticket quyết định:** [Chốt toolchain, cấu trúc workspace và pipeline build/installer](https://github.com/monet88/mycut-studio/issues/6)
- **Tài liệu nghiên cứu:** nhánh `research/electron-toolchain`, `docs/wayfinder/research/electron-toolchain.md` (commit `59bd03e`)

## Bối cảnh

Đích của effort là tái cấu trúc CatCut 1.0.3 thành mã nguồn đầy đủ, build được trên Windows x64 sạch bằng Electron + React + TypeScript + Vite, đạt parity với các chức năng thực sự hoạt động của 1.0.3 và có test/CI. Repo hiện tại là JS bundle đã giải mã/format, backend CJS bundle kín và native prebuilt; chưa có pipeline source build hoàn chỉnh.

Nghiên cứu toolchain đã so sánh các lựa chọn hiện hành (nguồn trong báo cáo research). Các ràng buộc quan trọng: Electron 45.5.0 dùng preload sandbox một file CJS; backend hiện self-contained và chạy bằng utility process; main/backend phụ thuộc mô hình session token same-origin; HotUpdater hiện phát hành full package và rollback; ASAR integrity gắn với executable build ra nên mọi bản cập nhật phải đóng gói lại trọn bộ.

## Quyết định

### 1. Toolchain nền và workspace

- **Một package duy nhất ở root repo**, không tách monorepo; quản lý dependency/build bằng `pnpm@12` (pin `12.30.1`).
- Giữ app version bắt đầu từ `1.0.3`; `package.json` **không đặt `"type": "module"`** để main/preload phát CJS, preload sandbox luôn là một file CJS duy nhất; renderer vẫn là ESM do Vite build.
- Version nền: Electron `45.5.0` pinned (giữ đúng runtime gốc tới khi parity xong), TypeScript `6.0.3`, React/ReactDOM `19.3.1`, Vite `8.4.5`, `@vitejs/plugin-react` `6.4.0`, `electron-vite` `6.0.0`.
- Backend build bằng `esbuild` `0.28.2` ra CJS bundle; giai đoạn 0 được phép copy nguyên trạng backend hiện có trước khi tách module.
- Đóng gói **zero `node_modules`**: main/preload/backend đều được bundle; asar chỉ chứa output, `package.json` và data cần thiết. Dependency runtime phục vụ bundle nằm ở devDependencies.
- Dùng `postinstall` chạy `install-electron` (Electron 45.5.0 không tự tải binary); cấu hình pnpm 12 theo `pnpm-workspace.yaml` (ví dụ `allowBuilds` cho esbuild).
- Bộ test nền: Vitest `5.1.2` (+ `jsdom` cho test web) và Playwright `1.66.1` (`_electron`); CI nền GitHub Actions `windows-2025`. Chiến lược fixture/gate cụ thể thuộc quyết định test/CI sau.

### 2. Cấu trúc đích (phác thảo ban đầu)

```text
package.json
pnpm-lock.yaml
pnpm-workspace.yaml
electron.vite.config.ts
tsconfig*.json
vitest.config.ts
playwright.config.ts
electron-builder.yml
scripts/build-backend.mjs
src/main/index.ts + modules (window, backend, updater, ipc, paths, ...)
src/preload/index.ts (+ index.d.ts)
src/renderer/index.html + src/** (React + TS)
src/backend/server.cjs (giai đoạn 0; sau tách dần thành modules)
src/shared/** (types IPC, hằng số, schema)
native/bin/** (prebuilt, không track git)
out/{main,preload,renderer,backend}
release/** (output đóng gói, gitignore)
```

- Giai đoạn 0 được giữ legacy `server.cjs` và UI bundle đã format như asset build được; không bắt buộc phải viết lại toàn bộ UI/backend trước khi có pipeline build chạy được. Phương án tái cấu trúc UI chi tiết do ticket prototype quyết định.
- Stack UI/luồng dữ liệu: giữ backend phục vụ UI ở production; UI mới phải giữ hợp đồng `index.html` (prefetch `/api/projects`, `window.__CATCUT_BOOT_PREFS__` do backend chèn).

### 3. Dev workflow

- **Mục tiêu:** Vite proxy + cổng dev cố định và token dev qua env (`CATCUT_DEV_PORT`, `CATCUT_DEV_SESSION_TOKEN`) để có HMR; chỉ áp dụng khi `!app.isPackaged`.
- Proxy phải phủ đúng các prefix backend bảo vệ (`/api`, `/projects`, `/uploads`, `/cloned-voices`, `/public`, `/voice-previews`, `/audio`, `/promo`, `/notifications`, `/support`, `/stickers`) và tự thêm `x-catcut-session`.
- Production giữ nguyên mô hình hiện tại: backend phục vụ UI trên `127.0.0.1:<port>`, token ngẫu nhiên mỗi lần chạy, main tự inject header; không nới CORS, không lộ token cho renderer.
- Trong giai đoạn đầu, nếu renderer HMR chưa sẵn sàng, được tạm dùng backend-served UI + F5 (và watcher/build lại asset) trước khi bật proxy. Dev script vẫn phải cô lập `LOCALAPPDATA`/`APPDATA` như launcher hiện tại.

### 4. Đóng gói Windows và artifact

- Dùng `electron-builder@26.18.0`; **NSIS per-user** (`perMachine: false`) là artifact chính và kênh cập nhật, kèm **artifact zip** cho QA/CI.
- Giữ `productName`/`executableName` là `CatCut`, `appId` là `com.catcut.desktop` để tương thích đường dẫn/cơ chế HotUpdater; version bắt đầu từ `1.0.3`.
- `extraResources` chịu trách nhiệm đưa FFmpeg, wrapper/package Python, data `.dat` vào resources; không nhồi native lớn vào asar.
- Bản portable exe/zip tự giải nén chỉ là artifact phụ nếu thêm sau, không dùng làm kênh nhận HotUpdater.

### 5. ASAR integrity và fuse

- Bật `EnableEmbeddedAsarIntegrityValidation` và `OnlyLoadAppFromAsar` trong build phát hành.
- Tắt `RunAsNode`, `EnableNodeOptionsEnvironmentVariable`, `GrantFileProtocolExtraPrivileges`.
- **Giữ `EnableNodeCliInspectArguments: true`** để Playwright Electron và debug hoạt động trên bản packaged; đây là trade-off có chủ đích. Nếu sau này muốn tắt, phải có quyết định mới và chấp nhận chỉ smoke bản unpacked/dev.
- `EnableCookieEncryption` giữ `false` ở giai đoạn 1 (bật là một chiều).
- Hệ quả bắt buộc: mọi bản OTA phải ship đầy đủ `CatCut.exe` + `resources/**` (gồm asar mới); **không bao giờ** phát hành patch chỉ thay `app.asar`. `tools/pack-asar.mjs` chỉ là công cụ legacy/đối chiếu, không dùng cho bản phát hành có integrity.

### 6. Updater/OTA

- Giai đoạn 1 **giữ HotUpdater R2 tự viết**: full package, kiểm tra kích thước/SHA-256, rollback sau 2 lần boot lỗi.
- Đưa URL manifest/nguồn cập nhật thành cấu hình được để bản private có thể trỏ R2/domain riêng; không bắt buộc dùng chung bucket với CatCut gốc.
- Chưa chuyển sang `electron-updater`; nếu chuyển ở giai đoạn 2 sẽ cần NSIS + Authenticode `publisherName` + `latest.yml`/`app-update.yml` và không trộn hai updater. Chưa cần mua chứng chỉ Authenticode ngay ở giai đoạn 1.

## Hệ quả

- Có thể dựng pipeline build mới mà vẫn chạy được app: stage 0 bọc backend/UI hiện có, sau đó thay dần module theo các quyết định kiến trúc/test/UI tiếp theo.
- Mọi thay đổi phải giữ được các đường dẫn/hợp đồng mà HotUpdater và backend dựa vào: tên `CatCut.exe`, cấu trúc `resources/app.asar` + resources ngoài, port/token same-origin, `out/backend/data/*.dat`.
- Không còn phụ thuộc `tools/pack-asar.mjs` cho release; quy trình chuẩn là build bằng electron-vite/esbuild rồi electron-builder.
- Việc nâng Electron/TypeScript major hoặc đổi sang electron-updater là thay đổi kiến trúc, cần ADR/quyết định mới.
- Các câu hỏi còn mở về chiến lược UI, kiến trúc module backend, nguồn native/model, test/CI và chính sách telemetry tiếp tục được giải quyết ở các ticket Wayfinder tương ứng.
