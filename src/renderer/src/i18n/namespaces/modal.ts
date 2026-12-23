export const modalEn = {
  "modal.close": "Close dialog",
  "modal.confirmDelete": "Permanently delete \"{name}\"?",
  "modal.confirmBatchDelete": "Permanently delete {count} projects?",
  "modal.projectNameLabel": "Project name",
  "modal.projectNamePlaceholder": "Enter project name...",
  "modal.importZipTab": "Import ZIP",
  "modal.createTab": "New Project",
} as const;

export const modalVi: Record<keyof typeof modalEn, string> = {
  "modal.close": "Đóng hộp thoại",
  "modal.confirmDelete": "Xóa vĩnh viễn \"{name}\"?",
  "modal.confirmBatchDelete": "Xóa vĩnh viễn {count} dự án?",
  "modal.projectNameLabel": "Tên dự án",
  "modal.projectNamePlaceholder": "Nhập tên dự án...",
  "modal.importZipTab": "Nhập ZIP",
  "modal.createTab": "Dự án mới",
};
