# ADR 0014: Studio Neutral Dark UI Architecture (Tailwind CSS v4, shadcn/ui & Resizable Workspace)

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-25
- **Spec cha:** [Phase 8 — Studio Neutral Dark UI Redesign (#86)](https://github.com/monet88/mycut-studio/issues/86)
- **Thay thế một phần:** Mục 2 (*CSS và design tokens*) của [ADR 0011](0011-ui-architecture-and-reconstruction-strategy.md) và Mục 2 (*Chính sách Parity 1:1 giao diện CatCut 1.0.3*) của [ADR 0013](0013-mycut-parity-and-offline-catalogs.md)
- **Liên quan:** ADR 0004, ADR 0009, ADR 0010, ADR 0011, ADR 0012, ADR 0013

## Bối cảnh

Sau Phase 7, MyCut đã đạt đủ tính năng lõi, 6 catalog offline và toàn bộ backend/IPC chạy ổn định trên TypeScript/React 19. Tuy nhiên kiểm tra thực tế trên ảnh chụp `1280×720`, `1440×900`, `1920×1080` và mã CSS cho thấy việc bám sát giao diện CatCut 1.0.3 theo Mục 2 của ADR 0013 kéo theo nhiều điểm nghẽn cấu trúc:

- Khung Editor khóa cứng tỉ lệ `31% / 1fr / 31%` không kéo co giãn được, ép Player còn `38%` và kìm sân khấu tối đa `640×360` ngay cả trên màn hình 1080p; Timeline khóa chiều cao cố định bỏ trống ~50% diện tích.
- Lệch trục và đè khung trên nhiều màn hình: Media Bin rỗng mất header `36px` làm lệch hàng trên; ô tìm kiếm Media Bin bị nén còn `68px`; tên track Timeline bị cắt còn `Ov...`/`Mai...`/`Au...`; clip trùng `trackIndex` đè chữ lên nhau; mọi `ScrubSlider` trong Inspector in lặp giá trị 2 lần; Settings có `<select>` chìm màu trên nền panel và đảo thứ tự `[Save] [Cancel]`.
- Hai ngôn ngữ thị giác xung đột (glassmorphism + pill cầu vồng + hero cyan `96px` trên Dashboard/Voice/Footage/Catalogs vs nền phẳng tối trong Editor), hơn 270 mã màu hex cứng bỏ qua `tokens.css`, 6 kiểu tab/popover và 9 chiều cao nút không đồng nhất.

## Quyết định

### 1. Hệ thẩm mỹ **Studio Neutral Dark** (học sạch thiết kế từ `jub0t/Concat`)

- `jub0t/Concat` sử dụng giấy phép AGPL-3.0/dual-license và viết bằng Rust/Slint nên MyCut **tuyệt đối không sao chép mã nguồn, file `.slint`, shader, SVG, icon hay thư mục `assets/`**, chỉ áp dụng clean-room các nguyên tắc bố cục, thang màu và tương tác desktop:
  - **Dark-only trên thang xám trung tính** (không ám xanh/teal) để hình ảnh video và mã màu clip làm chủ thể: `page #0e0e10` < `well #19191b` < `panel #212123` < `raised #2b2b2e` < `field #323235` < `field-hover #3b3b3e` < `field-active #46464a`, đường chia white-alpha `rgba(255, 255, 255, 0.10)` / `0.20`.
  - **Accent duy nhất — Lime `#cbf53f`** (hover `#d9ff63`, soft `#cbf53f33`, chữ tối `#15220a` đạt tương phản WCAG > 13:1).
  - **5 cặp màu Media Kind đồng bộ** giữa thẻ trong Media Bin và clip trên Timeline (Video, Audio, Image, Text, Sticker/Effect).
  - **Pane nổi không viền** ngăn bằng rãnh `8px` và **Splitter** ẩn chỉ sáng vạch Lime `2px` khi hover/kéo; **Pane Header đồng nhất `44px`** (có hairline đáy chạy hết chiều rộng) xuyên suốt cả 3 pane hàng trên kể cả khi Media Bin rỗng.
  - **Chuẩn hóa 2 cỡ control:** `28px` (dense trong Editor/Inspector/Timeline) và `32px` (standard trong Dashboard/Modals); toàn bộ Dialog thống nhất viền hairline `rgba(255, 255, 255, 0.12)` và thứ tự nút footer **`[Cancel] [Primary]`**.

### 2. Kiến trúc Frontend React (tham khảo `OpenCut-app/opencut-classic`, giấy phép MIT)

- Áp dụng **Tailwind CSS v4** (`@tailwindcss/vite`) + các gói **Radix riêng lẻ** (`@radix-ui/react-{dialog,select,popover,tooltip,slider,switch,tabs,slot}`, không cài gói gộp `radix-ui` và không dùng `@radix-ui/react-scroll-area` để tránh `display: table; min-width: 100%` làm vỡ ellipsis trong pane hẹp — dùng CSS scrollbar thuần) + **`react-resizable-panels@^2.1.7`** (tránh v4 đổi mặc định số sang `px` và nhúng `localStorage`) + **`lucide-react`** + `clsx` / `tailwind-merge` / `class-variance-authority`.
- Xây từng file primitive riêng trong `src/renderer/src/ui/` (`Button`, `Select`, `Slider`, `NumberField` kéo scrub, `Switch`, `Tabs`, `SegmentedControl`, `Dialog`, `Popover`, `Tooltip`, `Resizable`, `cn`), **không tạo barrel `src/renderer/src/ui/index.ts`** để bảo toàn tree-shaking; toàn bộ chuỗi trợ năng (`aria-label`, nhãn đóng dialog) phải lấy qua i18n (`en`/`vi`), cấm chuỗi TSX hard-code và cấm `!important` (kể cả modifier `!` của Tailwind) trong CSS của Player/Timeline.
- Toàn bộ thư viện UI đặt trong **`devDependencies`** để Vite đóng gói tĩnh vào `out/renderer/v2-assets/`, giữ nguyên `dependencies: {}`, cập nhật snapshot `devDependencies` tại `tests/scaffold/staged-runtime.test.ts` và giữ `0` `node_modules` trong `app.asar` (ADR 0004).
- Bọc các rule reset phần tử cũ trong `src/renderer/src/styles/base.css` bằng `@layer base` để `@layer utilities` của Tailwind v4 luôn thắng thứ tự cascade; giữ strict per-response nonce CSP (`script-src 'self' 'nonce-...'`, `style-src 'self' 'unsafe-inline'`), thứ tự khởi tạo tĩnh `z.config({ jitless: true })`, ngân sách bundle (`/` JS gzip `<= 260 KiB`, `EditorShell` JS gzip `<= 200 KiB`, `app.asar <= 10 MiB`), chỉ import `react-resizable-panels` trong lazy chunk `EditorShell`, và bổ sung polyfill `ResizeObserver` + `Element.prototype.scrollIntoView` trong `tests/renderer/setup.ts`.

### 3. Bố cục Workspace, Multi-Lane Timeline & Dashboard thống nhất

- **Resizable Workspace:** Mặc định `24%` (Left) / `52%` (Player) / `24%` (Inspector) theo chiều ngang và `64%` (Top) / `36%` (Timeline) theo chiều dọc; tỉ lệ lưu trong `server_config.json` qua trường tùy chọn `editorPanelSizes` (đi qua allowlist `POST /api/settings` chỉ ghi khi thả chuột, `maskSettings()`, `reset()`, chỉ xóa `r2Catalog` cache khi `r2PublicDomain` thay đổi, và bơm sẵn qua `window.__CATCUT_BOOT_PREFS__` để không nháy khung khi mount — giữ invariant zero `localStorage`), kèm thao tác `Reset layout` (`editorPanelSizes: null`) trong Editor Menu.
- **Left Panel & Catalogs:** Mở Editor Rail lên `56px` giữ nguyên đủ cả **8 tab** (`media`, `text`, `stickers`, `audio`, `effects`, `transitions`, `captions`, `filters` với icon `lucide` + nhãn ngắn); Media Bin tách 2 tầng rõ ràng; các Catalog đổi category rail dọc `112px` thành thanh category pills cuộn ngang.
- **Full-Bleed Player & Multi-Lane Timeline:** Bỏ trần cứng `640×360` của Player Stage và dùng `ResizeObserver` theo khung `.ep-viewport`; giữ nguyên hợp đồng wire `trackIndex` tương thích ngược (**`trackIndex === 1`** là `Main Track`, **`>= 2`** là `Overlay Lane`, **`<= 0`** mặc định `-1` là `Audio Track`), sửa `handleAddMediaToTimeline` gán rõ `trackIndex` (`1` cho video/ảnh, `-1` cho audio), tự cấp làn `>= 2` không trùng thời gian cho overlay mới, gom các clip cũ trùng `trackIndex` thành các sub-row hiển thị `(trackIndex, subLane)` dùng chung một `Track Header` `168px` trên nền lane chìm (`well`), sắp thứ tự z-order của Player/compositor tăng dần theo `(trackIndex, subLane)`, và chặn phím tắt global của Timeline khi popover/listbox Radix đang mở.
- **Dashboard & Tools:** Áp dụng cùng thang xám trung tính + Lime (cùng nền splash `#0e0e10`) cho Dashboard Start Screen (bỏ pill cầu vồng và hero `96px`, poster `16:9` có fallback icon), Voice Studio, Voice Clone (bỏ `<select>` chọn engine bị lặp), Footage Finder và Settings Modal; giữ nguyên cấu trúc section gập mở `aria-expanded` của `ExportModalShell`.

## Các phương án đã cân nhắc

- **Giữ nguyên parity 1:1 giao diện CatCut 1.0.3 (ADR 0013 Mục 2):** Loại bỏ vì trực tiếp tạo ra bố cục chật cứng, lệch trục và hai phong cách thị giác xung đột dù đã vá lẻ từng lỗi.
- **Tự viết toàn bộ primitive bằng CSS thuần không dùng Tailwind/Radix:** Loại bỏ để tránh tự duy trì lại focus-trap, keyboard navigation, portal positioning và các biến thể control phức tạp của Dialog/Select/Popover/Tooltip.
- **Hỗ trợ đồng thời Dark + Light mode và bộ đổi 6 accent ngay đợt này:** Tạm hoãn để giữ phạm vi gọn và không nhân đôi chi phí kiểm thử visual baseline.

## Hệ quả

- **ADR 0011** giữ nguyên hiệu lực các mục chiến lược port, state, i18n, boot contract và hiệu năng; chỉ Mục 2 về CSS/Tailwind được thay thế bởi ADR này. **ADR 0013** giữ nguyên hiệu lực cho Mục 1 (cài đặt song song `MyCut` & `CatCut`), Mục 3 (các khác biệt có chủ đích như không thẻ Login, strict CSP, offline mặc định) và Mục 4 (5/6 catalog offline + `r2PublicDomain`); chỉ Mục 2 về parity giao diện 1:1 CatCut được thay thế bởi ADR này.
- `tests/packaged/packaged-artifacts.test.ts` cập nhật kiểm tra `REQUIRED_UI_NEXT_CSS_PREFIXES` ngay tại ticket xóa từng stylesheet feature cũ trong khi giữ nguyên toàn bộ kiểm tra JS lazy chunks, 7 fuses và `app.asar <= 10 MiB`.
- Các hợp đồng `data-testid`, i18n `en`/`vi`, backend HTTP/IPC và `project_config.json` được bảo toàn; các bài test Vitest/Playwright bám trực tiếp DOM gốc (`<select>`, `<input>`, `.modal-backdrop` trong container) được chuyển sang hợp đồng Radix/ARIA tương ứng, mỗi ticket thay đổi giao diện màn hình nào sẽ cập nhật ngay baseline E2E màn hình đó (`1280×720`, `1440×900`, `1920×1080` + kiểm tra `1024×768`) và xóa test gắn với thành phần chủ động loại bỏ (pill cầu vồng, `<select>` engine lặp ở Voice Clone).
