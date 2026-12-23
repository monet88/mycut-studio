# Bản đồ module hóa main / preload / backend — Ticket #5

- **Phạm vi:** nghiên cứu tĩnh ba tệp `src/main/main.cjs`, `src/preload/preload.cjs`, `src/backend/server.cjs` trên worktree `backend-module-map`, nhánh `research/backend-module-map`, commit gốc `58e437da946773bb716e2aad9f0af30781ee1ac7`.
- **Không sửa mã runtime.** Mọi số dòng đo trên chính ba tệp tại commit này; sau khi sửa mã, dòng sẽ lệch nên khi trích xuất nên neo thêm bằng chuỗi ký hiệu/tên hàm.
- **Quy ước tên tệp trong báo cáo:** `main.cjs` = `src/main/main.cjs`; `preload.cjs` = `src/preload/preload.cjs`; `server.cjs` = `src/backend/server.cjs`. Các dòng khác ghi đủ đường dẫn tương đối.

## 0. Tóm tắt điều hành

| Hạng mục | Kết quả đo |
| --- | --- |
| `main.cjs` | 1.533 dòng, 60.180 byte; hai khối: lớp `HotUpdater` tên biến `Y` (dòng 40–631) và phần bootstrap/window/IPC/backend supervision (632–1533). Có 29 chuỗi kênh IPC (`catcut:*`, `fox:*`, `update:*`). |
| `preload.cjs` | 65 dòng, 2.610 byte; expose **một** object API lên 4 global (`catcut`, `catcutStudio`, `foxStudio`, `electronAPI`), tổng 21 method/thuộc tính. |
| `server.cjs` | 111.460 dòng, 5.191.001 byte. Khoảng **57.272 dòng (51,4%) là thư viện vendor nhúng**; phần còn lại là app code. Có 19 router (18 router con + app gốc `Yn`), **177 đăng ký route** (165 route `/api` + 12 route static GET), 155 path `/api` duy nhất, không trùng cặp method+path. |
| Mức độ tách hiện tại | `main.cjs` gần như một file phẳng; `server.cjs` trộn vendor + app + route trong cùng một scope; chỉ có vài module app được esbuild bọc bằng `vr(() => {…})`. Không có build step cho backend: launcher chép nguyên file (`catcut-clone/run.ps1:14–16`, `tools/build-portable.ps1:31–33`). |

**Rủi ro ghép nối lớn nhất (chi tiết ở §4):**

1. Router trộn miền (`jh` chứa cả AI Clipping lẫn Projects history; `em` chứa cả cleanup export lẫn Video reverse; `Lo` chứa projects/media/telemetry/still-frame; `no` gồm system/settings + cloned voices + voice studio).
2. Trạng thái job/cache nằm trong closure module hoặc biến module-scope dùng chung giữa nhiều router (`ts`/`Zs` của `nu`, `Iw`, `If`/`ud`, `Cf`, `jk`, `Qs`/`G1`, `Wd`/`Ll`/`Qc`…), không có registry hay chủ sở hữu rõ ràng.
3. Ràng buộc thứ tự khởi tạo và mount: 19 router được mount theo thứ tự cố định sau auth/body parser (`server.cjs:111280–111296`); `dd` mount 6 sub-router (`server.cjs:103598–103603`), trong đó `yf` được định nghĩa từ module `nu` ở đầu file và sống chung với job map export.
4. Hợp đồng xuyên tiến trình mỏng manh: main sinh `CATCUT_SESSION_TOKEN`, env backend, chờ `{type:"ready"}` qua `process.parentPort` và poll `/api/system/paths`; `globalThis.__catcutApprovedExportDirs` chỉ chia sẻ được ở chế độ `inprocess`, mặc định `utility` backend luôn thấy tập rỗng.
5. Vendor nhúng là mã không được sửa, nhưng lại là nguồn hành vi: dataset `gl-transitions` 6.894 dòng (`server.cjs:39809–46702`), SDK `@google/genai` 14.748 dòng (`51690–66437`), Express stack 19.781 dòng (`1–19781`), `ws`/`gaxios`/`undici`/`google-auth-library` 15.849 dòng (`21503–37351`). Nâng cấp/thay thế phải tách khỏi đợt di chuyển code.

## 1. Phương pháp và số liệu nền

- Đọc toàn bộ `main.cjs` và `preload.cjs` bằng trình đọc có số dòng.
- Với `server.cjs`: parse tĩnh bằng Python (chỉ đọc) để:
  - tách wrapper `X = he((c, d) => {…})` (CommonJS helper của esbuild, `he` định nghĩa ở đầu bundle) và `X = vr(() => {…})` (ESM lazy init);
  - quét lời gọi `X["method"]("path", …)` với `X` thuộc 19 router đã xác định qua `Router()`, gồm cả đăng ký nhiều dòng;
  - đối chiếu danh sách path với `API-MAP.md` và hợp đồng IPC với `docs/contracts/ipc.md`.
- Bản `server.cjs` đã được format lại: mỗi câu lệnh thường nằm trên một dòng, tên biến/hàm đã bị minify. Vì vậy báo cáo chỉ khẳng định vai trò của symbol khi có call site/chuỗi literal đi kèm; tên biến ngắn được giữ nguyên verbatim.

**Bằng chứng phân vùng vendor/app trong `server.cjs`:**

| Vùng dòng | Loại | Nội dung | Neo nhận dạng |
| --- | --- | --- | --- |
| 1–19781 | Vendor (CJS wrapper) | Express stack: `iconv-lite` (1120–8607), `mime-db` (8608–11113), `mime-types`/`body-parser`/`qs` (11117–13377), `debug`/`finalhandler`/`router`/`send`/`serve-static`/`cookie`… (13385–19538), `dotenv` (19539–19781) | Wrapper `he`; vd `s$` (response, 18938–19376), `l$` (`serve-static`, 19377–19463), `m$` (app factory, 19464–19534), `ui` (`express` entry, 19535–19538), `S$` (`dotenv`, 19539–19781). |
| 19837–21490 | App | Các module lõi `qi`, `To`, `za`, `nr`, `Ru` + helpers | Wrapper `vr`; xem §3.1. |
| 21503–37351 | Vendor (CJS wrapper) | `ws` (21503–23813); `retry`/`node-fetch`/`gaxios`/`debug`/agent (23814–25242); `web-streams-polyfill` + fetch/Request/Response internals (25264–29928); `google-auth-library` 10.9.1 + deps: `gcp-metadata`, `bignumber.js`, `jws`/`jwa`, `gaxios`, `GoogleAuth` (29929–37351) | Vd `xb` (websocket, 22835–23450), `RO` (ws server, 23559–23813), `w8` (gaxios, 24083), `t6` (WebStreamsPolyfill, 25267–28249), `NT` bignumber (30284–31489), `OT` gcp-metadata (31812), `OL` chuỗi `google-auth-library`/`10.9.1` (32826–32906), `eU` `GoogleAuth` (36482–36944). |
| 37352–39808 | App | STT model/native runtime + module `R1`, `E0`, `nu`, `Lh` | `Ki`/`Y9` (37352–37357), `R1` (37411–37437), `E0` (37612–38052), `nu` (38089–38203), khối native STT (38204–39710), `Lh` (39711–39808). |
| 39809–46702 | Vendor (CJS wrapper) | `gl-transitions` dataset: module `$G`, mảng object transition (`Accordion`, `ZoomWipeRight`…) kèm GLSL | `$G = he((c, d) => { d["exports"] = [` (39809–39810); dài 6.894 dòng. |
| 46705–51689 | App | Media/project helpers, Footage/YouTube/yt-dlp, Edge TTS, Python runtime, telemetry, model filters | Xem §3.1; bắt đầu bằng chuỗi khai báo `var dV = Me(require("http"), 1)…` (46705). |
| 51690–66437 | Vendor (scope phẳng) | `@google/genai` SDK: helper path/transform, enums (`OUTCOME_*`, `LANGUAGE_*`, `HARM_BLOCK_*`), HTTP client/GoogleGenAI class `kh` | Bắt đầu `var rj = Me(f8(), 1), ij = Me(lU(), 1)…` (51690–51698); `kh = class { … }` (66304–66417); kết thúc trước `To();` (66438). |
| 66438–111461 | App | Gemini wrapper + storage/catalog helpers + toàn bộ router + startup | `ga`/`va` (66439–66542), `F1` (66697), router đầu tiên `no` (66859), kết thúc `Xwe()` (111455–111459). |

> Ghi chú phiên bản vendor: `catcut-clone/package.json:10–14` khai báo `@google/genai ^2.4.0`, `dotenv ^17.2.3`, `express ^4.21.2`, `gl-transitions ^3.3.0`; đây là package của bản clone dev, không phải lockfile của backend. Bundle trong `server.cjs` có dấu hiệu mới hơn/khác (ví dụ dataset transition có `createdAt` 2026, SDK có model `gemini-3.8-flash`); **không dùng số version trong package.json làm bằng chứng bundle tương đương** — phải đối chiếu dữ liệu/hành vi trước khi thay bằng dependency npm.

## 2. Main process (`src/main/main.cjs`)

### 2.1 Nhóm chức năng và module đích

