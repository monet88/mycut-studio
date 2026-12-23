# Hợp đồng IPC và preload

Nguồn chuẩn (canonical source) cho IPC và preload là các module TypeScript:

- `src/shared/contracts/ipc/` (`channels.ts`, `bridge.ts`, `schemas.ts`): tên kênh, kiểu bridge và schema validation Zod v4.
- `src/main/ipc/` (`index.ts`, `origin-guard.ts`, `handlers/{app,window,update}.ts`): đăng ký handler trong main process, kiểm tra origin và parse tham số qua Zod (`OpenFilesArgsSchema`, `OpenFolderArgsSchema`, `ShowInFolderPathSchema`, `OpenExternalUrlSchema`).
- `src/preload/` (`index.ts`, `bridge.ts`, `api/{app,window,updater}.ts`, `index.d.ts`): chạy trong sandbox, dùng `contextBridge` expose cùng một bộ API lên bốn tên:

- `window.catcut`
- `window.catcutStudio`
- `window.foxStudio`
- `window.electronAPI` (object mới, spread thêm các method cửa sổ nhưng cùng hành vi)

Renderer không gọi trực tiếp `ipcRenderer`, không có Node integration. Mọi thay đổi kênh IPC phải cập nhật đồng bộ `src/shared/contracts/ipc/`, `src/main/ipc/` và `src/preload/`, sau đó chạy `pnpm build` và khởi động lại app. `src/main/main.cjs` và `src/preload/preload.cjs` được giữ làm mốc đối chiếu/rollback legacy.

## 1. Hàm đồng bộ trong preload

| API | Trả về | Ghi chú |
| --- | --- | --- |
| `isElectron` | `true` | Hằng boolean. |
| `getPathForFile(file)` | string | Gọi `webUtils.getPathForFile(file)`, trả `""` nếu lỗi/không có file. Dùng để lấy đường dẫn thật từ đối tượng File kéo-thả. |

## 2. Bảng kênh `invoke` (renderer → main → renderer)

Tất cả handler `invoke` trong main đều gọi `assertTrustedIpcSender(event, getTrustedOrigin())` để kiểm tra `senderFrame.url` cùng origin với backend; sai origin sẽ throw `Error("IPC rejected: untrusted source frame.")`.

| Method trong `window.catcut` | Kênh IPC | Tham số | Kết quả |
| --- | --- | --- | --- |
| `minimize()` | `catcut:window-minimize` | không | `undefined`; gọi `BrowserWindow.minimize()`. |
| `maximize()` | `catcut:window-maximize` | không | boolean: `true` nếu vừa maximize, `false` nếu vừa unmaximize hoặc không có cửa sổ. |
| `close()` | `catcut:window-close` | không | `undefined`; đóng cửa sổ hiện tại. |
| `isMaximized()` | `catcut:window-is-maximized` | không | boolean; `false` nếu không tìm thấy cửa sổ. |
| `getAppInfo()` | `catcut:get-app-info` | không | `{ name, version, port, userData, resourcesDir, isPackaged, platform }`. |
| `openFileDialog(options?)` | `catcut:open-files` | `{ title?, multi?: boolean, filters?: [{ name: string, extensions: string[] }] }` | `string[]` đường dẫn; `[]` nếu huỷ. Mặc định multi-select; `multi: false` chỉ chọn một file. Filter mặc định gồm media phổ biến + All files. |
| `openFolderDialog(options?)` | `catcut:open-folder` | `{ title?, defaultPath? }` | string đường dẫn tuyệt đối hoặc `null` nếu huỷ. Thư mục chọn được thêm vào `globalThis.__catcutApprovedExportDirs`. |
| `showItemInFolder(path)` | `catcut:show-in-folder` | string đường dẫn tuyệt đối | `undefined`; nếu path không tồn tại nhưng thư mục cha tồn tại thì mở thư mục cha. |
| `openExternal(url)` | `catcut:open-external` | string | boolean; chỉ chấp nhận URL bắt đầu bằng `http://` hoặc `https://`. |
| `clearAppCache()` | `catcut:clear-app-cache` | không | `{ success: true }`; xoá cache/code cache/storage của session cửa sổ chính (lỗi session được bắt). |
| `getAppCacheInfo()` | `catcut:get-app-cache-info` | không | `{ bytes: number, formattedSize: string }`; cộng dung lượng các thư mục cache dưới userData. |
| `getAppVersion()` | `update:get-version` | không | `{ currentVersion: string, factoryVersion: string }`. |
| `checkForUpdates()` | `update:check` | không | `{ hasUpdate: boolean, currentVersion: string, requiresFullInstaller: boolean, manifest: object \| null }`. |
| `startHotUpdate()` | `update:start` | không | `{ success: boolean, error?: string }`; có thể kèm trạng thái qua `onUpdateProgress`. |
| `relaunchApp()` | `update:relaunch` | không | `undefined`; kích hoạt relaunch/installer/OTA nếu có. |

