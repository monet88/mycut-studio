# Bản đồ UI CatCut

Màn hình Dashboard mặc định (`/`, `/index.html`) và màn hình Editor mặc định (`/project/:projectId`) chạy trên **React 19 + TypeScript** tại `src/renderer/` (đóng gói vào `out/runtime/ui-next/` và `resources/app.asar/ui-next/`). Trong bản packaged `app.asar`, toàn bộ route SPA (kể cả fallback) phục vụ `ui-next/index.html` và chỉ giữ lại các tài sản dùng chung (`fonts/`, logo, icon, `sfx/`, preview) trong `resources/app.asar/ui/`. Ở chế độ unpackaged (`out/runtime/`), các route escape hatch (`/?legacy=1`, `/project/:projectId?legacy=1`, `/trdemo`) và cờ opt-out `CATCUT_UI_DASHBOARD_V2=0` / `CATCUT_UI_EDITOR_V2=0` phục vụ **Legacy SPA** tại `catcut-clone/dist/`.

## 1. Dashboard v2 mặc định (`src/renderer/`)

### 1.1 Mount `ui-next` và handoff sang legacy

- `electron.vite.config.ts` build `src/renderer/index.html` cùng `assetsDir: "v2-assets"` và `copyPublicDir: false`; plugin `catcutBootScriptPlugin` phát `v2-assets/boot-<hash>.js` trước khi mount React.
- Shared font và tài sản thương hiệu (`/fonts/inter-*.woff2`, `/catcut-logo.png`, `/catcut-white.svg`, `/favicon.*`) được phục vụ từ `activeDistDir` mà không nhân bản vào `ui-next/`.
- Backend chèn `<script nonce="...">window.__CATCUT_BOOT_PREFS__=...</script>` trước `</head>` và áp header `Content-Security-Policy` strict nonce trên `ui-next/index.html`.
- `src/renderer/src/platform/bridge.ts` điều hướng toàn trang khi rời Dashboard v2:
  - `navigateToEditor(projectId)` → `/project/:projectId` (Editor v2 mặc định; thêm `?legacy=1` khi opt-out).
  - `navigateToLegacyDashboard()` → `/?legacy=1` (chỉ dùng cho liên kết thoát trên `ErrorBoundary` và luồng debug/rollback thủ công).
  - `/trdemo` tiếp tục đi thẳng tới legacy `TransitionDemoPage`.
- Cả 4 tab sidebar (`video_home`, `tts`, `clone_voices`, `footage_finder`) và `SettingsModal` đều mở trực tiếp trên Dashboard v2 bằng `React.lazy(...)` với zero `.dash-legacy-pill` trên sidebar.

### 1.2 Cây component

