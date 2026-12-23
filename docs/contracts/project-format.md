# Hợp đồng dữ liệu dự án và timeline

Tài liệu mô tả format đang được backend `src/backend/server.cjs` đọc/ghi. Đây là mã JS đã bóc, không có TypeScript type hay JSON Schema gốc; các field dưới đây được xác nhận từ constructor `da`, route create/save/get và pipeline export. Field mới có thể xuất hiện theo từng tính năng, vì vậy khi sửa nên đọc thêm code cùng tên route.

## 1. Thư mục dự án

Mỗi dự án là một thư mục con trong `draftsDir`. Mặc định `draftsDir` là `<userData>/Projects`; có thể đổi qua `/api/settings`.

```text
<draftsDir>/<tên-dự-án>/
├─ project_config.json
├─ videos/
├─ audio/
├─ images/
├─ exports/
├─ cache/
│  ├─ waveforms/
│  ├─ filmstrips/
│  └─ proxies/            # tạo khi có proxy video
├─ thumbnails/            # tạo khi cần ảnh bìa
└─ subtitles/             # tạo khi import phụ đề
```

- Route `POST /api/projects/create` sinh `id = "cc_" + Date.now()` và gọi constructor `da(id, name)`.
- Tên thư mục được làm sạch ký tự cấm; nếu trùng, backend thêm ` (1)`, ` (2)`...
- `projectDir` là đường dẫn tuyệt đối tới thư mục dự án; `draftsDir` là thư mục cha. Hai field này bị backend ghi đè khi trả response để phản ánh vị trí thực tế.
- Nhiều chỗ tra cứu dự án theo `id` hoặc theo `name`; không nên tự đổi tên thư mục ngoài API.

## 2. `project_config.json` mặc định

Khi tạo mới, file có dạng:

```json
{
  "id": "cc_1798000000000",
  "name": "1223",
  "projectDir": "C:\\...\\User Data\\Projects\\1223",
  "draftsDir": "C:\\...\\User Data\\Projects",
  "createdAt": "2026-12-23T06:00:00.000Z",
  "updatedAt": "2026-12-23T06:00:00.000Z",
  "duration": 0,
  "orientation": "horizontal",
  "resolution": "1080p",
  "exportOptions": {
    "resolution": "1080p",
    "orientation": "horizontal",
    "format": "mp4",
    "fps": 30,
    "aspectRatio": "Original"
  },
  "segments": [],
  "overlayClips": [],
  "audioName": "",
  "audioDuration": 0,
  "customApiKey": ""
}
```

`exportOptions.fps` lấy theo cài đặt mặc định (`defaultFrameRate`, chỉ nhận 30 hoặc 60; mặc định 30).

## 3. Các field cấp cao

| Field | Kiểu thực tế | Ghi chú |
| --- | --- | --- |
| `id` | string | Khóa dự án, thường `cc_<epoch-ms>`. |
| `name` | string | Tên hiển thị; dùng để đặt tên thư mục khi tạo/đổi tên. |
| `projectDir`, `draftsDir` | string | Backend điền đường dẫn tuyệt đối; không tin giá trị client gửi. |
| `createdAt`, `updatedAt` | ISO string | Thời điểm tạo/cập nhật. |
| `duration` | number | Tổng thời lượng timeline chính, UI dùng đơn vị giây (số thực). |
| `orientation` | string | Mặc định `horizontal`; các giá trị khác do UI/export quyết định. |
| `resolution` | string | Mặc định `1080p`; thường trùng `exportOptions.resolution`. |
| `exportOptions` | object | `resolution`, `orientation`, `format`, `fps`, `aspectRatio`; có thể có thêm field theo UI/export. |
| `segments` | array | Clip/video chính trên timeline chính. Phần tử là object tự do, xem mục 5. |
| `overlayClips` | array | Clip phủ (text, ảnh, sticker, video, hiệu ứng...); schema cũng mở rộng theo tính năng. |
| `audioName`, `audioDuration` | string, number | Track audio chính (legacy/đơn giản); nhiều audio có thể nằm trong timeline clips. |
| `customApiKey` | string | Khóa API người dùng nhập cho tính năng AI; mặc định rỗng. Không log/commit giá trị thật. |
| `mediaAssets` | array | Danh sách asset của dự án; backend quản lý và trả trong GET/save. Xem mục 4. |
| `timelines` | array (tùy chọn) | Nhiều tab timeline. Mỗi phần tử có thể chứa `segments`, `overlayClips`, `exportOptions`. |
| `importedSubtitles` | array (tùy chọn) | Metadata phụ đề đã import; `rawContent` được tách ra file trong `subtitles/`. |
| `thumbnailUrl`, `coverComposited`, `coverUpdatedAt` | tùy chọn | Thông tin ảnh bìa do backend tính/thêm khi lưu; có thể là dữ liệu dẫn xuất. |
| `sizeBytes`, `sizeFormatted` | number, string | Backend tính từ timeline trong response save; không phải nguồn dữ liệu cần client gửi. |

