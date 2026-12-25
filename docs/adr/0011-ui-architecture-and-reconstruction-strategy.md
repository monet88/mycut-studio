# ADR 0011: Kiến trúc UI đích — chiến lược port, CSS, state và i18n

- **Trạng thái:** Accepted (Mục 2 CSS và design tokens được thay thế bởi [ADR 0014](0014-studio-neutral-ui-and-tailwind-shadcn.md))
- **Ngày:** 2026-12-23
- **Ticket quyết định:** [Chốt kiến trúc UI đích: chiến lược port, CSS/design tokens, state và i18n](https://github.com/monet88/mycut-studio/issues/14)
- **Bằng chứng:** `prototype/ui-screen-prototype` (commit `7f0863b`), báo cáo `docs/wayfinder/prototypes/ui-screen-prototype.md`

## Bối cảnh

Prototype Dashboard/Home + Projects đã chứng minh toolchain ADR 0004 dùng được: React TSX, typecheck/build xanh và smoke Electron thật hoạt động. Chi phí chính không nằm ở JSX mà ở state/event, CSS precedence (CSS build 212 KB có nhiều `!important`), i18n trộn key map với chuỗi hard-code và hợp đồng boot/same-origin token. Bundle legacy còn khoảng 25–50 người-ngày UI (ước lượng thô, độ bất định cao); big-bang rewrite sẽ tạo rủi ro tích hợp rất lớn.

## Quyết định

### 1. Chiến lược port UI

- **Incremental screen-by-screen migration** từ bundle legacy; không big-bang rewrite.
- Thứ tự ưu tiên: (1) hoàn thiện Dashboard/Home + Projects thành production slice có API thật, modal, auth, i18n, test; (2) settings/project settings và các catalog/modal nhỏ; (3) Voice Studio/Voice Clone, Footage Finder; (4) editor/timeline/preview/WebGL/compositor/export sau cùng.
- Mỗi slice có định nghĩa “parity done”: danh sách hành vi, API/IPC contract, ảnh baseline, test logic/smoke, không còn import bundle legacy cho subtree đó; chỉ khi đó mới xoá code cũ của slice.
- Giữ nguyên bundle legacy và tên file hash/chunk trong giai đoạn chuyển tiếp; không đổi tên file hash khi chunk cũ còn được tham chiếu. Sai khác UX nhỏ có chủ đích (ví dụ menu không bị cắt) được phép nếu ghi vào parity matrix.

### 2. CSS và design tokens

- Dùng **CSS ngữ nghĩa viết tay + shared design tokens** trích từ build cũ, tổ chức theo feature (CSS Modules hoặc file CSS scope rõ ràng), không đưa Tailwind v4 trở lại toàn bộ renderer ở giai đoạn này.
- Không copy máy móc lớp Tailwind đã build mà không có theme/thứ tự; các rule `catcut-*`/`!important` chỉ tồn tại trong legacy bundle. Component mới dùng token và class ngữ nghĩa; nếu cần Tailwind sau này phải có ADR riêng sau khi đo lại.
- Lưu token màu/typography/spacing/radius/shadow vào `src/renderer/styles/tokens.css` (hoặc tương đương); screenshot baseline ở 1280, 1440, 1920 px cho các slice.

### 3. Kiến trúc state

- Chia domain slice: `projects`, `editor/timeline`, `voice`, `footage`, `settings/auth`, `ui` (modal/dialog stack).
- Dùng pure reducer/selector cho logic phức tạp (filter/sort/selection, timeline math); local React state cho UI tạm thời. Shared state dùng một store nhẹ (Zustand hoặc tương đương, pin phiên bản khi thêm dependency) theo domain, không thêm global `window.__*` mới.
- Modal/dialog stack do một `ui` slice/service sở hữu; component không tự mở/đóng ngoài service. Dữ liệu server đi qua client HTTP có type/schema (ADR 0010); không đưa token phiên vào renderer.
- Các debug hook hiện có (`window.__playheadStore`, ...) chỉ giữ tạm trong legacy, không phụ thuộc trong code mới.

### 4. i18n

- Tạo typed key registry trong `src/renderer/i18n` theo namespace; component mới không hard-code chuỗi UI. Giữ ngôn ngữ mặc định theo `__CATCUT_BOOT_PREFS__`/settings hiện tại.
- Bắt buộc test parity key `vi`/`en`, fallback rõ ràng khi thiếu key, lint/test chặn chuỗi UI hard-code trong TSX mới. Các chuỗi hiện có trong bundle legacy được port dần theo slice.

### 5. Mount chuyển tiếp và hợp đồng boot

- Renderer mới build vào `out/renderer`; backend phục vụ cùng origin. Giữ hợp đồng `index.html`: prefetch `/api/projects`, splash, `window.__CATCUT_BOOT_PREFS__` và cơ chế main inject `x-catcut-session`.
- Chuyển từng route/tab bằng **feature flag nội bộ** (cấu hình dev/build, không phải toggle người dùng) với legacy fallback; chỉ cắt legacy của slice sau khi test/parity đạt. Có error boundary và đường quay lại legacy khi lỗi.
- Tách CSP dev/production: production siết `connect-src` về backend localhost; chỉ nới `unsafe-inline`/`ws:` nếu Vite production thực sự cần và ghi lý do.

### 6. Parity, hiệu năng và phạm vi

- Mỗi slice có Playwright smoke + screenshot baseline tại các kích thước trên và test hành vi/contract; không đánh dấu parity khi chưa có bằng chứng.
- Lazy-load màn hình/modal/catalog/editor nặng; đo bundle raw/gzip theo slice và ghi vào parity matrix. Mục tiêu ban đầu: không để JS khởi động của route mới vượt quá 10% baseline legacy cùng route nếu không có quyết định; tối ưu thumbnail/boot prefetch/cache ảnh sau khi có số đo thực.
- Prototype là bằng chứng khả thi, không promote trực tiếp production: slice production phải viết lại có test, nối API thật, xử lý loading/error/empty/auth.

## Hệ quả

- UI được thay dần theo slice, app luôn có bản chạy được và dễ rollback; chi phí ước lượng 25–50 người-ngày cho toàn bộ UI là ước lượng thô, cần theo dõi theo từng slice.
- Design system hình thành từ token/CSS ngữ nghĩa, giảm rủi ro precedence của Tailwind build; đổi sang Tailwind sau này cần quyết định mới.
- Typed state/i18n/contracts tăng công dựng nền nhưng giảm bug khi port editor và giúp CI kiểm chứng parity.
