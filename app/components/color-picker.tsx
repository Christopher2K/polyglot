import { split, View } from "nsh";
import {
  ColorArea,
  ColorSlider,
  ColorSwatch,
  ColorField as NativeColorField,
  ColorPicker as NativeColorPicker,
} from "nsh/base";
import type { StyleProp, ViewProps, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Typography } from "./typography";

/** Preset caption colors offered when the caller supplies none. */
const presetColors = [
  "#FFFFFF",
  "#000000",
  "#F2F3F5",
  "#191B20",
  "#606672",
  "#C74828",
  "#F07B54",
  "#167451",
  "#58C99A",
  "#E8B85F",
];

/** Color change reported by the native picker. */
export type ColorChangeEvent = { value: string; formatted: string };

/** Themed color picker panel properties. */
export type ColorPickerProps = Omit<ViewProps, "children" | "style"> & {
  /** Current color, owned by the parent. */
  value: string;
  /** Called whenever the user changes the color. */
  onChange: (event: ColorChangeEvent) => void;
  /** Preset swatch colors; defaults to a caption-friendly palette. */
  swatches?: string[];
  /** Accessible name for this picker. */
  label?: string;
  /** Native styles applied to the picker container. */
  style?: StyleProp<ViewStyle>;
};

const thumbStyle = (): ViewStyle => ({
  width: 16,
  height: 16,
  borderWidth: 2,
  borderStyle: "solid",
  borderColor: "#FFFFFF",
  borderRadius: theme.radii.pill,
  boxShadow: "0 0 0 1px #00000055",
});

const trackStyle = (): ViewStyle => ({
  height: 12,
  borderRadius: theme.radii.pill,
});

/** Themed color picker built from NSH's native color-picker parts. */
export const ColorPicker = (props: ColorPickerProps) => {
  const [picker, rest] = split(props, [
    "value",
    "onChange",
    "swatches",
    "label",
    "style",
  ]);
  const colors = useThemeColors();
  const swatches = () => picker.swatches ?? presetColors;

  return (
    <View {...rest} style={[{ width: 260 }, picker.style]}>
      <NativeColorPicker
        value={picker.value}
        onChange={picker.onChange}
        style={{ width: "100%" }}
      >
        <View style={{ width: "100%", gap: theme.spacing.md }}>
          <ColorArea
            accessibilityLabel={`${picker.label ?? "Color"} saturation and brightness`}
            style={{ width: "100%", height: 150 }}
            panelStyle={{ borderRadius: theme.radii[8] }}
            thumbStyle={thumbStyle()}
            fillThumb
          />
          <View style={{ width: "100%", gap: theme.spacing.sm }}>
            <ColorSlider
              channel="hue"
              accessibilityLabel={`${picker.label ?? "Color"} hue`}
              style={{ width: "100%", height: 20, paddingHorizontal: 10 }}
              trackStyle={trackStyle()}
              thumbStyle={thumbStyle()}
              fillThumb
            />
            <ColorSlider
              channel="alpha"
              accessibilityLabel={`${picker.label ?? "Color"} opacity`}
              checkerboardColor={colors().border}
              style={{ width: "100%", height: 20, paddingHorizontal: 10 }}
              trackStyle={trackStyle()}
              thumbStyle={thumbStyle()}
              fillThumb
            />
          </View>
          <View
            style={{
              width: "100%",
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.sm,
            }}
          >
            <ColorSwatch
              accessibilityLabel={`${picker.label ?? "Color"} preview`}
              checkerboardColor={colors().border}
              style={{
                width: 36,
                height: 36,
                flexShrink: 0,
                borderWidth: 1,
                borderStyle: "solid",
                borderColor: colors().borderStrong,
                borderRadius: theme.radii[8],
              }}
            />
            <NativeColorField
              format="hex"
              placeholder="Hex color"
              accessibilityLabel={`${picker.label ?? "Color"} hex value`}
              class={`h-9 text-[13px] text-[${colors().ink}] placeholder:text-[${colors().faint}]`}
              style={{
                flex: 1,
                minWidth: 0,
                height: 36,
                paddingHorizontal: theme.spacing.sm,
                borderWidth: 1,
                borderStyle: "solid",
                borderColor: colors().borderStrong,
                borderRadius: theme.radii[8],
                backgroundColor: colors().surfaceSubtle,
              }}
              focusVisibleStyle={[
                {
                  borderColor: colors().accent,
                  outlineWidth: 2,
                  outlineStyle: "solid",
                  outlineColor: colors().accentSoft,
                },
              ]}
            />
          </View>
          <View style={{ width: "100%", gap: theme.spacing.xs }}>
            <Typography variant="overline">Presets</Typography>
            <View
              style={{
                width: "100%",
                flexDirection: "row",
                flexWrap: "wrap",
                gap: theme.spacing.xs,
              }}
            >
              {swatches().map((color) => (
                <ColorSwatch
                  color={color}
                  accessibilityLabel={`Preset ${color}`}
                  style={{
                    width: 24,
                    height: 24,
                    borderWidth: 2,
                    borderStyle: "solid",
                    borderColor: colors().border,
                    borderRadius: theme.radii[6],
                  }}
                  selectedStyle={{ borderColor: colors().accent }}
                />
              ))}
            </View>
          </View>
        </View>
      </NativeColorPicker>
    </View>
  );
};
