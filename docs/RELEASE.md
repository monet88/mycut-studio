# Sổ tay Phát hành & Bàn giao CatCut 1.0.3

Tài liệu vận hành cho bản phát hành Windows x64 `monet88/mycut-studio` v`1.0.3` (Electron `45.5.0`, Node `24.22.3`, Chromium `156.0.8078.109`, React `19` + TypeScript).

## 1. Build & Verify trên Windows x64 sạch

### Yêu cầu môi trường

- **Hệ điều hành:** Windows 10/11 x64, PowerShell.
- **Node.js:** `24.x`.
- **pnpm:** `12.30.1` (dùng `corepack pnpm` nếu `pnpm` global khác phiên bản).

### Chuỗi lệnh chuẩn

```powershell
corepack pnpm install --frozen-lockfile
corepack pnpm run verify:electron
corepack pnpm native:fetch
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
corepack pnpm verify
corepack pnpm run verify:packaged
```

- `pnpm native:fetch` tải và xác minh SHA-256 cho nhóm asset bắt buộc (`ffmpeg` từ public GitHub Release `monet88/mycut-studio@native-assets-v1` vào `native/bin/`) **không cần đăng nhập hay token**; tuỳ chọn đặt `GH_TOKEN` / `gh auth login` để tránh giới hạn rate-limit API của GitHub.
- Khi cần build nhanh bản unpacked (`release/win-unpacked/CatCut.exe`) để kiểm tra nội bộ mà không tạo NSIS/ZIP/manifest:

```powershell
corepack pnpm build
node scripts/package-win.mjs --dir-only
```

## 2. Release Artifacts & Manifests (`release/`)

Lệnh `pnpm run package` (`scripts/package-win.mjs` + `electron-builder.yml` + `scripts/generate-release-manifest.mjs`) sinh đầy đủ bộ artifact trong `release/`:

| Artifact | Kích thước đo đạc | Mô tả |
| --- | ---: | --- |
| `release/CatCut-Setup-1.0.3.exe` | `153,745,241` B (`146.6 MiB`) | NSIS installer per-user (`oneClick: false`, `perMachine: false`, `allowToChangeInstallationDirectory: true`). |
| `release/CatCut-1.0.3-win.zip` | `194,302,648` B (`185.3 MiB`) | Bản portable / OTA bundle Windows x64. |
| `release/win-unpacked/resources/app.asar` | `9,096,817` B (`8.68 MiB`) | Gói ứng dụng tinh gọn (`<= 10 MiB`, 116 entry, zero `node_modules`, zero `legacy-server.cjs`, zero legacy JS/CSS/HTML, zero `.map`). |
| `release/SHA256SUMS.txt` | — | Checksum SHA-256 theo thứ tự cố định: `CatCut-1.0.3-win.zip`, tiếp theo là `CatCut-Setup-1.0.3.exe`. |
| `release/version.json` | — | Update manifest chuẩn `UpdateManifestSchema` (`version`, `minAppVersion`, `type: "full"`, `channel`, `releaseDate`, `bundleUrl`/`bundleSize`/`sha256`, `fullInstallerUrl`/`installerSize`/`installerSha256`). |

### Tuỳ chọn sinh manifest (`scripts/generate-release-manifest.mjs`)

- `--release-dir <dir>`: thư mục chứa artifact (mặc định `release/`).
- `--version <semver>`: phiên bản phát hành (mặc định đọc từ `package.json`).
- `--base-url <https-url>` hoặc env `CATCUT_RELEASE_BASE_URL`: URL gốc cho `bundleUrl` và `fullInstallerUrl`.
- `--channel <stable|beta>`: `beta` xuất ra `version-beta.json`; `stable` xuất ra `version.json`.
- `--min-app-version <semver>`: phiên bản tối thiểu được phép nâng cấp.

## 3. Quy trình phát hành GitHub Release & R2 OTA

### CI & Tag Release tự động

