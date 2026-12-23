# Bản đồ API — CatCut 1.0.3

Trích trực tiếp từ bundle backend đã giải mã (`catcut-clone/dist-server/server.cjs`), gồm 156 đường dẫn `/api/*` tĩnh tìm thấy trong mã. Server Express chỉ bind `127.0.0.1` và các đường dẫn này được bảo vệ bởi header `x-catcut-session` (so sánh timing-safe) khi token được đặt; Electron main tự inject header này cho request từ cửa sổ app.

## Projects (25)

- `/api/projects`
- `/api/projects/:id`
- `/api/projects/:id/audit-media`
- `/api/projects/:id/cache-info`
- `/api/projects/:id/cache/bootstrap`
- `/api/projects/:id/cache/filmstrip`
- `/api/projects/:id/cache/generate-waveform`
- `/api/projects/:id/cache/manifest`
- `/api/projects/:id/cache/waveform`
- `/api/projects/:id/clear-cache`
- `/api/projects/:id/delete-asset`
- `/api/projects/:id/duplicate`
- `/api/projects/:id/filmstrip-extract`
- `/api/projects/:id/history/:type`
- `/api/projects/:id/history/:type/:historyId`
- `/api/projects/:id/link-media`
- `/api/projects/:id/media-timing`
- `/api/projects/:id/proxy-status`
- `/api/projects/:id/save`
- `/api/projects/:id/timeline-zoom`
- `/api/projects/:id/touch-open`
- `/api/projects/:id/upload`
- `/api/projects/:id/upload-stream`
- `/api/projects/create`
- `/api/projects/import-zip`

## Export & GPU pipeline (26)

- `/api/benchmark/save-report`
- `/api/cleanup-all-old-exports`
- `/api/cleanup-export-file`
- `/api/export-benchmark-10s`
- `/api/export-cancel`
- `/api/export-performance-report-latest`
- `/api/export-performance-report/:jobId`
- `/api/export-progress/:jobId`
- `/api/export-still-frame`
- `/api/export-timeline-zip`
- `/api/export-video`
- `/api/export/captions`
- `/api/export/check-unique-name`
- `/api/export/filter-overlay-cache-check`
- `/api/export/filter-overlay-upload`
- `/api/export/gl-seam`
- `/api/export/gl-seam-bin`
- `/api/export/gl-seam-cache-check-batch`
- `/api/export/gl-seam-extract`
- `/api/export/sticker-cache-check`
- `/api/export/sticker-upload`
- `/api/export/text-anim-cache-check`
- `/api/export/text-anim-upload`
- `/api/export/text-overlay-cache-check-batch`
- `/api/export/text-overlay-upload-batch`
- `/api/generate-proxy`

## Footage Finder (21)

- `/api/footage/add-to-editor`
- `/api/footage/cuts/:jobId/cancel`
- `/api/footage/cuts/batch`
- `/api/footage/cuts/events`
- `/api/footage/cuts/export-zip`
- `/api/footage/cuts/project/:projectId`
- `/api/footage/download-all-cuts`
- `/api/footage/download-cut`
- `/api/footage/formats/:videoId`
- `/api/footage/heatmap/:videoId`
- `/api/footage/open-export-folder`
- `/api/footage/projects`
- `/api/footage/projects/:id`
- `/api/footage/projects/:id/duplicate`
- `/api/footage/projects/:id/rename`
- `/api/footage/projects/:id/save`
- `/api/footage/projects/batch-delete`
- `/api/footage/projects/create`
- `/api/footage/publish-dates`
- `/api/footage/search`
- `/api/footage/stream-cut`

## Voice Studio / TTS / Voice Clone (23)

- `/api/cloned-voices`
- `/api/cloned-voices/:id`
- `/api/cloned-voices/link-sample`
- `/api/cloned-voices/local-sample`
- `/api/cloned-voices/preview-pools`
- `/api/cloned-voices/preview-script`
- `/api/cloned-voices/temp-sample`
- `/api/cloned-voices/transcribe-sample`
- `/api/cloned-voices/upload-sample`
- `/api/tts/voices`
- `/api/voice-studio/add-to-editor`
- `/api/voice-studio/audio/`
- `/api/voice-studio/audio/:filename`
- `/api/voice-studio/dismiss-model-prompt`
- `/api/voice-studio/draft-state`
- `/api/voice-studio/engines`
- `/api/voice-studio/generate`
- `/api/voice-studio/history`
- `/api/voice-studio/history/:id`
- `/api/voice-studio/models/:engineId`
- `/api/voice-studio/models/cancel`
- `/api/voice-studio/models/download`
- `/api/voice-studio/models/status`

## AI Clipping & AI Recap (6)

- `/api/ai-clipping`
- `/api/ai-recap-digest`
- `/api/ai-recap-preview-audio`
- `/api/ai-recap-rescan`
- `/api/ai-recap-script`
- `/api/ai-recap-translate`

## Captions & Video Reverse (7)

- `/api/auto-captions`
- `/api/auto-captions/cancel`
- `/api/auto-captions/progress`
- `/api/auto-captions/whisper-models`
- `/api/video/reverse`
- `/api/video/reverse/cancel`
- `/api/video/reverse/progress/:jobId`

## Media files (7)

- `/api/broll-files`
- `/api/delete-broll/:name`
- `/api/download-placeholder`
- `/api/media/check-file-exists`
- `/api/media/reveal-in-folder`
- `/api/media/stream`
- `/api/upload-broll`

## R2 catalogs & remote assets (19)

- `/api/r2/cache-status`
- `/api/r2/catalog/animations`
- `/api/r2/catalog/audio`
- `/api/r2/catalog/community`
- `/api/r2/catalog/effects`
- `/api/r2/catalog/filters`
- `/api/r2/catalog/legal`
- `/api/r2/catalog/models`
- `/api/r2/catalog/notifications`
- `/api/r2/catalog/promo`
- `/api/r2/catalog/status`
- `/api/r2/catalog/stickers`
- `/api/r2/catalog/support`
- `/api/r2/catalog/text-animations`
- `/api/r2/catalog/text-effects`
- `/api/r2/catalog/transitions`
- `/api/r2/catalog/voices`
- `/api/r2/notifications/read`
- `/api/r2/prefetch`

## Auth (Google OAuth) (4)

- `/api/auth/callback`
- `/api/auth/google/start`
- `/api/auth/session`
- `/api/auth/signout`

## System, settings, updates, diagnostics (16)

- `/api/debug-log`
- `/api/feedback`
- `/api/settings`
- `/api/settings/reset`
- `/api/system/cache-info`
- `/api/system/clear-app-cache`
- `/api/system/clear-cache`
- `/api/system/diagnostic-info`
- `/api/system/paths`
- `/api/telemetry/filmstrip-stats`
- `/api/telemetry/filmstrip-stats/reset`
- `/api/update/download-demo`
- `/api/update/install`
- `/api/update/manifest`
- `/api/update/relaunch`
- `/api/verify-and-list-models`

## Khác (2)

- `/api/favorites`
- `/api/font-favorites`

