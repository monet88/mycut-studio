# ADR 0001: Canonical source layout

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-23
- **Liên quan:** `README.md`, `docs/DEVELOPMENT.md`, `.gitignore`, `catcut-clone/run.ps1`, `tools/build-portable.ps1`

## Bối cảnh

CatCut ban đầu không có mã nguồn gốc dạng module. Main process, preload và backend được bóc thành các file JS đã giải mã và format; UI là Vite bundle build sẵn không có source map gốc. Trong lúc dựng bản chạy được, các file dễ đọc bị nhân đôi giữa `src/` và layout runtime `catcut-clone/dist-electron/`, `catcut-clone/dist-server/`. Nếu cả hai cùng được track, rất dễ sửa nhầm bản copy hoặc để chúng lệch nhau.

## Quyết định

- Main canonical: `src/main/main.cjs`.
- Preload canonical: `src/preload/preload.cjs`.
- Backend canonical: `src/backend/server.cjs`.
- UI canonical: `catcut-clone/dist/**` (bundle đã format; không có mã nguồn TS/TSX gốc để dựng lại bằng compiler).
- `catcut-clone/dist-electron/*.cjs` và `catcut-clone/dist-server/server.cjs` là file sinh tự động, bị gitignore. `catcut-clone/run.ps1` copy chúng từ `src/` mỗi lần chạy. `tools/build-portable.ps1` đọc trực tiếp từ `src/` và `catcut-clone/dist/`.
- Các thư mục runtime nặng (`catcut-clone/runtime`, `catcut-clone/bin`, `catcut-portable`, `build`, installer) không đưa vào git; môi trường phát triển local giữ lại để chạy.

## Hệ quả

- Chỉ cần sửa một nơi cho mỗi thành phần; `git status` không còn các bản copy sinh tự động.
- Repo nhẹ hơn khoảng 10 MB phần JS trùng lặp và không kéo theo hàng trăm MB runtime.
- `run.cmd` phải copy lại ba file trước khi khởi động Electron; đây là bước bắt buộc để phiên bản mới có hiệu lực.
- Một máy mới cần tự cung cấp runtime Electron và `bin` trước khi chạy dev; không thể coi repo git là bản portable hoàn chỉnh.
- Khi format lại UI hoặc đổi tên file hash, phải cập nhật tham chiếu trong `index.html`/`__vite__mapDeps`; không có build pipeline UI từ nguồn.
