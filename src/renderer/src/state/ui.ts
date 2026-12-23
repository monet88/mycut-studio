import { createReducerStore } from "./store";

export type ModalDescriptor =
  | { type: "create_project"; mode?: "create" | "import" }
  | { type: "rename_project"; projectId: string; currentName: string }
  | { type: "delete_project"; projectId: string; projectName: string }
  | { type: "batch_delete_projects"; projectIds: string[] }
  | { type: "auth_login" }
  | { type: "feedback" }
  | { type: "settings"; section?: string }
  | { type: "legal"; tab?: "terms" | "privacy" }
  | { type: "support" }
  | { type: "notifications" }
  | { type: "update" };

export type ModalType = ModalDescriptor["type"];

export interface UiState {
  modals: ModalDescriptor[];
}

export type UiAction =
  | { type: "push"; modal: ModalDescriptor }
  | { type: "pop" }
  | { type: "replace"; modal: ModalDescriptor }
  | { type: "close_by_type"; modalType: ModalType }
  | { type: "clear" };

export function createInitialUiState(): UiState {
  return { modals: [] };
}

export function modalStackReducer(state: UiState, action: UiAction): UiState {
  switch (action.type) {
    case "push": {
      const existingIdx = state.modals.findIndex((modal) => modal.type === action.modal.type);
      if (existingIdx === -1) {
        return { modals: [...state.modals, action.modal] };
      }
      const rest = state.modals.filter((_, idx) => idx !== existingIdx);
      return { modals: [...rest, action.modal] };
    }
    case "pop":
      return state.modals.length === 0 ? state : { modals: state.modals.slice(0, -1) };
    case "replace":
      return state.modals.length === 0
        ? { modals: [action.modal] }
        : { modals: [...state.modals.slice(0, -1), action.modal] };
    case "close_by_type": {
      const next = state.modals.filter((modal) => modal.type !== action.modalType);
      return next.length === state.modals.length ? state : { modals: next };
    }
    case "clear":
      return state.modals.length === 0 ? state : { modals: [] };
  }
}

export function createUiStore() {
  return createReducerStore(createInitialUiState(), modalStackReducer);
}

export const uiStore = createUiStore();
