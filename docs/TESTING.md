# Kiểm chứng và smoke test

Hiện repo chưa có test runner tự động hay CI. Đây là checklist thủ công dựa trên các kiểm chứng đã chạy khi dựng clone; nên lặp lại phần liên quan sau mỗi thay đổi.

## 1. Smoke test bản dev

1. Đảm bảo không còn instance clone cũ đang giữ cùng vùng dữ liệu. Chạy `catcut-clone\run.cmd` (mặc định dữ liệu cô lập ở `catcut-clone\.data`).
2. Đọc log `<clone>\.data\LocalAppData\CatCut\User Data\logs\catcut-main.log` (hoặc `catcut-perf.log`). Tìm dòng `Open UI: http://127.0.0.1:<port>` hoặc `boot_backend_ready ... port=<port>`. Cổng là cổng trống đầu tiên trong `6500..6599`, không hard-code.
3. Kiểm tra HTTP gốc trả UI:

```powershell
$port = 6500  # đổi theo log
$r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/" -UseBasicParsing
"$($r.StatusCode) $($r.Content.Length)"
```

Kỳ vọng: `200` và tiêu đề `CatCut - AI Video Editor`. Gọi API trực tiếp không kèm header sẽ trả `403 {"error":"Forbidden"}` — đúng thiết kế.

4. Dev tự mở DevTools detached. Trong tab Console của app kiểm tra cầu IPC:

```js
({
  catcut: typeof window.catcut,
  electronAPI: typeof window.electronAPI,
  studio: typeof window.catcutStudio,
  title: document.title,
  text: document.getElementById("root")?.innerText.slice(0, 200),
});
```

Kỳ vọng các bridge là `object`, Dashboard render (Home, Voice Studio, Footage Finder, Create project, Projects).

5. Kiểm tra API qua phiên renderer (token được main tự inject):

```js
await (await fetch("/api/system/paths")).json();
await (await fetch("/api/settings")).json();
await (await fetch("/api/projects")).json();
await (await fetch("/api/voice-studio/engines")).json();
await (await fetch("/api/r2/catalog/status")).json();
```

Ở lần kiểm chứng trước, các endpoint này trả 200; `/api/tts/voices` trả `{voices: []}` khi chưa có catalog/voices tải sẵn, không phải lỗi boot.

6. Kiểm tra tạo project thử nghiệm trong vùng dữ liệu cô lập:

```js
const res = await fetch("/api/projects/create", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Smoke Test Clone 1.0.3" }),
});
const data = await res.json();
({ status: res.status, project: data.project?.id, name: data.project?.name });
```

Kỳ vọng status 200 và file `project_config.json` xuất hiện ở `<vùng dữ liệu test>\CatCut\User Data\Projects\<tên>\project_config.json`. Có thể gọi tiếp `GET /api/projects` để thấy project trong danh sách, hoặc `POST /api/projects/:id/save` để test round-trip lưu.

## 2. Kiểm tra tự động qua CDP (tùy chọn)

Dev mở `http://127.0.0.1:9223/json/list`. Có thể dùng Playwright/Chrome DevTools Protocol hoặc `fetch` + WebSocket của Node 24 để đọc DOM, gọi `fetch` trong page context và chụp ảnh màn hình. Bản packaged không mở cổng này theo mặc định; khi kiểm tra có thể truyền `--remote-debugging-port=9224` khi khởi động `CatCut.exe` (đã thử được với bản portable).

Một số thứ nên assert khi test UI:

- `document.readyState === "complete"`, tiêu đề đúng.
- `window.catcut` và `window.electronAPI` là object.
- `#app-splash` đã biến mất hoặc `opacity` không còn chặn UI.
- Nội dung Dashboard có trong `#root`.
- Không có exception chưa xử lý trong Console; các 404 asset/catalog phụ thuộc mạng có thể chấp nhận tùy môi trường.

