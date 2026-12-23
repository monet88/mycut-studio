# CatCut 1.0.3 — Desktop Workspace (Phase 0)

Workspace dựng lại CatCut 1.0.3 trên nền tảng buildable Windows x64 theo [ADR 0004–0012](docs/adr/0004-build-toolchain-workspace-packaging.md): giữ nguyên hành vi sản phẩm qua runtime chuyển tiếp `out/runtime/`, tách ranh giới module TypeScript/React, bootstrap native có checksum, contracts schema và bộ test tự động/CI.

## Yêu cầu môi trường (Prerequisites)

- **Hệ điều hành:** Windows 10/11 x64.
- **Node.js:** 24.x.
- **pnpm:** `12.30.1` (dùng `corepack pnpm` nếu phiên bản `pnpm` global khác `12.30.1`).
- **Quyền tải native assets private:** đăng nhập `gh auth login` hoặc đặt `GH_TOKEN` / `GITHUB_TOKEN` (quyền `contents: read`) để tải release private `native-assets-v1` từ `monet88/catcut`.

## Lệnh chuẩn Phase 0 (Canonical Commands)

```powershell
corepack pnpm install --frozen-lockfile
corepack pnpm run verify:electron
corepack pnpm native:fetch
corepack pnpm typecheck
corepack pnpm build
corepack pnpm dev
corepack pnpm test
corepack pnpm test:e2e
```

| Lệnh | Mục đích |
| --- | --- |
| `pnpm install --frozen-lockfile` | Cài dependency theo lockfile và chạy `postinstall` (`install-electron` 45.5.0). |
| `pnpm run verify:electron` | Kiểm tra binary Electron 45.5.0 tồn tại và không rỗng. |
| `pnpm native:fetch` | Tải và xác minh SHA-256 cho nhóm asset bắt buộc (`ffmpeg` vào `native/bin/`). |
| `pnpm typecheck` | Kiểm tra TypeScript cho renderer (`tsconfig.json`) và main/preload/shared (`tsconfig.node.json`). |
| `pnpm build` | Xác minh Electron, build `electron-vite` (`out/{main,preload,renderer}`) và stage runtime (`out/runtime/`). |
| `pnpm dev` | Làm mới `out/runtime/`, cô lập `LOCALAPPDATA`/`APPDATA` vào `.cache/dev-data`, xoá `ELECTRON_RUN_AS_NODE`/`TEST_RUNNER` và khởi chạy Electron. |
| `pnpm test` | Chạy Vitest (characterization, contracts, persistence integration, native fetch, staged runtime). |
| `pnpm test:e2e` | Chạy Playwright `_electron` smoke test cô lập mạng trên `out/runtime/`. |

## Cấu trúc & quyền sở hữu mã nguồn

| Thành phần | Vai trò |
| --- | --- |
| `src/main/`, `src/preload/`, `src/renderer/`, `src/backend/`, `src/shared/` | Mã nguồn chính: bundle legacy chuyển tiếp (`main.cjs`, `preload.cjs`, `server.cjs`) và boundary/contracts TypeScript cho các phase tiếp theo. |
| `native-assets.manifest.json`, `THIRD_PARTY_NOTICES.md` | Manifest ghim SHA-256/phiên bản/giấy phép cho FFmpeg, Python runtime, model AI và `yt-dlp`. |
| `out/runtime/` | Thư mục runtime được `pnpm build` / `pnpm dev` stage tự động (gitignore). |
| `tests/`, `.github/workflows/ci-windows.yml` | Snapshots, contracts, integration/smoke tests và pipeline CI trên `windows-2025`. |
| `catcut-clone/`, `extracted/`, `tools/` | Tài nguyên legacy giữ nguyên trạng để đối chiếu và làm đường rollback. |

## Tài liệu

- [Ma trận parity tính năng](docs/PARITY-MATRIX.md) — phân loại `A-S` / `A-U` / `B` / `C` / `X`, bằng chứng và trạng thái baseline Phase 0.
- [Sổ tay phát triển](docs/DEVELOPMENT.md) — chi tiết toolchain, vòng lặp sửa code, staging runtime và troubleshooting.
- [Kiểm chứng & CI](docs/TESTING.md) — bộ test tự động Vitest/Playwright, Windows CI và checklist kiểm thử sâu.
- [Native runtime](docs/NATIVE-RUNTIME.md) — `native-assets.manifest.json`, `pnpm native:fetch`, FFmpeg, Python `.pyd` và model.
- [Kiến trúc runtime](docs/ARCHITECTURE.md) — sơ đồ process, luồng boot, xác thực `x-catcut-session`, đường dẫn và hot-update.
- [Định dạng project & timeline](docs/contracts/project-format.md) & [Hợp đồng IPC/preload](docs/contracts/ipc.md).
- [Bản đồ UI](docs/UI-MAP.md), [Thuật ngữ](GLOSSARY.md), [ADR 0004–0012](docs/adr/0004-build-toolchain-workspace-packaging.md) và [Third-Party Notices](THIRD_PARTY_NOTICES.md).
- Quy ước cho agent: [AGENTS.md](AGENTS.md) và [docs/agents/](docs/agents/issue-tracker.md).

## Script rollback legacy

Các script legacy vẫn được giữ nguyên trạng làm đường dự phòng khi cần chạy hoặc đóng gói trực tiếp từ `catcut-clone/`:

```powershell
catcut-clone\run.cmd
powershell -NoProfile -ExecutionPolicy Bypass -File tools\build-portable.ps1
```

## Phạm vi chuyển giao Phase 1+ (Out of Scope Phase 0)

- **Phase 1:** Tách `src/main/main.cjs` và `src/preload/preload.cjs` sang TypeScript modules (`ADR 0005`).
- **Phase 2:** Tách `src/backend/server.cjs` sang TypeScript modules (`ADR 0005`).
- **Phase 3+:** Port UI từ bundle `catcut-clone/dist/` sang React TSX, kích hoạt Vite HMR và typed i18n (`ADR 0011`).
- **Phase 6:** Đóng gói release NSIS/zip, ASAR integrity/fuses, ký số và cứng hoá updater/OTA (`ADR 0004`).
