import type { TextStyle } from "nsh/types";
import geistFont from "../assets/Geist.ttf";
import jetBrainsMonoFont from "../assets/JetBrainsMono.ttf";
import type { ColorName } from "./colors";

/** Locally bundled controller and caption font families. */
export const fontFamilies = {
  sans: geistFont,
  mono: jetBrainsMonoFont,
} as const;

/** Font family token name. */
export type FontFamilyName = keyof typeof fontFamilies;

/** Controller font weights. */
export const fontWeights = {
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
} as const;

/** Font weight token name. */
export type FontWeightName = keyof typeof fontWeights;

/** Font sizes in points. */
export const fontSizes = {
  10: 10,
  11: 11,
  12: 12,
  13: 13,
  14: 14,
  16: 16,
  20: 20,
  24: 24,
  32: 32,
} as const;

/** Font size token name. */
export type FontSizeName = keyof typeof fontSizes;

/** Line-height multiples of the font size. */
export const lineHeights = {
  display: 1.1,
  tight: 1.2,
  caption: 1.25,
  compact: 1.4,
  body: 1.45,
  transcript: 1.55,
} as const;

/** Line-height token name. */
export type LineHeightName = keyof typeof lineHeights;

/** Letter-spacing ratios in ems; multiply by font size for points. */
export const letterSpacings = {
  display: -0.04,
  title: -0.02,
  brand: -0.03,
  label: 0.08,
} as const;

/** Letter-spacing token name. */
export type LetterSpacingName = keyof typeof letterSpacings;

/** Semantic text colors used by the controller. */
export type TypographyColorName = Extract<
  ColorName,
  | "ink"
  | "muted"
  | "faint"
  | "accent"
  | "live"
  | "warning"
  | "danger"
  | "onAccent"
  | "captionText"
>;

/** Semantic text style with a theme-independent color role. */
export type TypographyVariant = {
  color: TypographyColorName;
  style: Omit<TextStyle, "color">;
};

/** Semantic controller text styles mirrored from Doop. */
export const typographyVariants = {
  display: {
    color: "ink",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[32],
      fontWeight: fontWeights.semibold,
      lineHeight: fontSizes[32] * lineHeights.display,
      letterSpacing: fontSizes[32] * letterSpacings.display,
    },
  },
  title: {
    color: "ink",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[20],
      fontWeight: fontWeights.semibold,
      lineHeight: fontSizes[20] * lineHeights.tight,
      letterSpacing: fontSizes[20] * letterSpacings.title,
    },
  },
  brandTitle: {
    color: "ink",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[20],
      fontWeight: fontWeights.semibold,
      letterSpacing: fontSizes[20] * letterSpacings.brand,
    },
  },
  pageTitle: {
    color: "ink",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[16],
      fontWeight: fontWeights.semibold,
      lineHeight: fontSizes[16] * lineHeights.tight,
    },
  },
  sectionTitle: {
    color: "ink",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[14],
      fontWeight: fontWeights.semibold,
      lineHeight: fontSizes[14] * lineHeights.tight,
    },
  },
  itemTitle: {
    color: "ink",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[13],
      fontWeight: fontWeights.medium,
      lineHeight: fontSizes[13] * lineHeights.tight,
    },
  },
  bodyLarge: {
    color: "ink",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[14],
      fontWeight: fontWeights.regular,
      lineHeight: fontSizes[14] * lineHeights.transcript,
    },
  },
  body: {
    color: "ink",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[13],
      fontWeight: fontWeights.regular,
      lineHeight: fontSizes[13] * lineHeights.body,
    },
  },
  label: {
    color: "muted",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[12],
      fontWeight: fontWeights.medium,
      lineHeight: fontSizes[12] * lineHeights.body,
    },
  },
  description: {
    color: "muted",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[12],
      fontWeight: fontWeights.regular,
      lineHeight: fontSizes[12] * lineHeights.body,
    },
  },
  caption: {
    color: "muted",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[11],
      fontWeight: fontWeights.regular,
      lineHeight: fontSizes[11] * lineHeights.body,
    },
  },
  micro: {
    color: "faint",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[10],
      fontWeight: fontWeights.regular,
      lineHeight: fontSizes[10] * lineHeights.body,
    },
  },
  overline: {
    color: "faint",
    style: {
      fontFamily: fontFamilies.sans,
      fontSize: fontSizes[10],
      fontWeight: fontWeights.semibold,
      lineHeight: fontSizes[10] * lineHeights.body,
      letterSpacing: fontSizes[10] * letterSpacings.label,
      textTransform: "uppercase",
    },
  },
} as const satisfies Record<string, TypographyVariant>;

/** Semantic typography variant name. */
export type TypographyVariantName = keyof typeof typographyVariants;