| File | Vai trò |
| --- | --- |
| `src/renderer/src/csp-init.ts` | Gọi `z.config({ jitless: true })` trước khi khởi tạo schema Zod v4; được import đầu tiên từ cả `main.tsx` và `api/client.ts`. |
| `src/renderer/src/main.tsx` | Khởi tạo splash helper, hydrate `__CATCUT_BOOT_PREFS__`, bọc `ErrorBoundary` và `DashboardApp` (truyền `renderModal` cho các modal project). |
| `src/renderer/src/ErrorBoundary.tsx` | Fallback khi render lỗi: tắt splash, hiển thị `[role="alert"]`, nút Reload (`errors.reload`) và liên kết thoát `href="/?legacy=1"` (dùng trong dev unpackaged). |
| `src/renderer/src/components/AppShell.tsx` | Khung ứng dụng: `Header`, `Sidebar`, `HeroSection`, vùng `[data-testid="workspace-slot"]`, đồng bộ `<html lang>` và render modal stack. |
| `src/renderer/src/components/Header.tsx` | Phiên bản app, banner kiểm tra cập nhật (`window.catcut.*`), thông báo, cộng đồng, nút mở modal `feedback`/`support`/`settings` tại chỗ trên Dashboard v2, đổi ngôn ngữ `en`/`vi` (`data-testid="language-toggle"`), và điều khiển cửa sổ. |
| `src/renderer/src/components/Sidebar.tsx` | Lời chào theo giờ, điều hướng 4 tab nội bộ (`video_home`, `tts`, `clone_voices`, `footage_finder`; zero `.dash-legacy-pill`), promo card và thẻ auth/đăng nhập. |
| `src/renderer/src/components/HeroSection.tsx` | Nút tạo project (`create_project` modal) cùng lối tắt chuyển tab `tts` và `footage_finder` nội bộ. |
| `src/renderer/src/components/ProjectsSection.tsx` | Workspace project: tìm kiếm, 4 chế độ sort, toggle `grid`/`list`, chọn nhiều (`Ctrl/Cmd/Shift+Click`, `Ctrl/Cmd+A`, `Escape`), menu `...` không clip/auto-flip, duplicate, clear cache, trigger rename/delete/batch delete. |
| `src/renderer/src/components/CreateProjectModal.tsx` | Modal tạo project mới (mặc định `MMDD`) và tab nhập ZIP (`POST /api/projects/import-zip`). |
| `src/renderer/src/components/RenameProjectModal.tsx` | Đổi tên project (`POST /api/projects/:id/save`). |
| `src/renderer/src/components/DeleteProjectModal.tsx` | Xác nhận xoá đơn (`DELETE /api/projects/:id`). |
| `src/renderer/src/components/BatchDeleteModal.tsx` | Xác nhận xoá hàng loạt các project đang chọn. |
| `src/renderer/src/components/AuthModal.tsx` | Modal đăng nhập Google (hiển thị trạng thái chưa cấu hình khi thiếu Supabase env) kèm nút mở điều khoản/bảo mật. |
| `src/renderer/src/components/FeedbackModal.tsx` | Gửi phản hồi (`POST /api/feedback`, mặc định lưu cục bộ theo ADR 0009). |
| `src/renderer/src/components/SupportModal.tsx` | Nội dung hỗ trợ từ `/api/r2/catalog/support`. |
| `src/renderer/src/components/LegalModal.tsx` | Tab Terms/Privacy từ `/api/r2/catalog/legal`. |
| `src/renderer/src/components/ModalDialog.tsx`, `icons.tsx` | Khung dialog dùng chung (focus/`Escape` theo `isTopmost`) và bộ SVG icon nội bộ. |
| `src/renderer/src/features/settings/` | Chunk lazy `SettingsModal.tsx` (8 tab: `general`, `draft`, `ai` placeholder, `performance` kèm `diagnostic-info`, `cache`, `voice_draft`, `voice` → `VoiceModelsTab.tsx`, `footage_finder` gồm `footageDraftsDir`/`footageExportDir`) và module standalone `ProjectSettingsModal.tsx` cho Phase 5 Editor. |
| `src/renderer/src/features/voice/` | Chunk lazy `VoiceStudioWorkspace.tsx` phục vụ hai tab `tts` (`TtsPanel.tsx`) và `clone_voices` (`VoiceClonePanel.tsx`), quản lý trạng thái tại `voiceStore.ts` (kèm guard `isSafeVoiceAudioUrl` và header `x-file-name` khi upload sample). |
| `src/renderer/src/features/footage/` | Chunk lazy `FootageFinderWorkspace.tsx` (`FootageProjectList.tsx`, `FootageEditorView.tsx`, `footageStore.ts`) phục vụ tab `footage_finder` (guard `isSafeLocalImageUrl`, `isSafeStreamCutUrl`, `isSafeZipDownloadUrl`; language filter disabled; giữ `?t=<mtimeMs>`). |
| `src/renderer/src/features/editor/` | Chunk lazy `EditorShell.tsx` phục vụ `/project/:projectId`: `EditorWorkspace.tsx`, `editorStore.ts`, `MediaBinPanel.tsx`, `KeyboardShortcutsModal.tsx`, `player/` (Dual-Video Player + WebGL2 compositor + `StageOverlay`), `timeline/` (`TimelinePanel`, `TimelineToolbar`, `TimelineTabBar`, `mediaCacheHooks`), `inspector/` (`EditorInspector`, `VideoInspectorPanel`, `TextInspectorPanel`, `ContextSubPanels`, `ProjectDetailsPanel`). |
| `src/renderer/src/features/catalogs/` | 6 panel catalog gắn vào Editor (`AudioCatalogPanel`, `FiltersCatalogPanel`, `StickersCatalogPanel`, `TextPresetsPanel`, `TransitionsCatalogPanel`, `VideoEffectsCatalogPanel`) cùng `CatalogShell.tsx` và `r2AssetCache.ts`. |
| `src/renderer/src/features/editor-modals/` | 6 modal/panel thao tác gắn vào Editor (`AutoCaptionsPanel`, `CropModal`, `ExportModalShell` gửi `bitrateKbps: 320` cho MP3, `ExportStillFrameModal`, `ReplaceMediaModal`, `ReverseModal`) cùng `cropMath.ts`, `helpers.ts`, `subtitleParser.ts`. |

### 1.3 State, API client, Design Tokens và `i18n`