| Nhóm | Dòng `main.cjs` | Symbol / hành vi chính | Module đích đề xuất |
| --- | --- | --- | --- |
| `HotUpdater` | 40–631 | Class gán vào `Y`. Constructor 41–74 (`latestManifest`, `isUpdating`, `pendingInstallerPath`, `pendingOtaExePath`, `appsDir`, `userDataDir`, `stateFilePath`, `updateUrl`); `readState` 81–97; `writeState` 98–106; `compareSemver` 107–117; `isValidReleaseDir` 118–130; `resolveActiveDistDir` 138–168; `verifyPackagedBootState` 169–204; `markBootVerified` 205–227; `cleanupOldInstallerDownloads` 228–246; `cleanupOldReleases` 247–264; `cloneWithHardlinks` 265–285; `fetchJson` 286–320; `downloadAndHashFile` 321–361; `checkForUpdates` 362–384; `performHotUpdate` 385–579; `relaunchApp` 580–630 | `main/updater/HotUpdater.ts` (+ `updater/updateIpc.ts`) |
| Cờ dòng lệnh, switch Chromium, tên app | 646–662 | `remote-debugging-port=9223` khi dev; switch GPU/cache theo RAM `ie` (647–648); `disable-component-update`, `disable-background-timer-throttling`, … ; `app.setName("CatCut")`, `setAppUserModelId("com.catcut.desktop")` | `main/bootstrap/chromiumFlags.ts` |
| Thư mục gốc & userData | 663–675, 696 | `Ne` từ `LOCALAPPDATA` hoặc `home/AppData/Local`/`appData`; `z` = `<base>/CatCut`; `fe` = `z/User Data`; tạo `Apps`, `Videos`, `Audios`; `app.setPath("userData", fe)` | `main/bootstrap/paths.ts` |
| Chế độ xác minh cài đặt | 676–734 | `--catcut-verify-ota`: tạo userData tạm, chờ `whenReady`, thoát (676–695); `--catcut-verify-install`: BrowserWindow ẩn 160×120, load data URL có canvas WebGL, thoát (697–734) | `main/bootstrap/verifyFlags.ts` |
| Dọn cache lúc khởi động | 735–756 | `qe()`: sau 3500ms xoá `IndexedDB`/`Local Storage`/`Session Storage`/`WebStorage` trong `User Data`, và xoá thư mục lạ dưới `z` trừ `Apps`, `User Data`, `Videos`, `Audio`, `Audios` | `main/maintenance/startupCleanup.ts` |
| Đường dẫn UI/version | 757–770 | `Ie` dist UI (packaged `getAppPath()/ui`, dev `cwd()/dist`); `Se` `package.json`; `me` version (hoặc `CATCUT_SIMULATE_VERSION` khi dev); `W = new Y(z, Ie, me)`; `Te`/`Ge`/`ee` = distDir/currentVersion đang hiệu lực | `main/bootstrap/appPaths.ts` |
| Logging | 771–825 | `Je()` mở/truncate `catcut-main.log` (>2MB) và đặt `j = catcut-perf.log`; `Q()` ghi perf log (`rss`, `freemem`, `lowRam`); `C()` ghi log chính; `Le()` đẩy log `[server]` vào ring 40 dòng `Z` | `main/logging/mainLogger.ts` |
| Port & entry backend | 832–853 | `Ze(port)` thử bind `127.0.0.1` rồi đóng; `Ke(start)` dò `6500..6599`; `re()` resources dir (packaged `resourcesPath`, dev `cwd()`); `Xe()` entry `backend/server.cjs` hoặc `dist-server/server.cjs` → fallback `dist/server.cjs` | `main/backend/port.ts`, `main/backend/entry.ts` |
| Env backend & khởi động tiến trình | 854–991 | `Ye(port)` dựng env (`APP_DATA_DIR`, `ELECTRON_USER_DATA`, `RESOURCES_DIR`, `PORT`, `NODE_ENV: "production"`, `CATCUT_EMBEDDED: "1"`, `CATCUT_ACTIVE_DIST`, `CATCUT_ACTIVE_VERSION`, `CATCUT_APP_ROOT`, `CATCUT_SESSION_TOKEN`, `NODE_PATH`); `Re` ready promise; `Qe(entry, env)` `utilityProcess.fork` (`serviceName: "CatCut Server"`, stdout/stderr → `Le`, message `{type:"ready"}`); `et()` monkeypatch `child_process` (`spawn`/`exec`/`execFile`/`fork`) và `http.createServer` để theo dõi tiến trình/server; `tt(entry, env)` chế độ in-process (`require(entry)` + `globalThis.__catcutServerReady`); `be(port)` chọn mode `pe`; `nt(port)` GET `/api/system/paths` với header `x-catcut-session`; `le(port, timeout)` chờ ready/poll 25ms | `main/backend/launch.ts`, `main/backend/processTracker.ts`, `main/backend/readiness.ts` |
| Cửa sổ chính | 1001–1163 | `rt()`: tính kích thước theo workArea, `BrowserWindow` frameless, preload `__dirname/preload.cjs`, `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `devTools: !isPackaged`; show sau `did-finish-load` + 2×`requestAnimationFrame` + 50ms, fallback 900ms; xử lý `maximize`/`unmaximize`, `render-process-gone` reload sau 350ms, `unresponsive`/`responsive`, `did-fail-load` retry 700ms; hook message Windows (`278`, `164`, `165`, `787`); chặn phím DevTools khi packaged; `setWindowOpenHandler`/`will-navigate` chỉ cho phép cùng origin; `xe()` tìm favicon | `main/window/mainWindow.ts` |
| Kiểm tra origin & IPC guard | 1164–1175 | `q(url)` so `new URL(url).origin === N`; `I(event)` throw `Error("IPC rejected: untrusted source frame.")` nếu `senderFrame.url` sai origin | `main/ipc/originGuard.ts` |
| Đăng ký IPC | 1176–1354 | `st` filter dialog media (1176–1203); `it()` đăng ký toàn bộ handler `catcut:*`/`fox:*`/`update:*` | `main/ipc/registerWindowIpc.ts`, `registerDialogIpc.ts`, `registerCacheIpc.ts`, `registerUpdaterIpc.ts` |
| Dọn tiến trình khi thoát | 1355–1414 | `De(pid)` kill tree (`taskkill /PID … /T /F` trên win32, `SIGKILL`); `B()` đặt `H = true`, kill backend `te`, mọi pid trong `se`, đóng server trong `Ue`, đóng log; `ot()` gắn `window-all-closed`, `before-quit`, `will-quit`, `process.exit`, `SIGINT`/`SIGTERM`, `uncaughtException` | `main/lifecycle/shutdown.ts` |
| Khởi động app & wake recovery | 1415–1530 | `at()`: gọi `ot()`, `second-instance` focus cửa sổ, `whenReady`, `themeSource = "dark"`, `Je()`, `it()`, bỏ menu khi packaged, permission handler (`media`, `clipboard-sanitized-write`, `fullscreen`), splash data URL, dò port, khởi động backend + window song song, inject header `x-catcut-session` qua `onBeforeSendHeaders` cho đúng origin (1455–1462), retry khi `ERR_ABORTED (-3)`, `qe()`, clear storage sau 4s, devtools dev, `powerMonitor` `resume`/`unlock-screen` → health check `le(_, 1500)` và restart backend nếu chết (1495–1523) | `main/app/start.ts` |
| Single-instance lock | 1531–1533 | Bỏ qua khi có `--catcut-verify-install` hoặc `--catcut-verify-ota`; nếu không lấy được lock → `app.exit(0)` | `main/index.ts` |

### 2.2 Biến trạng thái toàn cục trong main

| Biến / khóa | Dòng `main.cjs` | Ý nghĩa | Lưu ý khi tách |
| --- | --- | --- | --- |
| `he` | 639 | Session token `randomBytes(32).toString("hex")`, truyền cho backend qua env và inject vào header | Tạo trong factory `createMainContext()`, không để global |
| `pe` | 641–645 | `"inprocess"` nếu dev + `CATCUT_SERVER_MODE`/`FOX_SERVER_MODE === "inprocess"`, còn lại `"utility"` | Chọn ở bootstrap; backend launcher nhận như tham số |
| `pe`/`J` | 640–645 | `J` = `CATCUT_DEV_URL` khi dev (bỏ qua backend, nạp URL ngoài) | Giữ nhánh dev trong `start.ts` |
| `W` | 766 | Instance `HotUpdater` | Inject vào updater IPC + startup |
| `Ge`, `ee` | 768–770 | `distDir`/`currentVersion` đang hoạt động | Trả về từ `resolveActiveDistDir()` |
| `F`, `M`, `j` | 771–773 | đường dẫn/stream log chính và perf log | Đóng gói trong `MainLogger` có `dispose()` |
| `Z` | 821 | Ring buffer 40 dòng log `[server]` để báo lỗi crash | Thuộc `MainLogger` |
| `S` | 826 | `BrowserWindow` chính | `WindowManager.getMainWindow()` |
| `te` | 827 | `UtilityProcess` backend | `BackendProcess` |
| `ne` | 828 | Chuỗi lỗi backend dừng bất ngờ | `BackendSupervisor.lastError` |
| `H` | 829 | Cờ đang thoát | `AppLifecycle.isQuitting` |
| `N` | 830 | Origin backend đã nạp (`new URL(v).origin`) | `RuntimeOrigin.current`; dùng cho `q`/`I` |
| `_` | 831 | Port backend thực tế | `BackendRuntime.port` |
| `Re` | 882 | Promise ready của utility process | Trong `BackendLauncher` |
| `se` | 913 | `Map<pid, ChildProcess>` các tiến trình con đã spawn | Trong `ProcessTracker` |
| `Ue` | 914 | Mảng HTTP server nội bộ đã tạo | Trong `ProcessTracker`; đóng khi quit |
| `_e` | 942 | Promise ready khi chạy in-process | Trong `InProcessLauncher` |
| `globalThis.__catcutServerReady` | 943 | Callback backend gọi khi `listen` xong (in-process) | Giữ đúng tên vì `server.cjs:111429–111433` đọc |
| `globalThis.__catcutApprovedExportDirs` | 1270 | Tập thư mục người dùng chọn qua `openFolderDialog` | **Chỉ có tác dụng với backend in-process**; xem rủi ro #8 §4 |

### 2.3 Hợp đồng IPC (preload → main và main → renderer)

Tất cả handler `invoke` trong `it()` gọi `I(event)` (trừ `update:boot-verified` kiểm tra `q(U)` thủ công). Main còn đăng ký alias `fox:*` cho 11 kênh `catcut:*` ở cùng dòng handler (1217–1343); preload không gọi `fox:*`.

| API trên `window.catcut` | Kênh IPC | Dòng handler `main.cjs` | Kiểu / hành vi | Module đích |
| --- | --- | --- | --- | --- |
| `getAppInfo()` | `catcut:get-app-info`, `fox:get-app-info` | 1205–1217 | `{name, version, port, userData, resourcesDir, isPackaged, platform}` | `main/ipc/registerAppIpc.ts` |
| `minimize()` | `catcut:window-minimize`, `fox:window-minimize` | 1218–1221 | `void` | `main/ipc/registerWindowIpc.ts` |
| `maximize()` | `catcut:window-maximize`, `fox:window-maximize` | 1222–1227 | `boolean`: toggle, trả trạng thái sau toggle | cùng trên |
| `close()` | `catcut:window-close`, `fox:window-close` | 1228–1231 | `void` | cùng trên |
| `isMaximized()` | `catcut:window-is-maximized`, `fox:window-is-maximized` | 1232–1233 | `boolean` | cùng trên |
| `openFileDialog(opts?)` | `catcut:open-files`, `fox:open-files` | 1234–1244 | `opts?: {title?, multi?: boolean, filters?: {name, extensions[]}[]}` → `string[]`; mặc định `st` (media + all files) | `main/ipc/registerDialogIpc.ts` |
| `openFolderDialog(opts?)` | `catcut:open-folder`, `fox:open-folder` | 1245–1274 | `opts?: {title?, defaultPath?}` → `string \| null`; ghi vào `globalThis.__catcutApprovedExportDirs` | cùng trên |
| `showItemInFolder(path)` | `catcut:show-in-folder`, `fox:show-in-folder` | 1275–1284 | `path` tuyệt đối; tồn tại → `showItemInFolder`, không tồn tại nhưng cha tồn tại → `openPath(cha)` | cùng trên |
| `openExternal(url)` | `catcut:open-external`, `fox:open-external` | 1285–1289 | chỉ `http(s)://` → `boolean` | cùng trên |
| `clearAppCache()` | `catcut:clear-app-cache`, `fox:clear-app-cache` | 1290–1303 | xoá cache/code cache/storage session cửa sổ chính → `{success:true}` | `main/ipc/registerCacheIpc.ts` |
| `getAppCacheInfo()` | `catcut:get-app-cache-info`, `fox:get-app-cache-info` | 1304–1343 | cộng dung lượng các thư mục cache dưới userData → `{bytes, formattedSize}` | cùng trên |
| `getAppVersion()` | `update:get-version` | 1344 | `{currentVersion, factoryVersion}` | `main/ipc/registerUpdaterIpc.ts` |
| `checkForUpdates()` | `update:check` | 1345 | `await W.checkForUpdates(ee, _)` → `{hasUpdate, currentVersion, requiresFullInstaller, manifest}` | cùng trên |
| `startHotUpdate()` | `update:start` | 1346 | `await W.performHotUpdate(S, ee, _)` → `{success, error?}` | cùng trên |
| `relaunchApp()` | `update:relaunch` | 1351–1353 | `W.relaunchApp()` | cùng trên |
| `markBootVerified()` (send) | `update:boot-verified` | 1347–1350 | một chiều; kiểm tra `q(senderFrame.url)` rồi `W.markBootVerified()` | cùng trên |
| `notifyUiReady()` (send) | `catcut:ui-ready` | **không có listener trong main** | hook tương thích chưa dùng | có thể giữ trong `preload` chờ renderer dọn |
| `onMaximizedChange(cb)` | `catcut:window-maximized-changed` (main → renderer) | gửi tại 1070, 1077, 1484 | `cb(isMaximized: boolean)`; preload trả hàm unsubscribe | `main/ipc/registerWindowIpc.ts` |
| `onUpdateProgress(cb)` | `update:progress` (main → renderer) | gửi tại 412 trong `performHotUpdate` | payload `{status, percent, downloadedBytes?, totalBytes?, message?}` | `main/updater/updateIpc.ts` |
| `getPathForFile(file)` | không qua IPC | preload 36–42 | `webUtils.getPathForFile(o)`, lỗi → `""` | `preload/api/files.ts` |
| `isElectron` | hằng | preload 35 | luôn `true` | `preload/api/files.ts` |

Các kênh `fox:*` chỉ tồn tại ở main (không có trong preload): `fox:get-app-info`, `fox:window-minimize`, `fox:window-maximize`, `fox:window-close`, `fox:window-is-maximized`, `fox:open-files`, `fox:open-folder`, `fox:show-in-folder`, `fox:open-external`, `fox:clear-app-cache`, `fox:get-app-cache-info`.

### 2.4 Preload (`src/preload/preload.cjs`)

| Dòng | Nội dung | Module đích |
| --- | --- | --- |
| 1–13 | Helper phát module (`s/d/p/l/u/m/g`, `module.exports = m(g)`) do bundler sinh | bỏ khi build lại từ TS; không phải logic app |
| 14 | `require("electron")` (chỉ `ipcRenderer`, `webUtils`, `contextBridge`) | `preload/index.ts` |
| 15–33 | Object `c`: `minimize`, `maximize`, `close`, `isMaximized`, `onMaximizedChange` | `preload/api/window.ts` |
| 34–61 | Object `r`: `isElectron`, `getPathForFile`, `getAppInfo`, `openFileDialog`, `openFolderDialog`, `showItemInFolder`, `openExternal`, `clearAppCache`, `getAppCacheInfo`, `getAppVersion`, `checkForUpdates`, `startHotUpdate`, `relaunchApp`, `markBootVerified`, `notifyUiReady`, `onUpdateProgress`, spread `...c` | `preload/api/app.ts`, `updater.ts`, `index.ts` |
| 62–65 | `contextBridge.exposeInMainWorld`: `catcut`, `catcutStudio`, `foxStudio` cùng object `r`; `electronAPI` = object mới `{...c, ...r}` | `preload/index.ts` |

Không có `nodeIntegration`; preload không giữ session token. Khi tách, giữ nguyên tên 4 global và danh sách method; thêm kiểm thử manifest kênh để chặn lệch giữa preload và main.

## 3. Backend (`src/backend/server.cjs`)

### 3.1 Các module app theo dải dòng

