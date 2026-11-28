import { signal, split, View } from "nsh";
import { Switch, type SwitchProps } from "nsh/base";
import type { StyleProp, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Typography } from "./typography";

/** Labeled toggle row properties. */
export type ToggleRowProps = Omit<
  SwitchProps,
  "accessibilityLabel" | "checked" | "children" | "onChange" | "style"
> & {
  /** Visible setting name. */
  title: string;
  /** Short explanation of the setting. */
  description: string;
  /** Initial mock value for the UI-only control. */
  initiallyChecked?: boolean;
  /** Native styles applied to the row. */
  style?: StyleProp<ViewStyle>;
};

/** Setting row with an interactive, locally controlled toggle. */
export const ToggleRow = (props: ToggleRowProps) => {
  const [row, toggle] = split(props, [
    "title",
    "description",
    "initiallyChecked",
    "style",
  ]);
  const checked = signal(row.initiallyChecked ?? true);
  const colors = useThemeColors();

  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: theme.spacing.sm,
          paddingVertical: theme.spacing.xxs,
        },
        row.style,
      ]}
    >
      <View style={{ flex: 1, minWidth: 0, gap: theme.spacing.xxs }}>
        <Typography variant="label" color="ink">
          {row.title}
        </Typography>
        <Typography variant="micro">{row.description}</Typography>
      </View>
      <Switch
        {...toggle}
        accessibilityLabel={row.title}
        checked={checked()}
        onChange={(event) => checked.set(event.checked)}
        style={{ width: 40, height: 24, flexShrink: 0 }}
        trackStyle={[
          {
            width: 40,
            height: 24,
            padding: theme.spacing.xxs,
            borderRadius: theme.radii.pill,
          },
          toggle.trackStyle,
        ]}
        trackClass={`transition-colors bg-[${colors().surfaceHover}] checked:bg-[${colors().accent}] ${toggle.trackClass ?? ""}`}
        thumbStyle={[
          {
            width: 16,
            height: 16,
            borderRadius: theme.radii.pill,
            backgroundColor: colors().surface,
          },
          toggle.thumbStyle,
        ]}
        thumbClass={`transition-transform checked:translate-x-[${theme.spacing.md}px] ${toggle.thumbClass ?? ""}`}
      />
    </View>
  );
};
