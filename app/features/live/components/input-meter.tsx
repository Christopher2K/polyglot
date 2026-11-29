import { Typography } from "@app/components";
import { theme, useThemeColors } from "@app/styles/theme";
import { View } from "nsh";

/** Segments the meter is drawn with. */
const SEGMENTS = 16;

/** The quietest level the meter reports, matching the Rust floor. */
const FLOOR_DB = -60;

const segments = Array.from({ length: SEGMENTS }, (_, index) => index);

/** Input-level meter properties. */
export type InputMeterProps = {
  /** Input level in dBFS (`-60…0`), or `null` while no meter runs. */
  levelDb?: number | null;
};

/** Illuminated segments for `levelDb`. */
const litSegments = (levelDb: number | null) =>
  levelDb === null
    ? 0
    : Math.round(((levelDb - FLOOR_DB) / -FLOOR_DB) * SEGMENTS);

/** The meter's readout: whole dBFS, or −∞ with no stream. */
const readout = (levelDb: number | null) => {
  if (levelDb === null) return "−∞ dB";
  const rounded = Math.round(levelDb);
  return `${rounded < 0 ? `−${-rounded}` : rounded} dB`;
};

/** Segmented microphone level readout for the session card. */
export const InputMeter = (props: InputMeterProps) => {
  const colors = useThemeColors();

  return (
    <View
      accessibilityLabel={`Microphone input level ${readout(props.levelDb ?? null)}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.xs,
        paddingHorizontal: 2,
      }}
    >
      <Typography variant="micro">INPUT</Typography>
      <View
        style={{
          flex: 1,
          height: 12,
          flexDirection: "row",
          alignItems: "center",
          gap: 3,
        }}
      >
        {segments.map((segment) => (
          <View
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              backgroundColor:
                segment < litSegments(props.levelDb ?? null)
                  ? colors().live
                  : colors().border,
            }}
          />
        ))}
      </View>
      <Typography variant="micro" family="mono" color="live">
        {readout(props.levelDb ?? null)}
      </Typography>
    </View>
  );
};