`window.catcutStudio` và `window.foxStudio` là alias của cùng object bridge (`src/preload/bridge.ts`); chúng dùng các kênh `catcut:*` và `update:*` ở trên.

### Alias `fox:*` trong main

Main đăng ký thêm bộ kênh tương đương cho tương thích ngược:

- `fox:get-app-info`, `fox:window-minimize`, `fox:window-maximize`, `fox:window-close`, `fox:window-is-maximized`
- `fox:open-files`, `fox:open-folder`, `fox:show-in-folder`, `fox:open-external`
- `fox:clear-app-cache`, `fox:get-app-cache-info`

Preload hiện tại không gọi các kênh `fox:*`; chỉ dùng `catcut:*`. Khi thêm kênh mới không cần tạo alias `fox:` trừ khi có client cũ gọi trực tiếp.

## 3. Kênh một chiều và sự kiện

| API preload | Kênh | Chiều | Payload |
| --- | --- | --- | --- |
| `markBootVerified()` | `update:boot-verified` | renderer → main (`send`) | không; main kiểm tra origin rồi gọi `markBootVerified()` của updater. |
| `notifyUiReady()` | `catcut:ui-ready` | renderer → main (`send`) | không. Main hiện **không đăng ký listener** cho kênh này; đây là hook tương thích chưa có tác dụng. |
| `onMaximizedChange(callback)` | `catcut:window-maximized-changed` | main → renderer | callback nhận boolean `isMaximized`; trả về hàm unsubscribe. |
| `onUpdateProgress(callback)` | `update:progress` | main → renderer | callback nhận object `{ status, percent, downloadedBytes?, totalBytes?, message? }`; trả về hàm unsubscribe. |

Main còn gửi `catcut:window-maximized-changed` khi cửa sổ maximize/unmaximize và sau khi UI load xong.

## 4. Kiểm soát luồng và bảo mật

- `assertTrustedIpcSender(event, getTrustedOrigin())` lấy `event.senderFrame.url`, parse origin và so với `trustedOrigin` (origin của URL backend đang chạy). Nếu chưa có `trustedOrigin` hoặc URL lạ, throw.
- `openExternal` chỉ mở `http/https`; `will-navigate` và `setWindowOpenHandler` cũng chặn điều hướng ra ngoài origin backend (mở bằng trình duyệt ngoài nếu là http/https).
- `openFolderDialog` gọi callback `onFolderApproved` (chỉ gắn khi `CATCUT_SERVER_MODE=inprocess`) để thêm thư mục vào `globalThis.__catcutApprovedExportDirs` cho chế độ debug `inprocess`. Chế độ `utilityProcess` mặc định không mutate global này (xử lý cross-process thuộc Phase 2).
- DevTools bị chặn phím tắt khi packaged; ở dev F5/Ctrl+Shift+R dùng reload có/không bỏ cache.
- Không truyền dữ liệu nhạy cảm qua `window.postMessage` hoặc query string; session token nằm hoàn toàn trong main và được inject qua header HTTP.

## 5. Khi thêm kênh mới

1. Định nghĩa tên kênh duy nhất trong `src/shared/contracts/ipc/channels.ts` (prefix `catcut:` cho tính năng app hoặc `update:` cho updater), kèm schema Zod trong `schemas.ts` và kiểu method trong `bridge.ts`.
2. Thêm `ipcMain.handle` (hoặc `ipcMain.on`) trong `src/main/ipc/handlers/`, gọi `assertTrustedIpcSender(event, getTrustedOrigin())` đầu tiên và parse tham số qua Zod.
3. Thêm wrapper gọi `ipcRenderer.invoke` (hoặc `send`/`on`) trong `src/preload/api/` và nối vào `src/preload/bridge.ts`.
4. Cập nhật tài liệu này cùng `tests/main/ipc-handlers.test.ts` / `tests/preload/preload-bridge.test.ts`, chạy `pnpm verify` và kiểm tra qua DevTools `await window.catcut.tenMethod(...)`.

Tham khảo vị trí code: các handler được đăng ký trong `src/main/ipc/handlers/{app,window,update}.ts` qua `registerIpcHandlers`; preload được tổ chức tại `src/preload/api/{app,window,updater}.ts` và `src/preload/bridge.ts`.
