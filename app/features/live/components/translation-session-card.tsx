import { Badge, Icon, SelectField, Typography } from "@app/components";
import { theme, useThemeColors } from "@app/styles/theme";
import { effect, View } from "nsh";
import { Audio } from "polyglot-native";
import {
  AVAILABLE_LANGUAGES,
  type LanguageCode,
  LiveState,
} from "../live-state";
import { InputMeter } from "./input-meter";

/** How often the meter reads the level the Rust capture publishes. */
const LEVEL_POLL_MS = 100;

const microphones = Audio.getAudioDevices().map((device) => {
  return {
    value: device.id,
    title: device.name,
  };
});

const languages = Object.entries(AVAILABLE_LANGUAGES).map(([value, title]) => {
  return {
    value,
    title,
  };
});

/** Active-session microphone and language controls with static preview values. */
export const TranslationSessionCard = () => {
  const colors = useThemeColors();

  // Meter the selected device while this screen is up. Leaving the screen or
  // switching device stops the stream; a live session will take over the same
  // capture instead of opening a second one.
  effect(() => {
    const device = LiveState.selectedAudioInput();
    if (!device) return;

    try {
      Audio.startInputMonitor(device.id);
    } catch {
      // Busy, unplugged, or not permitted: the meter stays at silence.
      return;
    }

    const timer = setInterval(() => {
      const level = Audio.getInputLevel();
      LiveState.updateInputLevel(level === null ? null : Math.round(level));
    }, LEVEL_POLL_MS);

    return () => {
      clearInterval(timer);
      Audio.stopInputMonitor();
      LiveState.updateInputLevel(null);
    };
  });

  return (
    <View
      testID="translation-session-card"
      style={{
        paddingHorizontal: theme.spacing.xl,
        paddingVertical: theme.spacing.lg,
        borderWidth: 1,
        borderStyle: "solid",
        borderColor: colors().border,
        borderRadius: theme.radii[12],
        backgroundColor: colors().surface,
        width: "100%",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: theme.spacing.lg,
          marginBottom: theme.spacing.sm,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: theme.spacing.sm,
          }}
        >
          <Icon
            name="microphone"
            size={22}
            style={{ tintColor: colors().accent, marginTop: 2 }}
          />
          <View>
            <Typography
              variant="overline"
              color="accent"
              weight="bold"
              style={{ marginBottom: 5 }}
            >
              Translation session
            </Typography>
            <Typography
              variant="title"
              style={{ marginBottom: theme.spacing.xxs }}
            >
              French to English
            </Typography>
            <Typography variant="description">
              Microphone and language settings are locked while you’re live.
            </Typography>
          </View>
        </View>
        <Badge label="Soniox connected" />
      </View>

      <View
        style={{
          display: "grid",
          gridTemplateColumns: "1.35fr 1fr 1fr",
          alignItems: "start",
          gap: theme.spacing.sm,
        }}
      >
        <View
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-start",
            alignContent: "flex-start",
            gap: theme.spacing.xxs,
          }}
        >
          <SelectField
            label="Microphone"
            items={microphones}
            value={LiveState.selectedAudioInput()?.name}
            onChange={({ value }) => {
              if (value) {
                const audioInput = Audio.getAudioDevices().find(
                  (device) => device.id === value,
                );

                if (audioInput) {
                  LiveState.updateAudioInput(audioInput);
                }
              }
            }}
          />
          <InputMeter levelDb={LiveState.inputLevel()} />
        </View>
        <SelectField
          label="Speak in"
          items={languages}
          value={LiveState.inputLanguage()}
          onChange={({ value }) => {
            if (value) {
              LiveState.updateInputLanguage(value as LanguageCode);
            }
          }}
        />
        <SelectField
          label="Viewers read in"
          items={languages}
          value={LiveState.outputLanguage()}
          onChange={({ value }) => {
            if (value) {
              LiveState.updateOutputLanguage(value as LanguageCode);
            }
          }}
        />
      </View>
    </View>
  );
};
