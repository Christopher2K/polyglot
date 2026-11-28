import { View } from "nsh";
import { theme, useThemeColors } from "../styles/theme";
import { Badge } from "./badge";
import { Icon } from "./icon";
import { InputMeter } from "./input-meter";
import { SelectField } from "./select-field";
import { Typography } from "./typography";

const microphones = [
  { value: "system", title: "System default · Built-in Microphone" },
];
const sourceLanguages = [{ value: "fr", title: "French" }];
const targetLanguages = [{ value: "en", title: "English" }];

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
            value="system"
            disabled
          />
          <InputMeter />
        </View>
        <SelectField
          label="Speak in"
          items={sourceLanguages}
          value="fr"
          disabled
        />
        <SelectField
          label="Viewers read in"
          items={targetLanguages}
          value="en"
          disabled
        />
      </View>
    </View>
  );
};