`project_config.json` có thể chứa thêm field riêng của tính năng (ví dụ dữ liệu AI Recap, subtitles, metadata Footage). Nguyên tắc an toàn: giữ nguyên field không quen thuộc khi đọc/ghi, đừng thay cả object bằng bản rút gọn.

## 4. `mediaAssets`

Đây là danh sách asset media của dự án. Backend không thay thế mù quáng theo client; khi lưu, nó lấy danh sách trên đĩa làm gốc, map theo `id`, `url` hoặc `originalUrl` rồi cập nhật các field được phép.

Field tiêu biểu quan sát được:

| Field | Ý nghĩa |
| --- | --- |
| `id` | Định danh asset trong dự án. |
| `type` | Loại media (`video`, `audio`, `image`...). |
| `url`, `originalUrl`, `localUrl` | URL nội bộ `/api/media/stream?...`, URL gốc hoặc URL file cục bộ tùy trường hợp. |
| `proxyUrl`, `proxyStatus` | Proxy nhẹ cho video/ảnh; trạng thái như `ready`, `failed`, `none`. |
| `canonicalPoster`, `thumbnailUrl` | Ảnh poster/thumbnail đã chuẩn hoá hoặc đang hiển thị. |
| `width`, `height` | Kích thước gốc nếu đã dò được. |
| `segments`, `geminiAnalysis` | Metadata con cho asset (phân tích/segment). |
| `filePath`, `isMissing`, `mediaLost` | Được dùng ở các nhánh kiểm tra file/khôi phục. |

Khi `POST /api/projects/:id/save` nhận `mediaAssets`, backend:

- Tạo map từ client theo `id`, `url_<url>`, `url_<originalUrl>`.
- Với mỗi asset đang có trên đĩa, nếu tìm thấy bản client tương ứng thì cập nhật `type`, `url`, `originalUrl`, `proxyUrl`, `proxyStatus`, `canonicalPoster`, `thumbnailUrl`, `geminiAnalysis`, `segments`, `width`, `height`.
- Không có trong map thì giữ asset đĩa cũ; asset mới hoàn toàn không tự được thêm qua đường này. Việc thêm media mới nên đi qua các route upload/import có sẵn.

## 5. `segments`, `overlayClips`, `timelines`

Backend lưu gần như nguyên trạng các mảng object này và chỉ can thiệp ở một số luồng (ví dụ cập nhật `proxyUrl`/`proxyStatus` theo asset). Không có validator schema cho từng loại clip.

Các field thường gặp/được export đọc:

- Định danh và loại: `id`, `type`, `assetId`, `disabled`.
- Nguồn media: `url`, `originalUrl`, `localUrl`, `matched_video_url`, `mediaOffset`, `speed`.
- Thời lượng/vị trí: `duration`, `startTime`, `endTime`, `trackIndex` (tùy loại clip; UI quyết định).
- Biến đổi/hình ảnh: `scale`, `scaleX`, `scaleY`, `positionX`, `positionY`, `rotate`, `mirror`, `isMirrored`, `cropEnabled`, `canvasEnabled`, opacity/blend/mask/filter tùy loại.
- Animation/hiệu ứng: `animationIn`, `animationOut`, `animationCombo`, `isCompound`, `isFreeze`, `isPreRenderedAnim`, `videoEffect`, `filter`, text/sticker fields.
- Export có thể đọc các field đặc thù như `glTransitionSeams`, `stickerMediaMap`, `videoEffectOverlays`, `preRenderedAnimClips`, `filterTintOverlays`, `textPngOverlays`.
- `timelines`: mảng cho nhiều tab timeline; phần tử thường có `segments`, `overlayClips`, `exportOptions`. Khi có nhiều timeline, UI/backend dùng thông tin này để kiểm tra xoá nhầm và tính toán; timeline chính vẫn là `segments`/`overlayClips` cấp cao.

