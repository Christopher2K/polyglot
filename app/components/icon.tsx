import arrowSquareOutIcon from "@phosphor-icons/core/regular/arrow-square-out.svg";
import broadcastIcon from "@phosphor-icons/core/regular/broadcast.svg";
import caretDownIcon from "@phosphor-icons/core/regular/caret-down.svg";
import eyeIcon from "@phosphor-icons/core/regular/eye.svg";
import eyeSlashIcon from "@phosphor-icons/core/regular/eye-slash.svg";
import gearSixIcon from "@phosphor-icons/core/regular/gear-six.svg";
import lockSimpleIcon from "@phosphor-icons/core/regular/lock-simple.svg";
import microphoneIcon from "@phosphor-icons/core/regular/microphone.svg";
import moonIcon from "@phosphor-icons/core/regular/moon.svg";
import paletteIcon from "@phosphor-icons/core/regular/palette.svg";
import playIcon from "@phosphor-icons/core/regular/play.svg";
import stopIcon from "@phosphor-icons/core/regular/stop.svg";
import sunIcon from "@phosphor-icons/core/regular/sun.svg";
import translateIcon from "@phosphor-icons/core/regular/translate.svg";
import warningCircleIcon from "@phosphor-icons/core/regular/warning-circle.svg";
import xIcon from "@phosphor-icons/core/regular/x.svg";
import { Image, split } from "nsh";
import type { ImageProps, ImageStyle, StyleProp } from "nsh/types";

/** Phosphor icons used by the Doop controller designs. */
export const icons = {
  "arrow-square-out": arrowSquareOutIcon,
  broadcast: broadcastIcon,
  "caret-down": caretDownIcon,
  eye: eyeIcon,
  "eye-slash": eyeSlashIcon,
  "gear-six": gearSixIcon,
  "lock-simple": lockSimpleIcon,
  microphone: microphoneIcon,
  moon: moonIcon,
  palette: paletteIcon,
  play: playIcon,
  stop: stopIcon,
  sun: sunIcon,
  translate: translateIcon,
  "warning-circle": warningCircleIcon,
  x: xIcon,
} as const;

/** Available Phosphor icon names. */
export type IconName = keyof typeof icons;

/** Icon component properties. */
export type IconProps = Omit<ImageProps, "src" | "style"> & {
  /** Phosphor icon to render. */
  name: IconName;
  /** Icon width and height in points; defaults to 20. */
  size?: number;
  /** Native image styles, applied after the icon size. */
  style?: StyleProp<ImageStyle>;
};

/** Centralized renderer for the controller's Phosphor icons. */
export const Icon = (props: IconProps) => {
  const [icon, rest] = split(props, ["name", "size", "style"]);
  const size = icon.size ?? 20;

  return (
    <Image
      {...rest}
      src={icons[icon.name]}
      style={[{ width: size, height: size }, icon.style]}
    />
  );
};