| Dải dòng `server.cjs` | Module / vai trò | Symbol và chi tiết đáng chú ý |
| --- | --- | --- |
| 19837–20166 | `qi` — đường dẫn & thư mục (nguồn sự thật của mọi path) | `Qoe` (data dir: `APP_DATA_DIR` → `ELECTRON_USER_DATA` → `LOCALAPPDATA/CatCut/User Data` → `cwd()`, 19840–19856); `ut = Qoe()` (19857); `ere`/`Ot` resources dir (19858–19860); `Wc()` danh sách thư mục static (19861–19878); `Ds(url)` resolve file static có kiểm tra path (19879–19894); `gi` = `ut/server_config.json` (19895); `$d`/`Nd` projects dir & chuẩn hóa `draftsDir` (19896–19920); `Iy` materials dir (19921–19927); `Py` videoRecord (19928); `pg`/`Sp`/`My` Videos & Audios dir (19929–20003); `Od` audio drafts (20004–20012); `_p` voice_studio dir (20013–20024); `_$` clones (20025–20031); `Ld`/`T$`/`hg` tts_history, tts_settings, cloned_voices.json (20032–20091); `C$` voices.json (20092–20097); `A$`, `er`, `us`, `tre`, `Fy`, `nre` snapshot lúc import (20098–20103); `Tp` downloadDir (20104–20112); `Iu` draftsDir (20113–20121); `Ga()` known drafts dirs (20122–20149); `cn = Iu()` (20150); `Et` uploads, `ao` Cache, `Kc` jobs (20151–20153); `Bd()` models (20154); `ore()` tạo thư mục (20155–20165) |
| 20167–20251 | Đọc settings (`k$`, `In`) | `k$()` đọc `installer_language.txt` → `"vi"`/`"en"` (20167–20180); `In()` đọc `Ry` (`server_config.json`, fallback `cwd()/server_config.json`, 20275–20280) và trả object đầy đủ (`draftsDir`, `downloadDir`, `audioDraftsDir`, `materialsDir`, `videoRecordDir`, `apiKey`, `selectedModel`, `selectedCaptionModel`, `models`, proxy/cache/rotation, `aiKeys`, `language`, `defaultFrameRate`, `defaultImageDuration`) (20181–20237) |
| 20252–20467 | `To` — settings ghi/merge/reset + favorites | `I$ = dotenv`, `Yc` path, `ds` fs; `Pu` port từ `process.env.PORT` (20259); `Ud` URL video mẫu; `mg` danh sách model Gemini (20266–20274); `Cp(j)` merge settings, bảo toàn `aiKeys` theo `id`/`key`, mask key rỗng, merge `ttsSettings.providers`, `voiceAiKeys`, ghi `server_config.json` (20282–20420); `P$()` reset về mặc định (20421–20462); `Dy`/`$y`/`Ap`/`Ep` đường dẫn & mặc định font/app favorites (20463–20466) |
| 20468–20520 | Export map `s_` của `za` + `By` | `Hf(s_, {...})` công khai `getFFmpegBin/Path`, `getFFprobeBin/Path`, `getPythonBin/Path`, `getSttBin`, `getSpawnEnv`, `getConfiguredTtsDevice`, `setConfiguredTtsDevice`, `getResolvedAutoTtsDevice`, `checkFFmpeg`, `checkFFprobe`, `PORTABLE_PYTHON_MARKER` (20468–20488); `By(c)` chuẩn hóa path từ env (20489–20493) |
| 20521–20747 | `za` — dò binary native & môi trường spawn | State `qd` (TTS device cache), `Mu` (GPU cache); `gg()` dò GPU qua `nvidia-smi`/registry PowerShell (20533–20571); `Ny`/`Oy`/`Ly` TTS device (20572–20589); `Un`/`kt` ffmpeg path/quote (20590–20614); `Zi`/`tr` ffprobe (20615–20639); `Uy` marker `.catcut-py312-ready`; `vg`/`Ip` user Python dir/kiểm tra cài (20640–20654); `$s`/`kr` python path/quote (20655–20688); `qy`/`yg` STT bin (20689–20712); `tt()` merge `process.env` + `FFMPEG_PATH`/`FFPROBE_PATH`/`PYTHON_PATH`/`TTS_DEVICE` + prepend PATH (20713–20732); `bg`/`a_` check version ffmpeg/ffprobe (20733–20745) |
| 20748–21490 | `nr` (ffprobe/ffmpeg/encoder) + R2 catalog (`Ru`) | Export map `d_` (20748–20776); `$$(json, file)` parse metadata ffprobe (20777–20850); `nr` wrapper 20883–21264: `u_` scene detect, `Go` duration, `vi`/`wg` color flags, `Hy`/`c_` cache Map, `ua`/`Gy` probe sync/async, `zy`/`sre` timing, `cre` dimensions, `Sg` audio metadata, `fs` CPU encoder spec, `N$`/`_g` blacklist GPU fail, `Vy` probe GPU encoders, `jd` best encoder, `Tg` proxy encoder chain, `lre` prewarm timeout 2500ms unref, `Dl` parallelMap, `R$`/`Va` HW decode probe cache; R2 catalog helpers 21265–21432 (`Zy`, `K$`, `G$`, `_re`, `z$`, `Ii` fetch+cache, `Ns` model URL, `$l` tải asset về cache, `Y$`, `v_`, `X$`) + `Ru` khởi tạo `Rp`/`V$`/`W$`/`zd`/`m_`/`g_`/`Sre` (21491–21502) |
| 37352–37437 | STT model metadata | Hàm hoisted `Y9` (snapshot `K9`), `Ki` (assign `K9`), `X9` (`whisper-small`), `J9` dir models, `Z9`, `Axe`, `Exe`, `Q9` (37352–37410); `R1` wrapper: `W9` cấu hình model (37416–37426), `K9` state ban đầu (37427–37436), `kxe` (37436) |
| 37438–38052 | FFmpeg runner + profiler export | `Ixe` (37438), `ml(label, cmd, procs, opts)` spawn ffmpeg shell, parse stats/progress, stall/timeout, kill tree, push vào `Nh` Map (37444–37598), `Tk` (37599); `E0`: `mf`/`D1`/`hf`/`hl` perf_hooks/`gf` child_process, `Nh` Map (37620), `eH` (37621), `A0` production flag (37622–37624), class `_k` profiler (37625–38051) |
| 38053–38203 | Export progress + router `yf` (module `nu`) | Hàm `Ck(jobId, percent, stage, reset?)` cập nhật `Zs` Map (38053–38058), `qr(pid)` kill tree (38059–38066), `Da(res, cb)` chờ response close (38067–38080); `nu`: `ts = new Map()` active jobs, `Zs = new Map()` progress, `setInterval` dọn progress >30 phút mỗi 15 phút **không `.unref()`** (38096–38101), `yf = Router()` (38102) với 6 route export phụ; export `oH = yf` (38202) |
| 38204–39710 | Native STT runtime (khối hoisted) | Export map `Lk` (38205–38228): `ensureSttRuntimeDownloaded` (`Ok`, 38480), `ensureGgmlModelDownloaded` (`hH`, 38658), `ensureSpeechRecognitionReady` (`mH`, 38739), `transcribeAudioFileWithNativeStt` (`H1`, 38974), `cancelActiveNativeStt` (`q1`, 38342), `registerActiveSttChild` (`Fk`, 38336), `unregisterActiveSttChild` (`U1`, 38339), `resetNativeSttCancelFlag` (`Rk`), `isNativeSttCancelled` (`rd`), `isNativeSttAvailable` (`Dk`), `isNativeSttInstalled` (`fH`), `getGgmlModelDir/Path` (`$k`/`j1`), `isGgmlModelCached` (`Nk`), `GGML_MODEL_*`, `STT_RUNTIME_*`. State: `P0`,`dH`,`Dc` (child hiện tại), `M0` Set child, `ta` cờ cancel, `Ik`/`N1`/`L1` GPU probe, `k0`/`I0` download promise (39732–39741). Hàm phụ: `Pxe`/`rH`/`O1`/`Mxe` kiểm tra DLL Vulkan/MSVC (38229–38334); `F0` tải file (38399), `Oxe`/`Lxe` lọc hallucination, `Rxe` convert WAV 16k (38807–38834), `iH` phân tích WAV (38748–38806) |
| 39711–39808 | `Lh` — metadata ngôn ngữ & lọc noise STT | `Dxe` map ngôn ngữ → mã (`en`, `vi`, `zh`, `ja`, `ko`…), `gH` regex noise cơ bản, `$xe` regex câu kết/thank you/subscribe (39742–39807) |
| 39809–46702 | **Vendor** `$G` (gl-transitions) | `d["exports"] = [ { name: "Accordion", paramsTypes, defaultParams, glsl, author, license, … }, … ]` |
| 46705–48370 | Media/proxy + project store helpers | `yre` probe kích thước video/rotation (46732–46764), `Cg` (46765–46848), `Wa` cấu hình proxy 360/540/720p (46849–46874), `Ky`/`Wy`/`bre`/`Ag` dò encoder & chọn spec proxy (46875–46991), `Fu` tạo proxy cache (47127–47552); `vc` sanitize tên project (47553–47557); `yi` Map id/tên → đường dẫn project (47558); `sn(id, name)` resolve project dir có kiểm tra path & cache (47559–47628); `da(id, name)` tạo/đặt tên thư mục project (47629–47708); `U$` (47709–47750, helper đọc/chuẩn hóa file project); `Yy` Map promise ghi tuần tự theo project (47751); `Zc` Map đếm direct-link theo path (47752); `Jy`/`q$` add/release direct link (47753–47768); `xre` rebuild `Zc` từ tất cả `project_config.json` (47769–47791); `to(projectId, …)` ghi config theo hàng đợi `Yy` + cập nhật folder rename (47792–47750); `wre` (47856), `h_`/`Fp` thumbnail cover & thumbnailUrl (47867–48063), `Xy` merge thư mục (48064–48079), `j$` consolidate project trùng id (48080–48162), `Mp` (48163), `H$` sync `importedAudio` từ `mediaAssets.source === "audio_tab"` khi đọc/save (48177–48370) |
| 48371–50476 | Footage Finder + YouTube + yt-dlp | `kg = yt-dlp.exe/yt-dlp`, `y_` URL tải, `Du` `<ut>/bin`, `yc` binary đích, `b_` metadata (48384–48396); `Cre` tìm binary trong PATH, `Mg` dò `deno.exe`/PATH, `Are`/`Qy` đọc/ghi meta, `J$` chạy `--version`, `Ig`/`Pg` kiểm tra, `Np` ensure, `nb` tải/cập nhật yt-dlp từ GitHub/R2 (48397–48589); YouTube internal API `Ere` + headers `Ire` (48591–48600); cache/parse search `Ol` Map (48605), `Nl`/`Dre`/`$re`/`Nre`/`Ore`/`Lre`/`Bre` parse renderer; `Ure`/`Q$`/`eN` phân trang & search (48784–48916); publish cache `__`, `w_` Map + `T_`/`rN`/`iN`/`sN`/`cN`/`nN` filter/sort + `jre`/`lN`/`uN`/`Hre`/`dN` (48917–49162); `pN` tên file cut (49163), `Vd` xoá file (49171), `Gre` map lỗi yt-dlp tiếng Việt (49186–49219), `Wd` Map job download (49220), `Ll` Map process (49221), `Qc = EventEmitter` (49222), `zre=2`, `hN`/`mN`/`pa`/`ib`/`gN`/`Wre` queue download & trim (49224–49481), helpers path footage `M_`, `vN`, `Os`, `Yre`, `bN`, `Xre`, `Bp`, `Up`, `Ka`, `F_`, `xN`, `R_`, `wN`, `SN`, `qp`, `_N`, `TN`, `Jre` (49482–50232); heatmap `sb` Map (50228), `k_` cache dir (50229), `Qre`… `yN`/`E_` Map + `AN` array + `oie`/`rie`/`iie`/`aie`/`sie`/`IN`/`PN` (50233–50475) |
| 50477–51279 | Edge TTS | `rT` crypto/ws deps (50477–50491), `jO` trusted client token (50492), SHA-256/guid/DRM helpers `tl`…`cse` (50544–50817), `lse`/`LO`/`use` tạo request & VTT (50818–50972), `Hg` execFile ffmpeg helper (50973), `Tb`/`Cb`/`tT`/`dse`/`Jp`/`Sc` tổng hợp Edge TTS, ghép audio, chuẩn hóa tốc độ/cao độ (51002–51279) |
| 51280–51432 | Python runtime tự tải | `Qi` fs, `KO` os, `_c` path, `YO` child_process; `VO` URL zip runtime python R2 (51285), `Gg` promise tải (51286), `Ab` Set listener huỷ (51287); `iT` broadcast huỷ, `WO` spawn + AbortError, `fse` giải nén `tar.exe` fallback PowerShell, `Qd` python path, `Gg` temp dir (51353–51408); phần 51409–51432 helper liên quan |
| 51433–51596 | Telemetry | `sT` fs/os/path/crypto; `pse` worker URL, `hse` 240s, `mse` 8s, `gse` 4s, `nl`/`Eb` state (51439–51444); `ZO`/`QO`/`Pb` installId & enable check (51447–51471); `e8`/`vse`/`yse`/`bse` lấy thông tin thiết bị/OS; `t8` POST telemetry; `Ib` gửi định kỳ, `aT` interval unref (51527–51596); `zg`/`n8` track event (51564–51579) |
| 51597–51689 | Tiện ích danh sách model Gemini | `Mb` sort/format model, `r8` filter pro/flash, `i8` filter flash-lite (51597–51689) |
| 51690–66437 | **Vendor** `@google/genai` | SDK scope phẳng; `kh = class` (GoogleGenAI, 66304–66417); `Yu` đọc env biến Google (66418–66436); `oj`/`xxe` (66427–66437) |
| 66438–66542 | Wrapper AI | `ga(apiKey?)` tạo `new kh({apiKey, httpOptions:{headers:{"User-Agent":"aistudio-build"}}})` (66439–66443); state `eu`, `D9`, `wxe` 600s (66444–66446); `va(model?, req, …)` cascade model: dùng `In().models`, `r8`/`i8`, bỏ model `live`/`preview`/`2.5`/`2.0`…, prune `thinkingConfig`, retry khi 429/503 (66447–66542) |
| 66543–66667 | Thống kê dung lượng / tải file | `P1` tải file có cache >1KB (66549), `L9` hash 64KB đầu (66580), `ff`/`tu`/`Rh`/`Dh` tính dung lượng thư mục/cache (66598–66667) |
| 66668–66720 | Sealed catalog | `T0` fs, `xk` crypto, `qi()`; `M1` magic header, `Sxe` salt `"catcut::studio-catalog::v1-aes256gcm::…"`, `_xe` key SHA-256 (66672–66679); `q9` Map cache (66680); `Txe` giải mã AES-256-GCM + gunzip + JSON (66681–66696); `F1(name, fallback)` nạp từ `__dirname/data/<name>.dat` (sealed) hoặc `server/data/<name>.{json,dat}` trong `cwd()`/`Ot`, cache theo `mtimeMs` (66697–66720) |
| 66721–66821 | Preview scripts cho cloned voices | `wk()`/`H9()` đọc `preview_scripts` từ `F1`; `G9` map tên ngôn ngữ → mã; `z9` phân loại category; `Cxe` FNV hash; `Sk`/`V9` chọn câu mẫu theo ngôn ngữ/category/seed (66721–66821) |
| 66822–66858 | Child-process helper dùng chung | `Ru()` khởi tạo catalog; `Uke = promisify(exec)`; `Bxe(pid)` taskkill `/pid … /T /F` hoặc `SIGKILL`; `ou(cmd, opts, signal)` exec có AbortError `CANCELLED` (66823–66858) |

### 3.2 Danh sách router, mount và miền nghiệp vụ

Tổng: **19 router** (bao gồm app gốc `Yn`), **177 đăng ký route**; 165 route `/api` (155 path `/api` duy nhất vì có path dùng cho nhiều method), 12 route static GET trên `Yn`. Không có cặp `(method, path)` trùng nhau.

