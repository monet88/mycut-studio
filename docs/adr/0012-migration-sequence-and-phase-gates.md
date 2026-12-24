# ADR 0012: Trình tự migration theo phase và tiêu chí chuyển giao

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-23
- **Ticket quyết định:** [Chốt trình tự migration theo phase và tiêu chí chuyển giao](https://github.com/monet88/mycut-studio/issues/15)
- **Liên quan:** ADR 0004–0011, `research/parity-baseline`

## Bối cảnh

Map đã chốt toolchain, kiến trúc module, native assets, testing, typed contracts, prototype UI và chiến lược UI. Cần một trình tự migration rõ ràng để các quyết định trên được thực thi theo từng phase có thể kiểm chứng, không tách rời khỏi parity và không tạo big-bang rủi ro.

## Trình tự phase

### Phase 0 — Nền buildable

- Dựng scaffold theo ADR 0004/0005: root package pnpm, electron-vite/esbuild, `src/{main,preload,renderer,backend,shared}`, copy backend legacy + UI bundle legacy thành asset build được, bootstrap FFmpeg/native/model theo ADR 0006, contracts skeleton, characterization tests + CI theo ADR 0007/0010.
- **Ra:** từ Windows sạch (Node/pnpm + mạng) `pnpm install`, `pnpm build` chạy app legacy; lệnh test/typecheck/CI nền xanh; 177 đăng ký route/29 kênh IPC/fixture project cũ được snapshot.

### Phase 1 — Main, preload và hợp đồng IPC

- Tách main theo ADR 0005 (HotUpdater → bootstrap/paths/logging → backend supervisor → window → IPC/lifecycle); preload tách module + `index.d.ts`; typed IPC schema theo ADR 0010; giữ backend legacy.
- **Ra:** main/preload test + smoke Electron; không đổi hành vi IPC/window/security; packaged build với fuse/ASAR integrity theo ADR 0004 chạy được.

### Phase 2 — Backend lõi, project/media và jobs

- Tách backend theo thứ tự ADR 0005: contracts → vendor extraction → core/platform/runtime → media/projects/settings/export runner → router vệ tinh; giữ route/response/error shape.
- **Ra:** unit/integration test cho module tách; project fixture round-trip; route characterization và luật chống xoá timeline xanh; các route legacy chưa tách tiếp tục chạy đan xen mà không đổi hành vi.

### Phase 3 — UI foundation và Dashboard production slice

- Dựng token CSS, state domain, typed i18n, feature flag/mount và HTTP client theo ADR 0011; hoàn thiện Dashboard/Home + Projects production (API thật, modal, auth, thumbnail, loading/error/empty, test, screenshot baseline).
- **Ra:** Playwright smoke + screenshot baseline; parity checklist Dashboard đạt; gỡ legacy fallback cho Dashboard. Đây là mốc đầu tiên thay thế một màn hình người dùng thật.

### Phase 4 — Các màn hình/catalog/modal còn lại

- Port settings/project settings, catalog/effects/stickers/transitions/audio panels, crop/replace/reverse/export/captions modal, rồi Voice Studio/Voice Clone và Footage Finder; mỗi slice theo ADR 0011.
- **Ra:** mỗi slice có test/parity/evidence riêng, xoá legacy tương ứng sau khi đạt; không đổi contract backend/API.

### Phase 5 — Editor, timeline, preview/compositor và export

- Port editor/timeline/keyframes/masks/overlay/text/audio, preview/GPU compositor, export UI + các route export/STT/TTS/AI còn lại, native wrapper theo ADR 0006; xử lý các known limitations (mask export giữ hành vi ADR 0008; telemetry tắt mặc định ADR 0009).
- **Ra:** parity matrix đầy đủ A-S/A-U (B/C/X ngoài baseline); test core/UI smoke/export tổng hợp nhỏ; các phần nặng có bằng chứng manual/nightly được ghi rõ.

### Phase 6 — Release hardening

- Hoàn thiện electron-builder NSIS per-user + zip, updater R2 full-package/rollback, bootstrap native/model pinned, CI/release artifacts, performance/bundle budget, security/fuse/CSP, tài liệu vận hành và handoff.
- **Ra (định nghĩa hoàn thành):** build sạch từ Windows x64 với Node/pnpm + mạng tạo installer/zip chạy được; CI Windows xanh với test/typecheck/smoke; parity matrix được duyệt; project CatCut cũ mở/round-trip không mất dữ liệu; các ngoại lệ/known limitations được ghi rõ.

## Quy tắc gate và thứ tự

- Không bắt đầu một phase khi exit criteria của phase phụ thuộc chưa đạt, trừ khi có quyết định phạm vi mới ghi ADR; có thể làm song song phần backend/UI độc lập sau Phase 2 nếu contract đã chốt và feature flag/rollback an toàn.
- Mỗi phase/PR phải: giữ build xanh, cập nhật parity matrix/bằng chứng, không làm hỏng fixture project cũ hoặc 177 route/29 IPC contract nếu chưa có test thay thế.
- Không xoá code legacy cho đến khi slice/module tương ứng đạt parity và test; không đánh dấu “done” cho tính năng chưa có bằng chứng thực (A-U).
- Các thay đổi kiến trúc ngoài ADR hiện có (Tailwind toàn cục, electron-updater, đổi stack, mở nguồn/public) cần ADR mới; các known limitation mask/telemetry phải nằm trong parity matrix.
- Ước lượng effort (UI 25–50 người-ngày, backend nhiều phase) chỉ là dự báo thô để lập kế hoạch; sau mỗi phase cập nhật lại.

## Hệ quả

- Map Wayfinder đã đủ rõ để bàn giao sang thực thi: công việc đầu tiên là Phase 0 (scaffold buildable), không phải viết lại toàn bộ app trong một lần.
- Mỗi phase tạo giá trị chạy được và bằng chứng kiểm chứng; rủi ro được cô lập theo module/màn hình.
- Việc triển khai thực tế sẽ cần các issue/PR implementation riêng (không phải ticket quyết định của Wayfinder) và cập nhật map/ADR khi có thay đổi lớn.
