# ADR 0007: Chiến lược test, fixtures và parity CI Windows

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-23
- **Ticket quyết định:** [Chốt chiến lược test, fixtures và ma trận parity trong CI Windows](https://github.com/monet88/mycut-studio/issues/9)
- **Liên quan:** [ADR 0004](0004-build-toolchain-workspace-packaging.md), [ADR 0005](0005-module-architecture-main-preload-backend.md), `research/parity-baseline`

## Bối cảnh

Định nghĩa hoàn thành đòi hỏi CI Windows xanh, test tự động cho core, smoke UI, ma trận parity và tương thích project CatCut cũ. Nghiên cứu parity cho thấy phần lớn tính năng shipped mới ở mức A-U (chưa được nghiệm thu E2E); nhiều tính năng phụ thuộc mạng, model nặng, GPU hoặc OAuth; backend là bundle 111k dòng cần characterization tests trước khi tách. Hosted CI không có GPU và không đại diện pipeline export thật.

## Quyết định

### 1. Các tầng kiểm thử

- **Static gate:** `pnpm typecheck`, build electron-vite + esbuild backend, kiểm tra bundle/import và artifact path.
- **Unit test (Vitest, môi trường node):** logic thuần trong `src/shared`, parser/validator, module main/backend đã tách, FFmpeg command builders, tính toán timeline/export.
- **Integration test (Vitest):** route backend qua HTTP/supertest trong tiến trình hoặc tiến trình con; IPC contract; đọc/ghi project; settings; auth 403/200; utility-process bootstrap nếu chạy được trên Windows CI.
- **Characterization test cho bundle legacy:** snapshot 177 đăng ký route (165 `/api` + 12 static GET, 155 unique path), danh sách 29 kênh IPC/11 method invoke, error shape `{ error }`, default `project_config.json`, và luật chống xoá timeline. Dùng để canh hành vi khi tách Giai đoạn 0.
- **UI smoke (Playwright `_electron`):** khởi chạy app unpacked/packaged với `LOCALAPPDATA`/`APPDATA` trỏ thư mục tạm, kiểm tra boot, Dashboard render, `window.catcut`/`electronAPI`, API `/api/system/paths`, tạo project và ghi `project_config.json`. Có thể chạy với bản packaged vì ADR 0004 giữ `EnableNodeCliInspectArguments: true`.
- **Component test UI:** Vitest + jsdom cho các component TSX đã port (bắt đầu từ prototype UI); không cố test trực tiếp bundle minified.
- **Native/export test:** unit test cho builder; integration export một clip tổng hợp nhỏ với FFmpeg nếu runner hỗ trợ; test GPU/encoder thật, model AI/Whisper/TTS nặng, OAuth, YouTube/network và updater được gate sau biến môi trường rõ ràng (ví dụ `CATCUT_E2E_HEAVY=1`) hoặc chạy nightly/manual. Dịch vụ ngoài phải được mock/fake ở CI mặc định; không đánh dấu đã kiểm chứng nếu chỉ mock.

### 2. Fixtures và dữ liệu kiểm thử

- Thư mục `tests/fixtures/projects/` chứa các `project_config.json` tối thiểu, được sanitize (không chứa dữ liệu người dùng thật/đường dẫn tuyệt đối riêng tư):
  - project mặc định rỗng;
  - project có `segments`, `overlayClips`, `mediaAssets`, `duration`, `exportOptions`;
  - project nhiều `timelines`;
  - project có `importedSubtitles`;
  - project cũ thiếu field mới/field lạ để test tương thích tiến/lùi.
- Media test là file tổng hợp nhỏ sinh bằng FFmpeg trong CI hoặc fixture vài chục KB, không dùng video thật của người dùng; đường dẫn media trong fixture phải được resolve theo thư mục test tạm.
- Không đưa model, runtime Python, FFmpeg binary hoặc dữ liệu `.data` thật vào Git. CI cache native/model theo hash manifest (ADR 0006).
- Golden snapshot/lưu ý: ảnh chụp UI chỉ dùng cho màn hình đã ổn định, tránh snapshot toàn trang dễ flaky do font/thời gian/mạng; ưu tiên accessible role/text/assert DOM và request.

### 3. Ma trận parity

- Duy trì một tài liệu/issue matrix (nguồn ban đầu: `research/parity-baseline`) liệt kê từng chức năng A-S/A-U, tiêu chí nghiệm thu, test tự động/manual tương ứng, trạng thái và bằng chứng.
- Chỉ đánh dấu một tính năng “parity” khi có bằng chứng chạy thật hoặc test pass tương ứng; các tính năng B/C/X (“ẩn”, placeholder, “Sắp ra mắt”) nằm ngoài baseline và được ghi rõ.
- Mỗi thay đổi lớn phải cập nhật matrix hoặc thêm test trước khi coi là hoàn thành; issue/PR có thể tham chiếu hàng matrix.

### 4. CI Windows và gate

- GitHub Actions runner `windows-2025`, dùng pnpm theo ADR 0004; cache pnpm store và artifact native/model theo hash manifest.
- Thứ tự job mặc định: checkout → cài dependency (có native cần thiết) → `typecheck` → unit/integration → build → UI smoke Playwright (khi môi trường CI cho phép) → upload artifact/test report. Build và test phải độc lập với dữ liệu người dùng thật, chạy với `LOCALAPPDATA`/`APPDATA` cô lập.
- Các bước nặng (export GPU, model TTS/Whisper, OAuth, YouTube/updater) không chặn PR mặc định nhưng phải có job nightly/manual và checklist trong `docs/TESTING.md`; nếu lâu dài muốn gate, cần runner có GPU/dịch vụ test riêng.
- Không bật code signing trong CI giai đoạn này; artifact test có thể unsigned.

## Hệ quả

- PR/commit có cổng kiểm tra tự động rõ ràng và không bị flaky bởi dịch vụ ngoài; phần chưa test được ghi minh bạch trong parity matrix thay vì tuyên bố sai.
- Characterization tests bảo vệ hành vi trong lúc tách backend/main; fixture project cũ bảo vệ tương thích dữ liệu.
- CI sẽ cần thời gian đầu tư cho môi trường Electron headless và cache artifact native; nếu chạy Playwright trên runner không có desktop session gặp lỗi, fallback là test unpacked/dev và bổ sung self-hosted runner sau, nhưng phải giữ ít nhất một smoke UI chạy được trên Windows.
- Các phần A-U chưa có test thật tiếp tục là nợ parity được theo dõi, không bị đánh dấu hoàn thành sớm.
