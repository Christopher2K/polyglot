/** Layout spacing in points, mirrored from the Polyglot Doop tokens. */
export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  xxxxl: 48,
} as const;

/** Layout spacing token name. */
export type SpacingName = keyof typeof spacing;
