import {
  Badge,
  Button,
  CaptionPreviewCard,
  ScreenContent,
  StreamOverlayCard,
} from "@app/components";
import { theme } from "@app/styles/theme";
import { View } from "nsh";
import { TranslationSessionCard } from "./components/translation-session-card";
import { LiveState, languageName } from "./live-state";

/** Whether either preview has text to clear. */
const hasCaptions = () => {
  const snapshot = LiveState.session();
  return (
    snapshot.originalFinalized.length > 0 ||
    snapshot.originalPartial !== "" ||
    snapshot.translatedFinalized.length > 0 ||
    snapshot.translatedPartial !== ""
  );
};

/** Caption placeholder that matches the session state. */
const placeholder = () =>
  LiveState.session().status === "live" ||
  LiveState.session().status === "starting"
    ? "Listening…"
    : "Start translation to see live captions.";

/** The source preview's footer, with correct grammar for each count. */
const finalizedLabel = (count: number) => {
  if (count === 0) return "No finalized segments yet";
  if (count === 1) return "1 finalized segment";
  return `${count} finalized segments`;
};

/** Live controller screen backed by the Rust translation session. */
export const LiveScreen = () => (
  <ScreenContent testID="live-screen">
    <TranslationSessionCard />
    <View
      style={{
        width: "100%",
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: theme.spacing.lg,
      }}
    >
      <CaptionPreviewCard
        testID="original-caption-card"
        title="Original transcription"
        description={`${languageName(LiveState.inputLanguage())} · source speech`}
        finalized={LiveState.session().originalFinalized}
        partial={LiveState.session().originalPartial}
        placeholder={placeholder()}
        footerLeft={finalizedLabel(LiveState.session().originalFinalizedTotal)}
        footerRight={`${LiveState.inputLanguage().toUpperCase()} · 16 kHz`}
        actions={<Badge label="Original" tone="neutral" dot={false} />}
      />
      <CaptionPreviewCard
        testID="translated-caption-card"
        title="Translated captions"
        description={`${languageName(LiveState.outputLanguage())} · translated captions`}
        finalized={LiveState.session().translatedFinalized}
        partial={LiveState.session().translatedPartial}
        placeholder={placeholder()}
        footerLeft="Only translated text is published"
        footerRight={`${LiveState.outputLanguage().toUpperCase()} · ${
          LiveState.session().status === "live" ? "LIVE" : "IDLE"
        }`}
        actions={
          <Button
            label="Clear captions"
            tone="secondary"
            size="sm"
            disabled={!hasCaptions()}
            onPress={LiveState.clearCaptions}
          />
        }
      />
    </View>
    <StreamOverlayCard />
  </ScreenContent>
);