Vì schema mở, khi thêm field cho một loại clip cần kiểm tra cả nơi UI tạo clip, `POST /api/projects/:id/save`, pipeline export và các route AI có đọc/ghi timeline.

## 6. Quy tắc `POST /api/projects/:id/save`

Request body là object; backend xử lý như sau:

1. `name` và `mediaAssets` được tách riêng; phần còn lại (`...k`) được shallow-merge đè lên config đọc từ đĩa (`{ ...w, ...k }`).
2. `id`, `name`, `projectDir`, `draftsDir` được chuẩn hoá lại; nếu body có `name` khác thì đổi tên thư mục dự án.
3. Với `segments`, `overlayClips`, `duration`: nếu client không gửi (`undefined`) thì giữ giá trị cũ; nếu gửi thì dùng giá trị mới (trừ luật chống xoá bên dưới).
4. **Chống xoá timeline nhầm:** nếu trên đĩa có `overlayClips.length > 0`, body gửi `overlayClips: []`, không có `segments` (hoặc rỗng), không có `timelines` nhiều hơn một/nội dung, và không đặt `allowEmptyTimeline: true`, backend bỏ qua mảng rỗng và giữ clip cũ trên đĩa. Muốn xoá sạch timeline thật sự, gửi `allowEmptyTimeline: true`.
5. `importedSubtitles`: nếu là mảng, backend đồng bộ các entry có `fileName`/`rawContent` thành file trong `<projectDir>/subtitles/`, xoá file không còn trong danh sách, rồi loại `rawContent` khỏi config được lưu.
6. Ảnh bìa: nếu `thumbnailUrl` là data URL `data:image/...`, backend lưu ra cache ảnh bìa; khi timeline có hình ảnh/video thì có thể tính `coverComposited`, `coverUpdatedAt`; khi không còn hình ảnh/video thì xoá `thumbnails/project_cover.jpg`.
7. Backend trả `{ success: true, project: ... }` với project đã chuẩn hoá, kèm `sizeBytes`/`sizeFormatted` tính từ timeline.

Nên gọi GET để lấy project mới nhất trước khi sửa, gửi lại object đầy đủ hoặc ít nhất các field mảng cần cập nhật; tránh gửi một object rút gọn chỉ có một phần field nếu không chủ đích, vì merge là shallow và field thiếu có thể bị hiểu là không đổi hoặc bị mất tùy nhánh.

## 7. Hợp đồng export liên quan project

`POST /api/export-video` không chỉ đọc `project_config.json`; UI gửi gói timeline đã chuẩn bị trong body. Các khóa được backend destructure gồm:

```js
{
  projectId,
  overlayClips,
  projectMediaAssets,
  segments,
  videos,
  options,
  mutedTracks,
  hiddenTracks,
  glTransitionSeams,
  stickerMediaMap,
  videoEffectOverlays,
  preRenderedAnimClips,
  filterTintOverlays,
  textPngOverlays,
  handledTextClipIds
}
```

- Có thể gửi `jobId` để đặt định danh job; nếu không, backend dùng `projectId` hoặc tự sinh `export_<timestamp>`.
- Response thành công là JSON: `{ status: "success", message, downloadUrl, savedPath, details }`; `downloadUrl` dạng `/public/<file>`. Lỗi trả `{ error }`, status 400/499/500 tùy trường hợp.
- Tiến độ: `GET /api/export-progress/:jobId` trả object trạng thái job (hoặc `{ progress: 0, stage: "idle" }` nếu không tìm thấy); UI thường polling endpoint này.
- Huỷ: `POST /api/export-cancel` với `{ projectId?, jobId?, audioJobId? }`.
- Khi client ngắt kết nối giữa chừng, backend có logic dừng tiến trình con và dọn file tạm.

Các endpoint khác liên quan export có trong [API-MAP.md](../../API-MAP.md) (nhóm Export & GPU pipeline).
