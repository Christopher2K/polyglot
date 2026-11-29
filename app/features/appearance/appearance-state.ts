import {
  booleanSignal,
  colorSignal,
  numberSignal,
  optionSignal,
} from "@app/utils/synced-signal";
import { batch } from "nsh";
import {
  ALIGNMENTS,
  CAPTION_FONT_FAMILIES,
  CAPTION_LINE_HEIGHTS,
  CAPTION_SIZES,
  DEFAULT_CAPTION_FONT_FAMILY,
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

const fontWeights = Object.keys(WEIGHT) as FontWeight[];
const alignments = Object.keys(ALIGNMENTS) as TextAlignment[];
const placements = Object.keys(PLACEMENTS) as Placement[];
const segmentCounts = Array.from(
  { length: MAX_SEGMENT_COUNT + 1 },
  (_, count) => count,
);

/** Persisted caption appearance values. */
export type AppearanceValues = {
  /** Caption font family name; defaults to the bundled font. */
  fontFamily: string;
  /** Partial caption size in px. */
  captionSize: number;
  /** Finalized caption size in px. */
  finalizedSize: number;
  /** Partial caption font weight. */
  fontWeight: FontWeight;
  /** Finalized text opacity in percent. */
  finalizedOpacity: number;
  /** Caption text color. */
  textColor: string;
  /** Caption background color. */
  backgroundColor: string;
  /** Caption text alignment. */
  textAlignment: TextAlignment;
  /** Caption placement. */
  placement: Placement;
  /** Maximum caption width in px. */
  maxWidth: number;
  /** Vertical offset in px. */
  verticalOffset: number;
  /** Horizontal offset in px. */
  horizontalOffset: number;
  /** Background padding in px. */
  backgroundPadding: number;
  /** Background corner radius in px. */
  cornerRadius: number;
  /** Horizontal page padding in px. */
  pagePadding: number;
  /** Finalized segments shown. */
  finalizedSegments: number;
  /** Line-height multiple. */
  lineHeight: number;
  /** Idle delay in seconds. */
  idleDelay: number;
  /** Fade duration in milliseconds. */
  fadeDuration: number;
  /** Partial text opacity in percent. */
  textOpacity: number;
  /** Background opacity in percent. */
  backgroundOpacity: number;
  /** Whether caption text uses a shadow. */
  textShadow: boolean;
};

/** Curated default caption appearance. */
export const DEFAULT_APPEARANCE: AppearanceValues = {
  fontFamily: DEFAULT_CAPTION_FONT_FAMILY,
  captionSize: 36,
  finalizedSize: 30,
  fontWeight: "600",
  finalizedOpacity: 75,
  textColor: "#FFFFFF",
  backgroundColor: "#000000",
  textAlignment: "center",
  placement: "bottom",
  maxWidth: 1200,
  verticalOffset: 64,
  horizontalOffset: 0,
  backgroundPadding: 20,
  cornerRadius: 12,
  pagePadding: 96,
  finalizedSegments: 2,
  lineHeight: 1.25,
  idleDelay: 7,
  fadeDuration: 500,
  textOpacity: 100,
  backgroundOpacity: 80,
  textShadow: true,
};

const properties = {
  // Typography
  fontFamily: optionSignal<string>(
    storageKey("fontFamily"),
    DEFAULT_APPEARANCE.fontFamily,
    CAPTION_FONT_FAMILIES,
  ),
  captionSize: optionSignal<number>(
    storageKey("captionSize"),
    DEFAULT_APPEARANCE.captionSize,
    CAPTION_SIZES,
  ),
  finalizedSize: optionSignal<number>(
    storageKey("finalizedSize"),
    DEFAULT_APPEARANCE.finalizedSize,
    FINALIZED_SIZES,
  ),
  fontWeight: optionSignal<FontWeight>(
    storageKey("fontWeight"),
    DEFAULT_APPEARANCE.fontWeight,
    fontWeights,
  ),
  finalizedOpacity: numberSignal(
    storageKey("finalizedOpacity"),
    DEFAULT_APPEARANCE.finalizedOpacity,
    0,
    100,
  ),
  textColor: colorSignal(storageKey("textColor"), DEFAULT_APPEARANCE.textColor),
  backgroundColor: colorSignal(
    storageKey("backgroundColor"),
    DEFAULT_APPEARANCE.backgroundColor,
  ),

  // Layout
  textAlignment: optionSignal<TextAlignment>(
    storageKey("textAlignment"),
    DEFAULT_APPEARANCE.textAlignment,
    alignments,
  ),
  placement: optionSignal<Placement>(
    storageKey("placement"),
    DEFAULT_APPEARANCE.placement,
    placements,
  ),
  maxWidth: numberSignal(
    storageKey("maxWidth"),
    DEFAULT_APPEARANCE.maxWidth,
    400,
    1600,
  ),
  verticalOffset: numberSignal(
    storageKey("verticalOffset"),
    DEFAULT_APPEARANCE.verticalOffset,
    0,
    160,
  ),
  horizontalOffset: numberSignal(
    storageKey("horizontalOffset"),
    DEFAULT_APPEARANCE.horizontalOffset,
    0,
    160,
  ),
  backgroundPadding: numberSignal(
    storageKey("backgroundPadding"),
    DEFAULT_APPEARANCE.backgroundPadding,
    0,
    50,
  ),
  cornerRadius: numberSignal(
    storageKey("cornerRadius"),
    DEFAULT_APPEARANCE.cornerRadius,
    0,
    30,
  ),
  pagePadding: numberSignal(
    storageKey("pagePadding"),
    DEFAULT_APPEARANCE.pagePadding,
    0,
    160,
  ),

  // Visibility and timing
  finalizedSegments: optionSignal<number>(
    storageKey("finalizedSegments"),
    DEFAULT_APPEARANCE.finalizedSegments,
    segmentCounts,
  ),
  lineHeight: optionSignal<number>(
    storageKey("lineHeight"),
    DEFAULT_APPEARANCE.lineHeight,
    CAPTION_LINE_HEIGHTS,
  ),
  idleDelay: numberSignal(
    storageKey("idleDelay"),
    DEFAULT_APPEARANCE.idleDelay,
    0,
    MAX_IDLE_DELAY,
  ),
  fadeDuration: numberSignal(
    storageKey("fadeDuration"),
    DEFAULT_APPEARANCE.fadeDuration,
    0,
    MAX_FADE_DURATION,
  ),
  textOpacity: numberSignal(
    storageKey("textOpacity"),
    DEFAULT_APPEARANCE.textOpacity,
    0,
    100,
  ),
  backgroundOpacity: numberSignal(
    storageKey("backgroundOpacity"),
    DEFAULT_APPEARANCE.backgroundOpacity,
    0,
    100,
  ),
  textShadow: booleanSignal(
    storageKey("textShadow"),
    DEFAULT_APPEARANCE.textShadow,
  ),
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
  resetAppearance: () =>
    batch(() => {
      properties.fontFamily.set(DEFAULT_APPEARANCE.fontFamily);
      properties.captionSize.set(DEFAULT_APPEARANCE.captionSize);
      properties.finalizedSize.set(DEFAULT_APPEARANCE.finalizedSize);
      properties.fontWeight.set(DEFAULT_APPEARANCE.fontWeight);
      properties.finalizedOpacity.set(DEFAULT_APPEARANCE.finalizedOpacity);
      properties.textColor.set(DEFAULT_APPEARANCE.textColor);
      properties.backgroundColor.set(DEFAULT_APPEARANCE.backgroundColor);
      properties.textAlignment.set(DEFAULT_APPEARANCE.textAlignment);
      properties.placement.set(DEFAULT_APPEARANCE.placement);
      properties.maxWidth.set(DEFAULT_APPEARANCE.maxWidth);
      properties.verticalOffset.set(DEFAULT_APPEARANCE.verticalOffset);
      properties.horizontalOffset.set(DEFAULT_APPEARANCE.horizontalOffset);
      properties.backgroundPadding.set(DEFAULT_APPEARANCE.backgroundPadding);
      properties.cornerRadius.set(DEFAULT_APPEARANCE.cornerRadius);
      properties.pagePadding.set(DEFAULT_APPEARANCE.pagePadding);
      properties.finalizedSegments.set(DEFAULT_APPEARANCE.finalizedSegments);
      properties.lineHeight.set(DEFAULT_APPEARANCE.lineHeight);
      properties.idleDelay.set(DEFAULT_APPEARANCE.idleDelay);
      properties.fadeDuration.set(DEFAULT_APPEARANCE.fadeDuration);
      properties.textOpacity.set(DEFAULT_APPEARANCE.textOpacity);
      properties.backgroundOpacity.set(DEFAULT_APPEARANCE.backgroundOpacity);
      properties.textShadow.set(DEFAULT_APPEARANCE.textShadow);
    }),
} as const;

/** Persisted caption appearance settings and updates. */
export const AppearanceState = {
  ...properties,
  ...actions,
} as const;
