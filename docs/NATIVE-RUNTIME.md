# Native runtime: FFmpeg, Python `.pyd`, model AI

Tài liệu cho phần binary không có mã nguồn gốc trong repo. Các thành phần này được tái sử dụng nguyên trạng từ bản cài CatCut 1.0.3 (xem [ADR 0006](adr/0006-native-prebuilt-and-model-manifest.md) và [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)); không được dịch ngược về Python/C.

## 0. Bootstrap bằng `native-assets.manifest.json` và `pnpm native:fetch`

Toàn bộ binary/model ngoài git được ghim phiên bản, kích thước, SHA-256 và thông tin bản quyền trong `native-assets.manifest.json` (schema `1`, profile `catcut-1.0.3-win64`).

- **Lệnh bootstrap mặc định:** `pnpm native:fetch` (`scripts/native-fetch.mjs`) chỉ tải các asset `required: true` (hiện tại là nhóm `ffmpeg` từ public release `monet88/mycut-studio@native-assets-v1`, giải nén vào `native/bin/`).
- **Xác thực release GitHub:** chạy không cần token với public release; hỗ trợ thêm `gh auth login` hoặc `GH_TOKEN`/`GITHUB_TOKEN` (quyền `contents: read`) để tránh rate-limit API GitHub.
- **Nhóm tùy chọn (`required: false`):** `python-runtime`, `vieneu`, `audio8`, `whisper`, `stt-runtime`, `yt-dlp`. Chỉ tải khi truyền `--group <tên,...>` (ví dụ `pnpm native:fetch -- --group python-runtime,whisper`); mặc định không tải trong `pnpm install`, `pnpm test` hay CI.
- **Cache & chế độ:** cache tải về lưu dùng chung ở `%LOCALAPPDATA%\catcut-native-cache` (có thể đổi bằng `CATCUT_NATIVE_CACHE` hoặc `--cache-dir`). Hỗ trợ `--offline` (dùng cache đã xác minh) và `--verify-only` (kiểm tra file đích tại `native/`).
- **Staging:** `scripts/stage-runtime.mjs` (chạy trong `pnpm build` / `pnpm dev`) copy `native/bin/` sang `out/runtime/bin/`, yêu cầu đủ 10 file FFmpeg/DLL/license trừ khi truyền `--allow-missing-native`.

## 1. Thành phần đang có

| Thành phần | Vị trí | Ghi chú |
| --- | --- | --- |
| FFmpeg/ffprobe | `native/bin/ffmpeg.exe`, `ffprobe.exe` (stage vào `out/runtime/bin/`) | Kèm `avcodec-62.dll`, `avdevice-62.dll`, `avfilter-11.dll`, `avformat-62.dll`, `avutil-60.dll`, `swscale-9.dll`, `swresample-6.dll`, `FFMPEG-LICENSE.txt`. `GPL-3.0-only`, private-only, **không track trong git**. |
| Wrapper Python | `catcut-clone/server/utils/*.py`, `catcut-clone/scripts/render_overlay_clip.py` | Mỏng, chỉ import module `.pyd` cùng thư mục rồi gọi `main()`. Khoảng 4,3 MB `.pyd` đã track trong git. |
| Package compiled | `catcut-clone/server/packages/audio8`, `vieneu`, `vieneu_utils` | `.pyd` CPython 3.12 Windows x64; vài file `.py` chỉ là `__init__.py` export/lazy-import. |
| Model/runtime tải về | `<userData>/models`, `<userData>/runtime/python`, `<userData>/bin/yt-dlp.exe` | Tải theo nhu cầu; không commit. `<userData>` mặc định `%LOCALAPPDATA%\CatCut\User Data`, launcher cô lập vào `.data\...`. |

`server/utils/audio_pipeline.pyd` có tồn tại nhưng không thấy file wrapper `.py` riêng trong mã JS; nhiều khả năng được các module compiled khác dùng nội bộ. Chưa xác minh giao diện của nó.

## 2. Cách backend tìm binary và runtime

### FFmpeg / ffprobe

Thứ tự ưu tiên trong `src/backend/platform/runtime.ts` (kế thừa contract gốc):

1. Biến môi trường `FFMPEG_PATH` / `FFPROBE_PATH` nếu file tồn tại.
2. `<RESOURCES_DIR>/bin/ffmpeg(.exe)tương ứng`.
3. `process.resourcesPath/bin/...`.
4. `<process.cwd()>/bin/...`, rồi `<process.cwd()>/...`.
5. Fallback gọi `ffmpeg`/`ffprobe` trên `PATH`.

