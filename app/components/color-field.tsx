import { split, View } from "nsh";
import type { StyleProp, ViewProps, ViewStyle } from "nsh/types";
import type { ColorName } from "../styles/colors";
import { theme, useThemeColors } from "../styles/theme";
import { Typography } from "./typography";

/** Caption color field properties. */
export type ColorFieldProps = Omit<ViewProps, "children" | "style"> & {
  /** Visible field label. */
  label: string;
  /** Semantic color shown in the swatch. */
  color: ColorName;
  /** Design token name displayed in the field. */
  value: string;
  /** Native styles applied to the field wrapper. */
  style?: StyleProp<ViewStyle>;
};

/** Labeled caption color token with a theme-independent swatch. */
export const ColorField = (props: ColorFieldProps) => {
  const [field, rest] = split(props, ["label", "color", "value", "style"]);
  const colors = useThemeColors();

  return (
    <View
      {...rest}
      style={[{ minWidth: 0, gap: theme.spacing.xs }, field.style]}
    >
      <Typography variant="label">{field.label}</Typography>
      <View
        accessibilityLabel={`${field.label}: ${field.value}`}
        style={{
          minWidth: 0,
          height: 40,
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.xs,
          paddingHorizontal: theme.spacing.sm,
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: colors().borderStrong,
          borderRadius: theme.radii[8],
          backgroundColor: colors().surfaceSubtle,
        }}
      >
        <View
          style={{
            width: 16,
            height: 16,
            flexShrink: 0,
            borderWidth: 1,
            borderStyle: "solid",
            borderColor: colors().borderStrong,
            borderRadius: theme.radii[6],
            backgroundColor: colors()[field.color],
          }}
        />
        <Typography
          variant="micro"
          family="mono"
          color="muted"
          style={{ flex: 1, minWidth: 0, numberOfLines: 2 }}
        >
          {field.value}
        </Typography>
      </View>
    </View>
  );
};
