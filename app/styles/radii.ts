/** Corner radii in points, mirrored from the Polyglot Doop tokens. */
export const radii = {
  6: 6,
  8: 8,
  10: 10,
  12: 12,
  16: 16,
  pill: 999,
} as const;

/** Corner radius token name. */
export type RadiusName = keyof typeof radii;
