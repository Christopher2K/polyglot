import { split, View } from "nsh";
import type { StyleProp, ViewProps, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import type { TypographyColorName } from "../styles/typography";
import { Typography } from "./typography";

/** Status badge treatment. */
export type BadgeTone = "live" | "neutral" | "warning" | "accent";

/** Status badge properties. */
export type BadgeProps = Omit<ViewProps, "style" | "children"> & {
  /** Status text. */
  label: string;
  /** Semantic treatment; defaults to live. */
  tone?: BadgeTone;
  /** Whether to show the status dot. */
  dot?: boolean;
  /** Native styles applied after the variant. */
  style?: StyleProp<ViewStyle>;
};

/** Compact status with a textual label and optional dot. */
export const Badge = (props: BadgeProps) => {
  const [badge, rest] = split(props, ["label", "tone", "dot", "style"]);
  const colors = useThemeColors();

  const backgroundColor = () => {
    switch (badge.tone ?? "live") {
      case "live":
        return colors().liveSoft;
      case "warning":
        return colors().warningSoft;
      case "accent":
        return colors().accentSoft;
      case "neutral":
        return colors().surfaceSubtle;
    }
  };
  const foregroundColor = (): TypographyColorName => {
    switch (badge.tone ?? "live") {
      case "live":
        return "live";
      case "warning":
        return "warning";
      case "accent":
        return "accent";
      case "neutral":
        return "muted";
    }
  };

  return (
    <View
      {...rest}
      style={[
        {
          height: 32,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: theme.spacing.xs,
          paddingHorizontal: theme.spacing.sm,
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: colors().border,
          borderRadius: theme.radii.pill,
          backgroundColor: backgroundColor(),
        },
        badge.style,
      ]}
    >
      {(badge.dot ?? true) && (
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: theme.radii.pill,
            backgroundColor: colors()[foregroundColor()],
          }}
        />
      )}
      <Typography color={foregroundColor()} variant="label" weight="semibold">
        {badge.label}
      </Typography>
    </View>
  );
};
