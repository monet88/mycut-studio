# CatCut 1.0.3 — reconstructed source

Mã nguồn CatCut 1.0.3 đã bóc từ `app.asar`, giải mã obfuscation cho main/backend, format lại UI Vite và dựng thành bản chạy được.

## Cấu trúc

- `src/main/main.cjs` — main process Electron đã giải mã, dễ đọc.
- `src/preload/preload.cjs` — cầu nối contextBridge giữa main và renderer.
- `src/backend/server.cjs` — backend Express bundle đã giải mã, dễ đọc.
- `catcut-clone/` — bản phát triển chạy được: mã UI trong `dist/`; `dist-electron/` và `dist-server/` được `run.cmd` tự đồng bộ từ `src/` trước khi chạy.
- `catcut-portable/` — bản packaged cục bộ, không đưa vào git.
- `extracted/` — bản bóc nguyên trạng từ `app.asar` gốc để đối chiếu.
- `tools/` — script bóc asar, giải mã chuỗi, đóng gói asar và rebuild portable.
- `docs/` — tài liệu phát triển: kiến trúc, quy trình, hợp đồng dữ liệu/IPC, bản đồ UI, testing, native runtime và ADR.
- `ANALYSIS.md` — hồ sơ reverse ban đầu, kiểm chứng và giới hạn.
- `API-MAP.md` — danh mục 156 route `/api/*` của backend.

## Tài liệu

- [Kiến trúc runtime](docs/ARCHITECTURE.md) — sơ đồ process, luồng boot, xác thực, đường dẫn dev/packaged, hot-update, build.
- [Sổ tay phát triển](docs/DEVELOPMENT.md) — chạy dev, sửa UI/main/backend, thêm API/IPC/project field, đóng gói và bẫy thường gặp.
- [Định dạng project & timeline](docs/contracts/project-format.md) — `project_config.json`, `mediaAssets`, `segments`/`overlayClips`, luật save và export.
- [Hợp đồng IPC/preload](docs/contracts/ipc.md) — toàn bộ kênh, tham số, giá trị trả về và quy tắc bảo mật.
- [Bản đồ UI](docs/UI-MAP.md) — chunk, route, component và API chính trong bundle React đã format.
- [Kiểm chứng & smoke test](docs/TESTING.md) — checklist thủ công, CDP, portable và phần chưa test.
- [Native runtime](docs/NATIVE-RUNTIME.md) — FFmpeg, Python `.pyd`, model TTS/Whisper và cách tải/debug.
- [Thuật ngữ](GLOSSARY.md) và [các ADR](docs/adr/0001-canonical-source-layout.md).
- Quy ước cho agent: [AGENTS.md](AGENTS.md) và [docs/agents/](docs/agents/issue-tracker.md).

## Chạy bản dev

```powershell
catcut-clone\run.cmd
```

Launcher dùng Electron 45.5.0 chính thức trong `catcut-clone\runtime`, xoá `ELECTRON_RUN_AS_NODE` nếu có và cô lập dữ liệu vào `catcut-clone\.data`. Thêm `-SharedData` để dùng chung `%LOCALAPPDATA%\CatCut`.

Các thư mục runtime/binary lớn (`catcut-clone\runtime`, `catcut-clone\bin`, `catcut-portable`, `build`, bộ cài) được gitignore nhưng vẫn còn trong workspace local này. Trên máy mới, cần copy `bin` từ bản cài CatCut 1.0.3 và giải nén Electron 45.5.0 chính thức vào `catcut-clone\runtime`.

## Sửa mã và đóng gói lại

- Sửa `src/main/main.cjs`, `src/preload/preload.cjs` hoặc `src/backend/server.cjs`; sửa trực tiếp `catcut-clone\dist` cho UI.
- `catcut-clone\run.cmd` tự copy ba file trong `src` vào layout runtime trước khi khởi động.
- Sau khi sửa, cập nhật bản portable:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\build-portable.ps1
catcut-portable\run-portable.cmd
```

## Trạng thái đã kiểm chứng

Bản dev và portable đều boot trên Electron 45.5.0 / Chromium 156 / Node 24.22.3; Dashboard render, IPC bridge hoạt động, backend trả 200 và tạo project được ghi xuống đĩa trong vùng dữ liệu cô lập. Chi tiết xem `ANALYSIS.md`.
