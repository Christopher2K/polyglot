import { View } from "nsh";
import { Audio } from "polyglot-native";
import { Badge, Icon, SelectField, Typography } from "../../../components";
import { theme, useThemeColors } from "../../../styles/theme";
import {
  AVAILABLE_LANGUAGES,
  type LanguageCode,
  LiveState,
} from "../live-state";
import { InputMeter } from "./input-meter";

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
          <InputMeter />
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
