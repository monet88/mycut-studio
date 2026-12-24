export const errorsEn = {
  "errors.unexpectedUiError": "An unexpected UI error occurred.",
  "errors.renderFailedTitle": "CatCut failed to render",
  "errors.openLegacyDashboard": "Open legacy dashboard",
  "errors.reload": "Reload",
  "errors.network": "Network request failed.",
  "errors.generic": "Something went wrong: {message}",
  "errors.unsafeUrlBlocked": "Blocked unsafe external link.",
} as const;

export const errorsVi: Record<keyof typeof errorsEn, string> = {
  "errors.unexpectedUiError": "Đã xảy ra lỗi giao diện không mong muốn.",
  "errors.renderFailedTitle": "CatCut không thể hiển thị giao diện",
  "errors.openLegacyDashboard": "Mở dashboard cũ",
  "errors.reload": "Tải lại",
  "errors.network": "Yêu cầu mạng thất bại.",
  "errors.generic": "Đã xảy ra lỗi: {message}",
  "errors.unsafeUrlBlocked": "Đã chặn liên kết ngoài không an toàn.",
};
