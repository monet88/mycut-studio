# ADR 0013: MyCut Side-by-Side Coexistence, Parity Policy, Intentional Deltas & Offline Catalogs

- **Trạng thái:** Accepted (Mục 2 giao diện 1:1 CatCut được thay thế bởi [ADR 0014](0014-studio-neutral-ui-and-tailwind-shadcn.md))
- **Ngày:** 2026-12-24
- **Spec cha:** [Phase 7 — MyCut 1:1 UI & Functional Parity (#76)](https://github.com/monet88/mycut-studio/issues/76)
- **Ticket quyết định:** [Phase 7.1 (#77)](https://github.com/monet88/mycut-studio/issues/77)
- **Liên quan:** ADR 0004, ADR 0009, ADR 0011, ADR 0012

## Bối cảnh

`MyCut` (`src/renderer/`, `src/backend/`, `src/main/`, `src/preload/`) đã hoàn tất migration sang TypeScript/React 19 và đóng gói thành `MyCut.exe`. Bước tiếp theo là đạt parity 1:1 về giao diện và hành vi với bản tham chiếu CatCut 1.0.3 (`extracted/ui/`), đồng thời giữ vững các cải tiến bảo mật/privacy và cho phép cài đặt song song trên cùng máy Windows.

## Quyết định

### 1. Cài đặt song song (`MyCut` & `CatCut`)

- `MyCut` sử dụng danh tính desktop độc lập (`MyCut.exe`, `appId: com.mycut.studio`, thư mục dữ liệu `%LOCALAPPDATA%\MyCut` và `%APPDATA%\MyCut`, cài đặt per-user `MyCut-Setup-<version>.exe`).
- Cho phép chạy và cài đặt song song với `CatCut` gốc mà không xung đột single-instance lock, cổng backend (`6500..6599` tự chọn cổng trống) hay thư mục `User Data` / `Projects`.

### 2. Chính sách Parity 1:1 (DOM/CSS/Behavior)

> **Cập nhật:** Phần giao diện 1:1 với CatCut 1.0.3 trong mục này đã được thay thế bởi [ADR 0014](0014-studio-neutral-ui-and-tailwind-shadcn.md) (kiến trúc Studio Neutral Dark + Tailwind CSS v4 + shadcn/ui + Resizable Workspace); phần tương thích hành vi, dữ liệu dự án và các mục 1, 3, 4 bên dưới vẫn giữ nguyên hiệu lực.

- Mục tiêu là parity 1:1 về bố cục, token CSS, luồng thao tác và hành vi với bản tham chiếu CatCut 1.0.3 trên toàn bộ Editor, 6 Catalog, Export Modal và Dashboard Tools.
- Cho phép cập nhật cấu trúc DOM V2 và selector kiểm thử (`data-testid`, role/label) khi cần để giữ mã React/TypeScript sạch, hỗ trợ i18n (`t(...)`) và accessibility, miễn là bố cục hiển thị và hành vi người dùng tương đương 1:1.

### 3. Các khác biệt có chủ đích được giữ nguyên (Intentional Preserved Deltas)

- **Không có thẻ Login trên Dashboard:** Bỏ thẻ đăng nhập khỏi Dashboard chính; auth vẫn giữ cấu trúc offline-safe (`configured: false` khi thiếu Supabase config).
- **Scale đa màn hình rộng:** Giữ khả năng responsive và kiểm chứng baseline ở `1280×720`, `1440×900`, `1920×1080`.
- **Danh tính `MyCut`:** Tên app, cửa sổ, icon, shortcut và đường dẫn dữ liệu mang danh tính `MyCut`.
- **Strict per-response Nonce CSP:** `ui-next/index.html` luôn dùng nonce ngẫu nhiên mỗi response, `z.config({ jitless: true })`, và các URL guard (`isSafeProjectThumbnailUrl`, `isSafeLocalImageUrl`, v.v.).
- **Mặc định offline/privacy (ADR 0009):** Telemetry, feedback upstream và auto-update tắt mặc định khi chưa cấu hình URL.

### 4. Built-in Offline 5/6 Editor Catalogs & `r2PublicDomain`

- **5/6 Catalog chạy offline mặc định:** Các panel `Text` presets, `Stickers` (3D emoji `.webp` + SVG), `Video Effects`, `Transitions` và `Filters` dùng dữ liệu và asset tích hợp sẵn trong ứng dụng (cùng audio SFX/music bundle cục bộ), hoạt động đầy đủ không cần kết nối R2.
- **Tích hợp R2 tùy chọn theo ADR 0009:** Các asset mở rộng từ R2 (bao gồm âm thanh/catalog từ xa) chỉ tải khi người dùng cấu hình `r2PublicDomain` (`R2_PUBLIC_DOMAIN` hoặc `server_config.json`), mặc định giữ chế độ offline không phát request mạng ngoài.

## Hệ quả

- Tài liệu domain (`GLOSSARY.md`), bộ test renderer/E2E và các ticket Phase 7.2–7.6 tuân theo ranh giới parity và các ngoại lệ có chủ đích này.
- Không chặn tiến trình hoặc ghi đè dữ liệu của `CatCut` gốc trong môi trường dev/test/packaged.
