import { signal, split, View } from "nsh";
import { Popover } from "nsh/base";
import type { StyleProp, ViewProps, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { type ColorChangeEvent, ColorPicker } from "./color-picker";
import { Typography } from "./typography";

/** Caption color field properties. */
export type ColorFieldProps = Omit<ViewProps, "children" | "style"> & {
  /** Visible field label. */
  label: string;
  /** Initial hex color when the field owns the value. */
  initialValue?: string;
  /** Current hex color; omit to let the field own it. */
  value?: string;
  /** Called with the formatted hex color. */
  onChange?: (value: string) => void;
  /** Preset swatch colors offered by the picker. */
  swatches?: string[];
  /** Native styles applied to the field wrapper. */
  style?: StyleProp<ViewStyle>;
};

/** Labeled caption color with a controlled or locally owned picker. */
export const ColorField = (props: ColorFieldProps) => {
  const [field, rest] = split(props, [
    "label",
    "initialValue",
    "value",
    "onChange",
    "swatches",
    "style",
  ]);
  const colors = useThemeColors();
  const initial = field.initialValue ?? "#FFFFFF";
  const current = signal<ColorChangeEvent>({
    value: initial,
    formatted: initial,
  });
  const color = () => field.value ?? current().value;
  const display = () => (field.value ?? current().formatted).toUpperCase();
  const change = (event: ColorChangeEvent) => {
    if (field.value === undefined) {
      current.set(event);
    }
    field.onChange?.(event.formatted);
  };

  return (
    <View
      {...rest}
      style={[{ minWidth: 0, gap: theme.spacing.xs }, field.style]}
    >
      <Typography variant="label">{field.label}</Typography>
      <Popover
        placement="bottom"
        align="start"
        offset={theme.spacing.xs}
        popupStyle={[
          {
            padding: theme.spacing.md,
            borderWidth: 1,
            borderStyle: "solid",
            borderColor: colors().borderStrong,
            borderRadius: theme.radii[12],
            backgroundColor: colors().surface,
            boxShadow: "0 12px 32px #00000040",
          },
        ]}
        trigger={
          <View
            class={`
              aria-expanded:border-[${colors().accent}]!
              aria-expanded:shadow-[0_0_0_3px_${colors().accentSoft}]!
            `}
            role="button"
            accessibilityLabel={field.label}
            accessibilityValue={{ text: display() }}
            accessibilityHint="Opens a color picker"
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
              cursor: "pointer",
            }}
            hoverStyle={{ borderColor: colors().accent }}
            focusVisibleStyle={{
              outlineWidth: 2,
              outlineStyle: "solid",
              outlineColor: colors().accentSoft,
              outlineOffset: 2,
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
                backgroundColor: color(),
              }}
            />
            <Typography
              variant="micro"
              family="mono"
              color="ink"
              style={{ flex: 1, minWidth: 0, numberOfLines: 1 }}
            >
              {display()}
            </Typography>
          </View>
        }
      >
        <ColorPicker
          value={color()}
          onChange={change}
          swatches={field.swatches}
          label={field.label}
        />
      </Popover>
    </View>
  );
};