- **CI (`.github/workflows/ci-windows.yml`):** chạy trên `windows-2025` cho `push` (`main`, `integration/**`), `pull_request` (`main`), và `workflow_dispatch` (hỗ trợ input `run_heavy_tests` truyền vào `CATCUT_RUN_HEAVY_TESTS`). Cache Electron, native assets và `ELECTRON_BUILDER_CACHE` (`${{ github.workspace }}\.cache\electron-builder`); upload `catcut-windows-x64-release` trên `main` hoặc `workflow_dispatch`.
- **Tag Release (`.github/workflows/release-windows.yml`):** kích hoạt khi push tag `v*` (hoặc `workflow_dispatch`):
  1. Kiểm tra `$env:GITHUB_REF_NAME` khớp chính xác `v<package.json.version>`.
  2. Chạy đầy đủ `pnpm verify` và `pnpm run verify:packaged` với `CATCUT_RELEASE_BASE_URL` trỏ tới URL release của tag.
  3. Upload artifact workflow và tạo/cập nhật Draft GitHub Release idempotent (`gh release create --draft` hoặc `gh release upload --clobber`).

### Lưu trữ R2 OTA & Cơ chế HotUpdater

1. Upload đồng bộ 4 file (`CatCut-<ver>-win.zip`, `CatCut-Setup-<ver>.exe`, `SHA256SUMS.txt`, và `version.json` / `version-beta.json`) lên bucket R2 công khai hoặc GitHub Release.
2. Trỏ URL manifest bằng biến môi trường `CATCUT_UPDATE_URL` hoặc field `updateUrl` trong `<User Data>/server_config.json` (bản packaged bắt buộc `https:`; bỏ trống giữ updater ở chế độ offline theo ADR 0009). Có thể chuyển kênh qua `<User Data>/ota-channel.txt` (`beta` → đọc `version-beta.json`).
3. **Bảo đảm an toàn trong `src/main/updater/` (`hot-updater.ts`, `network.ts`):**
   - Từ chối URL chứa userinfo/credentials (`username:password@`) ở cả `resolveUpdateUrl` và `createDownloadUrlValidator`.
   - Tách biệt hoàn toàn metadata kiểm tra: gói `.exe` kiểm tra `installerSize` + `installerSha256`, gói `.zip` kiểm tra `bundleSize` + `sha256`.
   - Giải nén `tar.exe -xf` vào `stagingDir` sạch và chạy `assertNoSymlinks` trước khi `cloneWithHardlinks` (bỏ qua file đích đã tồn tại để không ghi đè ngược vào `execDir` qua NTFS hardlink).
   - Chạy probe `--catcut-verify-ota` trước khi kích hoạt bản mới.
   - Tự động rollback về `previousStableVersion` nếu bản mới không xác nhận boot (`update:boot-verified`) sau **2 lần khởi động**.
   - Theo dõi `baseFactoryVersion` trong `state.json`: khi người dùng cài mới hoặc cài đè NSIS (`execDir` nằm ngoài `Apps/`), updater tự động reset `state.json` cũ để không bị dính bản OTA cũ hơn hoặc cùng phiên bản.

## 4. Bảo mật, Fuses, CSP & Privacy Defaults

- **7 Electron Fuses (`electron-builder.yml` + `scripts/package-win.mjs`):**
  - Bật: `EnableEmbeddedAsarIntegrityValidation`, `OnlyLoadAppFromAsar`, `EnableNodeCliInspectArguments` (giữ theo ADR 0004 cho smoke/diagnostic).
  - Tắt: `RunAsNode` (`ELECTRON_RUN_AS_NODE=1` bị vô hiệu hoá), `EnableCookieEncryption`, `EnableNodeOptionsEnvironmentVariable`, `GrantFileProtocolExtraPrivileges`.
- **CSP & HTTP Headers (`src/backend/app/createApp.ts`, `src/backend/app/ui-serving.ts`):**
  - Gắn toàn cục `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`.
  - Mọi response `ui-next/index.html` (bao gồm SPA fallback khi packaged) áp strict per-response nonce CSP (`default-src 'self'; script-src 'self' 'nonce-<nonce>'; ...; object-src 'none'; frame-ancestors 'none'`) và Zod v4 JIT-less (`src/renderer/src/csp-init.ts`).
  - Backend chỉ bind `127.0.0.1` với token `x-catcut-session` 32-byte (`crypto.timingSafeEqual`), lọc file nhạy cảm (`.cjs`, `.map`, `.env*`).
