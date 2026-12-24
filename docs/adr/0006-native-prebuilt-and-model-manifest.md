# ADR 0006: Cung cấp native prebuilt và model có checksum

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-23
- **Ticket quyết định:** [Chốt chiến lược cung cấp native prebuilt và model có checksum](https://github.com/monet88/mycut-studio/issues/8)
- **Tài liệu nghiên cứu:** nhánh `research/native-assets`, `docs/wayfinder/research/native-assets.md` (commit `b78e8d3`)

## Bối cảnh

Build từ máy sạch cần FFmpeg/ffprobe, Python 3.12 runtime, các package `.pyd`, model TTS/Whisper, speech runtime và yt-dlp nhưng không được phụ thuộc bản cài CatCut gốc. Kiểm kê cho thấy repo đã track 41 `.pyd` (4.273.152 byte), 12 wrapper/init `.py` (3.665 byte), 2 file JSON giọng và 2 file `.dat` (837.761 byte); FFmpeg là build riêng `e1b5b99-catcut-lean` gồm 10 file / 93.873.483 byte kèm `FFMPEG-LICENSE.txt` (GPLv3) và có `avdevice-62.dll`; các model/runtime còn lại có kích thước/hash công khai hoặc cần freeze một lần.

## Quyết định

### 1. Thành phần đã có trong repo

- Giữ nguyên 41 `.pyd`, 12 wrapper/init `.py`, JSON giọng và dữ liệu `.dat` đã track; coi chúng là binary/source artifact tin cậy, không decompile hoặc viết lại trong effort này.
- Khi chuyển sang layout mới, vị trí tương đối `server/**`, `scripts/**`, `backend/data/*.dat` phải được script build copy vào đúng `extraResources`/asar data; không đổi ABI hay entry point Python (wrapper vẫn gọi `main()`).

### 2. FFmpeg

- Đóng gói bộ 10 file FFmpeg + license thành một artifact nội bộ có version, ví dụ `native-win64-v1.zip`, phát hành như release asset của repo private (không commit binary 94 MB vào lịch sử Git).
- Manifest ghim SHA-256 từng file (giá trị đầy đủ trong báo cáo `research/native-assets`), kích thước và version `e1b5b99-catcut-lean`; bootstrap chỉ chấp nhận artifact khớp hash rồi mới giải nén vào `native/bin/` (gitignored).
- `FFMPEG-LICENSE.txt` phải được copy và hiển thị attribution. Vì nguồn/patch của build custom chưa xác định và nghĩa vụ GPLv3 chưa rõ, chỉ dùng nội bộ/private ở giai đoạn này; mọi phát hành công khai cần rà soát license/source trước.

### 3. Model, runtime và yt-dlp: manifest ở repo, cache ngoài Git

- Tạo manifest trong repo (ví dụ `native-assets.manifest.json`) làm nguồn sự thật duy nhất cho các asset tải ngoài, mỗi mục gồm: `id`, `version`, `url`, `size`, `sha256`, `license`, `group`, `dest`. Các group tối thiểu: `python-runtime`, `vieneu`, `audio8`, `whisper`, `stt-runtime`, `yt-dlp`.
- Bootstrap tải vào cache ngoài Git (ví dụ `.cache/native/` hoặc cache do CI quản lý), kiểm tra **size + SHA-256** trước khi giải nén/đặt vào `User Data` hoặc thư mục resources; không dùng ETag làm hash.
- Các hash đã xác minh từ nguồn chính thức: VieNeu v1.0.0 (~551 MB), Audio8 v1.0.0 (~938 MB), Whisper `ggml-small-q5_1.bin` (190.085.487 byte), speech runtime CPU/Vulkan (~17,7/19,8 MB), yt-dlp `2026.12.12` (23.676.803 byte). Python runtime 3.12.10 (ZIP 125.941.021 byte) chưa có SHA-256 công bố: freeze một bản, tính SHA-256, ghi vào manifest và mirror nội bộ.
- Không yêu cầu tải model nặng để chạy unit test/CI mặc định; bootstrap có chế độ tải group cần thiết, CI cache theo hash manifest, test nặng dùng biến môi trường rõ ràng.
- Giữ luồng tải model/runtime theo nhu cầu của app nhưng URL/version phải lấy từ manifest; mọi download mới phải xác minh checksum trước khi đưa vào sử dụng.

### 4. Ghi nhận rủi ro/license

- Voice profile Audio8/curated, preview MP3 trên R2, speech runtime DLL và package `.pyd` chưa có license/nguồn xác nhận đầy đủ; ở giai đoạn private chỉ dùng nội bộ, ghi rõ trong `THIRD_PARTY_NOTICES`/tài liệu khi triển khai.
- Không đưa `bin/`, model, Python runtime hay cache vào Git; mọi artifact tải về phải có manifest/checksum để tái lập.

## Hệ quả

- Một máy Windows sạch có repo + Node/pnpm + mạng (và quyền truy cập artifact private nếu cần) dựng được native/model mà không cần cài CatCut gốc.
- Phiên bản FFmpeg/model/runtime được ghim rõ; nâng cấp là thay manifest/artifact có chủ đích, không phụ thuộc URL "latest" tự đổi.
- CI có thể cache native/model theo hash; build phát hành phải kiểm tra đủ 10 file FFmpeg + license và checksum trước khi đóng gói.
- Việc phát hành công khai bị giới hạn bởi các câu hỏi license chưa giải quyết; không ảnh hưởng mục tiêu private hiện tại.
