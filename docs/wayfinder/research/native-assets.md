# Kiểm kê native prebuilt, model và nguồn tải có thể ghim — CatCut 1.0.3 Windows x64

- **Ticket:** #4 — Kiểm kê native prebuilt, model và nguồn tải có thể ghim.
- **Nhánh:** `research/native-assets` (base `58e437da946773bb716e2aad9f0af30781ee1ac7`).
- **Ngày khảo sát:** 2026-12-23 (Asia/Saigon). Metadata mạng có thể thay đổi sau ngày này.
- **Đích đến:** build sạch trên Windows x64, chỉ có Node/npm, PowerShell và mạng; không đọc hay copy từ bản cài CatCut trên máy.

## 1. Kết luận trước

Repo đã có đủ native Python đã biên dịch và dữ liệu giọng nói để checkout sạch dùng ngay: **41 file `.pyd` (4.273.152 byte), 12 file `.py` (3.665 byte), 2 JSON giọng (181.103 byte) và 2 file `.dat` niêm phong (656.658 byte)**, tổng cộng 57 file / 5.114.578 byte. Không cần nguồn ngoài cho nhóm này.

Phần duy nhất của CatCut cần cho runtime mà **không có trong checkout sạch và cũng không có URL phát hành công khai** là bộ FFmpeg/ffprobe: 9 file PE x64 + `FFMPEG-LICENSE.txt`, tổng 93.873.483 byte. Đây là bản build riêng `e1b5b99-catcut-lean` (`--enable-gpl --enable-version3`), không phải bản FFmpeg chính thức. Phải lấy nguyên byte từ một snapshot tin cậy của maintainer và vendor/mirror; không thể thay bằng `winget`/bản upstream rồi coi là parity.

Các archive còn lại tải được từ URL công khai và đã có **SHA-256 chính thức** cho 6 nhóm: VieNeu, Audio8, Whisper, speech runtime CPU, speech runtime Vulkan và yt-dlp. Tổng dung lượng tải cho bộ lõi (chưa gồm voice previews) là **1.866.545.283 byte** nén, khoảng 1,74 GiB. Riêng Python runtime trên R2 chỉ có `Content-Length`, `Last-Modified` và HTTP `ETag`; chưa có SHA-256 công bố, nên phải băm một lần trong bước freeze rồi ghim vào manifest nội bộ.

Không nên đưa toàn bộ model/archive vào Git. Khuyến nghị: **vendor bộ FFmpeg + giấy phép trong repo private (hoặc artifact release nội bộ cố định), giữ các `.pyd`/wrapper hiện có, còn Python/model/speech/yt-dlp thì fetch theo manifest có size + SHA-256 vào cache ngoài Git**. Chỉ dùng mirror nội bộ khi quyền phân phối lại đã rõ; mọi fallback đều phải qua cùng kiểm tra hash.

## 2. Bảng kiểm kê tổng hợp

| Thành phần | Vị trí đích / repo | Phiên bản, ABI | Kích thước | Checksum / validator | License và ràng buộc đã xác minh | Nguồn cho build sạch |
| --- | --- | --- | --- | --- | --- | --- |
| FFmpeg/ffprobe + DLL | `catcut-clone/bin/` (packaged: `resources/bin/`) | `e1b5b99-catcut-lean`; PE x64; libavcodec 62.28.104, libavformat 62.12.104, libavutil 60.26.104, libavfilter 11.14.104, libavdevice 62.3.104, libswscale 9.5.104, libswresample 6.3.104 | 9 binary: 93.838.336 byte; kèm giấy phép: 93.873.483 byte | SHA-256 từng file ở §3.1; quan sát trên bản cài 1.0.3, không phải checksum upstream công bố | File giấy phép là GPLv3; build bật `--enable-gpl --enable-version3` | **Không có URL công khai tìm thấy**; vendor/mirror byte nguyên trạng + nguồn tương ứng |
| Python runtime | `<userData>/runtime/python/`; cache bootstrap ngoài Git | Python `3.12.10` win64; marker `.catcut-py312-ready` = `py312-win64-v1`; ONNX Runtime DirectML/CPU + Audio/Clone packages | ZIP 125.941.021 byte; 3.854 file, giải nén 360.946.093 byte | Chưa có SHA-256 công bố; HTTP ETag `16050f7ebfa5b7c8ea20bf7ee025387b`; `Last-Modified` 2026-12-20 16:35:05 GMT | Archive có `LICENSE.txt` của Python và license nhiều package third-party; có LGPL (soxr), Microsoft DirectML/ONNX binaries | R2; tải theo URL, băm một lần khi freeze, lưu cache theo SHA-256 |
| `.pyd` + wrapper `.py` đã track | `catcut-clone/server/**`, `catcut-clone/scripts/**` | CPython 3.12 Windows x64; PE machine `0x8664`; nhập `python3.dll`, `VCRUNTIME140.dll` | 41 `.pyd` = 4.273.152 byte; 12 `.py` = 3.665 byte | Neo theo Git base `58e437d…`; SHA-256 từng `.pyd` có thể sinh lại từ checkout | Không có LICENSE/NOTICE trong repo; quyền phân phối lại binary chưa được tuyên bố rõ | **Đã có trong repo**, không tải ngoài |
| Voice JSON + sealed data | `catcut-clone/server/packages/vieneu/assets/`; `extracted/backend/data/` | `voices.json`; `voices_v3_turbo.json` (23 preset curated); `voices.dat` (3.647 mục); `preview_scripts.dat` | 18.915 + 162.188 + 436.250 + 220.408 = 837.761 byte | SHA-256 từng file ở §3.7 | `voices.json`: CC BY-NC 4.0; các file còn lại không có license rõ trong file/catalog | **Đã có trong repo**; không tải ngoài |
| VieNeu TTS v3 Turbo | `<userData>/models/vieneu-tts-v3-turbo`, `moss-audio-tokenizer-nano-onnx` | Release `v1.0.0`; gói ONNX v3 Turbo + MOSS tokenizer; 19 file | ZIP 551.023.834 byte; giải nén 642.614.861 byte | SHA-256 `d0f8050bd123b1a58a56a89638557d44ef592a18c31a48e9be25216a7c3c9d1f` | Upstream Apache-2.0 (model, ONNX, preset voices); giữ attribution; file `voices.json` legacy là ngoại lệ CC BY-NC 4.0 | GitHub Releases; fetch vào cache và giải nén từ staging |
| Audio8 TTS 0.6B INT4 | `<userData>/models/audio8-tts-0.6b-int4` | Release `v1.0.0`; ONNX INT4/FP16; 5.751 file; 2.868 thư mục giọng | ZIP 938.396.769 byte; giải nén 1.029.295.668 byte | SHA-256 `4236f67e658fc892802947228f075765a06409ede26bde083f28309f770d98e3` | Upstream Apache-2.0; archive nhúng README license và trỏ upstream NOTICE; không có file LICENSE/NOTICE riêng trong ZIP | GitHub Releases; fetch vào cache và giải nén từ staging |
| Whisper small ggml | `<userData>/models/whisper-ggml/ggml-small-q5_1.bin` | `ggml-small-q5_1.bin`; commit HF `5359861c739e955e79d9a303bcbc70fb988958b1`; 190 MB | 190.085.487 byte | SHA-256 LFS `ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb` | MIT (repo model card và upstream `openai/whisper`) | Hugging Face, dùng URL resolve theo commit thay vì `main` |
| Speech runtime CPU | `<userData>/bin/stt/` (resolver `qy()`) | `stt_runtime` v1; multi-arch CPU x64/SSE4.2/AVX2; 20 file | ZIP 17.662.232 byte; giải nén 64.687.224 byte | SHA-256 `747a043e8887f130e7b03b952ac06505d2556b01f02e9a08a04d6bd629183351` | Archive không có LICENSE/NOTICE; `datnvpnp/catcut-models` không khai báo license; chứa MSVC runtime DLL và `vad.bin` | GitHub Releases; fetch/cache; xác nhận quyền phân phối trước khi mirror |
| Speech runtime Vulkan | `<userData>/bin/stt/` | `stt_runtime_v2` v2; Vulkan + CPU fallback; 11 file | ZIP 19.759.137 byte; giải nén 63.132.914 byte | SHA-256 `165e049712a695ebf99734369648c56d79fe250159685780d57ef366150c8793` | Như CPU; `ggml-vulkan.dll` phụ thuộc `vulkan-1.dll` của Windows | GitHub Releases; fetch/cache; chỉ dùng khi hệ thống có `System32\vulkan-1.dll` |
| yt-dlp | `<userData>/bin/yt-dlp.exe` | Tag `2026.12.12` (bản `latest` tại ngày khảo sát) | 23.676.803 byte | SHA-256 `4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6`; khớp dòng `yt-dlp.exe` trong `SHA2-256SUMS` | Unlicense cho project; executable PyInstaller còn chứa third-party license theo release notes | Tải asset gắn tag cố định; tắt auto-update nếu muốn parity cố định |
| Voice previews | R2 `voice-previews/*.mp3`, cache vào `<userData>/public/voice-previews/` | 3.647 URL trong `voices.dat`; mẫu 4 engine trả HTTP 200; chưa kiểm kê toàn bộ | Tổng chưa biết; các mẫu 32–162 KB/file | Chưa có manifest; mỗi file có ETag HTTP riêng | Không rõ giấy phép cho audio preview; không suy ra từ license model | Cần snapshot riêng nếu muốn offline/full UI parity; không có sẵn trong repo/model ZIP |

