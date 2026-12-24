# CatCut 1.0.3 (`monet88/mycut-studio`)

Ứng dụng desktop dựng video Windows x64 xây dựng trên **Electron 45.5.0**, **Node 24.22.3**, **React 19** và **TypeScript**, gồm main/preload sandbox, hybrid Express backend (`out/backend/server.cjs`, 177 routes) và giao diện Dashboard v2 + Editor v2.

## Yêu cầu môi trường

- **Hệ điều hành:** Windows 10/11 x64, PowerShell.
- **Node.js:** `24.x`.
- **pnpm:** `12.30.1` (khuyên dùng `corepack pnpm` nếu `pnpm` global khác phiên bản).
- **Native assets:** `pnpm native:fetch` tải trực tiếp FFmpeg từ public GitHub Release `monet88/mycut-studio@native-assets-v1` không cần đăng nhập (tuỳ chọn đặt `GH_TOKEN` / `gh auth login` để tránh rate-limit API).

## Lệnh chuẩn

```powershell
corepack pnpm install --frozen-lockfile
corepack pnpm run verify:electron
corepack pnpm native:fetch
corepack pnpm dev
```

| Lệnh | Mục đích |
| --- | --- |
| `pnpm install --frozen-lockfile` | Cài devDependencies theo lockfile và tải Electron `45.5.0`. |
| `pnpm run verify:electron` | Xác nhận binary `electron.exe` tồn tại và hợp lệ. |
| `pnpm native:fetch` | Tải và xác minh SHA-256 cho FFmpeg (`native/bin/`). |
| `pnpm dev` | Dựng runtime `out/runtime/`, cô lập dữ liệu vào `.cache/dev-data`, xoá `ELECTRON_RUN_AS_NODE` và mở Electron. |
| `pnpm lint` | Chạy `oxlint --deny-warnings` và `scripts/check-invariants.mjs` (AST guard & UI i18n guard). |
| `pnpm typecheck` | Kiểm tra TypeScript cho renderer, node/main/preload/backend và renderer tests. |
| `pnpm build` | Build `electron-vite` (`out/{main,preload,renderer}`), `esbuild` backend (`out/backend/server.cjs`) và stage `out/runtime/`. |
| `pnpm test` | Chạy 46 suite Vitest (389 test: backend, characterization, contracts, integration, main, native, preload, renderer, scaffold). |
| `pnpm test:e2e` | Chạy 4 suite Playwright `_electron` unpackaged (`--project=unpackaged`, 9 test). |
| `pnpm verify` | Chạy nối tiếp `lint`, `typecheck`, `build`, `test`, `test:e2e`. |
| `pnpm run package` | Đóng gói NSIS installer, portable ZIP x64, `SHA256SUMS.txt` và `version.json` vào `release/`. |
| `pnpm run verify:packaged` | Chạy `package`, `test:packaged` (1 suite packaged: 7 fuses, ASAR integrity, chặn `RunAsNode`) và `test:e2e:packaged` (`packaged-smoke.spec.ts`, `--project=packaged`). |

> Trước khi chạy Electron hoặc Playwright từ PowerShell thủ công, xoá `ELECTRON_RUN_AS_NODE` nếu shell đang đặt: `Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue`.

## Artifact phát hành Windows x64 (`release/`)

`pnpm run package` tạo ra trong `release/`:

- `release/CatCut-Setup-1.0.3.exe` — NSIS installer per-user (`146.6 MiB`).
- `release/CatCut-1.0.3-win.zip` — Bản portable / OTA bundle x64 (`185.3 MiB`).
- `release/win-unpacked/CatCut.exe` — Bản unpacked kèm `resources/app.asar` tinh gọn (`8.68 MiB`, zero `node_modules`).
- `release/SHA256SUMS.txt` & `release/version.json` — Checksum và manifest cập nhật cho R2 / GitHub Release.

## Cấu trúc mã nguồn

| Thành phần | Vai trò |
| --- | --- |
| `src/main/` | Main process TypeScript (`index.ts`, `bootstrap/`, `backend/`, `ipc/`, `logging/`, `paths/`, `updater/`, `window/`). |
| `src/preload/` | Sandbox preload bridge (`window.catcut`, `window.catcutStudio`, `window.foxStudio`, `window.electronAPI`). |
| `src/renderer/` | Giao diện React 19 + TypeScript (Dashboard v2, Editor v2, Settings, Voice Studio, Footage Finder, Catalogs, Modals, 13 namespace `i18n` `en`/`vi`). |
| `src/backend/` | Backend Express `4.22.3` TypeScript biên dịch thành `out/backend/server.cjs` (`2.89 MiB`, 177 routes). |
| `src/shared/contracts/` | Schema Zod v4 và hợp đồng IPC/domain dùng chung (tinh khiết, không phụ thuộc Node/Electron). |
| `native-assets.manifest.json`, `THIRD_PARTY_NOTICES.md` | Pin SHA-256, kích thước và bản quyền cho FFmpeg, Python runtime, AI model và `yt-dlp`. |
| `electron-builder.yml`, `scripts/`, `.github/workflows/` | Toolchain build, stage, kiểm tra invariant, đóng gói NSIS/ZIP, CI Windows và Tag Release workflow. |
| `tests/` | Vitest + Playwright E2E + packaged verification + bundle budget guard. |
| `catcut-clone/`, `extracted/`, `tools/` | Tài nguyên tham chiếu và launcher rollback legacy (`catcut-clone\run.cmd`, `tools\build-portable.ps1`). |

## Giới hạn đã biết & Mặc định an toàn

- **ADR 0008 (Mask Matte Fallback):** Export video có mask khi thiếu helper `render_mask_matte.py` sẽ hoàn tất không áp mask và hiển thị cảnh báo `MASK_MATTE_UNAVAILABLE`.
- **ADR 0009 (Privacy / Offline Defaults):** Telemetry tắt mặc định, feedback lưu cục bộ, updater và R2 không phát request mạng khi chưa cấu hình URL, Auth tắt khi thiếu Supabase env.
- **Chứng chỉ & Bản quyền:** Binary Windows chưa ký số Authenticode; FFmpeg (`GPL-3.0-only`) và `.pyd`/STT runtime giữ phạm vi private-only theo [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Tài liệu

- [Sổ tay phát hành & bàn giao](docs/RELEASE.md) — build sạch, NSIS/ZIP/manifest, R2 OTA & rollback, fuses/CSP, và checklist QA thủ công `A-U`.
- [Ma trận parity tính năng](docs/PARITY-MATRIX.md) — phân loại `A-S` / `A-U` / `A-U*` / `B` / `C` / `X`, số liệu đo đạc và bằng chứng.
- [Kiến trúc runtime](docs/ARCHITECTURE.md) — sơ đồ process, xác thực `x-catcut-session`, strict nonce CSP và HotUpdater.
- [Sổ tay phát triển](docs/DEVELOPMENT.md) — quy trình sửa code, staging runtime và xử lý lỗi thường gặp.
- [Kiểm chứng & CI](docs/TESTING.md) — toàn bộ suite Vitest/Playwright và pipeline GitHub Actions.
- [Native runtime](docs/NATIVE-RUNTIME.md) — `pnpm native:fetch`, FFmpeg, Python `.pyd`, xác minh SHA-256 model.
- [Bản đồ UI](docs/UI-MAP.md), [Hợp đồng project](docs/contracts/project-format.md), [Hợp đồng IPC](docs/contracts/ipc.md), [API Map](API-MAP.md), [Thuật ngữ](GLOSSARY.md), [ADR 0001–0012](docs/adr/0004-build-toolchain-workspace-packaging.md).
