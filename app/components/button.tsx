import { split } from "nsh";
import {
  Button as NativeButton,
  type ButtonProps as NativeButtonProps,
} from "nsh/base";
import type { StyleProp, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import type { TypographyColorName } from "../styles/typography";
import { Icon, type IconName } from "./icon";
import { Typography } from "./typography";

/** Visual button treatment. */
export type ButtonTone = "primary" | "secondary" | "ghost" | "danger";

/** Button dimensions. */
export type ButtonSize = "sm" | "md";

/** Shared action button properties. */
export type ButtonProps = Omit<NativeButtonProps, "style" | "children"> & {
  /** Visual treatment; defaults to primary. */
  tone?: ButtonTone;
  /** Control height; defaults to medium. */
  size?: ButtonSize;
  /** Visible action label. */
  label?: string;
  /** Optional Phosphor icon before the label. */
  icon?: IconName;
  /** Native styles applied after the variant. */
  style?: StyleProp<ViewStyle>;
  /** Optional custom content after the label. */
  children?: NativeButtonProps["children"];
};

const sizeStyles = {
  sm: { height: 32, paddingHorizontal: theme.spacing.sm },
  md: { height: 40, paddingHorizontal: theme.spacing.md },
} as const;

/** Themed action using the controller's semantic colors. */
export const Button = (props: ButtonProps) => {
  const [button, rest] = split(props, [
    "tone",
    "size",
    "label",
    "icon",
    "children",
    "style",
    "hoverStyle",
    "activeStyle",
    "focusVisibleStyle",
    "disabledStyle",
  ]);
  const colors = useThemeColors();

  const backgroundColor = () => {
    switch (button.tone ?? "primary") {
      case "primary":
        return colors().accent;
      case "secondary":
        return colors().surface;
      case "danger":
        return colors().danger;
      case "ghost":
        return colors().transparent;
    }
  };
  const borderColor = () => {
    switch (button.tone ?? "primary") {
      case "primary":
        return colors().accent;
      case "secondary":
        return colors().borderStrong;
      case "danger":
        return colors().danger;
      case "ghost":
        return colors().transparent;
    }
  };
  const foregroundColor = (): TypographyColorName => {
    switch (button.tone ?? "primary") {
      case "primary":
      case "danger":
        return "onAccent";
      case "secondary":
        return "ink";
      case "ghost":
        return "muted";
    }
  };
  const iconColor = () => {
    const color = foregroundColor();
    return colors()[color];
  };

  return (
    <NativeButton
      {...rest}
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: theme.spacing.xs,
          borderWidth: 1,
          borderStyle: "solid",
          borderRadius: theme.radii[8],
          backgroundColor: backgroundColor(),
          borderColor: borderColor(),
          cursor: "pointer",
        },
        sizeStyles[button.size ?? "md"],
        button.style,
      ]}
      hoverStyle={[
        {
          backgroundColor:
            button.tone === "secondary" || button.tone === "ghost"
              ? colors().surfaceHover
              : button.tone === "danger"
                ? colors().danger
                : colors().accentHover,
        },
        button.hoverStyle,
      ]}
      activeStyle={[{ opacity: 0.85 }, button.activeStyle]}
      focusVisibleStyle={[
        {
          outlineWidth: 2,
          outlineStyle: "solid",
          outlineColor: colors().accent,
          outlineOffset: 2,
        },
        button.focusVisibleStyle,
      ]}
      disabledStyle={[
        { opacity: 0.5, cursor: "not-allowed" },
        button.disabledStyle,
      ]}
    >
      {button.icon && (
        <Icon name={button.icon} size={16} style={{ tintColor: iconColor() }} />
      )}
      {button.label && (
        <Typography
          color={foregroundColor()}
          weight="semibold"
          style={{
            fontSize:
              button.size === "sm"
                ? theme.typography.fontSizes[12]
                : theme.typography.fontSizes[13],
          }}
        >
          {button.label}
        </Typography>
      )}
      {button.children}
    </NativeButton>
  );
};

/** Icon-only action properties. */
export type IconButtonProps = Omit<
  ButtonProps,
  "label" | "children" | "icon"
> & {
  /** Phosphor icon to display. */
  icon: IconName;
  /** Accessible action name. */
  label: string;
};

/** Compact square action with an accessible label. */
export const IconButton = (props: IconButtonProps) => {
  const [iconButton, rest] = split(props, ["icon", "label", "style"]);

  return (
    <Button
      {...rest}
      icon={iconButton.icon}
      accessibilityLabel={iconButton.label}
      style={[{ width: 40, paddingHorizontal: 0 }, iconButton.style]}
    />
  );
};