## 3. Chi tiết và bằng chứng

### 3.1 FFmpeg/ffprobe — prebuilt riêng, không thay thế bằng bản upstream

Đã chạy `ffmpeg.exe -hide_banner -version` và `ffprobe.exe -hide_banner -version` từ bản cài 1.0.3 theo hướng chỉ đọc. Cả hai báo:

```text
ffmpeg version e1b5b99-catcut-lean
libavutil      60. 26.104 / 60. 26.104
libavcodec     62. 28.104 / 62. 28.104
libavformat    62. 12.104 / 62. 12.104
libavdevice    62.  3.104 / 62.  3.104
libavfilter    11. 14.104 / 11. 14.104
libswscale      9.  5.104 /  9.  5.104
libswresample   6.  3.104 /  6.  3.104
```

Thông tin build: `gcc 16.2.0 (crosstool-NG 1.29.0.36_fbb6372)`, `--extra-version=catcut-lean`, `--enable-gpl --enable-version3 --enable-shared`, tắt `vulkan/opencl/vaapi`, bật `d3d11va/dxva2/mediafoundation/schannel`, `nvdec/nvenc/cuvid/amf/libvpl`, `libx264/libx265/libdav1d/libvpx/libsvtav1/libwebp/libmp3lame/libopus/libvorbis/libsoxr/libvidstab/librubberband/libzimg`. `ffmpeg.exe` và `ffprobe.exe` không có trường ProductVersion/FileVersion.

`e1b5b99` trùng tiền tố commit upstream `e1b5b997dee0661170964a965341a55672c39dcf` (ngày 2026-12-08), nhưng binary có suffix và cấu hình riêng. Repo công khai `datnvpnp/CatCut` chỉ có README, ảnh và release installer; tìm kiếm code công khai không thấy `catcut-lean` hay quy trình build tương ứng. Vì vậy chưa chứng minh được source tree, patch và toolchain tạo đúng các byte này. File `FFMPEG-LICENSE.txt` là GNU GPL v3; cấu hình `--enable-gpl --enable-version3` nhất quán với ràng buộc GPLv3. Khi phân phối lại binary cần kèm license và đáp ứng nghĩa vụ cung cấp corresponding source; hiện chưa có source/build recipe công khai để làm việc đó.

Toàn bộ 9 PE đều là x86-64. `pefile` cho thấy **cả `ffmpeg.exe` và `ffprobe.exe` đều import trực tiếp `avdevice-62.dll`**, nên không thể bỏ DLL này dù tài liệu cũ chỉ liệt kê 6 DLL. Bộ đầy đủ cần stage vào `catcut-clone/bin/` và sau đó vào `resources/bin/`:

