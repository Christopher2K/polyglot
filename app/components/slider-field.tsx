import { split, View } from "nsh";
import { Slider, type SliderProps } from "nsh/base";
import type { StyleProp, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Typography } from "./typography";

/** Labeled slider field properties. */
export type SliderFieldProps = Omit<
  SliderProps,
  "accessibilityLabel" | "children" | "style"
> & {
  /** Visible and accessible field label. */
  label: string;
  /** Formatted current value shown beside the label. */
  valueLabel: string;
  /** Native styles applied to the field wrapper. */
  style?: StyleProp<ViewStyle>;
};

/** Compact numeric slider using the controller's semantic colors. */
export const SliderField = (props: SliderFieldProps) => {
  const [field, slider] = split(props, ["label", "valueLabel", "style"]);
  const colors = useThemeColors();

  return (
    <View style={[{ minWidth: 0, gap: theme.spacing.xs }, field.style]}>
      <View
        style={{
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: theme.spacing.xs,
        }}
      >
        <Typography variant="label" style={{ flex: 1, minWidth: 0 }}>
          {field.label}
        </Typography>
        <Typography variant="micro" family="mono" color="muted">
          {field.valueLabel}
        </Typography>
      </View>
      <Slider
        {...slider}
        accessibilityLabel={field.label}
        style={{ width: "100%", height: 16 }}
        trackStyle={[
          { height: 16, justifyContent: "center" },
          slider.trackStyle,
        ]}
        indicatorStyle={[
          {
            height: 3,
            borderRadius: theme.radii.pill,
            backgroundColor: colors().borderStrong,
          },
          slider.indicatorStyle,
        ]}
        rangeStyle={[
          {
            borderRadius: theme.radii.pill,
            backgroundColor: colors().accent,
          },
          slider.rangeStyle,
        ]}
        thumbStyle={[
          {
            width: 12,
            height: 12,
            borderWidth: 2,
            borderStyle: "solid",
            borderColor: colors().accent,
            borderRadius: theme.radii.pill,
            backgroundColor: colors().surface,
          },
          slider.thumbStyle,
        ]}
      />
    </View>
  );
};
