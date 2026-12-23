# Phát triển CatCut 1.0.3

Sổ tay thao tác hằng ngày cho repo đã dựng lại. Kiến trúc tổng quát nằm ở [ARCHITECTURE.md](ARCHITECTURE.md), danh sách route ở [API-MAP.md](../API-MAP.md), vị trí code UI ở [UI-MAP.md](UI-MAP.md).

## 1. Cần có gì trên máy

- Windows 10/11 x64, PowerShell, Node.js (repo hiện dùng `node` v24.22.3 để chạy tool build; app dùng Node nhúng trong Electron).
- `catcut-clone/runtime/electron.exe`: bản Electron 45.5.0 chính thức đã giải nén. Repo không track runtime vì nặng khoảng 357 MB.
- `catcut-clone/bin/`: FFmpeg, ffprobe và DLL đi kèm (khoảng 89,5 MB), cũng không track trong git. Trên máy mới có thể copy từ bản cài CatCut 1.0.3 `%LOCALAPPDATA%\CatCut\Apps\1.0.3\resources\bin`.
- `catcut-clone/server/` và `catcut-clone/scripts/`: đã track trong git; cần Python 3.12 runtime khi chạy TTS/voice clone (app tự tải khi cần, xem [NATIVE-RUNTIME.md](NATIVE-RUNTIME.md)).

Không cần `npm install` để chạy app: backend đã bundle sẵn thư viện, UI là bundle build sẵn.

## 2. Nguồn nào là chuẩn

| Thành phần | Sửa ở đây | File sinh ra khi chạy (đừng sửa, đã gitignore) |
| --- | --- | --- |
| Main process | `src/main/main.cjs` | `catcut-clone/dist-electron/main.cjs` |
| Preload | `src/preload/preload.cjs` | `catcut-clone/dist-electron/preload.cjs` |
| Backend | `src/backend/server.cjs` | `catcut-clone/dist-server/server.cjs` |
| UI | `catcut-clone/dist/**` | không có bước sinh; đây là nguồn UI duy nhất |
| Native resources | `catcut-clone/server/**`, `catcut-clone/scripts/**` (file compiled) | không |

Quy ước này được chốt trong [ADR 0001](adr/0001-canonical-source-layout.md). Không sửa trực tiếp các bản copy runtime; lần chạy sau `run.cmd` sẽ ghi đè.

## 3. Chạy bản dev

### Scaffold Phase 0 (khuyên dùng)

```powershell
corepack pnpm install --frozen-lockfile
corepack pnpm run verify:electron
corepack pnpm typecheck
corepack pnpm build
corepack pnpm dev
```

