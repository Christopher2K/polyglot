/** Layout spacing in points, mirrored from the Polyglot Doop tokens. */
export const spacing = {
  4: 4,
  8: 8,
  12: 12,
  16: 16,
  20: 20,
  24: 24,
  32: 32,
  40: 40,
  48: 48,
} as const;

/** Layout spacing token name. */
export type SpacingName = keyof typeof spacing;
