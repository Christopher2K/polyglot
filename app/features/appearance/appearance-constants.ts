import { theme } from "@app/styles/theme";
import { Fonts } from "polyglot-native";

/** Caption fonts bundled with the app and registered before first frame. */
const bundledCaptionFonts = [
  theme.typography.fontFamilies.mono,
  theme.typography.fontFamilies.sans,
] as const;

/** Font families offered by the picker: bundled first, then system fonts. */
export const CAPTION_FONT_FAMILIES = [
  ...new Set([
    ...bundledCaptionFonts,
    ...Fonts.getSystemFonts().map((font) => font.name()),
  ]),
];

/** Default caption font family; bundled, not read from the system. */
export const DEFAULT_CAPTION_FONT_FAMILY = bundledCaptionFonts[0];

export const CAPTION_SIZES = [
  24, 28, 30, 32, 34, 36, 40, 44, 48, 56, 64, 72,
] as const;
export const FINALIZED_SIZES = [
  20, 24, 26, 28, 30, 32, 36, 40, 44, 48,
] as const;
export const CAPTION_LINE_HEIGHTS = [
  1.1, 1.15, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.75, 2,
] as const;
export const WEIGHT = {
  "400": "Regular",
  "500": "Medium",
  "600": "Semibold",
  "700": "Bold",
} as const;
export const ALIGNMENTS = {
  left: "Left",
  right: "Right",
  center: "Center",
} as const;
export const PLACEMENTS = {
  top: "Top",
  center: "Center",
  bottom: "Bottom",
} as const;
export const MAX_SEGMENT_COUNT = 5;
/** Maximum fade duration in milliseconds. */
export const MAX_FADE_DURATION = 1250;
/** Maximum idle delay in seconds. */
export const MAX_IDLE_DELAY = 9;
