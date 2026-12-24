import type { CatalogItem } from "./types";

interface BuiltinFilterSeed {
  id: string;
  name: string;
  category: "cinematic" | "portrait" | "film" | "vintage" | "bw" | "mood";
  cssFilter: string;
  swatch: string;
  defaultStrength: number;
  trending?: boolean;
}

const BUILTIN_FILTER_SEEDS: readonly BuiltinFilterSeed[] = [
  { id: "high_contrast", name: "High Contrast", category: "cinematic", cssFilter: "contrast(1.42) saturate(1.08)", swatch: "linear-gradient(135deg, #0f172a, #f8fafc)", defaultStrength: 65 },
  { id: "low_contrast", name: "Faded Film", category: "film", cssFilter: "contrast(0.82) brightness(1.05) saturate(0.87)", swatch: "linear-gradient(135deg, #475569, #cbd5e1)", defaultStrength: 65 },
  { id: "desaturated", name: "Muted Tone", category: "mood", cssFilter: "saturate(0.54) contrast(1.06)", swatch: "linear-gradient(135deg, #52525b, #a1a1aa)", defaultStrength: 70 },
  { id: "vibrance", name: "Vibrant Pop", category: "portrait", cssFilter: "saturate(1.86) contrast(1.12) brightness(1.03)", swatch: "linear-gradient(135deg, #f97316, #06b6d4)", defaultStrength: 75, trending: true },
  { id: "invert", name: "Invert", category: "mood", cssFilter: "invert(100%)", swatch: "linear-gradient(135deg, #ffffff, #09090b)", defaultStrength: 100 },
  { id: "hue_shift", name: "Hue Shift", category: "mood", cssFilter: "hue-rotate(180deg)", swatch: "linear-gradient(135deg, #ec4899, #22d3ee)", defaultStrength: 50 },
  { id: "dark_moody", name: "Dark Moody", category: "mood", cssFilter: "brightness(0.82) contrast(1.24) saturate(0.85)", swatch: "linear-gradient(135deg, #18181b, #3f3f46)", defaultStrength: 70, trending: true },
  { id: "cyberpunk", name: "Cyberpunk", category: "cinematic", cssFilter: "contrast(1.28) saturate(1.45) hue-rotate(-14deg)", swatch: "linear-gradient(135deg, #0ea5e9, #d946ef)", defaultStrength: 75, trending: true },
  { id: "look_teal_orange", name: "Teal & Orange", category: "cinematic", cssFilter: "contrast(1.22) saturate(1.28) sepia(0.18)", swatch: "linear-gradient(135deg, #0d9488, #f97316)", defaultStrength: 80, trending: true },
  { id: "look_fuji_velvia", name: "Fuji Velvia", category: "film", cssFilter: "contrast(1.2) saturate(1.38) brightness(0.98)", swatch: "linear-gradient(135deg, #16a34a, #e11d48)", defaultStrength: 75, trending: true },
  { id: "look_bleach_bypass", name: "Bleach Bypass", category: "cinematic", cssFilter: "contrast(1.45) saturate(0.58) brightness(0.95)", swatch: "linear-gradient(135deg, #334155, #94a3b8)", defaultStrength: 75 },
  { id: "look_noir_hard", name: "Noir Hard", category: "bw", cssFilter: "grayscale(100%) contrast(1.55) brightness(0.92)", swatch: "linear-gradient(135deg, #000000, #d4d4d8)", defaultStrength: 85, trending: true },
  { id: "look_matrix_green", name: "Matrix Green", category: "cinematic", cssFilter: "contrast(1.25) saturate(0.95) hue-rotate(68deg)", swatch: "linear-gradient(135deg, #052e16, #22c55e)", defaultStrength: 75 },
  { id: "look_arctic_ice", name: "Arctic Ice", category: "mood", cssFilter: "brightness(1.06) contrast(1.1) saturate(0.82) hue-rotate(-12deg)", swatch: "linear-gradient(135deg, #bae6fd, #0284c7)", defaultStrength: 70 },
  { id: "look_sunset_peach", name: "Sunset Peach", category: "portrait", cssFilter: "sepia(0.28) saturate(1.32) brightness(1.04)", swatch: "linear-gradient(135deg, #fb7185, #fdba74)", defaultStrength: 70, trending: true },
  { id: "look_rose_pastel", name: "Rose Pastel", category: "portrait", cssFilter: "brightness(1.08) contrast(0.92) saturate(1.18) sepia(0.14)", swatch: "linear-gradient(135deg, #f9a8d4, #fbcfe8)", defaultStrength: 65 },
  { id: "look_mint_fresh", name: "Mint Fresh", category: "portrait", cssFilter: "brightness(1.05) saturate(1.15) hue-rotate(12deg)", swatch: "linear-gradient(135deg, #6ee7b7, #a7f3d0)", defaultStrength: 65 },
  { id: "look_vintage_90s", name: "Vintage 90s", category: "vintage", cssFilter: "sepia(0.35) contrast(0.94) saturate(1.15) brightness(0.98)", swatch: "linear-gradient(135deg, #92400e, #fcd34d)", defaultStrength: 75, trending: true },
  { id: "look_indigo_night", name: "Indigo Night", category: "mood", cssFilter: "brightness(0.86) contrast(1.22) saturate(1.12) hue-rotate(-20deg)", swatch: "linear-gradient(135deg, #1e1b4b, #6366f1)", defaultStrength: 75 },
  { id: "look_crimson_drama", name: "Crimson Drama", category: "cinematic", cssFilter: "contrast(1.3) saturate(1.25) sepia(0.22)", swatch: "linear-gradient(135deg, #7f1d1d, #ef4444)", defaultStrength: 75 },
  { id: "look_emerald_forest", name: "Emerald Forest", category: "mood", cssFilter: "contrast(1.14) saturate(1.22) hue-rotate(18deg)", swatch: "linear-gradient(135deg, #064e3b, #10b981)", defaultStrength: 70 },
  { id: "look_violet_dream", name: "Violet Dream", category: "mood", cssFilter: "contrast(1.08) saturate(1.28) hue-rotate(-32deg)", swatch: "linear-gradient(135deg, #4c1d95, #c084fc)", defaultStrength: 70 },
  { id: "look_duotone_pink_blue", name: "Duotone Pink Blue", category: "mood", cssFilter: "contrast(1.25) saturate(1.5) hue-rotate(-28deg)", swatch: "linear-gradient(135deg, #ec4899, #3b82f6)", defaultStrength: 80 },
  { id: "look_duotone_gold_teal", name: "Duotone Gold Teal", category: "cinematic", cssFilter: "contrast(1.22) sepia(0.32) saturate(1.35)", swatch: "linear-gradient(135deg, #eab308, #14b8a6)", defaultStrength: 80 },
  { id: "look_duotone_red_black", name: "Duotone Red Black", category: "cinematic", cssFilter: "contrast(1.42) saturate(1.4) brightness(0.88)", swatch: "linear-gradient(135deg, #18181b, #dc2626)", defaultStrength: 80 },
  { id: "look_cream_soft", name: "Cream Soft", category: "portrait", cssFilter: "brightness(1.08) contrast(0.9) sepia(0.18)", swatch: "linear-gradient(135deg, #fef3c7, #fde68a)", defaultStrength: 65 },
  { id: "look_solarize", name: "Solarize", category: "vintage", cssFilter: "contrast(1.38) invert(0.18) saturate(1.35)", swatch: "linear-gradient(135deg, #f59e0b, #7c3aed)", defaultStrength: 70 },
  { id: "look_cobalt_pop", name: "Cobalt Pop", category: "cinematic", cssFilter: "contrast(1.18) saturate(1.35) hue-rotate(-10deg)", swatch: "linear-gradient(135deg, #1d4ed8, #38bdf8)", defaultStrength: 75 },
  { id: "look_sakura_pink", name: "Sakura Pink", category: "portrait", cssFilter: "brightness(1.06) saturate(1.24) sepia(0.12)", swatch: "linear-gradient(135deg, #f472b6, #fdf2f8)", defaultStrength: 65 },
  { id: "look_ocean_teal", name: "Ocean Teal", category: "mood", cssFilter: "contrast(1.14) saturate(1.2) hue-rotate(8deg)", swatch: "linear-gradient(135deg, #0f766e, #2dd4bf)", defaultStrength: 70 },
  { id: "look_gold_cinema", name: "Gold Cinema", category: "cinematic", cssFilter: "sepia(0.32) contrast(1.18) saturate(1.24)", swatch: "linear-gradient(135deg, #b45309, #facc15)", defaultStrength: 75 },
  { id: "look_cool_bw", name: "Cool B&W", category: "bw", cssFilter: "grayscale(100%) contrast(1.24) brightness(1.02)", swatch: "linear-gradient(135deg, #1e293b, #e2e8f0)", defaultStrength: 85 },
  { id: "look_warm_bw", name: "Warm B&W", category: "bw", cssFilter: "grayscale(92%) sepia(0.24) contrast(1.2)", swatch: "linear-gradient(135deg, #44403c, #e7e5e4)", defaultStrength: 85 },
  { id: "look_acid_lime", name: "Acid Lime", category: "mood", cssFilter: "contrast(1.26) saturate(1.48) hue-rotate(36deg)", swatch: "linear-gradient(135deg, #3f6212, #a3e635)", defaultStrength: 75 },
  { id: "look_vaporwave", name: "Vaporwave", category: "vintage", cssFilter: "contrast(1.16) saturate(1.42) hue-rotate(-36deg)", swatch: "linear-gradient(135deg, #f43f5e, #8b5cf6)", defaultStrength: 75 },
  { id: "look_clean_vlog", name: "Clean Vlog", category: "portrait", cssFilter: "brightness(1.06) contrast(1.08) saturate(1.14)", swatch: "linear-gradient(135deg, #e0f2fe, #fef9c3)", defaultStrength: 60, trending: true },
  { id: "look_matte_cinema", name: "Matte Cinema", category: "film", cssFilter: "contrast(0.92) brightness(0.98) saturate(0.92)", swatch: "linear-gradient(135deg, #27272a, #71717a)", defaultStrength: 70 },
  { id: "look_neon_blue_red", name: "Neon Blue Red", category: "cinematic", cssFilter: "contrast(1.32) saturate(1.52)", swatch: "linear-gradient(135deg, #2563eb, #ef4444)", defaultStrength: 80 },
  { id: "look_pastel_lilac", name: "Pastel Lilac", category: "portrait", cssFilter: "brightness(1.06) contrast(0.94) saturate(1.16)", swatch: "linear-gradient(135deg, #c4b5fd, #f5d0fe)", defaultStrength: 65 },
];

export const BUILTIN_FILTERS: readonly CatalogItem[] = BUILTIN_FILTER_SEEDS.map((seed) => ({
  id: seed.id,
  name: seed.name,
  category: seed.category,
  trending: seed.trending,
  isLocal: true,
  kind: "filter",
  metadata: {
    filterId: seed.id,
    cssFilter: seed.cssFilter,
    swatch: seed.swatch,
    strength: seed.defaultStrength,
  },
}));
