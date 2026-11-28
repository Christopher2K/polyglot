import { colorScheme, Image, split } from "nsh";
import type { ImageProps, ImageStyle, StyleProp } from "nsh/types";
import brandLogoLight from "../assets/brand-logo.png";
import brandLogoDark from "../assets/brand-logo-dark.png";

const logos = {
  light: brandLogoLight,
  dark: brandLogoDark,
} as const;

/** Logo color variant matching the controller theme. */
export type LogoVariant = keyof typeof logos;

/** Logo component properties. */
export type LogoProps = Omit<ImageProps, "src" | "style"> & {
  /** Logo width and height in points; defaults to 32. */
  size?: number;
  /** Color variant; defaults to the system color scheme. */
  variant?: LogoVariant;
  /** Native image styles, applied after the logo size. */
  style?: StyleProp<ImageStyle>;
};

/** Polyglot brand mark exported from the Doop sidebar. */
export const Logo = (props: LogoProps) => {
  const [logo, rest] = split(props, ["size", "variant", "style"]);
  const size = logo.size ?? 32;

  return (
    <Image
      accessibilityLabel="Polyglot"
      {...rest}
      src={logos[logo.variant ?? colorScheme()]}
      style={[{ width: size, height: size }, logo.style]}
    />
  );
};
