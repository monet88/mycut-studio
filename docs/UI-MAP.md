# Bản đồ UI đã khôi phục

UI là Vite SPA đã build, được format lại bằng Prettier. Không có source map hay mã TS/TSX gốc, tên biến/component đã bị minify. Tài liệu này ánh xạ các chunk, màn hình và ký hiệu quan trọng để tìm code nhanh. Số dòng tính theo file đã format hiện tại trong `catcut-clone/dist/assets/` và có thể lệch sau khi sửa.

## 1. File bundle

| File | Vai trò |
| --- | --- |
| `index-JcJKhAqs.js` | Bundle chính: React app, Dashboard, editor/timeline, quản lý project, phần lớn store và lời gọi API. Khoảng 125.700 dòng sau format. |
| `vendor-react-CSjxeSRk.js` | React runtime và hook/helper đi kèm đã bundle. |
| `vendor-gl-DKnUHBoi.js` | Thư viện GL/transition và dữ liệu shader chuyển cảnh đã bundle. |
| `gpuFrameCompositor-DQrkdqJx.js` | `GpuFrameCompositor` — compositor GPU cho frame/timeline, được import động từ bundle chính. |
| `index-kamC-xu7.css` | CSS build sẵn (Tailwind + token CatCut). |
| `r2AssetCacheStore-Co2gKM4x.js` | Store cache asset R2: gọi `/api/r2/cache-status`, `/api/r2/prefetch`. |

## 2. Route và màn hình gốc

Render root nằm khoảng dòng 125.552 của `index-JcJKhAqs.js`:

| Route | Component | Ghi chú |
| --- | --- | --- |
| `/trdemo` | `TransitionDemoPage` (lazy, dòng ~125.477) | Trang demo chuyển cảnh. |
| `/` | `Km` (dòng ~123.218) | App chính, mặc định vào Dashboard. |
| `/project/:projectId` | `Km` | Cùng app chính nhưng state ban đầu là `"editor"` (khoảng dòng 123.247). |
| `*` | `Km` | Fallback về app chính. |

Các mục Voice Studio, Text to Speech, Voice Clone, Footage Finder **không phải route URL riêng**; chúng là `activeNavTab` trong Dashboard (`"video_home"`, `"tts"`, `"clone_voices"`, `"footage_finder"`).

## 3. Dashboard (`Km` khi state `"dashboard"`)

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

## 4. Editor và các modal/chunk động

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

## 5. API được gọi từ UI

Quét chuỗi `/api/` trong từng bundle cho kết quả tóm tắt:

- **Bundle chính:** project CRUD/import/link, settings, media, voice studio/TTS/voice clone, AI Clipping/Recap, auto captions, video reverse, Footage Finder, R2 catalog/notifications, auth Google, system/cache/diagnostics, feedback/favorites/font-favorites, update manifest, benchmark, export still frame.
- **`ExportModal`:** các endpoint export/cache/upload liệt kê ở bảng trên.
- **`AiClippingPanel`, `AudioCatalogPanel`, `ProjectSettingsModal`, `r2AssetCacheStore`:** các endpoint tương ứng ở bảng trên.

Danh sách route backend đầy đủ nằm ở [API-MAP.md](../API-MAP.md). Để tìm nơi UI gọi một route:

```powershell
Select-String -Path catcut-clone\dist\assets\*.js -Pattern '/api/export-video'
```

Lưu ý: UI có thể gọi endpoint không còn tồn tại hoặc route được ghép động bằng chuỗi; ngược lại API-MAP chỉ quét chuỗi tĩnh trong backend. Khi thêm API mới, nên cập nhật cả hai phía và kiểm chứng bằng DevTools.

## 6. Global debug hook

Bundle chính gắn một số đối tượng lên `window` để debug/hiệu năng. Chúng là nội bộ, có thể đổi khi sửa code:

- `window.catcut`, `window.catcutStudio`, `window.electronAPI` — cầu IPC từ preload.
- `window.__CATCUT_BOOT_PREFS__` — prefs backend chèn vào HTML (ngôn ngữ, FPS mặc định, thời lượng ảnh mặc định, RAM).
- `window.__catcutPerformanceEngine` — engine đo hiệu năng.
- `window.__playheadStore`, `window.__catcutPlayheadTime__` — trạng thái playhead/timeline.
- `window.__canonicalTransitionEngine`, `window.__slotCompositeBuilder` — engine dựng/compositing chuyển cảnh.
- `window.__webAudioGainService` — dịch vụ gain audio.
- `window.__dismissAppSplash` — hàm dismiss splash có thể gọi từ DevTools.

## 7. Mẹo đọc và sửa bundle

- Format lại chỉ là whitespace; logic và tên minified giữ nguyên. Có thể format từng chunk bằng Prettier nếu cần.
- Tìm theo chuỗi UI hoặc key dịch sẽ hiệu quả hơn tìm tên component (tên đã minify như `Km`, `BA`, `zA`).
- Với editor, tìm theo tên field project (`overlayClips`, `segments`, `timelines`) hoặc endpoint tương ứng; code xử lý nằm rải trong `Km` và các helper phía trước.
- Tránh đổi tên file hash nếu không cập nhật `__vite__mapDeps`, `index.html` và mọi import động; sửa nội dung tại chỗ là an toàn nhất khi chưa có build pipeline UI từ nguồn.
