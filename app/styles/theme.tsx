import { colorScheme, computed } from "nsh";
import { colors } from "./colors";
import { radii } from "./radii";
import { spacing } from "./spacing";
import {
  fontFamilies,
  fontSizes,
  fontWeights,
  letterSpacings,
  lineHeights,
  typographyVariants,
} from "./typography";

/** Shared Polyglot controller design tokens. */
export const theme = {
  colors,
  radii,
  spacing,
  typography: {
    fontFamilies,
    fontSizes,
    fontWeights,
    letterSpacings,
    lineHeights,
    variants: typographyVariants,
  },
} as const;

export const useThemeColors = () => computed(() => theme.colors[colorScheme()]);

/** Shared controller theme. */
export type Theme = typeof theme;