| Router | Tạo tại `server.cjs` | Mount / alias | Số route | Dòng route | Miền nghiệp vụ | Package đích đề xuất |
| --- | --- | --- | ---: | --- | --- | --- |
| `yf` | 38102 (trong module `nu`) | `dd.use(oH)` 103598; `oH = yf` 38202 | 6 | 38103–38173 | Export phụ trợ: `/api/export-progress/:jobId`, check-unique-name, captions, performance report, export-cancel | `backend/export/progress-router.ts` (cùng `export/jobs.ts`) |
| `no` | 66859 | `Yn.use(EH)` 111280; `EH = no` 69351 | 39 | 66860–69236 | Trộn 4 nhóm: system/settings/favorites/diagnostics (12), `GET /api/tts/voices` (1), cloned voices (10), voice studio (14), benchmark save-report + diagnostic (2) | `backend/system/router.ts`, `backend/voice/tts-voices-router.ts`, `backend/voice-clone/router.ts`, `backend/voice-studio/router.ts` |
| `$0` | 69356 | `Yn.use(IH)` 111281; `IH = $0` 69409 | 4 | 69358–69406 | B-roll: liệt kê, upload, xoá, tải placeholder | `backend/broll/router.ts` |
| `B0` | 70241 | `Yn.use(NH)` 111282; `NH = B0` 70540 | 4 | 70242–70256 | Auto captions (Whisper native): models, progress, cancel, start | `backend/captions/router.ts` |
| `jh` | 71955 | `Yn.use(zH)` 111283; `zH = jh` 73318 | 5 | 71956–73296 | **Trộn:** AI Clipping (`POST /api/ai-clipping`, 71956) + Projects history (4 route, 73199–73296) | `backend/ai/clipping-router.ts`, `backend/projects/history-router.ts` |
| `Gh` | 79533 | `Yn.use(yG)` 111284; `yG = Gh` 82153 | 5 | 79534–82126 | AI Recap: script, translate, preview-audio, digest, rescan | `backend/ai/recap-router.ts` |
| `Lo` | 82391 | `Yn.use(_G)` 111285; `_G = Lo` 85903 | 31 | 82584–85867 | **Trộn:** projects CRUD/upload/save/cache/proxy (25), telemetry filmstrip (2), export-still-frame (1), media stream/check/reveal (3) | `backend/projects/router.ts`, `backend/telemetry/router.ts`, `backend/export/still-frame-router.ts`, `backend/media/router.ts` |
| `xz` | 90845 | `dd.use(wz)` 103599; `wz = xz` 90951 | 1 | 90846 | Export benchmark 10s | `backend/export/benchmark-router.ts` |
| `Y0` | 100437 | `dd.use(u7)` 103600; `u7 = Y0` 101159 | 4 | 100740–101098 | GL seam: extract, cache-check-batch, binary upload, render | `backend/export/gl-seam-router.ts` |
| `p7` | 101165 | `dd.use(h7)` 103601; `h7 = p7` 101603 | 1 | 101166 | Export timeline ZIP | `backend/export/timeline-zip-router.ts` |
| `em` | 101707 | `dd.use(y7)` 103602; `y7 = em` 102159 | 5 | 101708–101793 | **Trộn:** cleanup-export-file + cleanup-all-old-exports (2) + video reverse progress/cancel/start (3) | `backend/export/cleanup-router.ts`, `backend/video/reverse-router.ts` |
| `su` | 102166 | `dd.use(x7)` 103603; `x7 = su` 102558 | 8 | 102180–102419 | Export cache upload/check: sticker, filter-overlay, text-overlay, text-animation (4 cặp check/upload) | `backend/export/cache-upload-router.ts` |
| `dd` | 103597 | `Yn.use(N7)` 111286; `N7 = dd` 109419 | 1 (+6 sub-router) | 103604–109418 | `POST /api/export-video`: điều phối pipeline render/ffmpeg; mount `oH`, `wz`, `u7`, `h7`, `y7`, `x7` tại 103598–103603 | `backend/export/render-router.ts` |
| `Q0` | 109428 | `Yn.use(j7)` 111287; `j7 = Q0` 109584 | 4 | 109475–109566 | Update backend: manifest, download-demo, install, relaunch | `backend/update/router.ts` |
| `Zr` | 109590 | `Yn.use(z7)` 111288; `z7 = Zr` 110177 | 22 | 109591–109976 | Footage Finder: projects, search, heatmap, formats, publish-dates, cuts, download/export, add-to-editor | `backend/footage/router.ts` |
| `nv` | 110183 | `Yn.use(J7)` 111289; `J7 = nv` 110426 | 4 | 110323–110414 | Auth Supabase/Google: session, google/start, callback, signout | `backend/auth/router.ts` |
| `_i` | 110431 | `Yn.use(tV)` 111290; `tV = _i` 110737 | 19 | 110495–110718 | R2 catalog: status, catalog/{audio,models,promo,stickers,filters,transitions,effects,voices,text-effects,text-animations,animations,notifications,community,legal,support}, cache-status, prefetch, notifications/read | `backend/catalog/router.ts` |
| `rV` | 110744 | `Yn.use(iV)` 111291; `iV = rV` 110990 | 1 | 110857–110889 | Feedback (Telegram/local file + Blob) | `backend/feedback/router.ts` |
| `Yn` | 110992 (`du = Yn` 111297) | app gốc | 13 | 111041–111236 (+ static/middleware) | `POST /api/debug-log` (111041); 12 static GET (`/public/audio/…`, `/audio/…`, `/promo/…`, notifications, support, stickers, voice-previews) 111198–111236; auth middleware 111014–111024; filmstrip header middleware 111025–111038; parser 2000mb 111039–111040; static mounts `/public`, `/uploads`, `/public/uploads`, `/voice-previews`, `/cloned-voices`, `/projects/footage_hub/:projectIdentifier`, `/projects/:projectIdentifier`, `/projects` (111171–111279); error handler 111292–111296 | `backend/http/createApp.ts`, `backend/system/debug-log-router.ts`, `backend/media/static-routes.ts`, `backend/projects/static-routes.ts` |

**Ghi chú mount:** Yn mount theo đúng thứ tự `EH` (`no`) → `IH` (`$0`) → `NH` (`B0`) → `zH` (`jh`) → `yG` (`Gh`) → `_G` (`Lo`) → `N7` (`dd`) → `j7` (`Q0`) → `z7` (`Zr`) → `J7` (`nv`) → `tV` (`_i`) → `iV` (`rV`) tại 111280–111291, rồi error handler 111292–111296. `dd` mount nội bộ `oH`→`wz`→`u7`→`h7`→`y7`→`x7` tại 103598–103603 trước route `/api/export-video`.

### 3.3 Singleton có trạng thái và điểm ghép nối

| Nhóm | Biến / cấu trúc | Dòng `server.cjs` | Vai trò / rủi ro khi tách |
| --- | --- | --- | --- |
| Project store | `yi` Map | 47558 | Cache `id`/`name` → đường dẫn project; làm mới bởi `sn`/`da`; cần invalidate khi xoá/đổi tên |
| Project store | `Yy` Map | 47751 | Hàng đợi promise ghi `project_config.json` theo `projectId` (tuần tự hoá ghi); nếu tách `to()` khỏi map sẽ hỏng ghi đồng thời |
| Project store | `Zc` Map | 47752 | Đếm tham chiếu direct-link theo path (dùng bởi `Jy`/`q$`, rebuild `xre` 47769–47791) |
| Project store | `Yy`, `yi`, `Zc` khởi tạo ngay khi import | 47751–47791 | `xre()` gọi cuối khối khởi tạo (47791) đọc toàn bộ project config → side effect lúc import |
| Footage / YouTube | `Ol` Map | 48605 | Cache search YouTube, có TTL 1200s (`Mre` 48602), giới hạn 80 (`Fre` 48603), dọn trong `Rre` 48606 |
| Footage / YouTube | `w_` Map, `T_` | 48917–48948 | Cache `publishedAt` theo videoId + file `cache/publish_cache/<id>.json` |
| Footage / YouTube | `Wd` Map, `Ll` Map, `Qc` EventEmitter | 49220–49222 | Job map download/cut; process map đang chạy; event bus `job_update`; giới hạn listener 100 |
| Footage / YouTube | `Bl` Map, `ab` Map, `sb` Map | 49584, 50001, 50228 | Cache/process map cho cut/ffmpeg, map cache khác, heatmap cache |
| Footage / YouTube | `yN` Map, `E_` Map, `I_` (số), `AN` (mảng) | 50237–50240 | Heatmap job map / queue / concurrency (giới hạn `tie = 2`, 25s) |
| Footage / YouTube | `$p`, `Eg`, `Dp` | 48394–48396 | State tải/cập nhật yt-dlp (retry, in-flight promise, kết quả dò `deno`) |
| Python runtime | `Gg`, `Ab` Set | 51286–51287 | Promise tải runtime dùng chung + tập listener huỷ (`iT`) |
| Telemetry | `nl`, `Eb`, `aT`, `kb`, `o8`… | 51443–51596 | State installId/queue telemetry; interval gửi định kỳ `aT` đã `unref()` (51591) |
| R2 catalog | `zd` Map, `m_` Map, `g_` Map | 21498–21500 | `zd`: cache kết quả catalog (TTL `V$=300s`); `m_`: in-flight request dedupe; `g_`: in-flight tải asset |
| Sealed catalog | `q9` Map | 66680 | Cache `data` theo tên + `filePath`/`mtimeMs` |
| ffprobe/ffmpeg | `Hy` Map, `c_` Map | 20935–20936 | `Hy`: cache metadata theo `path:mtimeMs:size`; `c_`: in-flight async probe dedupe |
| Encoder | `N$` Set, `jy`, `xg`, `R$` Map, `lre` | 21073–21210 | Set encoder GPU lỗi (blacklist trong session), promise dò encoder, mảng encoder khả dụng, cache HW decode, prewarm timer (unref 21194) |
| Export runner | `Nh` Map, `eH` | 37620–37621 | Cache kết quả/chẩn đoán tiến trình ffmpeg gần đây (giới hạn 20 trong `Ixe` 37438–37443) |
| Export jobs | `ts` Map, `Zs` Map | 38096–38097 | `ts`: jobId → controller/processes/cancel; `Zs`: jobId → `{progress, stage, updatedAt}`. Là closure của `nu`, dùng bởi 6 route `yf` + `Ck` + `qr`/`Da` + `dd` |
| Export jobs | `setInterval` dọn `Zs` | 38098–38101 | Chạy mỗi 900s, xoá entry >1800s; **không gọi `.unref()`** → có thể giữ event loop sống trong test nếu import module |
| Export nội bộ | `If` Set, `ud` Map | 101612–101613 | State timeline ZIP (`ld` cập nhật tiến độ 101614) |
| Export nội bộ | `Iw` Map | 103394 | Map dùng trong pipeline `/api/export-video` (hàm `ywe` 103395…) |
| Export nội bộ | `Sl` Map | 98549 | Cache đo/đo chữ (font metrics) cho text overlay |
| Hiệu ứng | `B1e` Map, `W1e` Map | 93849, 96056 | Registry effect text/visual keyed by id; dữ liệu tĩnh khởi tạo từ mảng lớn |
| Project/ffmpeg cache | `Cf` Map, `q0` Map, `Zk` Set | 82327, 82567–82568 | `Cf`: cache giới hạn theo RAM (`y1e` 600/2500 entry, 82328), `Xk`/`wG`; `q0`/`Zk` dùng trong helper project/proxy (82569+) |
| Voice Studio | `Qs` Map, `G1` Map | 68086–68087 | Trạng thái tải/xoá model engine TTS; route `/api/voice-studio/models/*` đọc trực tiếp |
| Voice / settings | `Uk` Set | 67611 | Tập đường dẫn mẫu giọng đã upload được phép trả qua `/api/cloned-voices/local-sample` (`CH` 67612–67626) |
| AI Clipping | `jk` Map | 70929 | Job map cho AI Clipping (route 71956) |
| STT | `K9` (object), `kxe`, `W9` | 37409–37427 | State tiến độ transcribe dùng bởi `Ki`/`Y9` (37352–37357); `W9` catalog model |
| STT | `M0` Set, `Dc`, `ta`, `Ik`, `N1`, `L1`, `k0`, `I0` | 39732–39741 | Active child processes, child hiện tại, cờ cancel, promise tải runtime/model dùng chung |
| Auth | `tv` Map, `Mw`, `Ff` | 110184–110187 | `tv`: OAuth state → `{createdAt,…}`, TTL 600s (`Swe` 110185); `Mw`: PKCE/flow tạm; `Ff`: `ut/auth_session.json` |
| Gemini | `eu`, `D9`, `wxe` | 66444–66446 | Nhớ model ưu tiên gần nhất trong 600s, phục vụ cascade `va` |

**Ràng buộc thứ tự khởi tạo:** `ut = Qoe()` (19857), `cn = Iu()` (20150), `Et`/`ao`/`Kc` (20151–20153), `Ry` (20275–20280), `Pu` (20259) đều tính **một lần lúc import**. Đổi settings sau khi import chỉ ảnh hưởng các hàm gọi `Iu()`/`Tp()` động, không đổi `cn`/`Et`/`ao`/`Kc`. Khi tách module phải giữ singleton mặc định khởi tạo lazy hoặc truyền `paths`/`settings` đã resolve từ ngoài để test được.

### 3.4 Biên native, FFmpeg/FFprobe, Python, STT và I/O

| Biên | Hàm / dòng `server.cjs` | Hành vi & hệ quả khi tách |
| --- | --- | --- |
| Dò binary | `Un`/`kt` ffmpeg (20590–20614), `Zi`/`tr` ffprobe (20615–20639), `$s`/`kr` python (20655–20688), `yg` STT (20690–20712) | Ưu tiên `process.env.FFMPEG_PATH`/`FFPROBE_PATH`/`PYTHON_PATH`/`CATCUT_STT_PATH` → `Ot/bin` → `process.resourcesPath/bin` → `cwd()/bin` → tên lệnh trần. Luôn gọi qua `tt()` |
| Môi trường spawn | `tt()` (20713–20732) | Copy `process.env`, đặt `FFMPEG_PATH`, `FFPROBE_PATH`, `PYTHON_PATH`, `TTS_DEVICE = Ly()`, prepend thư mục binary vào `PATH`. Mọi module spawn nên nhận env từ một `RuntimeEnv` service, không đọc `process.env` rời rạc |
| FFprobe metadata | `$$` parse (20777–20850), `ua` sync cache (20937–20963), `Gy` async dedupe (20964–20996), `zy`/`sre` timing, `cre` dimensions, `Sg` audio (21029–21057) | Cache `Hy` không giới hạn kích thước; key gồm `mtimeMs` + `size`. Có bản trùng logic probe ở `yre`/`Cg` (46732–46764) — cần gộp về `media/probe.ts` |
| Encoder GPU | `Vy` probe NVENC/AMF/QSV/MF (21085–21183), `jd`, `Tg` (21184–21190), `_g` blacklist (21074–21082), `Va` HW decode (21211–21262) | Chạy probe ffmpeg thật lúc runtime; `lre` prewarm sau 2500ms. Khi test phải inject `spawn`/`exec` hoặc tắt bằng env (`CATCUT_PROXY_CPU_ONLY=1`, `CATCUT_DISABLE_HWDECODE=1`) |
| Chạy ffmpeg export | `ml` (37444–37598) + `E0` profiler `_k` (37625–38051) + `qr` kill tree (38059–38066) | Parse `-stats`, progress, speed, fps; stall timeout; `spawn(cmd, {shell:true, windowsHide:true, env: tt()})`; đẩy process vào Set do exporter truyền; log vào `Nh` |
| Export video | `dd.post("/api/export-video")` (103604–109418) + helpers 85903–100436 | Một handler khổng lồ (~5.800 dòng) gọi các hàm dựng filter/ffmpeg (`TG`, `Vh`…`fP`, `Xh`…) và state `ts`/`Zs`/`Iw`/`If`/`ud`/`Sl`. Tách theo pipeline stage, không cắt theo dòng |
| GL seam / cache upload | `Y0` routes 100740–101098, helpers `lwe`/`Tw`/`uwe` 100438–100462; `su` routes 102180–102419, helper `pwe` 102167 | Body binary qua `raw({limit})`; header cache key/fps/kích thước; đọc `Cache` (`ao`) trực tiếp |
| Timeline ZIP / Video reverse | `p7` 101166 + helpers `ld`/`dwe`/`fwe`/`yP` 101614–101700; `em` 101783–101793 | `yP` spawn ffmpeg (env `tt()`) đảo video/audio; `If`/`ud` map trạng thái ZIP |
| yt-dlp | `kg`…`nb`/`Np` (48384–48589), `Kre`/`M_`/`KR` job runner (49335–49583) | Tải binary từ GitHub hoặc R2 catalog `yt_dlp` (48525), lưu `<ut>/bin`; exec ffmpeg cắt video (`Wd`/`Ll`/`Qc`); `nb` dùng `fetch` toàn cục |
| Python runtime | 51285–51432 (`VO`, `iT`, `WO`, `fse`, `Qd`, `Gg`) | Tải zip R2, giải nén `tar.exe` (fallback PowerShell `Expand-Archive`), theo dõi listener huỷ `Ab`; `Qd` dựa vào `$s()`/`Ip()` |
| Edge TTS | `cse` websocket endpoint `wss://speech.platform.bing.com/...` (50799), `Jp` tổng hợp (51060–51101), `Sc` ghép audio (51114–51279) | Phụ thuộc mạng Microsoft + `ws` bundle (dùng `i$` wrappers 50477+); test nên mock WebSocket/ffmpeg |
| Native STT (Whisper) | `Ok` 38480 (runtime), `hH` 38658 (model), `mH` 38739, `H1` 38974, registry `Fk`/`U1`/`q1`/`Rk`/`rd` 38336–38369 | Tải `stt_runtime_v2` zip & `ggml-small-q5_1.bin`; probe Vulkan (`Mxe` 38252); spawn binary `catcut-stt`; state `M0`/`Dc`/`ta`. Hàm `Ki` cập nhật tiến độ được gọi từ route auto-captions (`B0`) |
| Gemini SDK | vendor 51690–66437; `ga`/`va` 66439–66542 | `ga` tạo client với `apiKey` (tham số hoặc `GEMINI_API_KEY`); `va` cascade model & retry 429/503; route AI Clipping/Recap gọi `va`; key người dùng lấy từ `In()` (`server_config.json`) |
| Electron trong backend | `require("electron")` tại 50437 (`shell.showItemInFolder`/`openPath` trong helper reveal) và 110209 (`safeStorage` mã hoá `auth_session.json`) | Backend **không thuần Node**: cần adapter `ShellAdapter`/`SecretStore` (fallback `null`); production từ chối ghi plaintext auth (110242–110245) |
| HTTP ngoài | `fetch` tới R2 `Sre`/`Zy` (21266–21267, 21313…), HuggingFace/GitHub (yt-dlp, STT), Microsoft TTS, Supabase (110278+), Telegram (110850+), telemetry worker `pse` (51439) | Nên gom vào `infra/httpClient.ts` để mock trong test |