| File trong `bin/` | Byte | SHA-256 (quan sát trên bản cài 1.0.3; khớp bản copy ở `F:\CodeBase\catcut\catcut-clone\bin`) |
| --- | ---: | --- |
| `ffmpeg.exe` | 553.984 | `1f4dbbd57c4e836d6034e1a60e56f8e1bc0959f528a5e4c521e412c0e395e64a` |
| `ffprobe.exe` | 267.264 | `46a91c59a9d0c865aabe3bf719b5f687edaf677fb596f6cd9f3564aee45a47ef` |
| `avcodec-62.dll` | 62.801.920 | `a15045a4ab4bdf4a7ef1a3a4f1d043a552529dd1df183ac9c02693efff58905e` |
| `avdevice-62.dll` | 153.088 | `b56e87ca386431fa6af9dc3c2cb8875fbd1586dc90f41ceecfc008b61914e16e` |
| `avfilter-11.dll` | 19.492.864 | `0c639ba5bb8c01f107aec20e17582494ff5f5a87922e139f60a8bd0d7860cf3e` |
| `avformat-62.dll` | 5.187.584 | `6884135233145f3b82c92cb2f65b5cdcb2a5cfe84b4d3d4940691eca36b02f71` |
| `avutil-60.dll` | 2.550.784 | `fcb5aced8079dbd4c39fb1e99f28dff119a405659c49814886d48e07301ca8a8` |
| `swresample-6.dll` | 748.544 | `0ced764af896ca71a68f52d65b1a850d715eb1c115e6353b8bbd2b003b9cf77f` |
| `swscale-9.dll` | 2.082.304 | `6f936d472444378223d9d6af95e16a4dc612dcb32101fa35c77b679089ae3bcd` |
| `FFMPEG-LICENSE.txt` | 35.147 | `8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903` |

Các hash trên là bằng chứng nhận dạng snapshot 1.0.3, **không phải checksum do upstream công bố**. Có thể dùng trực tiếp làm pin khi vendor/mirror nội bộ.

### 3.2 Python 3.12 runtime

- URL tĩnh trong `server.cjs`: `https://pub-105337751dc7470abf9b2a18d0032964.r2.dev/runtime/catcut-python-runtime-win64.zip`. Catalog R2 đang trả cùng URL.
- HTTP HEAD ngày 2026-12-23: `Content-Length: 125941021`, `ETag: "16050f7ebfa5b7c8ea20bf7ee025387b"`, `Last-Modified: Sun, 20 Dec 2026 16:35:05 GMT`, `Accept-Ranges: bytes`. Không có header checksum SHA-256; ETag 32 ký tự hex nhưng chưa xác minh đây là MD5 của object hay chỉ là validator nội bộ.
- Đọc central directory của ZIP bằng HTTP Range (không tải toàn bộ archive): 4.310 entry, 3.854 file, giải nén 360.946.093 byte. `python.exe` có PE ProductVersion **3.12.10**. Archive có `python.exe`, `pythonw.exe`, `python312.dll`, `python3.dll`, `python312.zip`, `python312._pth` với nội dung `python312.zip`, `.`, `Lib/site-packages`, `import site`; có `vcruntime140.dll` và `vcruntime140_1.dll`.
- Runtime là bản embeddable đóng gói sẵn thư viện, không phải Python trần. Danh sách `.dist-info` gồm 31 distribution: `anyio 4.16.0`, `cffi 2.1.1`, `click 8.5.1`, `colorama 0.4.6`, `filelock 4.7.0`, `flatbuffers 26.12.11`, `fsspec 2026.9.0`, `h11 0.16.0`, `hf_xet 1.8.2`, `httpcore2 2.18.1`, `httpx2 2.18.1`, `huggingface_hub 2.8.0`, `idna 3.22`, `kaldi_native_fbank 1.24.0`, `mpmath 1.3.0`, `numpy 2.5.5`, `onnxruntime_directml 1.24.4`, `packaging 26.4`, `pillow 13.0.0`, `protobuf 7.37.1`, `pycparser 3.12`, `pyyaml 6.0.5`, `scipy 1.18.1`, `sea_g2p 0.13.0`, `soundfile 0.14.0`, `soxr 1.2.0`, `sympy 1.14.0`, `tokenizers 0.23.3`, `tqdm 4.70.2`, `truststore 0.10.5`, `typing_extensions 4.16.0`. Các binary đáng chú ý: `onnxruntime.dll`, `DirectML.dll`, OpenBLAS trong `numpy.libs`/`scipy.libs`, `sea_g2p.bin` 62.829.820 byte, `hf_xet.pyd`. **Không thấy `torch` trong archive**; đường ONNX DirectML/CPU mới là runtime thực được đóng gói, dù một số docstring nói tới nhánh PyTorch lazy.
- Archive có `LICENSE.txt` của Python (36.874 byte) và nhiều file license third-party trong `.dist-info` (ví dụ LGPL cho `soxr`, MIT/Apache/BSD cho các package khác). Giữ nguyên archive và toàn bộ license files khi lưu hành; không tách rời `DirectML.dll` khỏi notices.
- Backend hiện không kiểm tra hash Python ZIP; chỉ tải, giải nén rồi kiểm tra có `python.exe`, ghi marker. Đây là lý do phải kiểm tra ở bootstrap trước khi giao cho backend hoặc seed sẵn runtime đã xác minh.

Không nên thay bằng Python cài từ python.org + `pip install` rồi coi là cùng asset: dù cùng phiên bản package, wheel/ABI build và nội dung byte sẽ khác, trong khi `.pyd` đã được đóng gói và kiểm chứng với runtime này.

### 3.3 `.pyd` và wrapper trong repo

Tất cả `.pyd` là PE x64 (`0x8664`), chỉ import DLL hệ thống/CRT, `VCRUNTIME140.dll` và `python3.dll`; không có `.pyd` nào import trực tiếp DLL model hoặc CUDA. `python3.dll`, runtime VC++ và các package ONNX/numpy/scipy nằm trong Python runtime ở §3.2.

| Nhóm / thư mục | `.pyd` | Byte `.pyd` | File `.py` | Vai trò |
| --- | ---: | ---: | ---: | --- |
| `catcut-clone/scripts/` | 1 | 84.480 | 1 | `render_overlay_clip.py` gọi `_render_overlay_clip_core.pyd` để dựng overlay `.mov` |
| `catcut-clone/server/utils/` | 6 | 667.136 | 5 | wrapper gọi `main()` cho batch VieNeu/Audio8/ZeroTTS/Edge, denoise; `audio_pipeline.pyd` có mặt nhưng không có wrapper `.py` riêng được JS gọi trực tiếp |
| `catcut-clone/server/packages/audio8/` | 5 | 409.088 | 1 | `cli`, `prompt`, `registration`, `runtime`, `voices`; docstring gọi là ArkTTS ONNX runtime package |
| `catcut-clone/server/packages/vieneu/` | 26 | 2.730.496 | 4 | root package, `_v3_turbo_engine` + `speaker`, `v3_turbo_serve`; có cả đường ONNX lite và module lazy “PyTorch” |
| `catcut-clone/server/packages/vieneu_utils/` | 3 | 381.952 | 1 | `core_utils`, `phonemize_text`, `url_extract`; `__init__.py` rỗng |
| **Tổng** | **41** | **4.273.152** | **12** | Tổng `.py` có cả 6 wrapper CLI và 6 `__init__.py` là 3.665 byte |

