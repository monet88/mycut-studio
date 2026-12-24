import type { Locale, TranslationParams } from "../index";
import { translateWithFallback } from "../index";

export const editorEn = {
  "editor.title": "Editor",
  "editor.loadingProject": "Loading project...",
  "editor.loadError": "Could not load project.",
  "editor.backToDashboard": "Back to Dashboard",
  "editor.openLegacyEditor": "Open Legacy Editor",
  "editor.autosaveSaving": "Saving...",
  "editor.autosaveSaved": "Saved",
  "editor.autosaveError": "Autosave failed",
  "editor.undo": "Undo",
  "editor.redo": "Redo",
  "editor.timelineDefaultName": "Timeline 1",
  "editor.timelinePlay": "Play",
  "editor.timelinePause": "Pause",
  "editor.timelineZoom": "Timeline zoom",
  "editor.timelineMagnetic": "Magnetic timeline",
  "editor.timelineSnapping": "Snapping",
  "editor.timelineLinkage": "Linkage",
  "editor.inspectorTitle": "Inspector",
  "editor.inspectorEmpty": "Select a clip to inspect properties.",
  "editor.keyframesTitle": "Keyframes",
  "editor.masksTitle": "Masks",
  "editor.audioTitle": "Audio",
  "editor.textTitle": "Text",
  "editor.colorTitle": "Color",
  "editor.exportButton": "Export",
  "editor.settingsButton": "Project settings",
  "editor.shellPlaceholder": "Editor workspace ready for project {projectId}.",
} as const;

export type EditorTranslationKey = keyof typeof editorEn;

export const editorVi: Record<EditorTranslationKey, string> = {
  "editor.title": "Trình chỉnh sửa",
  "editor.loadingProject": "Đang tải dự án...",
  "editor.loadError": "Không thể tải dự án.",
  "editor.backToDashboard": "Quay lại Bảng điều khiển",
  "editor.openLegacyEditor": "Mở Trình chỉnh sửa cũ",
  "editor.autosaveSaving": "Đang lưu...",
  "editor.autosaveSaved": "Đã lưu",
  "editor.autosaveError": "Tự động lưu thất bại",
  "editor.undo": "Hoàn tác",
  "editor.redo": "Làm lại",
  "editor.timelineDefaultName": "Timeline 1",
  "editor.timelinePlay": "Phát",
  "editor.timelinePause": "Tạm dừng",
  "editor.timelineZoom": "Thu phóng timeline",
  "editor.timelineMagnetic": "Timeline từ tính",
  "editor.timelineSnapping": "Bắt dính",
  "editor.timelineLinkage": "Liên kết",
  "editor.inspectorTitle": "Thuộc tính",
  "editor.inspectorEmpty": "Chọn một clip để xem thuộc tính.",
  "editor.keyframesTitle": "Keyframe",
  "editor.masksTitle": "Mặt nạ",
  "editor.audioTitle": "Âm thanh",
  "editor.textTitle": "Văn bản",
  "editor.colorTitle": "Màu sắc",
  "editor.exportButton": "Xuất video",
  "editor.settingsButton": "Cài đặt dự án",
  "editor.shellPlaceholder": "Không gian chỉnh sửa sẵn sàng cho dự án {projectId}.",
};

const EDITOR_CATALOGS: Record<Locale, Record<EditorTranslationKey, string>> = {
  en: editorEn,
  vi: editorVi,
};

export function tEditor(
  key: EditorTranslationKey,
  params?: TranslationParams,
  locale: Locale = "en",
): string {
  return translateWithFallback(EDITOR_CATALOGS, locale, key, params);
}