### 3.5 Thứ tự pipeline HTTP và khởi động backend

1. `Yn = express()` (110992), token `aV = CATCUT_SESSION_TOKEN` (110993), `Rw = Buffer.from(aV)` (110994), danh sách prefix bảo vệ `Wwe` (110995–111007): `/api/`, `/projects/`, `/uploads/`, `/cloned-voices/`, `/public/`, `/voice-previews/`, `/audio/`, `/promo/`, `/notifications/`, `/support/`, `/stickers/`.
2. `Kwe(c)` so sánh timing-safe (111008–111013); middleware auth (111014–111024): bỏ qua khi chưa có token; luôn cho `GET /api/auth/callback` (111019); path được lowercase + gộp slash (111016–111018); trả `403 {"error":"Forbidden"}`.
3. Middleware thêm `Cache-Control: no-store` cho response lỗi có path chứa `filmstrip` (111025–111038).
4. `express.json({limit:"2000mb"})` + `urlencoded({limit:"2000mb", extended:true})` (111039–111040).
5. `POST /api/debug-log` (111041–111170) — production trả `204`; dev log payload `FILMSTRIP_ENGINE_SOURCE`, `PLAYER_LATENCY`, `PLAY_LATENCY`…
6. Route static trên `Yn` (111171–111236); mount static `/public`, `/uploads`, `/public/uploads`, `/voice-previews`, `/cloned-voices`; `/projects/footage_hub/:projectIdentifier` (111267–111272) **trước** `/projects/:projectIdentifier` (111273–111278) **trước** `/projects` static (111279).
7. Mount 12 router theo thứ tự 111280–111291; error handler cuối (111292–111296) trả `416` nếu `RangeNotSatisfiableError`, còn lại `status(c.status || 500).json({error: c.message || "Internal Server Error"})`.
8. `du = Yn` (111297); `To()` gọi lại (111298) — lưu ý `To` đã gọi ở 20252 wrapper và `To()` ở 46714, 51438, 66438… (dùng để đảm bảo init một lần, `vr` cache).
9. `Ywe()` (111299–111333) dọn artifact export cũ (`<ut>/jobs/job_*`, `<ut>/jobs/gl_seams/*`, `<ut>/public/*` cũ >1h trừ `.mp4/.mov/.mkv/.webm/.mp3/.wav/.zip`); `process.on("uncaughtException"/"unhandledRejection")` chỉ log (111334–111339).
10. `Xwe()` (111340–111454): `http.createServer(du)`; nếu `NODE_ENV !== "production"` thì `await import("vite")` + `createServer({ middlewareMode:true, hmr:{server:c}, appType:"spa", plugins:[catcut-dev-boot-prefs] })` rồi `du.use(h.middlewares)` (111342–111375); production phục vụ static UI từ `CATCUT_ACTIVE_DIST` → `Ot/dist` → `cwd()/dist`, chèn `window.__CATCUT_BOOT_PREFS__` vào `</head>` (111376–111414), chặn `.cjs/.map/.env` (111409–111411), `GET /` và `GET *` trả `index.html` (111413–111414); `listen(Pu, "127.0.0.1")` (111427), log `CatCut Server running directly…`, gọi `o8()` (111428), gọi `globalThis.__catcutServerReady` nếu có (111429–111433), `process.parentPort?.postMessage({type:"ready", port: Pu})` (111435), sau 1500ms chạy `j$()` và `Ywe()` (111437–111446). SIGTERM/SIGINT đóng server (111448–111453).
11. Cổng tự khởi động (111455–111459): `Xwe()` được gọi khi `CATCUT_EMBEDDED === "1"` **hoặc** (`NODE_ENV !== "test"` && `!TEST_RUNNER` && argv không chứa `test_`/`scratch`). Main đặt `CATCUT_EMBEDDED="1"` (main:874) nên khi fork backend luôn auto-start; test harness muốn import app mà không listen phải gọi factory (đề xuất mới) hoặc kiểm soát các env này.

## 4. Điểm ghép nối rủi ro, router trùng/ẩn

1. **Router trộn miền — `jh`:** tạo ở 71955, `POST /api/ai-clipping` ở 71956 nhưng 4 route history `/api/projects/:id/history/:type…` ở 73199–73296 nằm cùng closure; alias `zH = jh` (73318) mount 111283. Muốn tách `projects/history-router.ts` phải đăng ký cùng thứ tự với `projects` router hiện tại (history chạy trước `_G`/Lo).
2. **Router trộn miền — `em`:** cleanup export (`/api/cleanup-export-file` 101708, `/api/cleanup-all-old-exports` 101744) và video reverse (`/api/video/reverse/progress/:jobId` 101783, `/cancel` 101788, `/api/video/reverse` 101793) chung một `Router()` (101707), mount trong `dd` (103602).
3. **Router trộn miền — `Lo`:** projects/media (82391, route 82584–85867) chứa `/api/telemetry/filmstrip-stats` + `/reset` (85305, 85308), `/api/export-still-frame` (85395), `/api/media/stream` (85771), `/api/media/check-file-exists` (85844), `/api/media/reveal-in-folder` (85867).
4. **Router trộn miền — `no`:** 39 route trải 4 miền: system/settings/favorites/tts-voices (66860–67372), cloned voices (67529–67977), diagnostic/benchmark (68000–68031), voice studio (68100–69236). `GET /api/tts/voices` (67372) nằm trước cloned voices nên tách theo nhóm cần đặt đúng thứ tự khi mount.
5. **Mount lồng và thứ tự trong `dd`:** `dd.use(oH)` (`yf`) rồi `wz` (`xz`), `u7` (`Y0`), `h7` (`p7`), `y7` (`em`), `x7` (`su`) (103598–103603). `yf` được tạo trong module `nu` (38102) và chỉ export qua `oH` (38202); route của `yf` đọc trực tiếp `ts`, `Zs` (38096–38097) — không còn map đó thì `/api/export-progress/:jobId` (38103) và `/api/export-cancel` (38173) hỏng.
6. **Route đăng ký nhiều dòng dễ bị grep bỏ sót (5 route):**
   - `POST /api/export/gl-seam-bin` — 100924–100926 (`Y0["post"](` dòng 100924, path dòng 100925, `raw` body parser dòng 100926);
   - `POST /api/export/sticker-upload` — 102193–102195;
   - `POST /api/export/filter-overlay-upload` — 102309–102311;
   - `POST /api/export/text-overlay-upload-batch` — 102353–102355;
   - `POST /api/export/text-anim-upload` — 102419–102421.
   Đây là các route dùng `raw({limit})` riêng (120mb/60mb/20mb/80mb/120mb), khác global `json/urlencoded` 2000mb. Mọi script kiểm kê route phải parse nhiều dòng hoặc dùng AST; bảng đối chiếu hiện tại cho thấy `API-MAP.md` đã có đủ các path này (157 mục, gồm `/api/*` và `/api/voice-studio/audio/`), 165 đăng ký route không trùng method+path.
7. **Không có route sinh động bằng biến/loop:** tất cả 165 route `/api` đều có path literal (kể cả 5 route nhiều dòng); các path không phải route gồm phần dựng URL như `/api/voice-studio/audio/` (69088) và query `/api/media/stream?path=` (69293, 84447…). Tuy nhiên production có catch-all `du.get("*", q)` (111414) trả `index.html` cho GET không khớp, và Vite middleware nuốt mọi request trong dev (111375) — đây là "route ẩn" về hành vi, dễ gây lỗi 200 HTML thay vì 404 JSON cho `/api` lạ.
8. **Auth chỉ nằm ở danh sách prefix `Wwe` (110995–111007)** + check `g === "/api"` (111020) + ngoại lệ GET `/api/auth/callback` (111019). Thêm route dưới prefix mới ngoài danh sách sẽ hở; auth middleware chạy trước body parser nên route phải mount sau 111014–111040. `APP_DATA_DIR`/`CATCUT_SESSION_TOKEN` phải có **trước khi import** vì paths/token đọc ở top-level.
9. **`globalThis.__catcutApprovedExportDirs` không qua được ranh giới tiến trình:** main thêm thư mục vào set ở `main.cjs:1270` (trong handler `catcut:open-folder`), backend đọc set này ở `server.cjs:85432–85434` trong handler `/api/export-still-frame` (bắt đầu 85395) để cho phép đích xuất. Mặc định main chạy backend bằng `utilityProcess.fork` (`main.cjs:888–893`, `pe = "utility"` 641–645) → hai process, set trong backend luôn rỗng; chỉ chế độ `CATCUT_SERVER_MODE=inprocess` mới chia sẻ. Đây là hành vi hiện tại cần test đặc tả trước khi sửa (có thể chuyển thành thông điệp IPC hoặc whitelist tường minh, nhưng đó là thay đổi hợp đồng phải ghi ADR/test).
10. **Nhiều nguồn sự thật cho job/cache:** export dùng `ts`/`Zs` (38096–38097) + `Iw` (103394) + `If`/`ud` (101612–101613); footage dùng `Wd`/`Ll`/`Bl`/`ab`/`sb`/`yN`/`E_` (49220–50240); `Cf` (82327); voice studio `Qs`/`G1` (68086–68087); AI clipping `jk` (70929); STT `M0`/`Dc`/`ta` (39732–39741); project `yi`/`Yy`/`Zc` (47558–47752). Không có interface chung hay lifecycle `dispose()`; test import module sẽ kích hoạt timer/side effect (`xre()` 47791, `setInterval` 38098 không unref, prewarm `lre` 21191 unref, telemetry `aT` unref 51591, `Ru()`/`To()` init).
11. **Trùng lặp helper media:** probe video/rotation có `yre`/`Cg` (46732–46764) bên cạnh `$$`/`ua`/`Gy` trong `nr` (20777–21028); nhiều chỗ parse `/api/media/stream?path=` bằng `Pi` (69423) hoặc `.includes("/api/media/stream")` (83203, 83248, 83428, 84494, 84501, 85001…); nên gom về một `media/url.ts` + `media/probe.ts`.
12. **Vendor trùng lặp trong bundle Express:** có ít nhất hai bản `mime-db` (8608–11113 và 15731–16601), nhiều bản `debug`/màu terminal (`13653–13808`, `14221–14376`, `15370–15525`…) do các nhánh phụ thuộc Express; bản bundle phình to và việc "thay bằng npm" sẽ tự dedupe nhưng cũng đổi thứ tự module — cần smoke test toàn bộ route.
13. **Backend phụ thuộc Electron:** `require("electron")` ở 50437 (reveal file bằng `shell`) và 110209 (`safeStorage` cho `auth_session.json`; production từ chối ghi plaintext 110242–110245). Test thuần Node phải inject adapter, không được để `require("electron")` nổ hoặc rơi vào nhánh plaintext ngoài ý muốn.
14. **Main monkeypatch toàn cục:** `et()` (main:915–937) thay `child_process.spawn/exec/execFile/fork` và `http.createServer` để theo dõi; `tt()` in-process `require(c)` (main:939–948) dùng `globalThis.__catcutServerReady` (938–948; server:111429). Tách main phải giữ hook lắp đặt trước khi backend được `require`/fork, tránh cài hai lần khi hot reload/dev; test in-process cần dọn `globalThis` sau mỗi test.
15. **Preload có 4 global và 2 alias dư:** `catcutStudio`, `foxStudio` cùng tham chiếu `r`; `electronAPI` là object mới spread `{...c, ...r}` (preload:62–65); main đăng ký 11 kênh `fox:*` (main:1217–1343) nhưng preload không gọi; `notifyUiReady()` gửi `catcut:ui-ready` (preload:55) không có listener trong main. Khi tách nên giữ nguyên cho tương thích renderer, đồng thời thêm test manifest để biết kênh nào thực sự còn dùng.

## 5. Đề xuất ranh giới module đích và hợp đồng kiểu

### 5.1 Cây module mục tiêu (giữ nguyên 3 artifact CJS khi build)

**Quyết định:** dùng một bundler (esbuild) để biên dịch các module TS/JS nguồn thành đúng các artifact runtime hiện có (`dist-electron/main.cjs`, `dist-electron/preload.cjs`, `dist-server/server.cjs` / `backend/server.cjs`). Không đổi sang multi-file runtime hoặc ESM runtime vì `catcut-clone/run.ps1:14–16`, `tools/build-portable.ps1:31–33` và ADR-0003 đang giả định bundle kín; giữ đường dẫn/entry để launcher, asar và test hiện tại không phải đổi. Bước build phải chạy trước bước chép file trong launcher.