`RESOURCES_DIR` được main đặt là thư mục gốc repo ở dev (`catcut-clone`) hoặc `resources/` khi packaged, nên `bin` phải nằm đúng cạnh `server/`, `scripts/`. Nhiều luồng export/proxy/thumbnail dùng FFmpeg trực tiếp qua `child_process`; lỗi thiếu `bin` thường lộ ở log `[FFmpeg ...]`.

### Python runtime

Hàm phân giải Python trong backend kiểm tra lần lượt:

1. `PYTHON_PATH` nếu trỏ tới file tồn tại.
2. `<userData>/runtime/python/python.exe` (Windows) nếu có marker `.catcut-py312-ready`.
3. `<RESOURCES_DIR>/python/`, `<RESOURCES_DIR>/.venv/`, `<RESOURCES_DIR>/venv/`, `process.resourcesPath/python`, `.venv`/`venv` trong cwd.
4. Fallback `python` trên `PATH`.

Nếu chưa có runtime chuẩn, backend có thể tải `catcut-python-runtime-win64.zip` (~119 MB) từ R2, giải nén vào `<userData>/runtime/python`, ghi marker `.catcut-py312-ready`. Log có tiền tố `[PythonRuntime]`. Biến `CATCUT_FORCE_PORTABLE_PYTHON=1` dùng để ép dùng runtime portable trong một số chế độ dev. Có thể đặt `TTS_DEVICE` = `auto`, `cpu`, `gpu` (hoặc cấu hình trong settings) để điều khiển thiết bị suy luận TTS.

`.pyd` được build cho **CPython 3.12 Windows x64** (các cache `__pycache__/*.cpython-312.pyc` xác nhận). Python 3.13 trên máy không tương thích ABI; hãy để app dùng runtime đã tải hoặc trỏ `PYTHON_PATH` tới Python 3.12 x64.

## 3. Bản đồ wrapper → module compiled

Các wrapper đều theo mẫu: thêm thư mục hiện tại vào `sys.path`, import `<tên>_core` (file `.pyd` tương ứng), gọi `main()`; nếu trả về coroutine thì `asyncio.run`.

| File người dùng/gọi | Module compiled | Vai trò |
| --- | --- | --- |
| `server/utils/batch_vieneu_tts.py` | `_batch_vieneu_tts_core.pyd` | Batch TTS engine VieNeu. |
| `server/utils/batch_audio8_tts.py` | `_batch_audio8_tts_core.pyd` | Batch TTS engine Audio8. |
| `server/utils/batch_zero_tts.py` | `_batch_zero_tts_core.pyd` | Batch TTS engine ZeroTTS. |
| `server/utils/batch_edge_tts.py` | `_batch_edge_tts_core.pyd` | Batch TTS engine Edge (giọng trực tuyến Microsoft). |
| `server/utils/denoise_audio.py` | `_denoise_audio_core.pyd` | Lọc nhiễu audio, dùng trong luồng voice clone/TTS. |
| `scripts/render_overlay_clip.py` | `_render_overlay_clip_core.pyd` | Dựng image overlay động thành file `.mov` trong pipeline export; backend ghi config JSON tạm (`image_path`, `output_path`, `width`, `height`, `fps`, `duration`, `pos_scale`, `ffmpeg_path`, `keyframes`, `base_props`...). |

Các package compiled:

- `server/packages/audio8`: docstring mô tả là ArkTTS ONNX runtime package; lưu ý tokenizer-only tools không nên import ONNX Runtime sớm. Gồm `cli.pyd`, `prompt.pyd`, `registration.pyd`, `runtime.pyd`, `voices.pyd`.
- `server/packages/vieneu`: export `Vieneu` từ `factory`; engine v3 Turbo nằm trong `_v3_turbo_engine` (lazy export `VieNeuV3TurboConfig`, `VieNeuV3TurboForTTS`, `VieNeuTTSv3Turbo`, `OnnxV3LiteEngine`) và `v3_turbo_serve` (batched engine pure PyTorch: `generate_frame_batched`, `BatchedBackbone`, `V3TurboBatchEngine`).
- `server/packages/vieneu/_v3_turbo_engine/speaker`: speaker encoder ONNX biến waveform mẫu thành embedding 192 chiều dùng làm điều kiện cho voice clone của VieNeu v3 Turbo; module PyTorch và ONNX được lazy-load để đường ONNX không kéo PyTorch.
- `server/packages/vieneu_utils`: `core_utils.pyd`, `phonemize_text.pyd`, `url_extract.pyd` — tiền xử lý văn bản/URL/âm vị.