Không có file LICENSE/NOTICE nào được track trong repo; repo công khai `datnvpnp/CatCut` cũng không khai báo license. Các package chịu ảnh hưởng từ upstream (VieNeu, Audio8, whisper.cpp…) có license upstream riêng, nhưng bản `.pyd` do CatCut biên dịch lại không kèm tuyên bố chuyển nhượng rõ ràng. Với build nội bộ, Git base commit là nguồn tin cậy; trước khi phát hành ra ngoài cần xác nhận quyền phân phối lại các module này.

### 3.4 Model TTS/STT

#### VieNeu TTS v3 Turbo

- URL: `https://github.com/datnvpnp/catcut-models/releases/download/v1.0.0/vieneu-tts-v3-turbo.zip` (catalog R2 đang trỏ cùng URL).
- Kích thước 551.023.834 byte; SHA-256 GitHub API: `d0f8050bd123b1a58a56a89638557d44ef592a18c31a48e9be25216a7c3c9d1f`.
- ZIP có 19 file, giải nén 642.614.861 byte. Hai thư mục gốc đúng như backend kiểm tra: `vieneu-tts-v3-turbo/` (ONNX backbone/heads, tokenizer, denoiser, speaker encoder, `voices_v3_turbo.json`) và `moss-audio-tokenizer-nano-onnx/` (encode/decode ONNX + external data). Backend chỉ coi model đã cài khi cả hai thư mục tồn tại và không rỗng.
- `vieneu-tts-v3-turbo/voices_v3_turbo.json` trong archive lớn 5.658.381 byte, có 730 preset, SHA-256 `930ad64524725d96ba1011e448a67be3f2e4202bd58b22a812e750224b4e621f`; nó **khác** file curated 162.188 byte / 23 preset đang track trong repo. Archive có `vieneu-tts-v3-turbo/SHA256SUMS` (2.296 byte) nhưng đây là manifest của gói upstream đầy đủ: chứa cả các file không có trong gói rút gọn của CatCut và không liệt kê `voices_v3_turbo.json`. Vì vậy dùng SHA-256 của archive làm pin ngoài, không dùng file SHA256SUMS nội bộ làm kiểm tra duy nhất.
- License: GitHub `pnnbao97/VieNeu-TTS` là Apache-2.0; Hugging Face `pnnbao-ump/VieNeu-TTS-v3-Turbo` có `license: apache-2.0`. Model card nêu rõ license bao gồm weights, ONNX export, configs, tokenizers và preset-voice assets (`voices_v3_turbo.json`), yêu cầu giữ attribution cho `pnnbao97/VieNeu-TTS` và `pnnbao-ump/VieNeu-TTS-v3-Turbo`, cùng license của `MOSS-Audio-Tokenizer-Nano` (Apache-2.0, đã kiểm tra HF API) và `sea-g2p` (GitHub API: Apache-2.0). Archive release của CatCut không có file LICENSE/NOTICE riêng, nên bootstrap/distribution phải bổ sung license và attribution upstream.
- Ngoại lệ: `catcut-clone/server/packages/vieneu/assets/voices.json` tự khai báo `CC BY-NC 4.0`, ghi “non-commercial use only” và yêu cầu nhắc `pnnbao-ump`; không suy diễn license Apache-2.0 của v3 Turbo cho file legacy này.

#### Audio8 TTS Preview 0.6B INT4

- URL: `https://github.com/datnvpnp/catcut-models/releases/download/v1.0.0/audio8-tts-0.6b-int4.zip` (catalog R2 đang trỏ cùng URL).
- Kích thước 938.396.769 byte; SHA-256 GitHub API: `4236f67e658fc892802947228f075765a06409ede26bde083f28309f770d98e3`.
- ZIP có 5.751 file, giải nén 1.029.295.668 byte. Gồm `slow_ar_int4.onnx(.data)`, `fast_ar_int4.onnx(.data)`, codec encoder/decoder FP16, tokenizer, `runtime_manifest.json`, `README.md`, và thư mục `voices/` với **2.868 thư mục con** (mỗi giọng `codes.npy` + `meta.json`, tổng 5.736 file). `runtime_manifest.json` có `sample_rate=44100`, `codec_hop_length=2048`, `model_fingerprint=62dcff0adf6c2535b3260467a7c1d482b556da57266c96a444518b76e140d2c3`; đây là fingerprint model, không phải checksum ZIP.
- Catalog tích hợp ghi `voiceCount: 2867` cho Audio8, trong khi archive có 2.868 thư mục; chưa truy nguyên chênh lệch 1 mục. Backend dùng mặc định `Adam_Dark`, là một trong các thư mục curated `Adam_Cinematic`, `Adam_Crisp`, `Adam_Dark`, cùng các `audio8_*`.
- License: README nhúng trong ZIP có frontmatter `license: apache-2.0`, mô tả đây là ONNX CPU deployment của Audio8 TTS Preview 0.6B và ghi code + model weights theo Apache-2.0, xem upstream `NOTICE`. HF API hiện trả `Edge0/Audio8-TTS-Preview-0.6B-ONNX-INT4` và `Edge0/Audio8-TTS-Preview-0.6b` với Apache-2.0; GitHub `Edge0-AI/Audio8_TTS` cũng Apache-2.0; upstream `NOTICE` rất ngắn, ghi attribution `audio8_tts` và cảm ơn Fish Audio DualAR S2 Pro. ZIP của CatCut không chứa file `LICENSE`/`NOTICE` riêng; phải đóng gói license text + NOTICE upstream. Quyền phân phối lại riêng nhóm 2.868 voice profile chưa được tuyên bố tách bạch trong archive; cần xác nhận khi dùng ngoài phạm vi nội bộ.

#### Whisper small ggml

- URL trong code: `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin`. Để ghim, dùng revision commit `5359861c739e955e79d9a303bcbc70fb988958b1` (HF API ngày khảo sát trả `sha` này) thay cho `main`.
- Kích thước chính xác 190.085.487 byte (không phải “~190 MB”); LFS OID/SHA-256 `ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb`. `X-Linked-ETag` của HEAD cũng là hash này. Không nhầm với `xetHash` hay ETag của CDN.
- HF model card khai báo MIT; GitHub `ggerganov/whisper.cpp` hiện chuyển tới `ggml-org/whisper.cpp` với MIT; `openai/whisper` cũng MIT. Giữ license/attribution khi phân phối.
- Backend hiện chỉ kiểm tra file tồn tại, kích thước ≥ `160*1024*1024` và khớp `size` trong `ggml-small-q5_1.bin.verified.json`, không kiểm tra SHA-256.

