export const authEn = {
  "auth.openingBrowser": "Opening browser...",
  "auth.waitingGoogle": "Waiting for Google sign-in...",
  "auth.signInWithGoogle": "Sign in with Google",
  "auth.inDevelopmentNotice": "Currently in development.",
  "auth.completeInBrowser": "Complete sign-in in your browser window, then return here.",
  "auth.openBrowserAgain": "Open browser again",
  "auth.agreePrefix": "By continuing, you agree to our ",
  "auth.agreeMiddle": " and acknowledge that you have read our ",
  "auth.agreeSuffix": " to learn how we collect, use, and share your data.",
  "auth.signOutFailed": "Failed to sign out.",
} as const;

export const authVi: Record<keyof typeof authEn, string> = {
  "auth.openingBrowser": "Đang mở trình duyệt...",
  "auth.waitingGoogle": "Đang chờ đăng nhập Google...",
  "auth.signInWithGoogle": "Đăng nhập bằng Google",
  "auth.inDevelopmentNotice": "Tính năng đang được phát triển.",
  "auth.completeInBrowser": "Hoàn tất đăng nhập trong cửa sổ trình duyệt, sau đó quay lại đây.",
  "auth.openBrowserAgain": "Mở lại trình duyệt",
  "auth.agreePrefix": "Khi tiếp tục, bạn đồng ý với ",
  "auth.agreeMiddle": " và xác nhận đã đọc ",
  "auth.agreeSuffix": " để hiểu cách chúng tôi thu thập, sử dụng và bảo vệ dữ liệu của bạn.",
  "auth.signOutFailed": "Đăng xuất thất bại.",
};
