# Prototype #10 — Tái tạo Dashboard / Home + Projects từ Vite bundle sang React TSX

- **Ticket:** [#10 — Prototype tái tạo một màn hình UI từ bundle sang TSX](https://github.com/monet88/catcut/issues/10)
- **Nhánh:** `prototype/ui-screen-prototype` (tách từ `8ef6044`)
- **Ngày đo:** 2026-12-23
- **Trạng thái:** Prototype đã dựng, typecheck, build và chạy smoke trên Electron thật; không phải mã production.
- **Màn hình đại diện:** Dashboard / Home + Projects (`video_home`, shell `sD` + `LA` + `BA` + `$A` + `zA` + `aD` trong bundle chính).

## 1. Câu hỏi của prototype và phạm vi

Câu hỏi cần trả lời là **có thể tái tạo một màn hình từ UI bundle đã format thành TSX dễ bảo trì trên đúng toolchain ADR 0004 hay không, và chi phí/rủi ro thực tế ra sao**. Đây không phải câu hỏi khám phá 3 phương án bố cục, nên prototype giữ một bản dựng trung thực theo source thay vì tạo các biến thể giao diện. Một dải trạng thái `PROTOTYPE …` cố định ở đáy màn hình hiển thị state hiện tại và event gần nhất để phục vụ quan sát.

Đã dựng lại:

- Shell Dashboard: gradient `catcut-dashboard-bg`, header kéo cửa sổ, sidebar 216px, vùng nội dung co giãn.
- Header: brand CatCut, nhóm nút cộng đồng/báo lỗi/thông báo/cài đặt, menu cài đặt có phiên bản, nút thu nhỏ/phóng to/đóng.
- Sidebar: thẻ đăng nhập + lời chào theo giờ, nhóm “Chỉnh sửa video”, “Voice Studio”, “Công cụ khác”, active state.
- Hero/tools: CTA “Tạo dự án mới” gradient cyan, hai thẻ “Chuyển văn bản” và “Tìm kiếm Footage”.
- Projects: tiêu đề đếm theo kết quả lọc, tìm kiếm, sắp xếp 4 kiểu, chuyển grid/list, 12 project mock, thumbnail SVG data URL, menu dự án, chọn nhiều dự án, toolbar xóa/bỏ chọn, empty state.
- Hành vi cục bộ trong bộ nhớ: lọc/sort, đổi view, chọn bằng `Ctrl/Cmd/Shift + click`, `Ctrl/Cmd + A`, `Escape`, menu nổi, đổi tab sidebar, stub khi mở/tạo/xóa/nhân bản/đổi tên dự án.
- Cầu Electron tối thiểu: main tạo `BrowserWindow` không viền 1440×900; preload sandbox expose `window.catcut.{minimize,maximize,close,getAppVersion}`; header dùng IPC thật cho điều khiển cửa sổ và đọc version.

Chưa làm (cố ý nằm ngoài prototype):

- Modal tạo/import/đăng nhập/rename/delete thật, API project CRUD, thumbnail capture, lưu đĩa hay backend.
- Editor, timeline, preview, WebGL/compositor, export, Footage Finder, Voice Studio/TTS/Voice Clone. Các tab này chỉ render một panel ghi rõ “ngoài phạm vi” khi bấm từ sidebar/hero.
- Promo banner sidebar, notification/community/feedback panels, update flow, boot prefetch `/api/projects`, splash, `__CATCUT_BOOT_PREFS__`, i18n động, lazy chunks và toàn bộ preload contract gốc.
- Không chạy app gốc song song để pixel-diff; đối chiếu dựa trên JSX/class/string/token trích từ bundle.

## 2. File đã tạo/sửa

### Toolchain và cấu hình

| File | Vai trò |
| --- | --- |
| `package.json` | Package root tối thiểu, `packageManager: pnpm@12.30.1`, scripts `dev/build/typecheck/preview/postinstall`, dependency pin theo ADR 0004. |
| `pnpm-workspace.yaml` | Workspace một package, `allowBuilds: electron: true`; pnpm tự thêm `minimumReleaseAgeExclude` cho `@vitejs/plugin-react@6.4.0`. |
| `pnpm-lock.yaml` | Lockfile pnpm 12.30.1 (không chứa binary). |
| `electron.vite.config.ts` | `defineConfig` cho main/preload/renderer, plugin React cho renderer. |
| `tsconfig.json` | Typecheck renderer: strict, `noUncheckedIndexedAccess`, unused checks, bundler resolution, `react-jsx`. |
| `tsconfig.node.json` | Typecheck config/main/preload/shared, Node types. |
| `.gitignore` | Thêm `/out/` cho output electron-vite. |

### Electron boundary và shared type

| File | Vai trò |
| --- | --- |
| `src/shared/prototype-bridge.ts` | Type `PrototypeCatcutBridge`, `PrototypeWindowAction`. |
| `src/main/index.ts` | Cửa sổ prototype không viền, preload sandbox/contextIsolation, hai IPC handler `prototype:version`, `prototype:window-action`. |
| `src/preload/index.ts` | `contextBridge.exposeInMainWorld('catcut', …)` với bốn method. |

### Renderer

| File | Vai trò |
| --- | --- |
| `src/renderer/index.html` | HTML entry, CSP, favicon data URL, title prototype. |
| `src/renderer/src/main.tsx` | Mount React 19 StrictMode. |
| `src/renderer/src/env.d.ts` | Khai báo `Window.catcut` optional và Vite client types. |
| `src/renderer/src/prototype-dashboard/DashboardPrototype.tsx` | State machine của màn hình, lọc/sort memo, phím tắt, placeholder tab khác, state strip prototype. |
| `src/renderer/src/prototype-dashboard/types.ts` | Kiểu dữ liệu project/nav/sort/view/menu. |
| `src/renderer/src/prototype-dashboard/project-list.ts` | Hàm thuần lọc/sort, format thời lượng/ngày, phát hiện media thiếu. |
| `src/renderer/src/prototype-dashboard/mock-projects.ts` | 12 project mẫu và 4 kiểu ảnh bìa SVG sinh data URL. |
| `src/renderer/src/prototype-dashboard/icons.tsx` | Bộ icon SVG nội tuyến; path logo lấy từ bundle. |
| `src/renderer/src/prototype-dashboard/components/AppHeader.tsx` | Header, menu cài đặt, gọi IPC điều khiển cửa sổ. |
| `src/renderer/src/prototype-dashboard/components/Sidebar.tsx` | Thẻ tài khoản, lời chào, điều hướng. |
| `src/renderer/src/prototype-dashboard/components/HomeHero.tsx` | CTA tạo dự án và hai tool card. |
| `src/renderer/src/prototype-dashboard/components/ProjectsSection.tsx` | Toolbar, search/sort/view toggle, grid/list card, menu, selection. |
| `src/renderer/src/styles/dashboard.css` | CSS viết tay theo token/gradient/layout gốc; font Inter tham chiếu trực tiếp hai file woff2 đã track trong `catcut-clone/dist/fonts/` (Vite bundle vào output). |

Tổng source mới (không kể doc, lockfile và config): **16 file, 3.029 dòng**, trong đó CSS 1.387 dòng, TS/TSX + HTML khoảng 1.642 dòng. Không commit `node_modules/`, `out/`, ảnh chụp hay binary Electron.

## 3. Lệnh đã chạy và kết quả thực đo

### Cài dependency

```powershell
corepack pnpm --version
# 12.30.1

corepack pnpm install
# Done in 12.4s using pnpm v12.30.1
# +81 packages; có một số lần registry đóng kết nối (os error 10054), pnpm retry thành công.

corepack pnpm run postinstall
# $ install-electron
# exit 0; node_modules/electron/dist/version = 45.5.0
```

- Electron 45.5.0 không tự tải binary: phải có script `postinstall: install-electron`; sau khi chạy đã xác nhận `node_modules/electron/dist/electron.exe` tồn tại và `dist/version` là `45.5.0`.
- Không cần fallback toolchain. Các version ADR đều resolve được: Electron 45.5.0, React/ReactDOM 19.3.1, TypeScript 6.0.3, Vite 8.4.5, `@vitejs/plugin-react` 6.4.0, `electron-vite` 6.0.0. pnpm 12.30.1 dùng store `F:\.pnpm-store\v11` do store cũ ở `%LOCALAPPDATA%` không hard-link được vào worktree.
- `pnpm-workspace.yaml` được pnpm tự thêm:

```yaml
minimumReleaseAgeExclude:
  - "@vitejs/plugin-react@6.4.0"
```

### Typecheck và build

```powershell
corepack pnpm typecheck
# exit 0, không diagnostics (renderer + node/main/preload/config)

corepack pnpm build
# exit 0
```

Output lần build sau cùng (electron-vite 6.0.0, Vite 8.4.5):

| Artifact | Kích thước | Thời gian build |
| --- | ---: | ---: |
| `out/main/index.js` | 1.67 kB | 24 ms |
| `out/preload/index.js` | 0.37 kB | 9 ms |
| `out/renderer/index.html` | 0.99 kB | — |
| `out/renderer/assets/inter-vi-DhWuCktV.woff2` | 10.30 kB | — |
| `out/renderer/assets/inter-latin-B-_oQOMI.woff2` | 48.36 kB | — |
| `out/renderer/assets/index-DEL07RZR.css` | 24.78 kB | — |
| `out/renderer/assets/index-CwcXX49q.js` | 618.36 kB | 94 ms (cả renderer) |

`typecheck` được chạy lại sau khi bật thêm `noUnusedLocals`/`noUnusedParameters`, vẫn exit 0. Sau khi thêm CSP vào `index.html`, build và smoke Electron được chạy lại; output artifact giữ nguyên hash/kích thước như bảng trên.

### Smoke test runtime thật trên Electron

Chạy `node_modules/electron/dist/electron.exe --remote-debugging-port=9229 .` với `ELECTRON_RUN_AS_NODE` đã xoá khỏi môi trường, rồi điều khiển page qua Chrome DevTools Protocol. Kết quả:

- Page title `CatCut — Dashboard UI prototype`; viewport trong renderer `1440×900`, cửa sổ ngoài `1456×908`; `document.fonts.status = "loaded"`; `typeof window.catcut = "object"`.
- `await window.catcut.getAppVersion()` → `"1.0.3"`.
- State ban đầu: `PROTOTYPE · trang chủ · grid · 12/12 · sort=modified_desc · selected=0 · q="" · ipc=yes · event=Preload IPC sẵn sàng · v1.0.3`.
- DOM có 12 project card; ảnh chụp 1440×900 cho thấy 10 card hàng đầu + 2 card hàng hai, font Inter đã nạp, không có tràn ngang/dọc ở viewport này. Ảnh chụp chỉ dùng kiểm tra cục bộ, không đưa vào git.
- Đổi sang list: 12 `.cd-project-row`, state `view=list`; trở lại grid: 12 card.
- Gõ `podcast` vào search: tiêu đề `Dự án (1)`, còn duy nhất `Podcast tập 12`; bấm clear: trở lại 12 card.
- Chọn sort “Thời lượng (Dài nhất)”: `sort=duration_desc`, project đầu là `Podcast tập 12` (1914 giây, dài nhất mock data).
- `Ctrl+A`: 12 card có `.is-selected`, state `selected=12`; bấm “Bỏ chọn”: `selected=0`.
- Mở menu “…” của card đầu, bấm “Đổi tên”: menu mở rồi đóng, state ghi `Đổi tên "Podcast tập 12" → API stub`.
- Bấm “Chuyển văn bản” ở sidebar: heading placeholder `Chuyển văn bản`; bấm “Quay lại Trang chủ”: CTA tạo dự án hiển thị lại.
- Mở menu cài đặt: có `Phiên bản` và `1.0.3`; đóng lại bình thường.
- `await window.catcut.maximize()` → `true`; cửa sổ ngoài đổi từ `1456×908` sang `2560×1384`; gọi lại để khôi phục.
- Sau khi thêm CSP, stderr Electron chỉ còn dòng `DevTools listening on ws://…`, không còn cảnh báo insecure CSP; script gọi `window.catcut.close()` và tiến trình thoát sạch.

### Kiểm tra dev workflow

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
corepack pnpm dev
```

- `electron-vite dev` build main/preload thành công, mở dev server `http://localhost:5173/` và khởi động Electron app.
- Mở `http://localhost:5173/` bằng trình duyệt kiểm thử: title đúng, **0 lỗi console**, 1 cảnh báo `React DevTools global hook … Fast Refresh is not compatible with this shim` (do extension của trình duyệt kiểm thử shim hook, không phải lỗi app).
- Chưa kiểm chứng hot-edit HMR; chỉ xác nhận dev server + Electron khởi động và page render. Các tiến trình dev đã dừng sau kiểm tra.

### Quan sát bundle và chi phí đo được

| Hạng mục | Số đo |
| --- | ---: |
| Bundle chính đã format | 5.214.928 byte, 125.710 dòng |
| CSS build sẵn | 212.686 byte, 1 dòng |
| Header `LA` (bundle chính) | dòng 88.835–89.476, ~642 dòng |
| Sidebar `BA` | dòng 89.486–89.897, ~412 dòng |
| Hero/tools `$A` | dòng 89.898–89.980, ~83 dòng |
| Projects `zA` | dòng 89.981–90.836, ~856 dòng |
| Logic list/CRUD `aD` | dòng 108.084–108.202, 119 dòng |
| Dashboard shell `sD` | dòng 108.203–109.211, 1.009 dòng (phần lớn là modal/rename/delete/Footage wrapper) |

Các vùng trên cộng khoảng **3.121 dòng JS** phải đọc/đối chiếu (chưa kể phần `Km` nối Dashboard ở ~dòng 124.833 và CSS token). Thời gian đo trên một agent:

- Bắt đầu đọc repo: `15:23:53` (+07); bắt đầu viết scaffold: `15:28:03`; có typecheck/build + smoke Electron lần đầu lúc khoảng `15:34–15:36`; dev smoke lúc `15:36:59`.
- Từ lúc bắt đầu viết tới khi smoke xong: **khoảng 9–10 phút**; kể cả đọc tài liệu, cài dependency và sửa CSP: **khoảng 15 phút**. Đây là chi phí cho một màn hình một phần, chưa nối API thật/i18n/modal.

## 4. Phát hiện chính khi dịch minified bundle sang TSX

1. **Toolchain ADR 0004 dùng được ngay.** Không có xung đột peer giữa React 19.3.1, Vite 8.4.5, plugin-react 6.4.0, electron-vite 6.0.0 và TypeScript 6.0.3. Điểm cần nhớ khi dựng CI: Electron 45.5.0 cần bước `install-electron` tường minh; nếu thiếu, `pnpm build` vẫn xanh nhưng app không chạy được.
2. **Tìm code theo chuỗi UI/class hiệu quả hơn tên minified.** Tên `LA`, `BA`, `$A`, `zA`, `aD`, `sD`, `Km` chỉ có ích sau khi đã định vị. Phần lớn cấu trúc JSX đọc được khá nhanh vì Prettier giữ nguyên props/className, nhưng callback, cờ boolean và state đóng gói trong closure phải suy luận cẩn thận.
3. **State và event là phần đắt nhất, không phải JSX.** `zA` trộn drag-select/lasso, scroll tự động, keyboard shortcuts, prefetch ảnh, context menu, CRUD, modal và API. `aD` là state controller tách khỏi view nhưng vẫn nhận `setProjects/fetchProjects/setStatusMessage`; `sD` gộp Dashboard với nhiều modal và Footage wrapper. Muốn TSX dễ bảo trì phải tách rõ pure selector/format (`project-list.ts`), hook/state và presentational component; port máy móc toàn bộ `zA` sẽ tạo component vài trăm dòng khó test.
4. **CSS Tailwind đã build không thể chép nguyên xi vào source dễ đọc.** File CSS 212 KB toàn bộ nằm trên một dòng, có nhiều rule `!important` của lớp `catcut-*` đè lên utility hover. Nếu chỉ copy className Tailwind mà không có đúng thứ tự/theme, giao diện sẽ lệch. Cách prototype làm là trích token (`--ui-milky`, `--ui-gray`, `--dash-ctrl-idle`, gradient) và viết CSS ngữ nghĩa theo vùng; kết quả quan sát khớp bố cục/màu/typography gốc ở 1440×900. Đây là điểm cần chốt ADR cho toàn bộ UI.
5. **i18n bị trộn giữa key map và chuỗi hard-code.** Bundle có bảng `vi`/`en` khá đầy đủ nhưng nhiều modal/menu vẫn viết trực tiếp `"Switch account"`, `"Backspace"`, hoặc template tiếng Việt/Anh trong JSX. Prototype dùng chuỗi tiếng Việt lấy từ key map và một ít chuỗi hard-code; khi làm thật cần một typed i18n registry để tránh sót hoặc lệch ngôn ngữ.
6. **Ranh giới Electron/IPC cần được thiết kế lại có chủ đích.** Preload sandbox + contextIsolation hoạt động tốt với bridge bốn method. App gốc expose nhiều kênh hơn qua `window.catcut`; prototype chứng minh đường đi nhưng chưa có contract đầy đủ, kiểm tra sender/allowlist mới chỉ ở mức tối thiểu. Các nút điều khiển cửa sổ cần IPC thật, không thể chỉ là nút web.
7. **Hợp đồng boot/API là rủi ro tích hợp lớn.** `index.html` gốc prefetch `/api/projects`, preload font/splash và backend chèn `__CATCUT_BOOT_PREFS__`; renderer mới hiện dùng mock data, không fetch API. Khi ghép vào app thật phải giữ same-origin session token do main inject, không đưa token vào renderer, và giữ hành vi boot/F5. Nếu thay cả vỏ Electron lẫn UI cùng lúc sẽ rất khó cô lập lỗi.
8. **Một số chi tiết bundle nên cải thiện thay vì sao chép y nguyên.** Menu “…” gốc nằm trong vùng thumbnail có `overflow-hidden`, dễ bị cắt; prototype đặt menu ngoài lớp media clip và căn phải để dùng được. Prototype cũng thêm `Ctrl/Cmd/Shift + click` để chọn dự án (bundle chủ yếu dựa vào `Ctrl+A`/drag) và dùng nút semantic thay cho `div` click. Đây là sai khác nhỏ có chủ đích, cần ghi nhận nếu sau này đối chiếu hành vi 1:1.

## 5. Rủi ro và giới hạn còn lại

| Rủi ro | Ảnh hưởng | Hướng giảm thiểu |
| --- | --- | --- |
| State/event phức tạp trong `zA`/`aD` | Dễ sinh bug khi port drag-select, batch delete, preview ảnh, keyboard shortcuts | Tách pure helpers + state hook; viết test/fixture cho sort/filter/selection trước khi port toàn bộ. |
| CSS/Tailwind precedence | Lệch giao diện khi ghép CSS mới với component cũ | Chốt CSS tokens/CSS modules hoặc Tailwind v4 có chủ đích; thêm screenshot regression ở 1280/1440/1920. |
| i18n trộn key và hard-code | Thiếu chuỗi tiếng Việt/Anh, khó đổi ngôn ngữ | Tạo typed key registry, lint chuỗi hard-code, test parity `vi`/`en`. |
| Lazy chunks & modal động | Mất tính năng hoặc lỗi import động khi bundle cũ và mới sống song song | Giữ map chunk cũ trong giai đoạn chuyển tiếp; port theo nhóm screen kèm error boundary; không đổi tên file hash của bundle legacy. |
| Electron IPC/API contract | Header/window control hoặc backend call hỏng khi đổi preload | Định nghĩa shared types/Zod schema, test IPC hai đầu, giữ same-origin token model; không expose token cho renderer. |
| Boot prefetch/splash/prefs | Màn hình trắng hoặc mất dữ liệu khởi động | Giữ nguyên `index.html` contract hoặc adapter tương thích; smoke boot cùng backend thật trước khi cắt legacy. |
| Prototype chưa có test tự động/persistence | Chỉ chứng minh khả thi, không chứng minh parity nghiệp vụ | Không promote trực tiếp; rewrite có test, nối API thật, xử lý loading/error/empty states. |
| CSP hiện cho phép `'unsafe-inline'` và `ws:`/localhost | Chấp nhận được cho prototype/dev, chưa đủ chặt cho production | Khi có pipeline production, tách CSP dev/prod, bỏ `'unsafe-inline'` nếu Vite build cho phép, siết `connect-src`. |

Chưa xác minh: pixel-diff với app gốc đang chạy, hành vi API thật, thumbnail thật, kéo thả/lasso, rename/delete modal, i18n đổi ngôn ngữ, kích thước cửa sổ nhỏ hơn 1080px, update/OTA, đóng gói installer và test tự động.

## 6. Khuyến nghị chiến lược tái tạo UI

**Chọn incremental screen-by-screen migration từ bundle legacy, không big-bang rewrite.**

Lý do:

- Bundle chính 125.710 dòng trộn Dashboard, editor, timeline, WebGL/compositor, store, API và nhiều modal; `sD` một mình đã 1.009 dòng. Viết lại toàn bộ cùng lúc tạo rủi ro tích hợp rất lớn mà không có mốc kiểm chứng trung gian.
- Một màn hình như Dashboard slice này có thể dựng, typecheck, build, smoke trong khoảng 15–20 phút agent-assisted và cho feedback ngay về toolchain/CSS/state. Đây là vòng lặp học nhanh hơn nhiều so với cố gắng port toàn bộ trước khi chạy thử.
- Kiến trúc ADR 0004 đã cho phép giai đoạn 0 giữ backend và UI bundle cũ; có thể dần thay từng màn hình mà vẫn giữ app chạy được, giữ hợp đồng boot/session token.

Đề xuất thứ tự:

1. Dựng shell `electron-vite` + backend legacy phục vụ UI; giữ boot contract, xác thực same-origin và IPC allowlist. Chọn cơ chế mount/route cho TSX mới (ví dụ backend phục vụ entry mới cho từng route hoặc feature flag nội bộ) trước khi port màn hình thứ hai.
2. Hoàn thiện Dashboard/Home + Projects thành production slice: API thật, loading/error/empty, modal tạo/import/rename/delete, thumbnail thật, i18n, auth, test và screenshot baseline.
3. Port các màn đơn giản trước (settings, project settings, các catalog/modal nhỏ), rồi mới tới Voice Studio/Footage Finder; editor + timeline + preview/WebGL/export để cuối vì phụ thuộc nhiều state và native/compositor.
4. Mỗi slice có định nghĩa “parity done”: danh sách hành vi, API/IPC contract, ảnh baseline, test logic, không còn import bundle legacy cho subtree đó; chỉ khi đó mới xóa code cũ.

**Ước lượng chi phí thô (chưa phải cam kết):**

- Dashboard/Home + Projects đạt parity production (gồm modal, API, i18n, test, sửa lỗi giao diện): **1–2 người-ngày** cho dev senior quen repo.
- Toàn bộ UI còn lại (4 tab Dashboard, editor/timeline/preview/compositor/export, 16+ chunk modal/catalog/panel, AI clipping/voice/footage): **khoảng 25–50 người-ngày** cho một dev senior, tức **5–10 tuần**; ước lượng này chưa gồm backend, native runtime, packaging/CI và có độ bất định cao vì nhiều hành vi chưa được khảo sát. Nếu phải làm cả backend/native/packaging, tổng effort sẽ lớn hơn đáng kể.

## 7. Câu hỏi cần grill / quyết định tiếp theo

1. **CSS layer:** chốt CSS ngữ nghĩa + design tokens viết tay (như prototype) hay đưa Tailwind v4 trở lại cho toàn bộ renderer? Nếu Tailwind, cần reproduce đúng thứ tự/theme và các rule `!important` của CatCut.
2. **Kiến trúc state:** có giữ mô hình hook/global store hiện tại hay tách domain slice (projects, editor, voice, footage) với pure reducer/selectors? Ai sở hữu dialog/modal stack?
3. **Cơ chế chuyển tiếp:** mount TSX mới theo route/tab nào, feature flag ra sao, legacy bundle và TSX mới sống song song trong thời gian nào, xử lý lazy chunks/asset hash thế nào?
4. **API/IPC contract:** có tạo shared schema (TypeScript + runtime validation) cho project list/CRUD/IPC không? Có sinh client từ backend hoặc viết contract test không?
5. **i18n:** chốt typed key registry, namespace, quy tắc fallback VI/EN và lint chuỗi hard-code trước hay trong lúc port Dashboard bản production.
6. **Định nghĩa parity & test gate:** chốt bộ screenshot baseline/Playwright, hành vi bắt buộc, tiêu chí nào coi là “đủ parity” cho từng slice; có chấp nhận sửa UX nhỏ (như menu không bị cắt) không.
7. **Hiệu năng & tài sản:** chấp nhận bundle JS hiện ~618 KB (mock + icon inline) hay đặt budget lazy-load/code-split? Chiến lược thumbnail/boot prefetch và cache ảnh?
8. **Ưu tiên phạm vi:** xác nhận module nào thực sự phải parity trước (Dashboard → catalog/settings → Voice/Footage → editor/export) và module nào có thể trì hoãn/cắt khỏi phạm vi 1.0.

## 8. Cách chạy lại prototype

```powershell
corepack pnpm install
corepack pnpm typecheck
corepack pnpm build
corepack pnpm dev       # electron-vite dev; nếu shell đang đặt ELECTRON_RUN_AS_NODE thì xoá biến này trước
```

Trên shell có sẵn `ELECTRON_RUN_AS_NODE=1` (như môi trường đo), cần `Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue` trước khi chạy Electron. File nguồn chuẩn của prototype nằm trong `src/renderer/src/prototype-dashboard/` và `src/renderer/src/styles/dashboard.css`; `out/` chỉ là output tái sinh, không commit.