### 3.5 Speech runtime cho Auto Captions

Hai archive đều thuộc release `datnvpnp/catcut-models v1.0.0`, không chứa LICENSE/NOTICE; repo `datnvpnp/catcut-models` không khai báo license (GitHub API trả `license: null`).

| Mục | CPU fallback | Vulkan + CPU fallback |
| --- | --- | --- |
| URL | `https://github.com/datnvpnp/catcut-models/releases/download/v1.0.0/catcut-speech-runtime-win64.zip` | `https://github.com/datnvpnp/catcut-models/releases/download/v1.0.0/catcut-speech-runtime-vulkan-win64.zip` |
| ID / version backend | `stt_runtime`, `runtimeVersion: 1`, `backend: "cpu"` | `stt_runtime_v2`, `runtimeVersion: 2`, `backend: "vulkan+cpu"` |
| Kích thước ZIP / giải nén | 17.662.232 / 64.687.224 byte | 19.759.137 / 63.132.914 byte |
| Số file | 20 | 11 |
| SHA-256 GitHub API | `747a043e8887f130e7b03b952ac06505d2556b01f02e9a08a04d6bd629183351` | `165e049712a695ebf99734369648c56d79fe250159685780d57ef366150c8793` |
| Thành phần chính | `catcut-stt.exe`, `whisper.dll`, `ggml.dll`, `ggml-base.dll`, `ggml-blas.dll`, `libopenblas.dll` (51.126.150 byte), 9 biến thể CPU (`ggml-cpu-x64/sse42/sandybridge/haswell/alderlake/cascadelake/cannonlake/icelake/skylakex.dll`), `vad.bin` (885.098 byte) | `catcut-stt.exe`, `whisper.dll`, `ggml.dll`, `ggml-base.dll`, `ggml-cpu.dll`, `ggml-vulkan.dll` (58.022.400 byte), `vad.bin` |
| Runtime VC++ đi kèm | `msvcp140.dll`, `vcomp140.dll`, `vcruntime140.dll`, `vcruntime140_1.dll` | Cùng bộ 4 DLL |

Backend chọn bản Vulkan (`kk`) khi không bị ép CPU và Windows có `%SystemRoot%\System32\vulkan-1.dll`; nếu thiếu loader Vulkan hoặc cần fallback đa kiến trúc thì dùng bản CPU. Sau giải nén, backend kiểm tra `catcut-stt.exe` + `whisper.dll`, phát hiện `ggml-vulkan.dll`, rồi ghi `stt-runtime.verified.json`; archive chỉ bị yêu cầu > 10 MiB, không kiểm tra hash.

Không thấy version resource trong các PE; strings cho thấy `whisper.cpp` được build tùy chỉnh (CPU có đường dẫn `D:\a\whisper.cpp\...`, Vulkan có `C:\Users\jerry\project\whisper.cpp\...`), `ggml-vulkan.dll` import `vulkan-1.dll`. Upstream `whisper.cpp`/`ggml` dùng MIT, nhưng archive cụ thể này không kèm license/commit pin; `vad.bin` có khả năng là VAD ggml đi cùng whisper.cpp nhưng chưa xác minh nguồn. Bốn DLL runtime VC++ chịu điều khoản redistributable của Microsoft, không phải license mã nguồn mở. Vì vậy license cho đúng archive CatCut và quyền re-host cả bộ là **chưa rõ**; chỉ mirror sau khi maintainer xác nhận.

### 3.6 yt-dlp

- Code tải `https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe`, sau đó định kỳ gọi GitHub API để tự cập nhật; kiểm tra duy nhất là file > 5 MiB và `--version` có dạng `YYYY.MM.DD`. Đây là kênh trôi nổi, không phải pin.
- Bản `latest` kiểm tra ngày 2026-12-23 là tag **`2026.12.12`**. URL ghim: `https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe`.
- Asset dài 23.676.803 byte; GitHub API `digest` là SHA-256 `4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6`, khớp dòng `yt-dlp.exe` trong file chính thức `https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/SHA2-256SUMS`. Release còn có `SHA2-256SUMS.sig`.
- GitHub API của project ghi license **Unlicense**. Release notes nêu executable PyInstaller còn chứa code/third-party license khác, tổng hợp trong `THIRD_PARTY_LICENSES.txt` theo commit của release; giữ notice này khi phân phối.
- Backend tự dò `deno/node/bun/quickjs` để truyền `--js-runtimes`; build sạch đã có Node nên không bắt buộc thêm runtime JS chỉ để chạy yt-dlp, nhưng hành vi extractor có thể phụ thuộc runtime JS và thay đổi theo site. FFmpeg cũng là dependency ngoài cho việc ghép stream.

### 3.7 Voice assets

| Asset | Vị trí | Kích thước | SHA-256 | Nội dung / license |
| --- | --- | ---: | --- | --- |
| `voices.json` | `catcut-clone/server/packages/vieneu/assets/voices.json` | 18.915 | `670cbe09f926f3a6abc2adcaaf7fa28e857801aa1216c5a55e759720e06737ee` | Preset legacy của VieNeu-TTS; `meta.license: "CC BY-NC 4.0"`, author Phạm Nguyễn Ngọc Bảo (`pnnbao-ump`), homepage `pnnbao97/VieNeu-TTS`, ghi rõ chỉ phi thương mại và yêu cầu attribution |
| `voices_v3_turbo.json` | `catcut-clone/server/packages/vieneu/assets/voices_v3_turbo.json` | 162.188 | `0e3119d663c50e04855ebbe23b558e31759d3f9cd45c66abbaebfc79dad8984a` | 23 preset curated có `speaker_emb`; không có trường license trong file. Có thể là tập con của file 730 preset trong gói v3 Turbo, nhưng chưa có tài liệu trong repo chứng minh quy trình tạo; cần xác nhận attribution trước khi phát hành ngoài |
| `voices.dat` | `extracted/backend/data/voices.dat` (build-portable copy vào `backend/data/` trong asar) | 436.250 | `2902374a4b895c093ffd758dd66de1f7cace21e302e3715d7356a9e52968167e` | Container mã hóa `CCDT1\0\0\0` + AES-256-GCM + gzip; giải mã ra **3.647 mục**: `edge_tts` 41, `audio8` 2867, `vieneu` 730, `zerotts` 9; mọi mục có `audioPreviewUrl`. Bản thân dữ liệu không kèm license |
| `preview_scripts.dat` | `extracted/backend/data/preview_scripts.dat` | 220.408 | `9152098400f2eee6246e66097c6734fd1dfa50d4e81959c26c7edc32cd9840ec` | Cùng container; giải mã ra script theo 12 ngôn ngữ (`vi,en,zh,yue,ja,ko,fr,de,es,it,nl,pl`) × 7 thể loại; phục vụ preview giọng, không phải model |