- **API client (`src/renderer/src/api/client.ts`):** Chỉ gọi path tương đối cùng origin, validate toàn bộ response bằng schema Zod v4 từ `src/shared/contracts/`.
- **State stores (`src/renderer/src/state/`):**
  - `store.ts`: helper reducer store nhẹ dựa trên `useSyncExternalStore`.
  - `settings.ts`: `language`, `defaultFrameRate`, `defaultImageDuration`, `totalRamGb`, `isLowRamDevice`, và trạng thái auth (`loading`, `signed_out`, `signed_in`, `unconfigured`, `polling`).
  - `projects.ts`: danh sách project, `searchQuery`, `sortBy` (`modified_desc`, `modified_asc`, `name_asc`, `duration_desc`), `viewMode` (`grid`/`list`), `selectedIds`, `anchorIndex` (giữ trong bộ nhớ để tránh xoá `localStorage`).
  - `ui.ts`: modal stack reducer (`push`, `pop`, `replace`, `close_by_type`, `clear`) trên union `ModalDescriptor` (`create_project`, `rename_project`, `delete_project`, `batch_delete_projects`, `auth_login`, `feedback`, `settings`, `legal`, `support`, `notifications`, `update`); `AppShell` truyền `isTopmost` để phím `Escape` chỉ đóng modal trên cùng.
- **Design tokens (`src/renderer/src/styles/tokens.css`, `base.css`, `dashboard.css`):** Khai báo `@font-face` cục bộ `Inter` (`inter-vi.woff2`, `inter-latin.woff2`), palette `--ui-*`/`--glass-*`/`--surface-*`/`--text-*`/`--danger*`, radius, spacing `--space-*`, z-index `--z-*`, motion `--ease-out`/`--transition-*`, và `--hairline` theo mật độ pixel (`1.5dppx`, `2dppx`).
- **`i18n` (`src/renderer/src/i18n/index.ts`):** 14 namespace (13 core trong `I18N_NAMESPACES` + `editor` standalone: `auth`, `catalog`, `common`, `editor`, `editorModals`, `errors`, `footage`, `header`, `hero`, `modal`, `projects`, `settings`, `sidebar`, `voice`) hỗ trợ `en`/`vi`, khởi tạo từ `window.__CATCUT_BOOT_PREFS__.language` với fallback `en`.
- **AST hard-coded UI string guard:** Hàm `findHardcodedUiStrings` trong `scripts/check-invariants.mjs` (được kiểm tra bởi `tests/scaffold/invariants-ui-strings.test.ts` và chạy trong `pnpm lint`) chặn JSX text và thuộc tính `title`/`placeholder`/`aria-label` hard-code trong `src/renderer/src/**/*.tsx` (cho phép brand `CatCut`, semver, ký tự số/dấu câu và lời gọi `t(...)`).

## 2. Legacy SPA (`catcut-clone/dist/`)

UI legacy là Vite SPA đã build, được format lại bằng Prettier (không có source map hay mã TS/TSX gốc, tên biến/component đã bị minify). Dùng cho `/project/:projectId?legacy=1`, `/trdemo`, `/?legacy=1`, `CATCUT_UI_DASHBOARD_V2=0`, và `CATCUT_UI_EDITOR_V2=0`. Số dòng tính theo file đã format hiện tại trong `catcut-clone/dist/assets/`.

### 2.1 File bundle

| File | Vai trò |
| --- | --- |
| `index-JcJKhAqs.js` | Bundle chính: React app, Dashboard, editor/timeline, quản lý project, phần lớn store và lời gọi API. Khoảng 125.700 dòng sau format. |
| `vendor-react-CSjxeSRk.js` | React runtime và hook/helper đi kèm đã bundle. |
| `vendor-gl-DKnUHBoi.js` | Thư viện GL/transition và dữ liệu shader chuyển cảnh đã bundle. |
| `gpuFrameCompositor-DQrkdqJx.js` | `GpuFrameCompositor` — compositor GPU cho frame/timeline, được import động từ bundle chính. |
| `index-kamC-xu7.css` | CSS build sẵn (Tailwind + token CatCut). |
| `r2AssetCacheStore-Co2gKM4x.js` | Store cache asset R2: gọi `/api/r2/cache-status`, `/api/r2/prefetch`. |

### 2.2 Route và màn hình gốc

Render root nằm khoảng dòng 125.552 của `index-JcJKhAqs.js`:

| Route | Component | Ghi chú |
| --- | --- | --- |
| `/trdemo` | `TransitionDemoPage` (lazy, dòng ~125.477) | Trang demo chuyển cảnh. |
| `/` | `Km` (dòng ~123.218) | App chính, mặc định vào Dashboard. |
| `/project/:projectId` | `Km` | Cùng app chính nhưng state ban đầu là `"editor"` (khoảng dòng 123.247). |
| `*` | `Km` | Fallback về app chính. |

