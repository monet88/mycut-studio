# ADR 0002: Electron runtime và ASAR dựng lại

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-23
- **Liên quan:** `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`, `tools/pack-asar.mjs`, `tools/build-portable.ps1`

## Bối cảnh

Bản cài CatCut 1.0.3 dùng Electron 45.5.0. Executable `CatCut.exe` gốc được electron-builder đóng gói kèm cơ chế kiểm tra integrity của header `app.asar`: hash header asar cũ được ghim trong executable. Khi thay `resources/app.asar` bằng bản dựng lại (dù nội dung chỉ đổi định dạng/giải mã), header hash thay đổi và tiến trình dừng ngay với lỗi `Integrity check failed for asar archive entry '<header>'` (exit code `-2147483645`, exception breakpoint).

Trong khi đó, Electron 45.5.0 tải chính thức từ GitHub có fuse `EnableEmbeddedAsarIntegrityValidation` đang tắt và có thể chạy ứng dụng với `app.asar` mới.

## Quyết định

- Dev chạy bằng `catcut-clone/runtime/electron.exe` — bản Electron 45.5.0 chung, chính thức, đặt cùng runtime libs; `run.ps1` truyền thư mục `catcut-clone` làm app và xoá `ELECTRON_RUN_AS_NODE`.
- Portable dùng chính runtime Electron 45.5.0 chung, đổi tên `electron.exe` thành `CatCut.exe`, bỏ `resources/default_app.asar`, thêm:
  - `resources/app.asar` do `tools/pack-asar.mjs` dựng từ `src/`, UI `catcut-clone/dist`, `package.json` và dữ liệu backend.
  - `resources/bin`, `resources/scripts`, `resources/server`, `resources/elevate.exe` cần cho chức năng native.
- Mỗi lần build lại, `tools/pack-asar.mjs` tính SHA-256 toàn file và từng block 4 MiB cho mọi file, ghi đúng cấu trúc header asar mà Electron mong đợi; bản portable kiểm chứng được bằng cách chạy thực tế.

## Hệ quả

- Có thể sửa mã, đóng gói lại và chạy bản clone mà không cần ký lại executable.
- Bản portable không còn metadata/file version CatCut gốc trong executable và không có chữ ký số; đây là bản dùng cho phát triển/cục bộ, không phải bản phát hành chính thức thay thế.
- Không được trỏ Electron gốc `CatCut.exe` vào asar dựng lại; luôn dùng `catcut-portable\CatCut.exe` hoặc bản dev.
- Không thể phụ thuộc vào cơ chế tự cập nhật của bản cài gốc cho executable đã đổi; mọi thay đổi runtime/package cần chạy lại quy trình build portable.
- Việc nâng Electron lên phiên bản khác cần kiểm tra lại hành vi ASAR, API main process và toàn bộ luồng boot; không tự động thay đổi chỉ vì có bản Electron mới.
