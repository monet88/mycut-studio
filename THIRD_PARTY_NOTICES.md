# Third-Party Notices

This repository and its runtime artifacts incorporate third-party software and model weights. All components listed below are pinned in `native-assets.manifest.json`.

## 1. FFmpeg (`e1b5b99-catcut-lean`) — GPL-3.0-only (Private Only)

- **Files:** `ffmpeg.exe`, `ffprobe.exe`, `avcodec-62.dll`, `avdevice-62.dll`, `avfilter-11.dll`, `avformat-62.dll`, `avutil-60.dll`, `swresample-6.dll`, `swscale-9.dll`, `FFMPEG-LICENSE.txt`
- **License:** GNU General Public License v3.0 (`FFMPEG-LICENSE.txt`, staged alongside the binaries in `native/bin/`, `out/runtime/bin/`, and `release/win-unpacked/resources/bin/`).
- **Notice:** This is a custom GPLv3 build (`--enable-gpl --enable-version3 --enable-shared`). Because the exact upstream patches and build recipe for `e1b5b99-catcut-lean` are not yet published in this repository, these binaries are **restricted to private/internal use only** until corresponding source compliance is verified.

## 2. VieNeu TTS (`3.9.1`, `vieneu-tts-v3-turbo`) — Apache-2.0 (with Legacy `voices.json` CC BY-NC 4.0 Exception)

- **Source & Model:** `vieneu==3.9.1` & `vieneu_utils` pure-Python packages (`catcut-clone/server/packages/vieneu/`, `catcut-clone/server/packages/vieneu_utils/`, Apache-2.0), `vieneu-tts-v3-turbo` (`pnnbao97/VieNeu-TTS`, `pnnbao-ump/VieNeu-TTS-v3-Turbo`), `moss-audio-tokenizer-nano-onnx` (`OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano`), and `sea-g2p` (`pnnbao97/sea-g2p`).
- **License:** Apache License 2.0. Retain upstream attribution to `pnnbao97/VieNeu-TTS` and `pnnbao-ump/VieNeu-TTS-v3-Turbo`.
- **Legacy `voices.json` Warning (`CC BY-NC 4.0`):** `catcut-clone/server/packages/vieneu/assets/voices.json` declares `CC BY-NC 4.0` (**non-commercial use only**, attribution to `pnnbao-ump`). Do not treat `voices.json` as Apache-2.0 or mix it into commercial distributions.

## 2a. ZeroTTS (`0.1.5`) — MIT

- **Source & Model:** `zerotts==0.1.5` pure-Python package (`catcut-clone/server/packages/zerotts/`, MIT) and `zeroweight-ai/ZeroTTS` ONNX weights (`NOTICE` & `LICENSE.soe-vinorm` included in package).
- **License:** MIT License. Retain upstream copyright and `soe-vinorm` notice.

## 3. Audio8 TTS Preview 0.6B INT4 — Apache-2.0

- **Source:** `Edge0/Audio8-TTS-Preview-0.6B-ONNX-INT4` / `Edge0-AI/Audio8_TTS` (acknowledging Fish Audio DualAR S2 Pro).
- **License:** Apache License 2.0. Voice profiles bundled in the archive lack a separate redistribution notice; keep private/internal unless cleared.

## 4. Whisper (`ggml-small-q5_1.bin`) — MIT

- **Source:** `ggerganov/whisper.cpp` (`ggml-org/whisper.cpp`) and `openai/whisper`.
- **License:** MIT License.

## 5. yt-dlp (`2026.12.12`) — Unlicense + Third-Party Notices

- **Source:** `yt-dlp/yt-dlp` release `2026.12.12`.
- **License:** The Unlicense, with bundled PyInstaller third-party notices (`THIRD_PARTY_LICENSES.txt` in upstream release).

## 6. Python 3.12.10 Embeddable Runtime — PSF-2.0 + Bundled Notices

- **Source:** `catcut-python-runtime-win64.zip` (CPython 3.12.10 + ONNX Runtime DirectML, NumPy, SciPy, soxr, etc.).
- **License:** Python Software Foundation License v2 (`LICENSE.txt` inside archive) plus third-party package licenses in `Lib/site-packages/*.dist-info/` (including LGPL for `soxr` and Microsoft DirectML/ONNX Runtime binaries). Keep `LICENSE.txt` and `.dist-info` notices intact.

## 7. Private-Only Native Binaries (`.pyd` & Speech Runtime)

- **Compiled Python extensions (`*.pyd`):** 41 CPython 3.12 Windows x64 `.pyd` modules under `catcut-clone/server/` and `catcut-clone/scripts/`.
- **Source:** `catcut-speech-runtime-win64.zip` and `catcut-speech-runtime-vulkan-win64.zip` (custom `whisper.cpp`/`ggml` builds + `vad.bin` + Microsoft VC++ Redistributable DLLs).
- **Runtime Integrity Pinning:** `src/backend/platform/native-manifest.ts` embeds `native-assets.manifest.json` SHA-256 digests and byte sizes into `out/backend/server.cjs` so runtime downloads (`src/backend/voice/download-manager.ts`) and Whisper model checks (`src/backend/platform/stt-runner.ts`) verify integrity against pinned manifest metadata.
- **Notice:** These binaries do not carry a redistribution license in this repository and are **for private/internal use only**.