## 3. Smoke test bản portable

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\build-portable.ps1
(Get-FileHash build\app.asar -Algorithm SHA256).Hash -eq (Get-FileHash catcut-portable\resources\app.asar -Algorithm SHA256).Hash
catcut-portable\run-portable.cmd
```

- Bản portable tự cô lập dữ liệu vào `catcut-portable\.data`; nếu đang mở app gốc vẫn có thể chạy song song vì khác vùng dữ liệu.
- Mặc định packaged không ghi log; đặt `$env:CATCUT_DEBUG_LOG='1'` trước khi chạy nếu cần xem `catcut-portable\.data\LocalAppData\CatCut\User Data\logs\catcut-main.log`.
- Kỳ vọng: tiến trình main + các tiến trình con renderer/GPU/utility; backend nghe loopback ở cổng trống trong dải; `GET http://127.0.0.1:<port>/` trả 200; UI hiện Dashboard; `await window.electronAPI.getAppVersion()` trả `{ currentVersion: "1.0.3", factoryVersion: "1.0.3" }` (số phiên bản có thể đổi nếu sửa package.json).
- Có thể kiểm tra nhanh asar trước khi chạy bằng cách dùng `tools/build-portable.ps1` và so hash; không cần mở app nếu chỉ sửa tài liệu.

Kết quả kiểm chứng đã ghi nhận trong đợt dựng clone: bản dev và portable đều boot, Dashboard render, IPC bridge hoạt động, tạo project ghi file thành công trong vùng cô lập. Sau khi chuyển nguồn canonical sang `src/`, `run.cmd` đã được test lại đồng bộ đúng và phục vụ UI HTTP 200; asar rebuild ra cùng hash với bản portable đã boot thử.

## 4. Checklist theo loại thay đổi

| Sửa gì | Cần kiểm tra tối thiểu |
| --- | --- |
| `src/main/main.cjs` | Boot dev, log `Open UI`, mở DevTools kiểm tra bridge/window, thử IPC vừa sửa, đóng app không còn tiến trình treo. |
| `src/preload/preload.cjs` | Boot dev, `typeof window.catcut`, gọi thử method mới, kiểm tra không lộ Node API (`window.require` undefined). |
| `src/backend/server.cjs` | Boot dev, log `[Server] CatCut Server running...`, gọi endpoint mới qua renderer, kiểm tra 403 nếu gọi thiếu token từ ngoài, đóng app giải phóng cổng. |
| `catcut-clone/dist/assets/*` | Hard reload dev, mở màn hình bị sửa, kiểm tra Console không lỗi cú pháp/runtime, thử luồng chính vài bước. |
| Project schema | Tạo project mới, mở project cũ, save → get, xem `project_config.json` không mất field lạ; kiểm tra luật `allowEmptyTimeline`. |
| `tools/pack-asar.mjs`, `tools/build-portable.ps1` | So hash `build/app.asar` với asar trong portable; chạy portable kiểm tra boot/HTTP. |
| Native/TTS/voice | Cần thêm kiểm tra tải model/runtime, gọi engine thử; xem mục giới hạn bên dưới và [NATIVE-RUNTIME.md](NATIVE-RUNTIME.md). |

## 5. Dọn dữ liệu test

- Chỉ xoá `.data` trong `catcut-clone` hoặc `catcut-portable`, hoặc thư mục `-DataRoot` do bạn chỉ định, sau khi đã tắt app và xác nhận đúng đường dẫn.
- Không xoá `%LOCALAPPDATA%\CatCut` thật nếu chưa chủ đích — đó là dữ liệu bản cài gốc/người dùng.
- Không kill tiến trình theo tên `CatCut.exe` chung chung vì có thể trúng app gốc; xác định đúng PID/đường dẫn executable của clone.

## 6. Chưa được kiểm thử end-to-end

- Render/export video thật qua FFmpeg (bao gồm nhiều track, hiệu ứng, phụ đề, xuất ảnh).
- Tải model VieNeu/Audio8/Whisper, chạy TTS/voice clone/denoise native.
- Google OAuth, AI Clipping/Recap gọi dịch vụ ngoài, Footage Finder tải video mạng, feedback/telemetry.
- Hot update thật và rollback.
- Độ ổn định khi chạy lâu, nhiều project dung lượng lớn, phần cứng khác nhau.

Khi phát triển các khu vực trên, bổ sung test/ghi chú kiểm chứng cụ thể vào tài liệu này hoặc chuyển thành script test tự động khi đã ổn định.