## 4. Model và runtime tải về

Bảng đăng ký trong backend (đường dẫn GitHub/R2 có thể đổi theo phiên bản app):

| Mục | Thư mục/thành phần local | Kích thước ước tính | Nguồn |
| --- | --- | --- | --- |
| VieNeu TTS | `<userData>/models/vieneu-tts-v3-turbo`, `moss-audio-tokenizer-nano-onnx` | ~525 MB | `github.com/datnvpnp/catcut-models/releases/download/v1.0.0/vieneu-tts-v3-turbo.zip` |
| Audio8 TTS | `<userData>/models/audio8-tts-0.6b-int4` | ~895 MB | `github.com/datnvpnp/catcut-models/releases/download/v1.0.0/audio8-tts-0.6b-int4.zip` |
| Whisper small | `ggml-small-q5_1.bin` | `190,085,487` B | `huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small-q5_1.bin` |
| STT runtime | runtime speech cho auto captions | ~16,5 MB | `github.com/datnvpnp/catcut-models/releases/download/v1.0.0/catcut-speech-runtime-win64.zip` (có thêm URL bản Vulkan) |
| Python runtime | `<userData>/runtime/python` | ~119 MB | `pub-105337751dc7470abf9b2a18d0032964.r2.dev/runtime/catcut-python-runtime-win64.zip` |
| `yt-dlp` | `<userData>/bin/yt-dlp.exe` | ~22 MB | `github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe` |

Model/runtime được tải về qua API hoặc tự động khi gọi tính năng tương ứng; kiểm tra trạng thái qua `/api/voice-studio/models/status`, `/api/voice-studio/engines`, `/api/verify-and-list-models`. Catalog giọng đọc nằm ở `server/packages/vieneu/assets/voices*.json` và dữ liệu R2 `voices.dat`.

### Xác minh tính toàn vẹn runtime (`native-manifest.ts`)

- `src/backend/platform/native-manifest.ts` đóng gói tĩnh `native-assets.manifest.json` vào `out/backend/server.cjs`.
- `src/backend/voice/download-manager.ts` lấy URL, `size` và `sha256` đã ghim cho `vieneu` (`551,023,834` B) và `audio8` (`938,396,769` B): ngắt stream ngay nếu vượt quá `expectedSize`, đồng thời xác minh chính xác `receivedBytes === expectedSize` và `sha256` trước khi giải nén (không ghi đè URL đã ghim bằng URL/hash R2 lệch chuẩn).
- `src/backend/platform/stt-runner.ts` dùng chung hàm `isVerifiedModelFile` ở cả `getModelPath()` và `isModelCached()`: ưu tiên file `ggml-small-q5_1.bin` (`190,085,487` B) khớp kích thước manifest và fallback `ggml-small.bin` (`>= 100 MiB`), từ chối symlink, file 0 byte hoặc file tải dở.

## 5. Kinh nghiệm sửa/debug phần native

- Muốn thay đổi logic TTS/voice clone/denoise bên trong `.pyd` cần mã nguồn gốc của module hoặc viết lại module tương thích; không sửa trực tiếp binary. Có thể thay wrapper `.py` để đổi cách gọi `main()` nếu module compiled vẫn đáp ứng.
- Giữ đúng vị trí `server/utils`, `server/packages`, `scripts` trong layout dev/packaged; wrapper import module cùng thư mục nên đổi chỗ sẽ lỗi import.
- Khi lỗi import `.pyd`: kiểm tra kiến trúc Windows x64, phiên bản Python 3.12, marker runtime, quyền thực thi; xoá `<userData>/runtime/python` để app tải lại nếu hỏng.
- Không commit `bin/`, `runtime/`, `models/`, `.data/` hay `yt-dlp.exe`; chúng nằm trong `.gitignore` hoặc thư mục dữ liệu.
- Các luồng native dùng mạng/model lớn nằm trong danh mục QA thủ công tại [RELEASE.md](RELEASE.md); khi chạy thử thực tế hãy ghi lại model/runtime đã tải, engine/device và log liên quan vào [TESTING.md](TESTING.md).