```text
src/shared/
  contracts/ipc.ts            # channel names, payload/return types, CatCutBridge
  contracts/runtime-env.ts    # BackendRuntimeEnv, AppInfo, UpdateManifest...
  contracts/domain.ts         # ProjectConfig, ExportJobProgress, R2CatalogKey, AuthSession...

src/main/
  index.ts                    # single-instance lock + at() (main.cjs:1415–1533)
  app/start.ts                # at(), wake recovery, splash (1415–1523)
  app/chromiumFlags.ts        # 646–662
  bootstrap/paths.ts          # Ne/z/fe, Ie/Se/me (663–675, 757–770)
  bootstrap/verifyFlags.ts    # 676–734
  maintenance/startupCleanup.ts # qe() 735–756
  logging/mainLogger.ts       # Je/Q/C/Le/Z (771–825)
  updater/HotUpdater.ts       # class Y (40–631)
  updater/updateIpc.ts        # 412, 1344–1353
  backend/port.ts             # Ze/Ke (832–845)
  backend/entry.ts            # re/Xe (846–853)
  backend/env.ts              # Ye (854–881)
  backend/launch.ts           # Qe/tt/be/nt/le/Re/_e (882–991)
  backend/processTracker.ts   # et/se/Ue/De (913–937, 1355–1377)
  window/mainWindow.ts        # rt/xe (992–1163)
  lifecycle/shutdown.ts       # B/ot (1378–1414)
  ipc/originGuard.ts          # q/I (1164–1175)
  ipc/registerAppIpc.ts       # 1204–1217
  ipc/registerWindowIpc.ts    # 1218–1233, events 1070/1077/1484
  ipc/registerDialogIpc.ts    # 1234–1289
  ipc/registerCacheIpc.ts     # 1290–1343
  ipc/registerUpdaterIpc.ts   # 1344–1353

src/preload/
  index.ts                    # contextBridge exposure (preload.cjs:62–65)
  api/window.ts               # preload.cjs:15–33
  api/app.ts                  # preload.cjs:34–61 (trừ updater)
  api/updater.ts              # getAppVersion…onUpdateProgress

src/backend/
  index.ts                    # entry: import app + startServer (thay Xwe auto-start)
  app/createApp.ts            # Yn, middleware, mount router, error handler (110992–111297)
  app/startServer.ts          # Xwe: createServer, vite dev middleware, static UI, listen (111340–111454)
  app/cleanup.ts              # Ywe, j$, startup guard (111299–111333, 111455–111459)
  core/paths.ts               # qi (19837–20166)
  core/settings.ts            # k$/In/Cp/P$ + favorites constants (20167–20466)
  platform/runtime.ts         # za (20468–20747): binary discovery, tt(), device/TTS
  media/ffprobe.ts            # nr (20748–21264), gộp yre/Cg (46732–46764)
  media/proxy.ts              # Wa…Fu, helpers 46705–47552
  media/url.ts                # Pi/Vr (69423–69532), static resolver Ds
  catalog/r2.ts               # Ru + helpers (21265–21502) + routes _i (110431–110736)
  catalog/sealed.ts           # T0…F1 (66668–66720), q9 cache
  stt/models.ts               # Y9…Q9, R1 (37352–37437)
  stt/native.ts               # 38204–39710 (runtime/model/transcribe/cancel)
  stt/language.ts             # Lh (39711–39808)
  stt/progress.ts             # K9/Ki/Y9 (37352–37357) dùng bởi captions
  export/runner.ts            # ml + E0 profiler (37438–38052): spawn ffmpeg, log, kill
  export/jobs.ts              # ts/Zs + cleanup timer + Ck/qr/Da (38053–38203)
  export/progress-router.ts   # yf (38103–38173)
  export/ffmpeg-builders.ts   # helpers 85903–100436 (tách theo filter/text/effect)
  export/gl-seam-router.ts    # Y0 (100437–101158, routes 100740–101098)
  export/timeline-zip-router.ts # p7 (101165–101706)
  export/cache-upload-router.ts # su (102166–102557)
  export/render-router.ts     # dd (103597–109418) + export/stages/*
  export/benchmark-router.ts  # xz (90845–90951)
  export/cleanup-router.ts    # em phần cleanup (101707–101782)
  video/reverse-router.ts     # em phần reverse (101783–102158)
  footage/youtube.ts          # 48371–50476
  footage/router.ts           # Zr (109590–110176)
  projects/store.ts           # yi/Yy/Zc/sn/da/to/j$/H$… (47553–48370)
  projects/router.ts          # Lo phần projects (82391–85304)
  projects/history-router.ts  # jh phần history (73199–73317)
  projects/static-routes.ts   # Yn static /projects* (111267–111279)
  media/router.ts             # Lo phần media stream (85771–85902)
  media/static-routes.ts      # Yn static file routes (111171–111236)
  telemetry/router.ts         # Lo phần telemetry (85305–85315), telemetry module 51433–51596
  captions/router.ts          # B0 (70241–70539)
  voice/tts-voices-router.ts  # no 67372
  voice-clone/router.ts       # no phần cloned voices (67529–67999)
  voice-studio/router.ts      # no phần voice studio (68100–69236)
  tts/edge-tts.ts             # 50477–51279
  tts/python-runtime.ts       # 51280–51432
  ai/clipping-router.ts       # jh phần ai-clipping (71955–73198)
  ai/recap-router.ts          # Gh (79533–82152)
  ai/gemini.ts                # ga/va (66438–66542) + model filters (51597–51689)
  ai/preview-scripts.ts       # 66721–66821
  system/router.ts            # no phần system/settings (66860–67371, 68000–68100)
  system/debug-log-router.ts  # Yn 111041
  system/cache-usage.ts       # SH/Uxe/_H (67131–67199) + P1…Dh (66543–66667)
  broll/router.ts             # $0 (69356–69409)
  update/router.ts            # Q0 (109419–109584)
  auth/router.ts              # nv (110183–110426) + safeStorage adapter
  feedback/router.ts          # rV (110744–110990)
  vendor/                     # $G gl-transitions, @google/genai… (chỉ tạm thời; đích cuối là npm)
```

### 5.2 Hợp đồng kiểu cần có trước khi tách

| Hợp đồng | Nguồn hiện tại | Trường / đảm bảo tối thiểu | Nơi tiêu thụ |
| --- | --- | --- | --- |
| `IpcChannelMap` / `CatCutBridge` | `preload.cjs:15–65`, `main.cjs:1204–1354` | Tên kênh literal; method → tham số/trả về như bảng §2.3; phân biệt invoke/send/event; alias `fox:*` khai báo riêng | preload, renderer, main IPC |
| `AppInfo` | `main.cjs:1205–1216` | `{name:string, version:string, port:number, userData:string, resourcesDir:string, isPackaged:boolean, platform:NodeJS.Platform}` | renderer `getAppInfo()` |
| `OpenFilesOptions` / `OpenFolderOptions` | `main.cjs:1234–1274` | `{title?:string, multi?:boolean, filters?:{name:string, extensions:string[]}[]}`; `{title?:string, defaultPath?:string}` | dialog IPC |
| `CacheInfo` | `main.cjs:1304–1341` | `{bytes:number, formattedSize:string}` | renderer |
| `UpdateManifest` / `UpdateProgress` / `CheckUpdatesResult` / `HotUpdateResult` | `main.cjs:286–579`, `preload.cjs:50–59` | manifest `{version, minAppVersion?, type?, fullInstallerUrl?, bundleUrl?, bundleSize?, sha256?, installerSha256?}`; progress `{status:"downloading"\|"verifying"\|"extracting"\|"checking_compat"\|"ready"\|"error", percent, downloadedBytes?, totalBytes?, message?}`; check result `{hasUpdate, currentVersion, requiresFullInstaller, manifest}`; result `{success, error?}` | main updater + renderer |
| `BackendRuntimeEnv` | `main.cjs:854–881`; `server.cjs:19841–19860`, `110992–110994` | Bắt buộc `APP_DATA_DIR`, `ELECTRON_USER_DATA`, `RESOURCES_DIR`, `PORT`, `NODE_ENV`, `CATCUT_EMBEDDED`, `CATCUT_ACTIVE_DIST`, `CATCUT_ACTIVE_VERSION`, `CATCUT_APP_ROOT`, `CATCUT_SESSION_TOKEN`, `NODE_PATH`; env tùy chọn của backend: `CATCUT_SERVER_MODE`/`FOX_SERVER_MODE` (main), `FFMPEG_PATH`, `FFPROBE_PATH`, `PYTHON_PATH`, `CATCUT_STT_PATH`, `CATCUT_PROXY_CPU_ONLY`, `CATCUT_DISABLE_HWDECODE`, `CATCUT_PROFILE_EXPORT`, `CATCUT_PERF_LOG`, `CATCUT_DEBUG_LOG`, `CATCUT_TELEMETRY_URL`, `R2_PUBLIC_DOMAIN`, `VOICE_PREVIEWS_CDN_URL`, `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `TELEGRAM_*`, `CATCUT_FEEDBACK_WEBHOOK_URL`, `CATCUT_STUB_EXE`, `CATCUT_LOCAL_TEST_UPDATE` | main + backend |
| `ProjectConfig` | `docs/contracts/project-format.md`; đọc/ghi qua `sn`/`to`/`H$` (`server.cjs:47559–48370`, `83618`) | Giữ đúng schema tài liệu; `id`, `name`, `mediaAssets[]`, `overlayClips[]`, `importedAudio[]`, `duration`, `timelineStart`… Không đổi field khi tách store | Lo routes, export, footage add-to-editor |
| `ExportJobProgress` | `server.cjs:38053–38106` | `{progress:number, stage:string, updatedAt:number}`; response khi không có job: `{progress:0, stage:"idle"}` | `GET /api/export-progress/:jobId` |
| `ExportRequest` / `ExportJobHandle` | `server.cjs:103604–109418` | Body tối thiểu có `jobId?`, `projectId?`, `resolution`, `fps`… (xem schema dựng trong handler); job state `{processes:Set, cancel(), isCancelled()}` dùng bởi `Ck`/`qr` | render-router + progress-router |
| `GlSeamUploadHeaders` | `server.cjs:100929–100935`, `101xxx` | Header `x-job-id`, `x-seam-key`, `x-cache-key`, `x-codec` (`mjpeg` mặc định), `x-fps`, `x-width`, `x-height`; body `Buffer` ≥ 8 byte | `/api/export/gl-seam-bin`, `/api/export/gl-seam`, `/api/export/gl-seam-extract` |
| `ExportCacheUploadHeaders` | `server.cjs:102198–102200`, `102314`, `102425–102428` | `x-cache-key` (hex 16–64 ký tự), `x-animated` (`"1"`), `x-fps` (1..60), `x-format` (`png`\|`raw-rgba`), `x-width`, `x-height`; body Buffer | su router |
| `R2CatalogKey` / `CatalogResult<T>` | `server.cjs:110495–110718`, `21297–21337` | Key: `audio`, `models`, `promo`, `stickers`, `filters`, `transitions`, `effects`, `voices`, `text-effects`, `text-animations`, `animations`, `status`, `notifications`, `community`, `legal`, `support`; result `{data:T, source:"r2"\|"disk-cache"\|"fallback"}` (`Ii`) | catalog router + `Ns`, `$l`, `Y$`, `v_`, `X$`, yt-dlp/STT download dùng `Ns` |
| `TtsGenerateRequest` / `VoiceCloneRecord` | route `no`: 68434 (`/api/voice-studio/generate`), 67713 (`POST /api/cloned-voices`), `Sc` 51114, `Jp` 51060 | Request/response JSON hiện được validate thủ công trong handler; tối thiểu giữ `text`, `voice`/`engine`, `rate`, `pitch`, `volume`, `timeoutMs`; clone voice lưu `cloned_voices.json` + file audio | voice-studio + voice-clone + Edge TTS |
| `AuthSession` / `AuthUser` | `server.cjs:110251–110295`, `110323–110414` | `{accessToken, refreshToken, expiresAt, user:{id,email,fullName,avatarUrl,provider:"google",lastSignInAt}}`; lưu mã hoá qua `safeStorage` (`{v:2,dpapi}`) | auth router + settings/auth UI |
| `FootageProjectSearchRequest` / `CutJob` | `server.cjs:109591–109976`, `48371–50476` | Query search (`keyword`, `channelLink`, `timeRange`, `filterLatest`, `filterDurationActive`, `durationRange`, paging…); cut job `{id,status,progress,stage,error?}` + sự kiện `job_update` từ `Qc` | footage router + YouTube module |
| `ApiError` | `server.cjs:111292–111296` | Error handler: `{error: string}`, status mặc định 500, 416 cho range error; route khác có `{ok:false,error}` (vd feedback 110857+) — giữ nguyên từng route | toàn bộ router |

Ngoài ra cần type nội bộ: `PathService` (tất cả hàm `qi`), `SettingsService` (`In`/`Cp`/`P$`), `RuntimeService` (`Un`/`Zi`/`$s`/`yg`/`tt`/`Ly`), `MediaProbe` (`ua`/`Gy`/`Go`/`Sg`), `JobRegistry<T>` (`ts`/`Wd`/`jk`/`Qs`…), `ChildProcessRegistry` (`Fk`/`U1`/`q1`/`M0`), `SecretStore` (`safeStorage` adapter), `ShellAdapter` (`showItemInFolder`/`openPath`). Các service này là seam bắt buộc để test không cần ffmpeg/python/Electron thật.

### 5.3 Seam kiểm thử

| Seam | Cách dựng | Kiểm tra tối thiểu |
| --- | --- | --- |
| Route manifest | Sinh manifest `{method, path, router, line}` từ các router factory, snapshot vào test; thêm test bất biến “không trùng method+path”, đếm 165 `/api` + 12 static | Chạy lại sau mỗi lần tách; thêm test quét chuỗi `"/api/` literal để bắt route nhiều dòng bị bỏ sót |
| Auth middleware | Khởi tạo app qua `createApp({token:"test", env})`, gọi `supertest`/`fetch` trên ephemeral listener hoặc gọi handler trực tiếp | Thiếu/sai `x-catcut-session` → 403 cho mọi prefix trong `Wwe` + `/api`; `GET /api/auth/callback` không cần token; timing-safe; lowercase path |
| HTTP fallbacks | Test app production static với thư mục dist tạm | Xác nhận hành vi hiện tại của GET `/api/unknown` (rơi vào `du.get("*")` → index.html) trước khi quyết định giữ/đổi; error handler trả `{error}` cho throw; Range 416 |
| IPC channel manifest | Bảng kênh ở `src/shared/contracts/ipc.ts` export hằng; test so `main` đăng ký và `preload` gọi | 29 kênh main, 19 kênh preload, 11 alias `fox:*`, `catcut:ui-ready` mồ côi; 4 global expose đúng cùng API |
| Main thuần | Tách `HotUpdater` nhận `{app, fs, fetchJson, spawn, now}`; tách `Ye()` thành hàm thuần; `Ke()` nhận `testPort` | Snapshot env cho dev/packaged; manifest check/update với local HTTP server; hash mismatch → lỗi; rollback sau 2 lần boot fail; dialog/updater IPC origin guard |
| Backend khởi động | `createApp(deps)` không listen; `startServer(app,{port,token})` riêng | Test import không treo do `setInterval` 38098 (fake timers hoặc `disposeJobs()`); test `CATCUT_EMBEDDED=1` vẫn auto-start như cũ; test ready message `{type:"ready", port}` |
| Backend services | `PathService` nhận `baseDir` tạm; `RuntimeService` nhận map binary/override; `MediaProbe` nhận `exec` giả lập | Parser `$$` với fixture JSON (rotation 90, VFR, audio); `Wa` proxy spec; cache key `path:mtime:size`; encoder blacklist |
| Export golden | Mock `spawn`/`execFile` trong `ml`/`yP`/`dd`, ghi lại argv & env; fixture project nhỏ | Snapshot command ffmpeg cho từng stage (proxy, filter, text, GL seam, timeline zip, export-video); `export-cancel` dọn process & file; `Ck` progress reset |
| Vendor | So snapshot dataset `$G` (deep equal/hash) và hành vi SDK (`new kh({apiKey:"x"})` với constructor fields) trước/sau khi thay npm | Không gọi mạng thật; kiểm tra version/hành vi `models.generateContent` wrapper `va` bằng stub `kh` |
| STT/yt-dlp/Python | Inject `fetch`, `spawn`, `fs`, `app` tạm; dùng env cờ CPU `CATCUT_STT_FORCE_CPU=1`, `CATCUT_PROXY_CPU_ONLY=1` | `q1()` set `ta` & kill process; `Qd()` path; `hH()` verify kích thước & `.verified.json`; `nb()` cache metadata |

