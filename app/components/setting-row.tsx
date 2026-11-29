import { split, View } from "nsh";
import type { StyleProp, ViewProps, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Typography } from "./typography";

/** Labeled setting row properties. */
export type SettingRowProps = Omit<ViewProps, "children" | "style"> & {
  /** Visible setting name. */
  title: string;
  /** Short explanation of the setting. */
  description: string;
  /** Trailing badges, buttons, or controls. */
  children?: ViewProps["children"];
  /** Native styles applied after the row defaults. */
  style?: StyleProp<ViewStyle>;
};

/** Shared setting row with explanatory copy and trailing actions. */
export const SettingRow = (props: SettingRowProps) => {
  const [row, rest] = split(props, [
    "title",
    "description",
    "children",
    "style",
  ]);
  const colors = useThemeColors();

  return (
    <View
      {...rest}
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: theme.spacing.xl,
          paddingVertical: theme.spacing.md,
          borderBottomWidth: 1,
          borderStyle: "solid",
          borderColor: colors().border,
        },
        row.style,
      ]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Typography variant="itemTitle" style={{ numberOfLines: 1 }}>
          {row.title}
        </Typography>
        <Typography
          variant="description"
          style={{ marginTop: theme.spacing.xxs, numberOfLines: 2 }}
        >
          {row.description}
        </Typography>
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.xs,
          flexShrink: 0,
        }}
      >
        {row.children}
      </View>
    </View>
  );
};
