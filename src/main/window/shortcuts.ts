export type KeyboardShortcutAction = "block" | "reload" | "reload-ignore-cache" | "allow";

export interface KeyboardInputLike {
  type?: string;
  key?: string;
  control?: boolean;
  meta?: boolean;
  shift?: boolean;
  alt?: boolean;
}

export function decideKeyboardShortcutAction(
  input: KeyboardInputLike,
  isPackaged: boolean,
): KeyboardShortcutAction {
  if (input.type !== "keyDown") return "allow";

  const key = (input.key || "").toLowerCase();
  const accel = Boolean(input.control || input.meta);

  if (isPackaged) {
    if (
      key === "f12" ||
      key === "f5" ||
      (accel && input.shift && !input.alt && key === "r") ||
      (accel && input.shift && (key === "i" || key === "j" || key === "c")) ||
      (accel && !input.alt && key === "u")
    ) {
      return "block";
    }
    return "allow";
  }

  if (key === "f5") {
    return accel || input.shift ? "reload-ignore-cache" : "reload";
  }
  if (accel && input.shift && !input.alt && key === "r") {
    return "reload-ignore-cache";
  }
  return "allow";
}