Các mục Voice Studio, Text to Speech, Voice Clone, Footage Finder **không phải route URL riêng**; chúng là `activeNavTab` trong Dashboard (`"video_home"`, `"tts"`, `"clone_voices"`, `"footage_finder"`).

### 2.3 Dashboard legacy (`Km` khi state `"dashboard"`)

| Ký hiệu / vị trí | Vai trò |
| --- | --- |
| `Km`, khoảng dòng 123.218 | Component app gốc; giữ state `screen` (`"dashboard"`/`"editor"`), project hiện tại, modal, dữ liệu editor. |
| `LA`, khoảng dòng 88.835 | Header trên cùng: settings, auth/user, thông báo, cửa sổ. |
| `BA`, khoảng dòng 89.486 | Sidebar: Home/Video editing, TTS, Voice Clone, Footage Finder, đăng nhập. |
| `$A`, khoảng dòng 89.898 | Hero + thẻ công cụ: Create project, Text to speech, Footage Finder. |
| `zA`, khoảng dòng 89.981 | Khu vực danh sách project: tìm kiếm, sort, grid/list, rename/delete/duplicate. |
| `uk`, khoảng dòng 85.146 | Modal tạo/import project (ZIP). |
| `bA`, khoảng dòng 86.693 | Modal đăng nhập/Google auth. |
| `nD`, khoảng dòng 107.975 | Wrapper khu Voice Studio/Clone trong Dashboard; quản lý tab con và lazy-load module voice. |
| `KP`, khoảng dòng 104.667 | Panel Text-to-Speech/Voice Studio; nhận `isActiveTab`, callback mở project. |
| `VA`, khoảng dòng 91.020 | Màn Footage Finder trong Dashboard; quản lý project footage và mở editor. |
| `ky`, khoảng dòng 82.561 | Namespace các hàm in-memory cho Voice Studio (draft, history, cloned voices, engines...). |

Luồng chuyển tab: trong `Km`, state `X` (active nav tab) chuyển qua `J(...)` khoảng dòng 108.252; `"tts"`/`"clone_voices"` dùng `nD`, `"footage_finder"` dùng `VA`, `"video_home"` render `$A` + `zA`.

### 2.4 Editor và các modal/chunk động

Editor nằm trong `Km` (khoảng dòng 123.218–125.500) cùng nhiều helper phía trước. Các mốc dễ tìm:

- `Km` state và `R` (`"editor"`/`"dashboard"`) khoảng dòng 123.218–123.250.
- Nhánh render Dashboard khi `R === "dashboard"` bắt đầu khoảng dòng 124.833; nhánh editor nằm sau đó tới cuối `Km`.
- `GpuFrameCompositor` được import động khoảng dòng 112.815: `const { GpuFrameCompositor } = await import("./gpuFrameCompositor-DQrkdqJx.js")`.
- Các catalog/hiệu ứng lazy-load quanh dòng 79.064–79.075; modal lazy-load quanh dòng 85.769–86.241.
- Cụm từ khóa/chuỗi dịch nằm đầu bundle (ví dụ `sidebar.*`, `projects.*`, `hero.*` quanh dòng 3.360+).

