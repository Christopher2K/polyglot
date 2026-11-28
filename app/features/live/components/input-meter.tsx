import { View } from "nsh";
import { Typography } from "../../../components";
import { theme, useThemeColors } from "../../../styles/theme";

const segments = Array.from({ length: 16 }, (_, index) => index);

/** Static input-level meter properties. */
export type InputMeterProps = {
  /** Number of illuminated segments. */
  activeSegments?: number;
  /** Formatted input level. */
  value?: string;
};

/** Segmented microphone level readout for the session card. */
export const InputMeter = (props: InputMeterProps) => {
  const colors = useThemeColors();

  return (
    <View
      accessibilityLabel={`Microphone input level ${props.value ?? "−12 dB"}`}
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
                segment < (props.activeSegments ?? 8)
                  ? colors().live
                  : colors().border,
            }}
          />
        ))}
      </View>
      <Typography variant="micro" family="mono" color="live">
        {props.value ?? "−12 dB"}
      </Typography>
    </View>
  );
};