**Voice previews qua R2:** `voices.dat` trỏ tới 3.647 URL `/voice-previews/<file>.mp3`. Route `/voice-previews/:filename` kiểm tra cache local trong `<userData>/public`, nếu thiếu thì tải từ R2 base `https://pub-105337751dc7470abf9b2a18d0032964.r2.dev/`. Đã HEAD thử một giọng mỗi engine, tất cả trả `200 OK`:

- `edge_tts` / `vi-VN-HoaiMyNeural`: `/voice-previews/vi-VN-HoaiMyNeural.mp3`, 32.688 byte.
- `audio8` / `Adam_Dark`: `/voice-previews/audio8-adam-dark.mp3`, 149.255 byte.
- `vieneu` / `Minh Quân`: `/voice-previews/vieneu-minhquan.mp3`, 70.029 byte.
- `zerotts` / `maichi`: `/voice-previews/zerotts-maichi.mp3`, 161.901 byte.

Chưa kiểm tra toàn bộ 3.647 file, chưa có tổng kích thước/checksum và chưa rõ license của audio preview. Chúng không nằm trong repo (ngoài 2 SFX UI không liên quan), không nằm trong các model ZIP đã kiểm tra. Muốn full UI parity khi offline cần snapshot toàn bộ preview thành archive có manifest riêng; nếu chưa có quyền re-host, dùng URL R2 gốc và chấp nhận preview thiếu khi offline.

**Catalog R2 động:** `GET /catalog/models.json` (1.691 byte, ETag `2095dbd2ec48a3648fc280fcbbe3f07f`, `updatedAt: 2026-12-23T02:44:00Z`) chứa URL cho `vieneu`, `audio8`, `whisper_small`, `stt_runtime`, `stt_runtime_v2`, `python_runtime`; không có `yt_dlp` nên backend rơi về URL fallback. `GET /catalog/voices.json` (348 byte, ETag `7d554c92a73a153c3a7b1d6df887c0f3`, `updatedAt: 2026-12-11T15:41:34.216Z`) hiện có `"voices": []`, chỉ còn object ví dụ. Backend ưu tiên URL trong catalog R2 đè lên hằng số; đây là kênh cập nhật động, không phải nguồn pin. Biến `R2_PUBLIC_DOMAIN` / `VOICE_PREVIEWS_CDN_URL` có thể đổi base hoặc đặt `off`.

**ZeroTTS:** có wrapper `_batch_zero_tts_core.pyd`, 9 giọng và preview trong catalog, nhưng backend chỉ bật engine nếu `<userData>/models/ZeroTTS` tồn tại; không có mục download/model URL cho ZeroTTS trong registry đã kiểm tra. Đây là khoảng trống tùy chọn, không phải asset tải được của bản cài mới.

## 4. Khuyến nghị manifest và bootstrap

### 4.1 Phân loại: vendor gì, fetch gì

1. **Vendor trong private repo (hoặc artifact release nội bộ cố định, có hash):** đúng 10 file FFmpeg ở §3.1, đặt ví dụ tại `vendor/native/win64/ffmpeg/e1b5b99-catcut-lean/`. Lý do: custom build không có nguồn công khai, chỉ ~89,5 MiB, file lớn nhất 62,8 MB dưới giới hạn Git thông thường, và không có dependency nào thay thế tương đương. Nếu chính sách repo không muốn nhận binary, để trong release/artifact kho nội bộ nhưng vẫn phải có kiểm tra SHA-256 trước khi dùng. Kèm `FFMPEG-LICENSE.txt` và hồ sơ nguồn GPLv3 khi bổ sung được.
2. **Giữ nguyên trong Git:** 41 `.pyd`, 12 `.py`, 4 voice asset đã track. Không copy bản khác từ máy; không sửa binary.
3. **Fetch và cache ngoài Git:** Python runtime, VieNeu, Audio8, Whisper, hai speech runtime, yt-dlp. Tổng ~1,74 GiB nén. Không commit các archive hay nội dung giải nén. Có thể mirror nội bộ các archive có license cho phép (Whisper MIT, yt-dlp Unlicense + third-party, VieNeu/Audio8 Apache-2.0 kèm notices, Python nếu tuân thủ notices) để tránh rate limit/link chết; chưa re-host hai speech runtime khi chưa làm rõ license.
4. **Ngoài phạm vi ticket nhưng cần theo dõi:** Electron `45.5.0` (~357 MB theo tài liệu, thấy `runtime/version` = `45.5.0`) thuộc worktree `electron-toolchain`. Bản cài còn có `resources/elevate.exe` 107.520 byte, SHA-256 `9b1fbf0c11c520ae714af8aa9af12cfd48503eedecd7398d8992ee94d1b4dc37`; ADR nhắc nó trong bộ native resources nhưng tìm trong `src/`, `tools/`, launcher không thấy tham chiếu trực tiếp, chưa rõ nguồn/license/vai trò. Cần xác nhận có thực sự dùng cho portable parity không; `app.asar` thì được dựng lại từ source nên không vendor bản gốc.

### 4.2 Manifest nguồn

Tạo `assets/native-manifest.json` (hoặc tên tương đương) trong repo private, version theo profile parity. Đây là nguồn sự thật duy nhất cho bootstrap; không đọc URL `latest` hay catalog R2 động để quyết định asset của một profile đã ghim.

Trường bắt buộc cho từng asset:

- `id`, `version`, `filename`, `kind` (`file`, `zip`, `vendored-dir`), `url` gắn tag/commit cố định, `mirrors[]` (chỉ URL đã được duyệt), `size`, `sha256`, `license`/`noticePath`, `redistribution` (`verified`, `private-cache-only`, `do-not-mirror`), `extractTo` hoặc `files[]` đối với FFmpeg.
- `requiredPaths[]` và `marker` để xác nhận cây giải nén đúng layout backend mong đợi.
- Với FFmpeg, manifest liệt kê từng file + byte + SHA-256 như bảng §3.1; có thể đóng gói thành một ZIP nội bộ rồi pin thêm SHA-256 của ZIP.
- Với Python runtime, `sha256` hiện để `null` ở trạng thái draft; bootstrap phải từ chối profile có hash null. Trong bước freeze, tải một lần vào môi trường tin cậy, xác nhận `python.exe` là 3.12.10 và danh sách entry như §3.2, tính SHA-256, ghi vào manifest; lưu bản copy đã kiểm tra vào cache/mirror nội bộ nếu được phép. Không lấy ETag R2 thay cho SHA-256.