## 6. Thứ tự trích xuất tăng dần đề xuất

Nguyên tắc: mỗi pha giữ nguyên hành vi runtime, build ra cùng 3 artifact; chạy characterization tests trước khi di chuyển; không trộn nâng cấp vendor với di chuyển code.

| Pha | Phạm vi | File/neo chính | Điều kiện hoàn tất |
| --- | --- | --- | --- |
| 0. Khóa hợp đồng & thêm build | Tạo `src/shared/contracts`; thêm build esbuild (TS → CJS) cho main/preload/backend, cập nhật launcher `run.ps1:14–16`, `build-portable.ps1:31–33` để dùng artifact build; viết test manifest route + IPC + auth | `main.cjs:1204–1354`, `preload.cjs:62–65`, `server.cjs:66859–111296` | Snapshot route 177 dòng, kênh IPC 29/19, auth 403/200 pass; bundle build ra byte tương đương hành vi; app chạy được dev + portable |
| 1. Main thuần (không đụng backend) | Tách `HotUpdater` `Y` (40–631), logger (771–825), env builder `Ye` (854–881), port/entry (832–853), origin guard (1164–1175), window factory (992–1163), IPC register (1204–1354), shutdown/lifecycle (1355–1530) | `src/main/**` | Unit test `HotUpdater` với temp dir + HTTP manifest; snapshot `Ye()`; IPC/window test pass; `main.cjs` build lại giống hành vi |
| 2. Preload | Tách API thành `api/window.ts`, `api/app.ts`, `api/updater.ts`, `index.ts` | `preload.cjs:14–65` | Manifest kênh preload khớp contract; 4 global expose đúng |
| 3. Vendor ra khỏi app | Tách `$G` (39809–46702) trước (dữ liệu thuần, dễ diff); tách `@google/genai` (51690–66437) → npm đúng phiên bản/hành vi; tách Express stack (1–19781) và `ws`/`gaxios`/`google-auth-library` (21503–37351) → npm; giữ `server.cjs` là bundle esbuild với dependency ngoài được bundle lại | `server.cjs:1–19781, 21503–37351, 39809–46702, 51690–66437` | Snapshot dataset `$G` khớp; smoke test toàn bộ 165 route + khởi động backend; không đổi hành vi `va`/Gemini wrapper |
| 4. Backend lõi & hạ tầng | `qi` paths (19837–20166) → `core/paths.ts`; `To`/`In`/`Cp`/`P$` (20167–20466) → `core/settings.ts`; `za` (20521–20747) → `platform/runtime.ts`; `nr` (20777–21264) + `yre`/`Cg` (46732–46764) → `media/ffprobe.ts`; `Ru` + helpers (21265–21502) → `catalog/r2.ts` | Các wrapper `vr`/hoisted tương ứng | Test service với temp env/binary giả; không còn đọc `ut`/`cn`/`Ry` trực tiếp từ module khác; settings save/merge/reset test pass |
| 5. STT, TTS, AI, catalog runtime | `R1`/`Y9…Q9` (37352–37437), `E0`+`ml` (37438–38052), `nu` (38053–38203), native STT (38204–39710), `Lh` (39711–39808); Edge TTS (50477–51279), Python runtime (51280–51432); `ga`/`va` (66438–66542), storage/sealed/preview scripts (66543–66821); `_i` routes (110431–110736) | `stt/*`, `export/runner.ts`, `export/jobs.ts`, `tts/*`, `ai/*`, `catalog/*` | Fake `spawn`/`fetch`; `dispose()` dọn timer 38098; test `q1()` cancel; catalog `Ii` nguồn `r2`/`disk-cache`/`fallback` |
| 6. Router ít耦合 (vệ tinh) | `rV` feedback (110744–110990), `Q0` update (109419–109584), `_i` catalog (đã làm), `$0` b-roll (69356–69409), `B0` auto-captions → captions/router (70241–70540, phụ thuộc stt/progress), `nv` auth (110183–110426) | `feedback/*`, `update/*`, `broll/*`, `captions/*`, `auth/*` | Từng router chuyển thành factory `createXRouter(deps)` không import singleton trực tiếp; test HTTP cho từng nhóm; auth dùng `SecretStore` adapter |
| 7. Projects / media / footage / telemetry | Tách `projects/store.ts` (47553–48370) khỏi routes: `Lo` → projects/media/telemetry/still-frame; `jh` history → projects/history-router; footage YouTube (48371–50476) + `Zr` (109590–110176); export-still-frame (85395–85902) | `projects/*`, `media/*`, `footage/*` | Test project queue `Yy`/cache `yi`/refcount `Zc`; test stream/upload/cache; test footage search/cut với fake yt-dlp/ffmpeg |
| 8. AI Clipping/Recap, Voice Studio/Clone, system/settings | `jh` phần AI clipping (71956–73198) → `ai/clipping-router`; `Gh` → `ai/recap-router`; `no` tách 4 router; `Gh` helpers 73318–79532 chuyển theo recap/AI service | `ai/*`, `voice/*`, `voice-clone/*`, `voice-studio/*`, `system/*` | Test từng nhóm route; `no` tách thành 4 router mount đúng thứ tự; các key AI không lộ ra client |
| 9. Export pipeline & startup | `dd` + helpers GL/filters/text/effects (85903–103596, 103604–109418), `xz`/`Y0`/`p7`/`em`/`su`/`yf`, rồi `app/createApp.ts`, `app/startServer.ts`, `app/cleanup.ts`; `vendor/` cuối cùng bị xoá khi npm thay thế | `export/*`, `video/*`, `app/*`, `index.ts` | Golden command snapshots pass; test export-video end-to-end bằng fixture nhỏ/mock ffmpeg (hoặc chạy ffmpeg thật nếu có); route manifest vẫn 177; auth prefix test pass; app portable chạy được |

**Điểm dừng an toàn:** sau pha 1–2 đã giảm đáng kể file main/preload mà không đụng backend (rủi ro thấp nhất). Pha 3 tách vendor là bước “dễ vỡ” nhất nhưng bắt buộc trước khi đọc/sửa route vì vendor chiếm 51% file và làm mọi dò tìm nhiễu. Không nên bắt đầu từ `dd` (`/api/export-video`) hay `Lo` trước khi `core/paths` + `core/settings` + `export/jobs` + `platform/runtime` ổn định.

## 7. Phụ lục A — Toàn bộ route theo router

> Sinh trực tiếp từ `server.cjs` tại commit gốc bằng parser tĩnh. Cột “Dòng” là dòng đăng ký `router["method"](`; với 5 route nhiều dòng, dòng path nằm ngay sau đó (xem §4 mục 6). Tổng 177 dòng = 165 `/api` + 12 static GET trên `Yn`.

### `yf` — 6 route (khai báo `Router()` dòng 38102; dd.use(oH) @ 103598 (oH=yf @ 38202))

Export phụ trợ: tiến độ, huỷ, captions, kiểm tra tên trùng, báo cáo hiệu năng. Dòng handler: 38103–38173.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 38103 | GET | `/api/export-progress/:jobId` | `backend/export/progress-router.ts` |
| 38108 | POST | `/api/export/check-unique-name` | `backend/export/progress-router.ts` |
| 38137 | POST | `/api/export/captions` | `backend/export/progress-router.ts` |
| 38163 | GET | `/api/export-performance-report-latest` | `backend/export/progress-router.ts` |
| 38167 | GET | `/api/export-performance-report/:jobId` | `backend/export/progress-router.ts` |
| 38173 | POST | `/api/export-cancel` | `backend/export/progress-router.ts` |

### `no` — 39 route (khai báo `Router()` dòng 66859; Yn @ 111280 (EH=no @ 69351))

System/settings/favorites, TTS voices, Cloned Voices, Voice Studio, diagnostics. Dòng handler: 66860–69236.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 66860 | GET | `/api/system/paths` | `backend/system/router.ts` |
| 66865 | GET | `/api/font-favorites` | `backend/system/router.ts` |
| 66876 | POST | `/api/font-favorites` | `backend/system/router.ts` |
| 66899 | GET | `/api/favorites` | `backend/system/router.ts` |
| 66910 | POST | `/api/favorites` | `backend/system/router.ts` |
| 67002 | GET | `/api/settings` | `backend/system/router.ts` |
| 67024 | POST | `/api/settings` | `backend/system/router.ts` |
| 67095 | POST | `/api/verify-and-list-models` | `backend/system/router.ts` |
| 67199 | GET | `/api/system/cache-info` | `backend/system/router.ts` |
| 67261 | POST | `/api/settings/reset` | `backend/system/router.ts` |
| 67290 | POST | `/api/system/clear-app-cache` | `backend/system/router.ts` |
| 67298 | POST | `/api/system/clear-cache` | `backend/system/router.ts` |
| 67372 | GET | `/api/tts/voices` | `backend/system/router.ts` |
| 67529 | GET | `/api/cloned-voices` | `backend/voice-clone/router.ts` |
| 67553 | GET | `/api/cloned-voices/preview-script` | `backend/voice-clone/router.ts` |
| 67561 | GET | `/api/cloned-voices/preview-pools` | `backend/voice-clone/router.ts` |
| 67565 | POST | `/api/cloned-voices/upload-sample` | `backend/voice-clone/router.ts` |
| 67599 | DELETE | `/api/cloned-voices/temp-sample` | `backend/voice-clone/router.ts` |
| 67638 | POST | `/api/cloned-voices/link-sample` | `backend/voice-clone/router.ts` |
| 67659 | GET | `/api/cloned-voices/local-sample` | `backend/voice-clone/router.ts` |
| 67690 | POST | `/api/cloned-voices/transcribe-sample` | `backend/voice-clone/router.ts` |
| 67713 | POST | `/api/cloned-voices` | `backend/voice-clone/router.ts` |
| 67977 | DELETE | `/api/cloned-voices/:id` | `backend/voice-clone/router.ts` |
| 68000 | GET | `/api/system/diagnostic-info` | `backend/system/router.ts` |
| 68031 | POST | `/api/benchmark/save-report` | `backend/system/router.ts` |
| 68100 | GET | `/api/voice-studio/engines` | `backend/voice-studio/router.ts` |
| 68209 | POST | `/api/voice-studio/dismiss-model-prompt` | `backend/voice-studio/router.ts` |
| 68217 | GET | `/api/voice-studio/models/status` | `backend/voice-studio/router.ts` |
| 68295 | POST | `/api/voice-studio/models/download` | `backend/voice-studio/router.ts` |
| 68378 | POST | `/api/voice-studio/models/cancel` | `backend/voice-studio/router.ts` |
| 68383 | DELETE | `/api/voice-studio/models/:engineId` | `backend/voice-studio/router.ts` |
| 68402 | GET | `/api/voice-studio/draft-state` | `backend/voice-studio/router.ts` |
| 68414 | POST | `/api/voice-studio/draft-state` | `backend/voice-studio/router.ts` |
| 68434 | POST | `/api/voice-studio/generate` | `backend/voice-studio/router.ts` |
| 69161 | GET | `/api/voice-studio/audio/:filename` | `backend/voice-studio/router.ts` |
| 69190 | GET | `/api/voice-studio/history` | `backend/voice-studio/router.ts` |
| 69204 | DELETE | `/api/voice-studio/history/:id` | `backend/voice-studio/router.ts` |
| 69228 | DELETE | `/api/voice-studio/history` | `backend/voice-studio/router.ts` |
| 69236 | POST | `/api/voice-studio/add-to-editor` | `backend/voice-studio/router.ts` |

### `$0` — 4 route (khai báo `Router()` dòng 69356; Yn @ 111281 (IH=$0 @ 69409))

B-roll library: liệt kê, upload, xoá, placeholder. Dòng handler: 69358–69406.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 69358 | GET | `/api/broll-files` | `backend/broll/router.ts` |
| 69371 | POST | `/api/upload-broll` | `backend/broll/router.ts` |
| 69393 | DELETE | `/api/delete-broll/:name` | `backend/broll/router.ts` |
| 69406 | GET | `/api/download-placeholder` | `backend/broll/router.ts` |

### `B0` — 4 route (khai báo `Router()` dòng 70241; Yn @ 111282 (NH=B0 @ 70540))

Auto captions (Whisper): models, progress, cancel, transcribe. Dòng handler: 70242–70256.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 70242 | GET | `/api/auto-captions/whisper-models` | `backend/captions/router.ts` |
| 70249 | GET | `/api/auto-captions/progress` | `backend/captions/router.ts` |
| 70252 | POST | `/api/auto-captions/cancel` | `backend/captions/router.ts` |
| 70256 | POST | `/api/auto-captions` | `backend/captions/router.ts` |

### `jh` — 5 route (khai báo `Router()` dòng 71955; Yn @ 111283 (zH=jh @ 73318))

AI Clipping + Projects history (hai nhóm trộn trong một router). Dòng handler: 71956–73296.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 71956 | POST | `/api/ai-clipping` | `backend/ai/clipping-router.ts` |
| 73199 | GET | `/api/projects/:id/history/:type` | `backend/projects/history-router.ts` |
| 73270 | GET | `/api/projects/:id/history/:type/:historyId` | `backend/projects/history-router.ts` |
| 73281 | DELETE | `/api/projects/:id/history/:type` | `backend/projects/history-router.ts` |
| 73296 | DELETE | `/api/projects/:id/history/:type/:historyId` | `backend/projects/history-router.ts` |

