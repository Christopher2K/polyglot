import { Badge, Button, Icon, SelectField, Typography } from "@app/components";
import { switchTab } from "@app/routing";
import { theme, useThemeColors } from "@app/styles/theme";
import { effect, platform, signal, View } from "nsh";
import {
  Audio,
  type MicrophoneAccess,
  type MonitorStatus,
  type TranslationFailure,
} from "polyglot-native";
import {
  AVAILABLE_LANGUAGES,
  type LanguageCode,
  LiveState,
  languageName,
} from "../live-state";
import { failureMessage, locksSettings, sessionBadge } from "../session-status";
import { InputMeter } from "./input-meter";

/** How often the meter reads the level the Rust capture publishes. */
const LEVEL_POLL_MS = 100;

/** Guidance when the system reports no capture devices. */
const noMicrophoneNote = () =>
  platform.select({
    macos:
      "No microphone found. Connect one, or allow access in System Settings → Privacy & Security → Microphone.",
    windows:
      "No microphone found. Connect one, or allow access in Settings → Privacy → Microphone.",
    linux:
      "No microphone found. Connect one, or check your PipeWire or ALSA sources.",
    default: "No microphone found. Connect one, or allow microphone access.",
  }) ?? "No microphone found. Connect one, or allow microphone access.";

/** Guidance when the selected device cannot be opened for metering. */
const meterUnavailableNote = () =>
  platform.select({
    macos:
      "The microphone didn't open. Allow access in System Settings → Privacy & Security → Microphone, or choose another device.",
    windows:
      "The microphone didn't open. Allow access in Settings → Privacy → Microphone, or choose another device.",
    linux:
      "The microphone didn't open. Check that it is connected and not in use, or choose another source.",
    default:
      "The microphone didn't open. Choose another device or check microphone access.",
  }) ??
  "The microphone didn't open. Choose another device or check microphone access.";

/** Guidance when the OS denies this app the microphone. */
const permissionNote = (access: MicrophoneAccess) => {
  if (access === "restricted") {
    return "Microphone access is blocked by a device-management policy. Ask your administrator to allow it.";
  }
  return (
    platform.select({
      macos:
        "Allow Polyglot in System Settings → Privacy & Security → Microphone, then reopen the app.",
      windows:
        "Allow microphone access in Settings → Privacy → Microphone, then restart Polyglot.",
      linux:
        "Check your PipeWire or ALSA source, then choose the device again.",
      default: "Allow microphone access, then choose the device again.",
    }) ?? "Allow microphone access, then choose the device again."
  );
};

/** Guidance when the chosen device was unplugged. */
const deviceMissingNote = () =>
  "The selected microphone is no longer connected. Choose another device.";

const languages = Object.entries(AVAILABLE_LANGUAGES).map(([value, title]) => {
  return {
    value,
    title,
  };
});

