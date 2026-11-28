import { Scroll, View } from "nsh";
import { Badge } from "../components/badge";
import { Button } from "../components/button";
import { CaptionPreviewCard } from "../components/caption-preview-card";
import { StreamOverlayCard } from "../components/stream-overlay-card";
import { TranslationSessionCard } from "../components/translation-session-card";
import { theme, useThemeColors } from "../styles/theme";

const originalPreview = {
  finalized: [
    "Bonjour à tous, bienvenue dans ce nouveau stream.",
    "Aujourd’hui, nous allons explorer la création d’une scène dans OBS.",
  ],
  partial: "et je suis ravi de vous retrouver pour",
};

const translatedPreview = {
  finalized: [
    "Hello everyone, welcome back to the stream.",
    "Today we’re going to explore building a scene in OBS.",
  ],
  partial: "and I’m delighted to see you all again for",
};

/** Static UI implementation of the Live controller screen. */
export const LiveScreen = () => {
  const colors = useThemeColors();

  return (
    <Scroll
      testID="live-screen"
      style={{ flex: 1, backgroundColor: colors().ground }}
      contentStyle={{
        // display: "grid",
        // gridTemplateRows: "fit-content(190px) fit-content(310px) minmax(296px, 1fr)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-start",
        alignItems: "flex-start",
        flexGrow: 1,
        gap: theme.spacing.lg,
        paddingTop: theme.spacing.xl,
        paddingRight: theme.spacing.xxl,
        paddingBottom: 28,
        paddingLeft: theme.spacing.xxl,
      }}
    >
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
          title="Original transcription"
          description="French · source speech"
          finalized={originalPreview.finalized}
          partial={originalPreview.partial}
          footerLeft="2 finalized segments + current partial"
          footerRight="FR · 16 kHz"
          actions={<Badge label="Original" tone="neutral" dot={false} />}
        />
        <CaptionPreviewCard
          title="Translated captions"
          description="English · visible in your OBS overlay"
          finalized={translatedPreview.finalized}
          partial={translatedPreview.partial}
          footerLeft="Only translated text is published"
          footerRight="EN · LIVE"
          actions={<Button label="Clear captions" tone="secondary" size="sm" />}
        />
      </View>
      <StreamOverlayCard />
    </Scroll>
  );
};
