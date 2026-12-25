# ADR 0014: Studio Neutral Dark UI Architecture (Tailwind CSS v4, shadcn/ui & Resizable Workspace)

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-25
- **Spec cha:** [Phase 8 — Studio Neutral Dark UI Redesign (#86)](https://github.com/monet88/mycut-studio/issues/86)
- **Thay thế một phần:** Mục 2 (*Chính sách Parity 1:1 giao diện CatCut 1.0.3*) của [ADR 0013](0013-mycut-parity-and-offline-catalogs.md)
- **Liên quan:** ADR 0004, ADR 0009, ADR 0010, ADR 0011, ADR 0012, ADR 0013

## Bối cảnh

Sau Phase 7, MyCut đã đạt đủ tính năng lõi, 6 catalog offline và toàn bộ backend/IPC chạy ổn định trên TypeScript/React 19. Tuy nhiên kiểm tra thực tế trên ảnh chụp `1280×720`, `1440×900`, `1920×1080` và mã CSS cho thấy việc bám sát giao diện CatCut 1.0.3 theo Mục 2 của ADR 0013 kéo theo nhiều điểm nghẽn cấu trúc:

- Khung Editor khóa cứng tỉ lệ `31% / 1fr / 31%` không kéo co giãn được, ép Player còn `38%` và kìm sân khấu tối đa `640×360` ngay cả trên màn hình 1080p; Timeline khóa chiều cao cố định bỏ trống ~50% diện tích.
- Lệch trục và đè khung trên nhiều màn hình: Media Bin rỗng mất header `36px` làm lệch hàng trên; ô tìm kiếm Media Bin bị nén còn `68px`; tên track Timeline bị cắt còn `Ov...`/`Mai...`/`Au...`; clip trùng `trackIndex` đè chữ lên nhau; mọi `ScrubSlider` trong Inspector in lặp giá trị 2 lần; Settings có `<select>` chìm màu trên nền panel và đảo thứ tự `[Save] [Cancel]`.
- Hai ngôn ngữ thị giác xung đột (glassmorphism + pill cầu vồng + hero cyan `96px` trên Dashboard/Voice/Footage/Catalogs vs nền phẳng tối trong Editor), hơn 270 mã màu hex cứng bỏ qua `tokens.css`, 6 kiểu tab/popover và 9 chiều cao nút không đồng nhất.

## Quyết định

### 1. Hệ thẩm mỹ **Studio Neutral Dark** (học sạch thiết kế từ `jub0t/Concat`)

- `jub0t/Concat` sử dụng giấy phép AGPL-3.0/dual-license và viết bằng Rust/Slint nên MyCut **không sao chép mã nguồn**, chỉ áp dụng clean-room các nguyên tắc bố cục, thang màu và tương tác desktop:
  - **Dark-only trên thang xám trung tính** (không ám xanh/teal) để hình ảnh video và mã màu clip làm chủ thể: `page #0e0e10` < `well #19191b` < `panel #212123` < `raised #2b2b2e` < `field #323235` < `field-hover #3b3b3e` < `field-active #46464a`, đường chia white-alpha `rgba(255, 255, 255, 0.10)` / `0.20`.
  - **Accent duy nhất — Lime `#cbf53f`** (hover `#d9ff63`, soft `#cbf53f33`, chữ tối `#15220a` đạt tương phản WCAG > 13:1).
  - **5 cặp màu Media Kind đồng bộ** giữa thẻ trong Media Bin và clip trên Timeline (Video, Audio, Image, Text, Sticker/Effect).
  - **Pane nổi không viền** ngăn bằng rãnh `8px` và **Splitter** ẩn chỉ sáng vạch Lime `2px` khi hover/kéo; **Pane Header đồng nhất `44px`** (có hairline đáy chạy hết chiều rộng) xuyên suốt cả 3 pane hàng trên kể cả khi Media Bin rỗng.
  - **Chuẩn hóa 2 cỡ control:** `28px` (dense trong Editor/Inspector/Timeline) và `32px` (standard trong Dashboard/Modals); toàn bộ Dialog thống nhất viền hairline `rgba(255, 255, 255, 0.12)` và thứ tự nút footer **`[Cancel] [Primary]`**.

### 2. Kiến trúc Frontend React (tham khảo `OpenCut-app/opencut-classic`, giấy phép MIT)

- Áp dụng **Tailwind CSS v4** (`@tailwindcss/vite`) + **shadcn/ui (Radix primitives)** + **`react-resizable-panels`** + **`lucide-react`** + `clsx` / `tailwind-merge` / `class-variance-authority` để xây lớp primitive dùng chung tại `src/renderer/src/ui/` (`Button`, `Select`, `Slider`, `NumberField` kéo scrub, `Switch`, `Tabs`, `SegmentedControl`, `Dialog`, `Popover`, `Tooltip`, `ScrollArea`, `Resizable`).
- Toàn bộ thư viện UI đặt trong **`devDependencies`** để Vite đóng gói tĩnh vào `out/renderer/v2-assets/`, giữ nguyên `dependencies: {}` và `0` `node_modules` trong `app.asar` (ADR 0004).
- Giữ nguyên strict per-response nonce CSP (`script-src 'self' 'nonce-...'`, `style-src 'self' 'unsafe-inline'`, `z.config({ jitless: true })`), giữ ngân sách bundle (`/` JS gzip `<= 260 KiB`, `EditorShell` JS gzip `<= 200 KiB`, `app.asar <= 10 MiB`) và chỉ import `react-resizable-panels` trong lazy chunk `EditorShell`.

### 3. Bố cục Workspace, Multi-Lane Timeline & Dashboard thống nhất

- **Resizable Workspace:** Mặc định `24%` (Left) / `52%` (Player) / `24%` (Inspector) theo chiều ngang và `64%` (Top) / `36%` (Timeline) theo chiều dọc; tỉ lệ lưu trong `server_config.json` qua trường tùy chọn `editorPanelSizes` (giữ invariant zero `localStorage`), kèm thao tác `Reset layout` trong Editor Menu.
- **Left Panel & Catalogs:** Mở Editor Rail lên `56px` (icon `lucide` + nhãn ngắn); Media Bin tách 2 tầng rõ ràng; 6 Catalogs đổi category rail dọc `112px` thành thanh category pills cuộn ngang.
- **Full-Bleed Player & Multi-Lane Timeline:** Bỏ trần cứng `640×360` của Player Stage; video chính mặc định vào `Main Track 0`, audio vào `Audio Track`, text/sticker/overlay tự gán `Overlay Lane` không trùng thời gian khi thêm mới và tự tách làn hiển thị khi đọc `project_config.json` cũ mà không phá hợp đồng `segments[]` / `overlayClips[]` của backend FFmpeg export; cột `Track Header` rộng `168px` trên nền lane chìm (`well`).
- **Dashboard & Tools:** Áp dụng cùng thang xám trung tính + Lime cho Dashboard Start Screen (bỏ pill cầu vồng và hero `96px`, poster `16:9` có fallback icon), Voice Studio, Voice Clone (bỏ `<select>` chọn engine bị lặp), Footage Finder và Settings Modal.

## Các phương án đã cân nhắc

- **Giữ nguyên parity 1:1 giao diện CatCut 1.0.3 (ADR 0013 Mục 2):** Loại bỏ vì trực tiếp tạo ra bố cục chật cứng, lệch trục và hai phong cách thị giác xung đột dù đã vá lẻ từng lỗi.
- **Tự viết toàn bộ primitive bằng CSS thuần không dùng Tailwind/Radix:** Loại bỏ để tránh tự duy trì lại focus-trap, keyboard navigation, portal positioning và các biến thể control phức tạp của Dialog/Select/Popover/Tooltip.
- **Hỗ trợ đồng thời Dark + Light mode và bộ đổi 6 accent ngay đợt này:** Tạm hoãn để giữ phạm vi gọn và không nhân đôi chi phí kiểm thử visual baseline.

## Hệ quả

- **ADR 0013** vẫn giữ hiệu lực cho Mục 1 (cài đặt song song `MyCut` & `CatCut`), Mục 3 (các khác biệt có chủ đích như không thẻ Login, strict CSP, offline mặc định) và Mục 4 (5/6 catalog offline + `r2PublicDomain`); chỉ Mục 2 về parity giao diện 1:1 CatCut được thay thế bởi ADR này.
- `tests/packaged/packaged-artifacts.test.ts` cập nhật kiểm tra prefix file CSS theo cấu trúc đầu ra Tailwind v4 mới trong khi giữ nguyên toàn bộ kiểm tra JS lazy chunks, 7 fuses và `app.asar <= 10 MiB`.
- Các hợp đồng `data-testid`, i18n `en`/`vi`, backend HTTP/IPC và `project_config.json` được bảo toàn; chỉ cập nhật ảnh chụp E2E baseline mới (`1280×720`, `1440×900`, `1920×1080` + kiểm tra `1024×768`) và xóa test gắn với thành phần chủ động loại bỏ (pill cầu vồng, `<select>` engine lặp ở Voice Clone).
