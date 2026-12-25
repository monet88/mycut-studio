import type { CatalogItem } from "./types";

interface BuiltinTransitionSeed {
  id: string;
  name: string;
  category: string;
  duration?: number;
  trending?: boolean;
}

const BUILTIN_TRANSITION_SEEDS: readonly BuiltinTransitionSeed[] = [
  // Basic
  { id: "fade", name: "Mix / Crossfade", category: "basic", duration: 0.8, trending: true },
  { id: "dissolve", name: "Dissolve", category: "basic", duration: 0.8, trending: true },
  { id: "fadeblack", name: "Fade to Black", category: "basic", duration: 0.8 },
  { id: "fadewhite", name: "Flash White", category: "basic", duration: 0.6 },
  { id: "fadegrays", name: "Fade Grays", category: "basic", duration: 0.8 },
  // Slide & Wipe
  { id: "slideleft", name: "Slide Left", category: "slide-wipe", duration: 0.7, trending: true },
  { id: "slideright", name: "Slide Right", category: "slide-wipe", duration: 0.7 },
  { id: "slideup", name: "Slide Up", category: "slide-wipe", duration: 0.7 },
  { id: "slidedown", name: "Slide Down", category: "slide-wipe", duration: 0.7 },
  { id: "wipeleft", name: "Wipe Left", category: "slide-wipe", duration: 0.7 },
  { id: "wiperight", name: "Wipe Right", category: "slide-wipe", duration: 0.7 },
  { id: "wipeup", name: "Wipe Up", category: "slide-wipe", duration: 0.7 },
  { id: "wipedown", name: "Wipe Down", category: "slide-wipe", duration: 0.7 },
  { id: "diagtl", name: "Diagonal Wipe", category: "slide-wipe", duration: 0.8 },
  // Camera & Blur
  { id: "zoom_in_pull", name: "Zoom In", category: "camera-blur", duration: 0.6, trending: true },
  { id: "zoom_out_push", name: "Zoom Out", category: "camera-blur", duration: 0.6 },
  { id: "whip_pan_left", name: "Whip Pan", category: "camera-blur", duration: 0.5, trending: true },
  { id: "cross_blur", name: "Cross Blur", category: "camera-blur", duration: 0.7 },
  { id: "spin_blur", name: "Spin Blur", category: "camera-blur", duration: 0.6 },
  // 3D
  { id: "cube_rotate", name: "3D Cube", category: "3d", duration: 0.9, trending: true },
  { id: "page_curl", name: "Page Curl", category: "3d", duration: 0.9 },
  { id: "flip_card_3d", name: "3D Flip", category: "3d", duration: 0.8 },
  { id: "doorway_3d", name: "3D Doorway", category: "3d", duration: 0.9 },
  // Glitch
  { id: "glitch_memories", name: "Glitch Memories", category: "glitch", duration: 0.6, trending: true },
  { id: "rgb_glitch_cut", name: "RGB Glitch", category: "glitch", duration: 0.5 },
  { id: "static_burn", name: "Static Burn", category: "glitch", duration: 0.6 },
  // Open / Close
  { id: "circleopen", name: "Circle Open", category: "open-close", duration: 0.8 },
  { id: "circleclose", name: "Circle Close", category: "open-close", duration: 0.8 },
  { id: "horzopen", name: "Horizontal Open", category: "open-close", duration: 0.8 },
  { id: "vertopen", name: "Vertical Open", category: "open-close", duration: 0.8 },
  // Creative
  { id: "pixelize", name: "Pixelize", category: "creative", duration: 0.7, trending: true },
  { id: "kaleidoscope_tr", name: "Kaleidoscope", category: "creative", duration: 0.8 },
  { id: "radial_spin", name: "Radial Wipe", category: "creative", duration: 0.7 },
  { id: "burn_film", name: "Film Burn", category: "creative", duration: 0.8 },
  { id: "heart_iris", name: "Heart Iris", category: "creative", duration: 0.8 },
];

export const BUILTIN_TRANSITIONS: readonly CatalogItem[] = BUILTIN_TRANSITION_SEEDS.map((seed) => ({
  id: seed.id,
  name: seed.name,
  category: seed.category,
  duration: seed.duration ?? 0.8,
  trending: seed.trending,
  isLocal: true,
  kind: "transition",
  metadata: {
    transitionId: seed.id,
  },
}));
