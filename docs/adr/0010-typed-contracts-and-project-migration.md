# ADR 0010: Hợp đồng dữ liệu typed và migration project

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-23
- **Ticket quyết định:** [Chốt hợp đồng dữ liệu typed và chính sách migration project cũ](https://github.com/monet88/mycut-studio/issues/13)
- **Liên quan:** [ADR 0005](0005-module-architecture-main-preload-backend.md), [ADR 0007](0007-testing-fixtures-parity-ci.md), `docs/contracts/project-format.md`, `docs/contracts/ipc.md`

## Bối cảnh

Mã gốc đã mất TypeScript type/JSON Schema; backend JS không validate chặt một số payload và merge shallow `project_config.json`. Người dùng có thể có project cũ với field thiếu, field mới hoặc field riêng của tính năng. Trong lúc tách module cần một nguồn type/schema chung giữa main, preload, renderer và backend, đồng thời không làm hỏng dữ liệu hiện có.

## Quyết định

### 1. Nguồn hợp đồng

- `src/shared/contracts` là nguồn sự thật duy nhất cho domain type, hằng số IPC/route và schema vào/ra. Chia tối thiểu: `domain/` (Project, MediaAsset, Segment, OverlayClip, Timeline, ExportOptions, Settings), `ipc/`, `http/`, `validation/`.
- Type được viết tay/duy trì từ hành vi đã ghi trong `docs/contracts/*` và code, không sinh tự động từ bundle minified.
- Dùng **Zod** (phiên bản pin trong lockfile tại thời điểm implementation; tham khảo docs hiện hành khi thêm dependency) cho schema runtime của các boundary quan trọng. Type có thể suy ra từ schema hoặc khai báo song song và kiểm tra bằng test; tránh hai nguồn lệch nhau.
- Không bắt buộc phủ type toàn bộ 155 API legacy ngay lập tức. Mọi module mới/tách ra phải có contract; route legacy được thêm dần khi chạm tới hoặc khi viết characterization tests.

### 2. Biên validate và xử lý field lạ

- Validate tại biên không tin cậy: HTTP body/query/params, IPC argument/result ở main, nội dung `project_config.json`/settings/file JSON đọc từ đĩa, dữ liệu import ZIP. Internal module tin nhau sau khi đã parse.
- **Không xoá field lạ**: object đọc từ đĩa hoặc client phải giữ unknown keys (passthrough hoặc merge với bản gốc) để không làm mất field của tính năng khác/tương lai. Chỉ default các field thiếu theo đúng hành vi backend hiện tại (`duration: 0`, `segments: []`, `overlayClips: []`, ... trong `project-format.md`).
- Field lõi sai kiểu/không hợp lệ phải trả lỗi rõ ràng ở route tương ứng hoặc fallback an toàn đã ghi trong contract; không âm thầm ghi đè dữ liệu tốt bằng giá trị mặc định.
- Schema IPC/HTTP giữ nguyên tên kênh/route, shape response thành công và error `{ error: string }`; chỉ thêm field optional tương thích ngược. Thay đổi breaking cần ADR/version mới.

### 3. Tương thích và migration `project_config.json`

- Giữ nguyên tên, kiểu và ngữ nghĩa các field hiện có; không đổi cấu trúc lưu `segments`, `overlayClips`, `mediaAssets`, `timelines` trong effort này.
- Bản ghi mới có thể thêm **optional `schemaVersion: 1`**; bản cũ thiếu field được coi là legacy (v0) và được normalize trong bộ nhớ. Không bắt buộc phải ghi lại file khi chỉ đọc.
- Migration là các hàm thuần, có version, ví dụ `migrations/0000-legacy.ts` → `0001.ts`; chỉ chạy khi cần/ghi, idempotent, không mất field lạ. Khi lưu, backend hiện có vẫn áp dụng luật chống xoá timeline (`allowEmptyTimeline`) và đồng bộ subtitle/cover; các hành vi này phải được giữ nguyên và test.
- Không đọc/ghi file người dùng thật trong test; dùng fixtures sanitize ở ADR 0007. Project cũ phải mở được, round-trip `load → save → load` không mất dữ liệu và không tự bật cờ không mong muốn.

### 4. Kiểm thử

- Test type/unit cho schema, default, field lạ, field sai kiểu; test round-trip project legacy, project nhiều timelines, `importedSubtitles`, `mediaAssets` và luật chống xoá timeline.
- Test contract IPC/HTTP cho các module tách mới; snapshot route/IPC tổng thể tiếp tục được duy trì theo ADR 0007.
- Fixture/golden file dùng để phát hiện thay đổi format ngoài ý muốn; khi cố ý đổi schema phải cập nhật ADR/migration và fixture.

## Hệ quả

- Các module mới có type an toàn và validate nhất quán; renderer/main/backend dùng chung định nghĩa, giảm lỗi payload thủ công.
- Project CatCut cũ vẫn đọc được; field lạ được bảo toàn, migration có thể kiểm chứng và không phá hành vi đang có.
- Thêm dependency Zod vào build (được bundle, không ship `node_modules`); đội phát triển phải cập nhật contract khi thêm/sửa payload thay vì chỉ sửa một phía.