### `Gh` — 5 route (khai báo `Router()` dòng 79533; Yn @ 111284 (yG=Gh @ 82153))

AI Recap: script, translate, preview-audio, digest, rescan. Dòng handler: 79534–82126.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 79534 | POST | `/api/ai-recap-script` | `backend/ai/recap-router.ts` |
| 80500 | POST | `/api/ai-recap-translate` | `backend/ai/recap-router.ts` |
| 80719 | POST | `/api/ai-recap-preview-audio` | `backend/ai/recap-router.ts` |
| 80988 | POST | `/api/ai-recap-digest` | `backend/ai/recap-router.ts` |
| 82126 | POST | `/api/ai-recap-rescan` | `backend/ai/recap-router.ts` |

### `Lo` — 31 route (khai báo `Router()` dòng 82391; Yn @ 111285 (_G=Lo @ 85903))

Projects/media, uploads, cache, filmstrip cache, proxy, streaming, telemetry, still-frame. Dòng handler: 82584–85867.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 82584 | GET | `/api/projects` | `backend/projects/router.ts` |
| 82661 | POST | `/api/projects/create` | `backend/projects/router.ts` |
| 82700 | POST | `/api/projects/import-zip` | `backend/projects/router.ts` |
| 83345 | GET | `/api/projects/:id/audit-media` | `backend/projects/router.ts` |
| 83392 | GET | `/api/projects/:id` | `backend/projects/router.ts` |
| 83557 | GET | `/api/projects/:id/proxy-status` | `backend/projects/router.ts` |
| 83618 | POST | `/api/projects/:id/save` | `backend/projects/router.ts` |
| 83831 | DELETE | `/api/projects/:id` | `backend/projects/router.ts` |
| 83932 | POST | `/api/projects/:id/duplicate` | `backend/projects/router.ts` |
| 83985 | POST | `/api/projects/:id/touch-open` | `backend/projects/router.ts` |
| 84006 | POST | `/api/projects/:id/timeline-zoom` | `backend/projects/router.ts` |
| 84028 | POST | `/api/projects/:id/upload-stream` | `backend/projects/router.ts` |
| 84232 | POST | `/api/projects/:id/upload` | `backend/projects/router.ts` |
| 84413 | POST | `/api/generate-proxy` | `backend/projects/router.ts` |
| 84474 | DELETE | `/api/projects/:id/delete-asset` | `backend/projects/router.ts` |
| 84596 | GET | `/api/projects/:id/cache-info` | `backend/projects/router.ts` |
| 84609 | POST | `/api/projects/:id/clear-cache` | `backend/projects/router.ts` |
| 84623 | POST | `/api/projects/:id/cache/waveform` | `backend/projects/router.ts` |
| 84659 | POST | `/api/projects/:id/cache/generate-waveform` | `backend/projects/router.ts` |
| 84863 | GET | `/api/projects/:id/media-timing` | `backend/projects/router.ts` |
| 84936 | POST | `/api/projects/:id/filmstrip-extract` | `backend/projects/router.ts` |
| 85305 | GET | `/api/telemetry/filmstrip-stats` | `backend/telemetry/router.ts` |
| 85308 | POST | `/api/telemetry/filmstrip-stats/reset` | `backend/telemetry/router.ts` |
| 85316 | POST | `/api/projects/:id/cache/filmstrip` | `backend/projects/router.ts` |
| 85345 | POST | `/api/projects/:id/cache/bootstrap` | `backend/projects/router.ts` |
| 85363 | GET | `/api/projects/:id/cache/manifest` | `backend/projects/router.ts` |
| 85395 | POST | `/api/export-still-frame` | `backend/export/still-frame-router.ts` |
| 85564 | POST | `/api/projects/:id/link-media` | `backend/projects/router.ts` |
| 85771 | GET | `/api/media/stream` | `backend/media/router.ts` |
| 85844 | POST | `/api/media/check-file-exists` | `backend/media/router.ts` |
| 85867 | POST | `/api/media/reveal-in-folder` | `backend/media/router.ts` |

### `xz` — 1 route (khai báo `Router()` dòng 90845; dd.use(wz) @ 103599 (wz=xz @ 90951))

Export benchmark 10s. Dòng handler: 90846–90846.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 90846 | POST | `/api/export-benchmark-10s` | `backend/export/benchmark-router.ts` |

### `Y0` — 4 route (khai báo `Router()` dòng 100437; dd.use(u7) @ 103600 (u7=Y0 @ 101159))

GL seam: extract, cache-check, upload binary, render seam. Dòng handler: 100740–101098.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 100740 | POST | `/api/export/gl-seam-extract` | `backend/export/gl-seam-router.ts` |
| 100905 | POST | `/api/export/gl-seam-cache-check-batch` | `backend/export/gl-seam-router.ts` |
| 100924 | POST | `/api/export/gl-seam-bin` | `backend/export/gl-seam-router.ts` |
| 101098 | POST | `/api/export/gl-seam` | `backend/export/gl-seam-router.ts` |

### `p7` — 1 route (khai báo `Router()` dòng 101165; dd.use(h7) @ 103601 (h7=p7 @ 101603))

Export timeline ZIP. Dòng handler: 101166–101166.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 101166 | POST | `/api/export-timeline-zip` | `backend/export/timeline-zip-router.ts` |

### `em` — 5 route (khai báo `Router()` dòng 101707; dd.use(y7) @ 103602 (y7=em @ 102159))

Dọn export cũ + Video reverse (trộn hai nhóm). Dòng handler: 101708–101793.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 101708 | POST | `/api/cleanup-export-file` | `backend/export/cleanup-router.ts` |
| 101744 | POST | `/api/cleanup-all-old-exports` | `backend/export/cleanup-router.ts` |
| 101783 | GET | `/api/video/reverse/progress/:jobId` | `backend/video/reverse-router.ts` |
| 101788 | POST | `/api/video/reverse/cancel` | `backend/video/reverse-router.ts` |
| 101793 | POST | `/api/video/reverse` | `backend/video/reverse-router.ts` |

### `su` — 8 route (khai báo `Router()` dòng 102166; dd.use(x7) @ 103603 (x7=su @ 102558))

Export cache: sticker, filter overlay, text overlay, text animation (check/upload). Dòng handler: 102180–102419.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 102180 | POST | `/api/export/sticker-cache-check` | `backend/export/cache-upload-router.ts` |
| 102193 | POST | `/api/export/sticker-upload` | `backend/export/cache-upload-router.ts` |
| 102297 | POST | `/api/export/filter-overlay-cache-check` | `backend/export/cache-upload-router.ts` |
| 102309 | POST | `/api/export/filter-overlay-upload` | `backend/export/cache-upload-router.ts` |
| 102337 | POST | `/api/export/text-overlay-cache-check-batch` | `backend/export/cache-upload-router.ts` |
| 102353 | POST | `/api/export/text-overlay-upload-batch` | `backend/export/cache-upload-router.ts` |
| 102396 | POST | `/api/export/text-anim-cache-check` | `backend/export/cache-upload-router.ts` |
| 102419 | POST | `/api/export/text-anim-upload` | `backend/export/cache-upload-router.ts` |

### `dd` — 1 route (khai báo `Router()` dòng 103597; Yn @ 111286 (N7=dd @ 109419))

Điều phối export video chính; mount yf, xz, Y0, p7, em, su. Dòng handler: 103604–103604.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 103604 | POST | `/api/export-video` | `backend/export/render-router.ts` |

### `Q0` — 4 route (khai báo `Router()` dòng 109428; Yn @ 111287 (j7=Q0 @ 109584))

Hot update backend: manifest, download-demo, install, relaunch. Dòng handler: 109475–109566.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 109475 | GET | `/api/update/manifest` | `backend/update/router.ts` |
| 109487 | GET | `/api/update/download-demo` | `backend/update/router.ts` |
| 109517 | POST | `/api/update/install` | `backend/update/router.ts` |
| 109566 | POST | `/api/update/relaunch` | `backend/update/router.ts` |

### `Zr` — 22 route (khai báo `Router()` dòng 109590; Yn @ 111288 (z7=Zr @ 110177))

Footage Finder: projects, search, heatmap, formats, publish-dates, cuts, export. Dòng handler: 109591–109976.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 109591 | GET | `/api/footage/projects` | `backend/footage/router.ts` |
| 109600 | GET | `/api/footage/projects/:id` | `backend/footage/router.ts` |
| 109611 | POST | `/api/footage/projects/:id/save` | `backend/footage/router.ts` |
| 109620 | POST | `/api/footage/projects/create` | `backend/footage/router.ts` |
| 109647 | POST | `/api/footage/projects/:id/rename` | `backend/footage/router.ts` |
| 109662 | DELETE | `/api/footage/projects/:id` | `backend/footage/router.ts` |
| 109672 | POST | `/api/footage/projects/:id/duplicate` | `backend/footage/router.ts` |
| 109682 | POST | `/api/footage/projects/batch-delete` | `backend/footage/router.ts` |
| 109705 | POST | `/api/footage/search` | `backend/footage/router.ts` |
| 109752 | GET | `/api/footage/heatmap/:videoId` | `backend/footage/router.ts` |
| 109762 | GET | `/api/footage/formats/:videoId` | `backend/footage/router.ts` |
| 109771 | POST | `/api/footage/publish-dates` | `backend/footage/router.ts` |
| 109780 | GET | `/api/footage/cuts/events` | `backend/footage/router.ts` |
| 109804 | POST | `/api/footage/cuts/batch` | `backend/footage/router.ts` |
| 109815 | POST | `/api/footage/cuts/:jobId/cancel` | `backend/footage/router.ts` |
| 109824 | GET | `/api/footage/cuts/project/:projectId` | `backend/footage/router.ts` |
| 109833 | POST | `/api/footage/download-cut` | `backend/footage/router.ts` |
| 109861 | POST | `/api/footage/download-all-cuts` | `backend/footage/router.ts` |
| 109872 | POST | `/api/footage/open-export-folder` | `backend/footage/router.ts` |
| 109882 | GET | `/api/footage/stream-cut` | `backend/footage/router.ts` |
| 109933 | POST | `/api/footage/cuts/export-zip` | `backend/footage/router.ts` |
| 109976 | POST | `/api/footage/add-to-editor` | `backend/footage/router.ts` |

### `nv` — 4 route (khai báo `Router()` dòng 110183; Yn @ 111289 (J7=nv @ 110426))

Auth Google/Supabase: session, start, callback, signout. Dòng handler: 110323–110414.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 110323 | GET | `/api/auth/session` | `backend/auth/router.ts` |
| 110333 | POST | `/api/auth/google/start` | `backend/auth/router.ts` |
| 110361 | GET | `/api/auth/callback` | `backend/auth/router.ts` |
| 110414 | POST | `/api/auth/signout` | `backend/auth/router.ts` |

### `_i` — 19 route (khai báo `Router()` dòng 110431; Yn @ 111290 (tV=_i @ 110737))

R2 catalog: status, 14 catalog kênh, cache-status, prefetch, notifications read. Dòng handler: 110495–110718.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 110495 | GET | `/api/r2/catalog/status` | `backend/catalog/router.ts` |
| 110498 | GET | `/api/r2/catalog/audio` | `backend/catalog/router.ts` |
| 110528 | GET | `/api/r2/catalog/models` | `backend/catalog/router.ts` |
| 110538 | GET | `/api/r2/catalog/promo` | `backend/catalog/router.ts` |
| 110555 | GET | `/api/r2/catalog/stickers` | `backend/catalog/router.ts` |
| 110582 | GET | `/api/r2/catalog/filters` | `backend/catalog/router.ts` |
| 110593 | GET | `/api/r2/catalog/transitions` | `backend/catalog/router.ts` |
| 110604 | GET | `/api/r2/catalog/effects` | `backend/catalog/router.ts` |
| 110615 | GET | `/api/r2/catalog/voices` | `backend/catalog/router.ts` |
| 110630 | GET | `/api/r2/catalog/text-effects` | `backend/catalog/router.ts` |
| 110641 | GET | `/api/r2/catalog/text-animations` | `backend/catalog/router.ts` |
| 110652 | GET | `/api/r2/catalog/animations` | `backend/catalog/router.ts` |
| 110663 | GET | `/api/r2/cache-status` | `backend/catalog/router.ts` |
| 110666 | POST | `/api/r2/prefetch` | `backend/catalog/router.ts` |
| 110680 | GET | `/api/r2/catalog/notifications` | `backend/catalog/router.ts` |
| 110691 | POST | `/api/r2/notifications/read` | `backend/catalog/router.ts` |
| 110702 | GET | `/api/r2/catalog/community` | `backend/catalog/router.ts` |
| 110712 | GET | `/api/r2/catalog/legal` | `backend/catalog/router.ts` |
| 110718 | GET | `/api/r2/catalog/support` | `backend/catalog/router.ts` |

### `rV` — 1 route (khai báo `Router()` dòng 110744; Yn @ 111291 (iV=rV @ 110990))

Feedback (Telegram/Blob). Dòng handler: 110857–110857.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 110857 | POST | `/api/feedback` | `backend/feedback/router.ts` |

### `Yn` — 13 route (khai báo `Router()` dòng 110992; root app; du=Yn @ 111297)

App root: auth middleware, parsers, debug-log, static media, static projects, SPA fallback, error handler. Dòng handler: 111041–111236.

| Dòng | Method | Path | Đích đề xuất |
| ---: | --- | --- | --- |
| 111041 | POST | `/api/debug-log` | `backend/system/debug-log-router.ts` |
| 111198 | GET | `/public/audio/:folder/:filename` | `backend/media/static-routes.ts` |
| 111199 | GET | `/audio/:folder/:filename` | `backend/media/static-routes.ts` |
| 111200 | GET | `/promo/:filename` | `backend/media/static-routes.ts` |
| 111214 | GET | `/public/notifications/:filename` | `backend/media/static-routes.ts` |
| 111214 | GET | `/notifications/:filename` | `backend/media/static-routes.ts` |
| 111222 | GET | `/public/support/:filename` | `backend/media/static-routes.ts` |
| 111222 | GET | `/support/:filename` | `backend/media/static-routes.ts` |
| 111232 | GET | `/public/stickers/:filename` | `backend/media/static-routes.ts` |
| 111233 | GET | `/stickers/:filename` | `backend/media/static-routes.ts` |
| 111234 | GET | `/public/stickers/:folder/:filename` | `backend/media/static-routes.ts` |
| 111235 | GET | `/stickers/:folder/:filename` | `backend/media/static-routes.ts` |
| 111236 | GET | `/voice-previews/:filename` | `backend/media/static-routes.ts` |