/** Active-session microphone and language controls. */
export const TranslationSessionCard = () => {
  const colors = useThemeColors();
  const monitorStatus = signal<MonitorStatus | null>(null);
  const microphones = () =>
    LiveState.audioDevices().map((device) => ({
      value: device.id,
      title: device.name,
    }));
  const microphoneNote = () => {
    const access = LiveState.microphoneAccess();
    if (access === "denied" || access === "restricted") {
      return permissionNote(access);
    }
    if (LiveState.audioDevices().length === 0) {
      return noMicrophoneNote();
    }
    if (access === "notDetermined") {
      return "Waiting for microphone access…";
    }
    switch (monitorStatus()) {
      case "permissionDenied":
        return permissionNote("denied");
      case "deviceMissing":
        return deviceMissingNote();
      case "unavailable":
        return meterUnavailableNote();
      default:
        return "";
    }
  };

  // Meter the selected device while this screen is up. Leaving the screen or
  // switching device stops the stream; a live session owns the same capture
  // instead of opening a second one. The session status is a dependency so
  // the meter returns once the translation releases the device.
  effect(() => {
    const device = LiveState.selectedAudioInput();
    const status = LiveState.session().status;
    const access = LiveState.microphoneAccess();
    const locked = locksSettings(status);

    monitorStatus.set(null);

    if (!device) return;

    if (access === "notDetermined") {
      // Ask before opening: macOS blocks a capture open until its prompt is
      // answered, which would stall the engine thread and the whole window.
      void Audio.requestMicrophoneAccess()
        .then(LiveState.refreshMicrophoneAccess)
        .catch(LiveState.refreshMicrophoneAccess);
      return;
    }

    let result: MonitorStatus;
    try {
      result = Audio.startInputMonitor(device.id);
    } catch {
      monitorStatus.set("unavailable");
      return;
    }
    if (result !== "running") {
      monitorStatus.set(result);
      return;
    }

    const timer = setInterval(() => {
      const level = Audio.getInputLevel();
      LiveState.updateInputLevel(level === null ? null : Math.round(level));
    }, LEVEL_POLL_MS);

    return () => {
      clearInterval(timer);
      if (!locked) {
        Audio.stopInputMonitor();
      }
      LiveState.updateInputLevel(null);
    };
  });

  const status = () => LiveState.session().status;
  const locked = () => locksSettings(status());
  const input = () => languageName(LiveState.inputLanguage());
  const output = () => languageName(LiveState.outputLanguage());
  const failure = () => LiveState.session().failure ?? null;
  const sameLanguage = () =>
    LiveState.inputLanguage() === LiveState.outputLanguage();

  const description = () => {
    if (sameLanguage()) {
      return "Choose a different language for viewers to start translation.";
    }
    if (locked()) {
      return "Microphone and language settings are locked while you're live.";
    }
    return "Choose the microphone and languages, then start translation.";
  };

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
              {input()} to {output()}
            </Typography>
            <Typography variant="description">{description()}</Typography>
          </View>
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.sm,
          }}
        >
          <Badge
            label={sessionBadge(status()).label}
            tone={sessionBadge(status()).tone}
          />
          <If when={status() === "live"}>
            <Button
              label="Stop translation"
              icon="stop"
              tone="secondary"
              onPress={LiveState.stopSession}
            />
          </If>
          <If when={status() === "stopping"}>
            <Button label="Stopping…" tone="secondary" disabled />
          </If>
          <If when={status() === "starting"}>
            <Button label="Starting…" tone="primary" disabled />
          </If>
          <If when={status() === "stopped" || status() === "error"}>
            <Button
              label="Start translation"
              icon="play"
              tone="primary"
              disabled={
                sameLanguage() || LiveState.selectedAudioInput() === null
              }
              onPress={LiveState.startSession}
            />
          </If>
        </View>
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
            items={microphones()}
            value={LiveState.selectedAudioInput()?.id}
            hint={microphoneNote()}
            disabled={locked()}
            onChange={({ value }) => {
              if (value) {
                const audioInput = LiveState.audioDevices().find(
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
          disabled={locked()}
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
          disabled={locked()}
          onChange={({ value }) => {
            if (value) {
              LiveState.updateOutputLanguage(value as LanguageCode);
            }
          }}
        />
      </View>

      <If when={failure() !== null}>
        <View
          testID="translation-session-error"
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: theme.spacing.xs,
            marginTop: theme.spacing.md,
            padding: theme.spacing.sm,
            borderWidth: 1,
            borderStyle: "solid",
            borderColor: colors().warning,
            borderRadius: theme.radii[8],
            backgroundColor: colors().warningSoft,
          }}
        >
          <Icon
            name="warning-circle"
            size={16}
            style={{ marginTop: 1, tintColor: colors().warning }}
          />
          <Typography variant="caption" color="warning" style={{ flex: 1 }}>
            {failure() === null
              ? ""
              : failureMessage(failure() as TranslationFailure)}
          </Typography>
          <If
            when={
              failure() === "missingKey" ||
              failure() === "storageLocked" ||
              failure() === "storageUnavailable" ||
              failure() === "invalidKey" ||
              failure() === "permission" ||
              failure() === "billing"
            }
          >
            <Button
              label="Open settings"
              tone="ghost"
              size="sm"
              onPress={() => switchTab("settings")}
            />
          </If>
        </View>
      </If>
    </View>
  );
};
