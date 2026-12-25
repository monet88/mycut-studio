import type { CatalogItem } from "./types";

interface BuiltinEffectSeed {
  id: string;
  name: string;
  category: string;
  trending?: boolean;
  shaderMode?: string;
}

const BUILTIN_EFFECT_SEEDS: readonly BuiltinEffectSeed[] = [
  // Earth & 3D
  { id: "vfx_earth_zoom_0", name: "Earth Zoom 0", category: "earth-3d", trending: true, shaderMode: "earth_zoom" },
  { id: "vfx_earth_zoom", name: "Earth Zoom 1", category: "earth-3d", trending: true, shaderMode: "earth_zoom" },
  { id: "vfx_earth_zoom_out", name: "Earth Zoom Out", category: "earth-3d", trending: true, shaderMode: "earth_zoom" },
  { id: "vfx_mars_planet_zoom", name: "Mars Planet Zoom", category: "earth-3d", shaderMode: "earth_zoom" },
  { id: "vfx_hyperdrive_wormhole", name: "Hyperdrive Wormhole", category: "earth-3d", trending: true, shaderMode: "earth_zoom" },
  { id: "vfx_3d_cube_spin", name: "3D Cube Spin", category: "earth-3d", shaderMode: "cube_3d" },
  // Camera
  { id: "vfx_camera_shake", name: "Camera Shake", category: "camera", trending: true, shaderMode: "shake" },
  { id: "vfx_handheld_cam", name: "Handheld", category: "camera", shaderMode: "handheld" },
  { id: "vfx_zoom_pulse", name: "Zoom Pulse", category: "camera", trending: true, shaderMode: "zoom_pulse" },
  { id: "vfx_dolly_zoom", name: "Dolly Zoom", category: "camera", shaderMode: "dolly_zoom" },
  { id: "vfx_motion_blur", name: "Motion Blur", category: "camera", shaderMode: "motion_blur" },
  // Camera HUD
  { id: "vfx_rec_frame", name: "REC Frame", category: "camera-hud", trending: true, shaderMode: "rec_hud" },
  { id: "vfx_viewfinder_pro", name: "Pro Viewfinder", category: "camera-hud", shaderMode: "viewfinder" },
  { id: "vfx_cctv_monitor", name: "CCTV Monitor", category: "camera-hud", shaderMode: "cctv" },
  // Lens & Light
  { id: "vfx_halo_blur", name: "Halo Blur", category: "lens-light", trending: true, shaderMode: "halo_blur" },
  { id: "vfx_anamorphic_flare", name: "Anamorphic Flare", category: "lens-light", shaderMode: "lens_flare" },
  { id: "vfx_light_leak_warm", name: "Warm Light Leak", category: "lens-light", shaderMode: "light_leak" },
  { id: "vfx_soft_glow", name: "Soft Glow", category: "lens-light", shaderMode: "bloom" },
  // Glitch & VHS
  { id: "vfx_rgb_split", name: "RGB Split", category: "glitch-vhs", trending: true, shaderMode: "rgb_split" },
  { id: "vfx_vhs_retro", name: "VHS Retro", category: "glitch-vhs", trending: true, shaderMode: "vhs" },
  { id: "vfx_chromatic_glitch", name: "Chromatic Glitch", category: "glitch-vhs", shaderMode: "glitch" },
  { id: "vfx_crt_scanlines", name: "CRT Scanlines", category: "glitch-vhs", shaderMode: "crt" },
  // Distortion
  { id: "vfx_fisheye_wide", name: "Fisheye Wide", category: "distortion", shaderMode: "fisheye" },
  { id: "vfx_ripple_wave", name: "Ripple Wave", category: "distortion", shaderMode: "ripple" },
  { id: "vfx_kaleidoscope", name: "Kaleidoscope", category: "distortion", trending: true, shaderMode: "kaleidoscope" },
  { id: "vfx_mirror_quad", name: "Mirror Quad", category: "distortion", shaderMode: "mirror" },
  // Weather
  { id: "vfx_rain_drops", name: "Rain Drops", category: "weather", trending: true, shaderMode: "rain" },
  { id: "vfx_snow_fall", name: "Snow Fall", category: "weather", shaderMode: "snow" },
  { id: "vfx_lightning_storm", name: "Lightning Storm", category: "weather", shaderMode: "lightning" },
  { id: "vfx_mist_fog", name: "Mist & Fog", category: "weather", shaderMode: "fog" },
  // Particles
  { id: "vfx_gold_sparks", name: "Gold Sparks", category: "particles", trending: true, shaderMode: "sparks" },
  { id: "vfx_floating_bokeh", name: "Floating Bokeh", category: "particles", shaderMode: "bokeh" },
  { id: "vfx_confetti_party", name: "Confetti", category: "particles", shaderMode: "confetti" },
  { id: "vfx_cherry_blossom", name: "Cherry Blossom", category: "particles", shaderMode: "petals" },
  // Nightclub
  { id: "vfx_strobe_flash", name: "Strobe Flash", category: "nightclub", trending: true, shaderMode: "strobe" },
  { id: "vfx_neon_pulse", name: "Neon Pulse", category: "nightclub", shaderMode: "neon_pulse" },
  { id: "vfx_disco_prism", name: "Disco Prism", category: "nightclub", shaderMode: "disco" },
  // Frames
  { id: "vfx_cinema_bars", name: "Cinema Bars", category: "frames", trending: true, shaderMode: "letterbox" },
  { id: "vfx_polaroid_frame", name: "Polaroid Frame", category: "frames", shaderMode: "polaroid" },
  { id: "vfx_comic_halftone", name: "Comic Halftone", category: "frames", shaderMode: "halftone" },
  { id: "vfx_split_triptych", name: "Split 3-Grid", category: "frames", shaderMode: "split_grid" },
];

export const BUILTIN_EFFECTS: readonly CatalogItem[] = BUILTIN_EFFECT_SEEDS.map((seed) => ({
  id: seed.id,
  name: seed.name,
  category: seed.category,
  trending: seed.trending,
  isLocal: true,
  kind: "effect",
  metadata: {
    effectId: seed.id,
    shaderMode: seed.shaderMode ?? seed.id,
  },
}));