- `corepack pnpm build` kiểm tra binary Electron 45.5.0, build boundary TypeScript (`out/main/index.js`, `out/preload/index.js`, `out/renderer/`), và assemble `out/runtime/` chứa nguyên trạng legacy UI, main, preload, backend và `.dat` catalog.
- `corepack pnpm dev` làm mới `out/runtime/`, xoá `ELECTRON_RUN_AS_NODE`/`TEST_RUNNER`, cô lập `LOCALAPPDATA`/`APPDATA` vào `.cache/dev-data` (hoặc `CATCUT_DATA_ROOT`) rồi chạy Electron.
- `corepack pnpm test` chạy Vitest; `corepack pnpm test:e2e` chạy Playwright (`tests/e2e`); `corepack pnpm native:fetch` là placeholder cho Phase 0.2 (#18, chưa tải FFmpeg ở Phase 0.1).

### Launcher legacy

```powershell
catcut-clone\run.cmd
```

- Launcher đồng bộ ba file trong `src/` sang layout Electron mong đợi, xoá biến `ELECTRON_RUN_AS_NODE` nếu shell đang đặt, rồi chạy `runtime\electron.exe .` với working directory là `catcut-clone`.
- Dữ liệu mặc định được cô lập ở `catcut-clone\.data\LocalAppData\CatCut\...` và `.data\Roaming`. Thêm `-SharedData` nếu muốn dùng `%LOCALAPPDATA%\CatCut` thật; khi app gốc đang mở, single-instance lock có thể làm lệnh mới chỉ focus app cũ.
- Có thể đặt `-DataRoot <đường-dẫn>` để dùng vùng dữ liệu test riêng.
- App tự mở DevTools detached ở chế độ dev và mở remote debugging port `9223`.
- Log main: `catcut-clone\.data\LocalAppData\CatCut\User Data\logs\catcut-main.log`; log hiệu năng: `catcut-perf.log` trong cùng thư mục.

Cổng backend là cổng trống đầu tiên trong dải `6500..6599` (bản gốc hoặc instance khác có thể giữ `6500`). Log có dòng `Open UI: http://127.0.0.1:<port>` để biết cổng thực tế.

## 4. Vòng lặp sửa code

### Sửa UI

- Mở đúng file trong `catcut-clone/dist/assets/`. File chính là `index-JcJKhAqs.js` (đã format, khoảng 125.700 dòng); các màn hình/modal khác tách theo tên file có hậu tố hash.
- Không có HMR/Vite dev server. Lưu file rồi reload cửa sổ (F5 hoặc Ctrl+Shift+R trong dev) để nạp bundle mới. Nếu sửa `index.html`, `run.cmd`/reload sẽ phục vụ bản mới từ đĩa.
- Tên file hash trong `index.html` và `__vite__mapDeps` phải khớp; nếu thêm file mới hoàn toàn thì phải cập nhật tham chiếu tương ứng. Cách đơn giản nhất khi sửa tính năng hiện có là sửa trong chunk hiện tại.
- Dùng DevTools/Console để bắt lỗi cú pháp runtime. Có thể kiểm tra nhanh cú pháp ESM của bundle chính bằng `node --check catcut-clone\dist\assets\index-JcJKhAqs.js` (package `type: module`).

### Sửa main, preload hoặc backend

1. Sửa file trong `src/`.
2. Đóng cửa sổ clone đang chạy (cùng data root sẽ bị single-instance lock giữ).
3. Chạy lại `catcut-clone\run.cmd`; launcher tự copy sang `dist-electron/` và `dist-server/` trước khi khởi động.

Không cần build bước nào khác cho dev. Nếu muốn chạy backend riêng để debug, xem biến `CATCUT_SERVER_MODE=inprocess` trong `src/main/main.cjs`; mặc định utility process giúp cô lập crash và có log `[server]` trong log main.

### Sửa tài liệu/script

- Tài liệu người dùng: `README.md`.
- Tài liệu kiến trúc, hợp đồng, ADR: `docs/`.
- Script bóc/đóng gói: `tools/`. Không chạy lại `tools/deobfuscate.mjs` đè lên `src/` sau khi đã sửa tay trừ khi muốn làm lại từ `extracted/dist-electron/main.cjs` và `extracted/backend/server.cjs`.

## 5. Thêm tính năng xuyên lớp

### 5.1 Thêm HTTP API

- Các route được đăng ký trên router con (`no`, `Lo`, `dd` trong bản formatted; được mount qua alias ở cuối file) hoặc trực tiếp trên app Express `Yn`. Toàn bộ router con được mount sau middleware xác thực và body parser.
- Cách an toàn khi thêm route vào app chính: đặt sau `Yn.use(express.json(...))`/`urlencoded(...)` và trước error handler cuối (khoảng dòng 111.292 trong bản hiện tại). Nếu đặt trước middleware xác thực, route có thể không được bảo vệ hoặc thiếu `req.body`.
- Cách phổ biến nhất là thêm vào router gần tính năng nhất: `no` cho hệ thống/voice/catalog, `Lo` cho projects/media/telemetry, `dd` cho export. Tìm dòng `Router()` tương ứng và đặt route cạnh các route đồng loại.

Khung tối thiểu:

```js
router["get"]("/api/example/:id", (req, res) => {
  try {
    const id = String(req.params.id || "");
    if (!id) return res["status"](400)["json"]({ error: "Missing id" });
    res["json"]({ ok: true, id });
  } catch (err) {
    res["status"](500)["json"]({ error: err?.["message"] || String(err) });
  }
});
```

Quy ước hiện có: JSON thành công trả object trực tiếp; lỗi trả `{ error: string }` với status 4xx/5xx; không có schema validation toàn cục, handler tự kiểm tra. Với route bảo vệ, không cần tự parse `x-catcut-session` nếu đã gắn vào router sau middleware.

### 5.2 Thêm IPC channel

1. Trong `src/main/main.cjs`, thêm handler trong `it()` (hoặc hàm khởi tạo IPC hiện có). Luôn kiểm tra nguồn bằng `I(event)` trước khi làm việc:

```js
t["ipcMain"]["handle"]("catcut:example-ping", (event, payload) => {
  I(event);
  return { ok: true, value: String(payload?.["value"] || "") };
});
```

2. Trong `src/preload/preload.cjs`, thêm method vào object `r`:

```js
examplePing: (payload) => e.ipcRenderer.invoke("catcut:example-ping", payload),
```

3. Trong UI gọi `await window.catcut.examplePing({ value: "x" })` (hoặc `window.electronAPI.examplePing`). Restart app sau khi sửa main/preload.
4. Kênh một chiều dùng `ipcRenderer.send` + `ipcMain.on`; kênh main → renderer dùng `window.webContents.send` và preload đăng ký listener trả về hàm unsubscribe. Xem bảng đầy đủ ở [contracts/ipc.md](contracts/ipc.md).

### 5.3 Thêm field vào project hoặc timeline

1. Thêm giá trị mặc định trong constructor `da` của backend (khoảng dòng 476.29 trong `src/backend/server.cjs`), nơi tạo `project_config.json`.
2. Nếu field do client gửi lên, kiểm tra nhánh `POST /api/projects/:id/save` và các route liên quan; backend merge shallow `...w, ...k`, nên field mới thường tự đi qua nhưng cần xử lý riêng nếu là mảng timeline, media asset hoặc dữ liệu cần lưu ra đĩa.
3. Luôn đọc có fallback cho project cũ (field thiếu phải có default), không đổi nghĩa các field đang có. Với `segments`, `overlayClips`, `duration`, `timelines`, chú ý bẫy chống xoá timeline nhầm: nếu đĩa đang có clip mà client gửi mảng rỗng, backend giữ dữ liệu cũ trừ khi gửi `allowEmptyTimeline: true`.
4. Cập nhật [contracts/project-format.md](contracts/project-format.md) và kiểm tra round-trip create → save → get.

### 5.4 Thêm hoặc sửa UI

- Xác định màn hình/chunk theo [UI-MAP.md](UI-MAP.md); tìm chuỗi API `/api/...` hoặc key dịch (`sidebar.*`, `projects.*`, `export.*`) để định vị code.
- Gọi API bằng URL tương đối same-origin để main tự inject session token.
- Nếu cần hàm main mới, làm theo mục 5.2; không gọi Node API trực tiếp từ renderer vì `nodeIntegration` đang tắt và `contextIsolation` bật.
- Giữ phong cách hiện có: React JSX đã compiled thành `jsx(...)`, Tailwind class inline, icon SVG inline, text qua hàm dịch. Có thể sửa trực tiếp bundle đã format; không có bước biên dịch lại từ JSX.

## 6. Đóng gói portable

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\build-portable.ps1
catcut-portable\run-portable.cmd
```

- Script tạo lại `build/app/` từ `src/`, `catcut-clone/dist`, `package.json`, `extracted/backend/data/*.dat`; đóng gói thành `build/app.asar`; ghi đè `catcut-portable/resources/app.asar`.
- Bản portable dùng Electron 45.5.0 chung đổi tên `CatCut.exe`. Không dùng `CatCut.exe` của bản cài gốc vì executable đó ghim integrity hash của header asar cũ và sẽ crash ngay khi asar thay đổi (xem [ADR 0002](adr/0002-electron-runtime-and-asar.md)).
- `catcut-portable/` là output lớn, đã gitignore; máy khác muốn dựng portable cần copy bản Electron chung vào `catcut-clone/runtime`, chạy `build-portable.ps1` sau khi chuẩn bị `catcut-portable` với đủ native resources. Trên workspace này bản portable đã sẵn sàng.

## 7. Bẫy thường gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| Electron chung thoát ngay, stderr `Cannot find module 'electron'` | Shell đặt `ELECTRON_RUN_AS_NODE=1` | Dùng `run.cmd` (đã tự xoá biến) hoặc `Remove-Item Env:ELECTRON_RUN_AS_NODE` trước khi chạy. |
| Bản portable crash `EXCEPTION_BREAKPOINT`, log có `Integrity check failed for asar archive entry '<header>'` | Đang chạy asar dựng lại bằng executable CatCut gốc đã ghim hash | Dùng `catcut-portable\CatCut.exe` (Electron chung) hoặc bản dev; không copy đè asar lên executable gốc. |
| Sửa `src/` nhưng hành vi không đổi | Chưa restart, hoặc sửa nhầm bản copy runtime, hoặc instance cũ vẫn giữ single-instance lock | Đóng app clone, sửa `src/`, chạy lại `run.cmd`; kiểm tra hash/file trong `dist-electron`/`dist-server`. |
| `fetch('/api/...')` từ trình duyệt/curl trả 403 | Thiếu header `x-catcut-session`; token chỉ được main inject cho renderer | Test API trong DevTools của app hoặc qua CDP; xem [TESTING.md](TESTING.md). |
| Log packaged trống | Packaged chỉ ghi log khi bật debug | Chạy với `CATCUT_DEBUG_LOG=1`. |
| Cổng 6501 thay vì 6500 | Cổng 6500 đang bận | Đọc `Open UI: http://127.0.0.1:<port>` trong log; không hard-code cổng. |
| Lỗi import `.pyd` hoặc engine TTS không chạy | Sai Python runtime/phiên bản hoặc model chưa tải | Xem [NATIVE-RUNTIME.md](NATIVE-RUNTIME.md); xoá `User Data/runtime/python` để app tải lại runtime CPython 3.12. |
| Dữ liệu test lẫn dự án thật | Chạy với `-SharedData` hoặc dùng trực tiếp `%LOCALAPPDATA%` | Dùng `-DataRoot` riêng hoặc launcher mặc định; chỉ xoá `.data` khi chắc chắn là vùng test và app đã tắt. |

## 8. Trước khi commit

- Chỉ commit source/docs/tools; không commit `runtime/`, `bin/`, `catcut-portable/`, `build/`, `.data/`, `*.deob.cjs`, log hoặc model.
- Chạy `catcut-clone\run.cmd` kiểm tra boot/UI nếu sửa main, preload, backend hoặc bundle UI chính.
- Nếu sửa đường đóng gói, chạy `tools\build-portable.ps1` và kiểm tra hash `build/app.asar` khớp `catcut-portable/resources/app.asar`.
- Checklist hành vi chi tiết: [TESTING.md](TESTING.md).
