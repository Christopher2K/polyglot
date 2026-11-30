import type { BadgeTone } from "@app/components";
import { platform } from "nsh";
import type { TranslationFailure } from "polyglot-native";

/** How often the controller re-reads the Rust session. */
export const SESSION_POLL_MS = 100;

/** Whether the session owns the microphone and the language pair. */
export const locksSettings = (status: string) =>
  status === "starting" || status === "live" || status === "stopping";

/** The badge that names the current session state. */
export const sessionBadge = (
  status: string,
): { label: string; tone: BadgeTone } => {
  switch (status) {
    case "starting":
      return { label: "Starting…", tone: "accent" };
    case "live":
      return { label: "Live", tone: "live" };
    case "stopping":
      return { label: "Stopping…", tone: "warning" };
    case "error":
      return { label: "Session error", tone: "warning" };
    default:
      return { label: "Stopped", tone: "neutral" };
  }
};

/** The global top-bar label for the session state. */
export const sessionLabel = (
  status: string,
  inputLanguage: string,
  outputLanguage: string,
) => {
  const pair = `${inputLanguage.toUpperCase()} → ${outputLanguage.toUpperCase()}`;
  switch (status) {
    case "starting":
      return `Starting · ${pair}`;
    case "live":
      return `Live · ${pair}`;
    case "stopping":
      return `Stopping · ${pair}`;
    case "error":
      return "Session error";
    default:
      return `Stopped · ${pair}`;
  }
};

/** Streamer-facing copy for each provider or device failure. */
export const failureMessage = (failure: TranslationFailure) => {
  switch (failure) {
    case "missingKey":
      return "Add your Soniox project API key in Settings, then start again.";
    case "storageLocked":
      return "Secure storage is locked. Unlock it so Polyglot can read the project key, then start again.";
    case "storageUnavailable":
      return "Secure storage is unavailable, so the project key can't be read. Restore it, then start again.";
    case "invalidKey":
      return "Soniox rejected the project key. Replace it in Settings.";
    case "permission":
      return "This key is missing the real-time transcription permission.";
    case "billing":
      return "Soniox reports the balance or budget is exhausted. Check billing in Settings.";
    case "rateLimited":
      return "Soniox is rate-limiting connections. Wait a moment, then start again.";
    case "network":
      return "Couldn't reach Soniox. Check your connection, then start again.";
    case "timeout":
      return "Soniox didn't answer in time. Try starting again.";
    case "server":
      return "Soniox is unavailable right now. Try starting again.";
    case "configRejected":
      return "Soniox rejected this language pair. Choose another target language.";
    case "streamLimit":
      return "Soniox ended this stream at its limit. Start translation again.";
    case "deviceUnavailable":
      return "The selected microphone couldn't be opened. Choose another device, then start again.";
    case "microphonePermission":
      return (
        platform.select({
          macos:
            "Polyglot can't use the microphone. Allow it in System Settings → Privacy & Security → Microphone, then reopen the app.",
          windows:
            "Polyglot can't use the microphone. Allow it in Settings → Privacy → Microphone, then start again.",
          linux:
            "The microphone couldn't be opened. Check your PipeWire or ALSA source, then start again.",
          default:
            "Polyglot can't use the microphone. Allow access, then start again.",
        }) ??
        "Polyglot can't use the microphone. Allow access, then start again."
      );
    case "sameLanguage":
      return "Choose a different language for viewers, then start again.";
  }
};
