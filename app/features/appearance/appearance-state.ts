import {
  booleanSignal,
  colorSignal,
  numberSignal,
  optionSignal,
} from "@app/utils/synced-signal";
import {
  ALIGNMENTS,
  AVAILABLE_FONTS,
  CAPTION_LINE_HEIGHTS,
  CAPTION_SIZES,
  FINALIZED_SIZES,
  MAX_FADE_DURATION,
  MAX_IDLE_DELAY,
  MAX_SEGMENT_COUNT,
  PLACEMENTS,
  WEIGHT,
} from "./appearance-constants";

/** Supported caption font weights. */
export type FontWeight = keyof typeof WEIGHT;
/** Supported caption text alignments. */
export type TextAlignment = keyof typeof ALIGNMENTS;
/** Supported caption placements. */
export type Placement = keyof typeof PLACEMENTS;

/** Namespaced NSH Storage key for an appearance property. */
const storageKey = (property: string) => `polyglot.appearance.${property}`;

const fontFamilies = AVAILABLE_FONTS.map((font) => font.name());
const defaultFontFamily = fontFamilies.at(0) ?? "system-ui";
const fontWeights = Object.keys(WEIGHT) as FontWeight[];
const alignments = Object.keys(ALIGNMENTS) as TextAlignment[];
const placements = Object.keys(PLACEMENTS) as Placement[];
const segmentCounts = Array.from(
  { length: MAX_SEGMENT_COUNT + 1 },
  (_, count) => count,
);

const properties = {
  // Typography
  fontFamily: optionSignal<string>(
    storageKey("fontFamily"),
    defaultFontFamily,
    fontFamilies,
  ),
  captionSize: optionSignal<number>(
    storageKey("captionSize"),
    36,
    CAPTION_SIZES,
  ),
  finalizedSize: optionSignal<number>(
    storageKey("finalizedSize"),
    30,
    FINALIZED_SIZES,
  ),
  fontWeight: optionSignal<FontWeight>(
    storageKey("fontWeight"),
    "600",
    fontWeights,
  ),
  finalizedOpacity: numberSignal(storageKey("finalizedOpacity"), 75, 0, 100),
  textColor: colorSignal(storageKey("textColor"), "#FFFFFF"),
  backgroundColor: colorSignal(storageKey("backgroundColor"), "#000000"),

  // Layout
  textAlignment: optionSignal<TextAlignment>(
    storageKey("textAlignment"),
    "center",
    alignments,
  ),
  placement: optionSignal<Placement>(
    storageKey("placement"),
    "bottom",
    placements,
  ),
  maxWidth: numberSignal(storageKey("maxWidth"), 1200, 400, 1600),
  verticalOffset: numberSignal(storageKey("verticalOffset"), 64, 0, 160),
  horizontalOffset: numberSignal(storageKey("horizontalOffset"), 0, 0, 160),
  backgroundPadding: numberSignal(storageKey("backgroundPadding"), 20, 0, 50),
  cornerRadius: numberSignal(storageKey("cornerRadius"), 12, 0, 30),
  pagePadding: numberSignal(storageKey("pagePadding"), 96, 0, 160),

  // Visibility and timing
  finalizedSegments: optionSignal<number>(
    storageKey("finalizedSegments"),
    2,
    segmentCounts,
  ),
  lineHeight: optionSignal<number>(
    storageKey("lineHeight"),
    1.25,
    CAPTION_LINE_HEIGHTS,
  ),
  idleDelay: numberSignal(storageKey("idleDelay"), 7, 0, MAX_IDLE_DELAY),
  fadeDuration: numberSignal(
    storageKey("fadeDuration"),
    500,
    0,
    MAX_FADE_DURATION,
  ),
  textOpacity: numberSignal(storageKey("textOpacity"), 100, 0, 100),
  backgroundOpacity: numberSignal(storageKey("backgroundOpacity"), 80, 0, 100),
  textShadow: booleanSignal(storageKey("textShadow"), true),
} as const;

const actions = {
  updateFontFamily: (value: string) => properties.fontFamily.set(value),
  updateCaptionSize: (value: number) => properties.captionSize.set(value),
  updateFinalizedSize: (value: number) => properties.finalizedSize.set(value),
  updateFontWeight: (value: FontWeight) => properties.fontWeight.set(value),
  updateFinalizedOpacity: (value: number) =>
    properties.finalizedOpacity.set(value),
  updateTextColor: (value: string) => properties.textColor.set(value),
  updateBackgroundColor: (value: string) =>
    properties.backgroundColor.set(value),
  updateTextAlignment: (value: TextAlignment) =>
    properties.textAlignment.set(value),
  updatePlacement: (value: Placement) => properties.placement.set(value),
  updateMaxWidth: (value: number) => properties.maxWidth.set(value),
  updateVerticalOffset: (value: number) => properties.verticalOffset.set(value),
  updateHorizontalOffset: (value: number) =>
    properties.horizontalOffset.set(value),
  updateBackgroundPadding: (value: number) =>
    properties.backgroundPadding.set(value),
  updateCornerRadius: (value: number) => properties.cornerRadius.set(value),
  updatePagePadding: (value: number) => properties.pagePadding.set(value),
  updateFinalizedSegments: (value: number) =>
    properties.finalizedSegments.set(value),
  updateLineHeight: (value: number) => properties.lineHeight.set(value),
  updateIdleDelay: (value: number) => properties.idleDelay.set(value),
  updateFadeDuration: (value: number) => properties.fadeDuration.set(value),
  updateTextOpacity: (value: number) => properties.textOpacity.set(value),
  updateBackgroundOpacity: (value: number) =>
    properties.backgroundOpacity.set(value),
  updateTextShadow: (value: boolean) => properties.textShadow.set(value),
} as const;

/** Persisted caption appearance settings and updates. */
export const AppearanceState = {
  ...properties,
  ...actions,
} as const;