Ví dụ rút gọn (các dấu `…` là phần lược khỏi tài liệu, không phải JSON chạy trực tiếp):

```json
{
  "schema": 1,
  "profile": "catcut-1.0.3-win64",
  "assets": {
    "whisper_small": {
      "version": "ggml-small-q5_1@5359861c739e955e79d9a303bcbc70fb988958b1",
      "url": "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small-q5_1.bin",
      "mirrors": [],
      "size": 190085487,
      "sha256": "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb",
      "installTo": "models/whisper-ggml/ggml-small-q5_1.bin",
      "license": "MIT",
      "noticePath": "THIRD_PARTY_NOTICES/whisper.cpp-MIT.txt"
    },
    "python_runtime": {
      "version": "3.12.10-catcut-py312-win64-v1",
      "url": "https://pub-105337751dc7470abf9b2a18d0032964.r2.dev/runtime/catcut-python-runtime-win64.zip",
      "mirrors": [],
      "size": 125941021,
      "sha256": null,
      "pinState": "draft-compute-on-freeze",
      "extractTo": "runtime/python",
      "requiredPaths": ["python.exe", "python312.dll", "python3.dll", "Lib/site-packages/onnxruntime"],
      "marker": ".catcut-py312-ready=py312-win64-v1\n",
      "license": "Python-PSF-2.0 + third-party notices inside archive",
      "redistribution": "private-cache-only-until-reviewed"
    }
  }
}
```

### 4.3 Bootstrap bằng Node, không phụ thuộc bản cài CatCut

Đề xuất script `tools/bootstrap-native.mjs` dùng Node/npm có sẵn trên máy sạch, ưu tiên stdlib (`https`/fetch, `crypto`, `fs`, `stream`) và cơ chế giải nén hệ thống giống backend (`tar.exe` hoặc PowerShell `Expand-Archive`). Không cần Python/pip ngoài để bootstrap vì Python runtime nằm trong asset tải về.

1. **Đọc manifest và chọn đích:** mặc định chỉ ghi vào repo/cache bị gitignore. Với kiểm thử dùng data root cô lập của launcher (ví dụ `-DataRoot` hoặc thư mục test riêng), không ghi `%LOCALAPPDATA%\CatCut\User Data` thật.
2. **Cache bất biến:** cache tại `.cache/native-assets/<id>/<sha256>/<filename>`. Nếu file đã có, kiểm tra byte + SHA-256; đúng thì dùng luôn, không cần mạng. Sai hoặc thiếu thì tải vào `.partial`, vừa stream vừa tính SHA-256 và đếm byte; chỉ đổi tên nguyên tử vào cache khi cả hai khớp manifest. Tuyệt đối không giải nén/chạy file chưa xác minh. Có thể khóa file để tránh hai job bootstrap ghi cùng cache.
3. **Thứ tự nguồn:** với asset được phép mirror, thử mirror nội bộ trước rồi URL gốc; với asset `private-cache-only`, chỉ URL gốc. Mọi nguồn phải trả đúng cùng SHA-256; sai hash là lỗi cứng, không tự fallback sang bản “gần giống”.
4. **Giải nén an toàn:** giải nén vào thư mục staging cùng ổ đĩa, kiểm tra không có đường dẫn thoát thư mục đích, kiểm tra `requiredPaths`/marker, rồi đổi tên nguyên tử. Với Python, có thể dùng layout phẳng hoặc thư mục `python/` như backend đã hỗ trợ; ghi marker đúng nội dung. Với VieNeu/Audio8, giữ hai thư mục gốc như archive. Với speech, giữ `catcut-stt.exe`, `whisper.dll`, `ggml-vulkan.dll` (nếu Vulkan) cùng các DLL cạnh nhau.
5. **Stage cho build:** copy/xác minh FFmpeg vào `catcut-clone/bin` cho dev hoặc stage `resources/bin` cho portable. `tools/build-portable.ps1` hiện chỉ đóng gói app.asar, không tự copy `bin/server/scripts` từ worktree sạch; quy trình portable cần stage `resources/bin`, `resources/server`, `resources/scripts` rõ ràng từ checkout + FFmpeg đã xác minh. `.pyd`/wrapper lấy trực tiếp từ Git.
6. **Offline fallback:** cache đã xác minh là fallback chính thức. Với build hoàn toàn không mạng, phát hành gói offline ngoài Git (release private/object storage/removable media) chứa các archive đã pin + manifest; giải nén gói vào `.cache/native-assets` rồi chạy bootstrap ở chế độ `--offline` (chỉ đọc cache, sai hash là fail). Không tự động gọi R2/GitHub/HF khi offline.

### 4.4 Tích hợp runtime, offline và cập nhật

- Hiện backend chỉ kiểm tra tồn tại/kích thước thô hoặc marker, không kiểm tra SHA-256 của Python, model, speech hay yt-dlp; catalog R2 có thể đổi URL; yt-dlp tự nâng cấp. Vì vậy bootstrap kiểm tra ở build time là chưa đủ nếu muốn app tự tải ở runtime vẫn được ghim. Cách chắc chắn nhất cho parity: **pre-seed** các asset đã xác minh vào data root cô lập mà app dùng (hoặc đóng gói kèm installer/portable ngoài Git), để nhánh auto-download bị bỏ qua; tắt auto-update yt-dlp hoặc chấp nhận nó là ngoại lệ có chủ đích.
- Nếu muốn app vẫn tự tải trong sản phẩm sạch, cần cho loader đọc manifest/hash (hoặc đặt `R2_PUBLIC_DOMAIN` trỏ tới catalog JSON nội bộ cố định có URL mirror đã kiểm duyệt và patch các nhánh tải để xác minh SHA-256). Chỉ đặt lại catalog URL mà không sửa code thì vẫn chưa có kiểm tra toàn vẹn; đó là thay đổi implementation ngoài phạm vi tài liệu nghiên cứu này.
- Mỗi lần đổi asset phải tạo profile manifest mới, review hash và license; không sửa URL/hash trong cùng version. yt-dlp nên có pin riêng và lịch cập nhật có kiểm duyệt thay vì tự động trộn vào cùng profile parity.

### 4.5 License, attribution và hồ sơ phân phối