- **Mặc định offline/privacy (ADR 0009):** `telemetryEnabled: false`, feedback lưu cục bộ tại `<User Data>/feedback/`, updater và R2 không phát request mạng khi chưa cấu hình URL, Supabase Auth trả `configured: false` khi thiếu env.

## 5. Cập nhật `native-assets.manifest.json`

Khi thay đổi URL, `size` hoặc `sha256` trong `native-assets.manifest.json`:

1. Cập nhật đầy đủ `size` và `sha256` 64 ký tự hex (cả cấp asset lẫn từng file con).
2. Lưu ý `src/backend/platform/native-manifest.ts` import tĩnh `native-assets.manifest.json` vào `out/backend/server.cjs`, nên `download-manager.ts` và `stt-runner.ts` đọc trực tiếp metadata đã ghim này lúc runtime.
3. Chạy lại `pnpm native:fetch -- --verify-only`, `pnpm lint`, `pnpm typecheck`, `pnpm build` và `pnpm test`.

## 6. Giới hạn phát hành & Pháp lý

- **ADR 0008 (Mask Matte Fallback):** khi xuất video có mask mà thiếu helper `scripts/render_mask_matte.py` / runtime Python tương ứng, export tiếp tục hoàn tất không áp mask và trả warning `MASK_MATTE_UNAVAILABLE` lên UI.
- **Chữ ký số Authenticode:** binary Windows hiện chưa ký số (`signAndEditExecutable` không gắn chứng chỉ thương mại); Windows SmartScreen sẽ hiển thị cảnh báo xác nhận cho tới khi cấu hình chứng chỉ ký số trên pipeline release.
- **Bản quyền thành phần bên thứ ba:** FFmpeg (`GPL-3.0-only`, private-only) và các `.pyd` / STT speech runtime không kèm quyền phân phối thương mại mở; giữ nguyên lưu ý trong [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

## 7. Checklist QA Thủ công (`A-U` Online & Hardware)

Các luồng phụ thuộc phần cứng GPU, mạng ngoài hoặc tài khoản thật giữ trạng thái `A-U` trong [PARITY-MATRIX.md](PARITY-MATRIX.md) cần kiểm tra thủ công trước khi phát hành rộng rãi:

- [ ] **NSIS Install / Uninstall / Upgrade:** Cài `CatCut-Setup-1.0.3.exe` vào thư mục mặc định và thư mục tuỳ chọn; kiểm tra shortcut, gỡ cài đặt giữ/xoá dữ liệu sạch, và cài đè bản NSIS mới trên máy từng chạy OTA (`baseFactoryVersion` reset `state.json`).
- [ ] **R2 Catalog & OTA Live:** Cấu hình `CATCUT_UPDATE_URL` / `updateUrl` HTTPS thật; kiểm tra tải catalog R2, kiểm tra tải + xác minh SHA-256 + khởi động lại bản cập nhật mới và kịch bản rollback 2 lần boot lỗi.
- [ ] **Google OAuth (Supabase):** Chạy với `SUPABASE_URL` + `SUPABASE_ANON_KEY`; kiểm tra mở trình duyệt, callback `/api/auth/callback`, lưu DPAPI `auth_session.json` qua restart và signout.
- [ ] **Native Voice & Auto Captions:** Tải model VieNeu (~525 MB), Audio8 (~895 MB), Whisper `ggml-small-q5_1.bin` (~190 MB) và speech/Python runtime qua UI; kiểm tra xác minh checksum sau tải, tổng hợp TTS, ghi âm/khử nhiễu Voice Clone, và tạo phụ đề tự động Auto Captions.
- [ ] **YouTube Footage Finder:** Tìm kiếm, lọc publish-date, xem heatmap/formats, cắt scene SSE/cancel, export ZIP và Add to Editor trên kết nối mạng thực.
- [ ] **Hardware Export & Nâng cao:** Xuất thử MP4 qua NVENC / AMF / QSV, WebM, 4K/60fps, huỷ job giữa chừng và xuất có nhiều lớp hiệu ứng/chuyển cảnh/sticker.