| Chunk / component | Export chính | Chức năng và API chính |
| --- | --- | --- |
| `ExportModal-B1MjJR2W.js` | `ExportModal` | Hộp thoại xuất video/ảnh/captions; tương tác `/api/export-video`, `/api/export-cancel`, `/api/export-timeline-zip`, `/api/export/captions`, `/api/export/check-unique-name`, các endpoint cache/upload sticker/text/filter/gl-seam và `/api/settings`. |
| `gpuFrameCompositor-DQrkdqJx.js` | `GpuFrameCompositor` | Dựng frame nhiều lớp bằng GPU/WebGL; dọn canvas/context khi giải phóng. |
| `AiClippingPanel-Ctn7aybo.js` | `AiClippingPanel` | Panel AI Clipping/Recap; gọi `/api/ai-clipping`, `/api/tts/voices?engine=...`, `/api/cloned-voices`, `/api/settings`. |
| `AiClippingModal-CtKlZ7hs.js` | `AiClippingModal` | Modal cấu hình/chạy AI Clipping. |
| `AudioDiagnosisPanel-BVVLj6TC.js` | `AudioDiagnosisPanel` | Panel chẩn đoán/chỉnh audio. |
| `AudioCatalogPanel-o-VW6Nwb.js` | `AudioCatalogPanel` | Catalog âm thanh R2; gọi `/api/r2/catalog/audio`, `/api/settings`. |
| `EffectsCatalogPanel-CGBsc6zU.js` | `EffectCard`, `EffectsCatalogPanel` | Catalog bộ lọc/hiệu ứng. |
| `VideoEffectsCatalogPanel-C7JuHvfX.js` | `VideoEffectsCatalogPanel`, `prebakeInitialVideoEffectThumbs` | Catalog hiệu ứng video và prebake thumbnail. |
| `TransitionsCatalogPanel-DworahrJ.js` | `TransitionCard`, `TransitionsCatalogPanel` | Catalog chuyển cảnh. |
| `TransitionDemoPage-BIpUJPwx.js` | `TransitionDemoPage` | Trang demo chuyển cảnh. |
| `StickersCatalogPanel-DZvrV3qd.js` | `StickersCatalogPanel` | Catalog sticker. |
| `ProjectSettingsModal-BT91gjmS.js` | `ProjectSettingsModal` | Cài đặt project; gọi `/api/settings`, `/api/media/reveal-in-folder`. |
| `ReplaceMediaModal-BQ5lk2EU.js` | `ReplaceMediaModal` | Thay thế media trong project. |
| `ReverseModal-ai5ZO_MG.js` | `ReverseModal` | Cấu hình đảo video. |
| `CropModal-BbJL7x-7.js` | `CropModal` | Crop ảnh/video. |
| `city-DhxADzHK.js` | dữ liệu asset (`c`, `p`, `s`) | Metadata/hình ảnh minh hoạ dùng cho preview. |

### 2.5 API được gọi từ UI legacy

Quét chuỗi `/api/` trong từng bundle cho kết quả tóm tắt:

- **Bundle chính:** project CRUD/import/link, settings, media, voice studio/TTS/voice clone, AI Clipping/Recap, auto captions, video reverse, Footage Finder, R2 catalog/notifications, auth Google, system/cache/diagnostics, feedback/favorites/font-favorites, update manifest, benchmark, export still frame.
- **`ExportModal`:** các endpoint export/cache/upload liệt kê ở bảng trên.
- **`AiClippingPanel`, `AudioCatalogPanel`, `ProjectSettingsModal`, `r2AssetCacheStore`:** các endpoint tương ứng ở bảng trên.

Danh sách route backend đầy đủ nằm ở [API-MAP.md](../API-MAP.md). Để tìm nơi UI gọi một route:

```powershell
Select-String -Path catcut-clone\dist\assets\*.js -Pattern '/api/export-video'
```

Lưu ý: UI có thể gọi endpoint không còn tồn tại hoặc route được ghép động bằng chuỗi; ngược lại API-MAP chỉ quét chuỗi tĩnh trong backend. Khi thêm API mới, nên cập nhật cả hai phía và kiểm chứng bằng DevTools.

### 2.6 Global debug hook

Bundle chính gắn một số đối tượng lên `window` để debug/hiệu năng. Chúng là nội bộ, có thể đổi khi sửa code:

- `window.catcut`, `window.catcutStudio`, `window.electronAPI` — cầu IPC từ preload.
- `window.__CATCUT_BOOT_PREFS__` — prefs backend chèn vào HTML (ngôn ngữ, FPS mặc định, thời lượng ảnh mặc định, RAM).
- `window.__catcutPerformanceEngine` — engine đo hiệu năng.
- `window.__playheadStore`, `window.__catcutPlayheadTime__` — trạng thái playhead/timeline.
- `window.__canonicalTransitionEngine`, `window.__slotCompositeBuilder` — engine dựng/compositing chuyển cảnh.
- `window.__webAudioGainService` — dịch vụ gain audio.
- `window.__dismissAppSplash` — hàm dismiss splash có thể gọi từ DevTools.

### 2.7 Mẹo đọc và sửa bundle legacy

- Format lại chỉ là whitespace; logic và tên minified giữ nguyên. Có thể format từng chunk bằng Prettier nếu cần.
- Tìm theo chuỗi UI hoặc key dịch sẽ hiệu quả hơn tìm tên component (tên đã minify như `Km`, `BA`, `zA`).
- Với editor, tìm theo tên field project (`overlayClips`, `segments`, `timelines`) hoặc endpoint tương ứng; code xử lý nằm rải trong `Km` và các helper phía trước.
- Tránh đổi tên file hash nếu không cập nhật `__vite__mapDeps`, `index.html` và mọi import động; sửa nội dung tại chỗ là an toàn nhất khi chưa có build pipeline UI từ nguồn.