Tạo `THIRD_PARTY_NOTICES.md` + thư mục license tương ứng, xuất phát từ manifest: GPLv3 text của FFmpeg kèm hồ sơ nguồn/build; Apache-2.0 text, NOTICE và attribution cho Audio8 và VieNeu (gồm MOSS-Audio-Tokenizer-Nano, sea-g2p); MIT cho whisper.cpp/ggml; toàn bộ license của Python runtime; Unlicense + third-party licenses của yt-dlp. Tách riêng cảnh báo `voices.json` legacy CC BY-NC 4.0 (phi thương mại). Các phần chưa rõ quyền phân phối lại: `.pyd` CatCut-compiled, archive speech runtime/VC++ runtime/VAD, voice profile Audio8 và curated voices v3, preview audio R2, `elevate.exe` — cần người có thẩm quyền xác nhận trước khi public release hoặc mirror ra ngoài phạm vi nội bộ.

## 5. Điểm chưa xác minh / rủi ro còn mở

1. **Python runtime:** chưa có SHA-256 tin cậy; ETag R2 và `Last-Modified` không thay thế hash nội dung. Cần freeze một lần và pin; chưa tải toàn bộ archive để tự băm theo đúng hướng dẫn tiết kiệm băng thông.
2. **FFmpeg:** chưa tìm thấy source commit/fork, patch, công thức build và library versions của bản `e1b5b99-catcut-lean`; chưa thể tái tạo byte-for-byte hay xác nhận nghĩa vụ phân phối source đã được đáp ứng. Hash trong báo cáo là hash quan sát cục bộ.
3. **Speech runtime:** chưa rõ commit whisper.cpp/ggml, phiên bản `vad.bin`, license của archive CatCut, và quyền re-host bộ VC++ DLL. Chưa chạy end-to-end transcription/GPU trên bản cài; chỉ kiểm tra metadata, thành phần ZIP và PE/import/strings.
4. **`.pyd`:** không có tuyên bố license riêng trong repo; nguồn gốc từng module upstream không đồng nghĩa quyền phân phối binary biên dịch lại đã rõ.
5. **Audio8/VieNeu:** license Apache-2.0 của upstream/model card đã xác minh, nhưng archive CatCut không kèm LICENSE/NOTICE; quyền cho voice profile bổ sung/curated chưa được kiểm chứng độc lập. `voices.json` là CC BY-NC 4.0, không được trộn lẫn với v3 Turbo.
6. **Voice previews:** 3.647 URL, chưa có tổng dung lượng/hash/manifest đầy đủ; mới xác nhận 4 mẫu. Chưa rõ license; chưa biết có thiếu file nào không.
7. **ZeroTTS, `elevate.exe`, Electron:** chưa có URL/model cho ZeroTTS; `elevate.exe` chưa rõ vai trò/nguồn/license; Electron 45.5.0 thuộc worktree khác nhưng vẫn là runtime cần cho tổng thể sản phẩm.
8. **Kiểm thử:** chưa chạy TTS, voice cloning, Auto Captions CPU/Vulkan hay export bằng FFmpeg trong báo cáo này; kết luận dựa trên mã backend, metadata phát hành chính thức, HTTP HEAD/Range và phân tích PE/container read-only.

## 6. Nguồn chính

- Mã và tài liệu repo: `docs/NATIVE-RUNTIME.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`, `docs/adr/0002-electron-runtime-and-asar.md`, `tools/build-portable.ps1`, `src/backend/server.cjs` (đường dẫn asset/model/runtime và cơ chế tự tải), `.gitignore`.
- Snapshot bản cài đọc thử, không sửa: `C:\Users\monet\AppData\Local\CatCut\Apps\1.0.3\resources\bin\*`; bản copy dev `F:\CodeBase\catcut\catcut-clone\bin\*` và `F:\CodeBase\catcut\catcut-clone\runtime\version`.
- GitHub API release `datnvpnp/catcut-models`: <https://api.github.com/repos/datnvpnp/catcut-models/releases/tags/v1.0.0>; repo: <https://github.com/datnvpnp/catcut-models> (không có license, chỉ có README).
- R2 Python runtime: <https://pub-105337751dc7470abf9b2a18d0032964.r2.dev/runtime/catcut-python-runtime-win64.zip>; catalog: <https://pub-105337751dc7470abf9b2a18d0032964.r2.dev/catalog/models.json>, <https://pub-105337751dc7470abf9b2a18d0032964.r2.dev/catalog/voices.json>.
- HF API/model card Whisper: <https://huggingface.co/api/models/ggerganov/whisper.cpp>, <https://huggingface.co/ggerganov/whisper.cpp>; file ghim: <https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small-q5_1.bin>; license upstream: <https://github.com/ggml-org/whisper.cpp>, <https://github.com/openai/whisper>.
- yt-dlp release: <https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest>, <https://github.com/yt-dlp/yt-dlp/releases/tag/2026.12.12>, <https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/SHA2-256SUMS>, <https://github.com/yt-dlp/yt-dlp>.
- CatCut upstream: <https://github.com/datnvpnp/CatCut/releases/tag/v1.0.3>, <https://api.github.com/repos/datnvpnp/CatCut/releases/tags/v1.0.3> (installer `CatCut-Setup-1.0.3.exe`, 135.419.651 byte, SHA-256 `d1ae82eaa71914e34cafbf44afca19da89a3fe397cc5e559383ed5512b7abd98`; repo chỉ có README/assets). Source FFmpeg base commit được đối chiếu tại <https://github.com/FFmpeg/FFmpeg/commit/e1b5b997dee0661170964a965341a55672c39dcf>.
- VieNeu: <https://github.com/pnnbao97/VieNeu-TTS> (Apache-2.0), <https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Turbo> (Apache-2.0; phần FAQ license preset voices), <https://huggingface.co/OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano>, <https://github.com/pnnbao97/sea-g2p>; nguồn CC BY-NC 4.0: `catcut-clone/server/packages/vieneu/assets/voices.json`.
- Audio8: <https://huggingface.co/Edge0/Audio8-TTS-Preview-0.6B-ONNX-INT4>, <https://huggingface.co/Edge0/Audio8-TTS-Preview-0.6b>, <https://github.com/Edge0-AI/Audio8_TTS> (`LICENSE`, `NOTICE`); README nhúng trong archive CatCut.
- Kiểm tra PE/ZIP: `pefile` trên bản cài và 41 `.pyd`; đọc central directory của các ZIP qua HTTP Range; không tải các archive lớn chỉ để băm.
