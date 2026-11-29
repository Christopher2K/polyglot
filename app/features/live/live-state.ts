import { signal } from "nsh";
import {
  Audio,
  type InputDevice,
  Translation,
  type TranslationSnapshot,
} from "polyglot-native";

export const AVAILABLE_LANGUAGES = {
  fr: "French",
  en: "English",
} as const;

export type LanguageCode = keyof typeof AVAILABLE_LANGUAGES;

/** The display name of a language code, or the code itself when unknown. */
export const languageName = (code: string): string =>
  AVAILABLE_LANGUAGES[code as LanguageCode] ?? code.toUpperCase();

/** The controller's view before any session exists. */
const stoppedSnapshot: TranslationSnapshot = {
  status: "stopped",
  failure: null,
  inputLanguage: "fr",
  outputLanguage: "en",
  originalFinalized: [],
  originalFinalizedTotal: 0,
  originalPartial: "",
  translatedFinalized: [],
  translatedFinalizedTotal: 0,
  translatedPartial: "",
  startedAtMs: null,
};

/** Two previews only need to change a render when their text does. */
const sameSegments = (left: string[], right: string[]) =>
  left.length === right.length &&
  left.every((segment, index) => segment === right[index]);

/** Compares everything the Live screen and top bar display. */
const sameSnapshot = (left: TranslationSnapshot, right: TranslationSnapshot) =>
  left.status === right.status &&
  left.failure === right.failure &&
  left.inputLanguage === right.inputLanguage &&
  left.outputLanguage === right.outputLanguage &&
  left.originalPartial === right.originalPartial &&
  left.translatedPartial === right.translatedPartial &&
  left.startedAtMs === right.startedAtMs &&
  left.originalFinalizedTotal === right.originalFinalizedTotal &&
  left.translatedFinalizedTotal === right.translatedFinalizedTotal &&
  sameSegments(left.originalFinalized, right.originalFinalized) &&
  sameSegments(left.translatedFinalized, right.translatedFinalized);

/** The latest snapshot without trusting the native module to exist. */
const readSnapshot = (): TranslationSnapshot => {
  try {
    return Translation.getSnapshot();
  } catch {
    return stoppedSnapshot;
  }
};

const properties = {
  selectedAudioInput: signal<InputDevice | null>(
    Audio.getAudioDevices().find((d) => d.isDefault) ?? null,
  ),
  inputLanguage: signal<LanguageCode>("fr"),
  outputLanguage: signal<LanguageCode>("en"),
  inputLevel: signal<number | null>(null),
  session: signal<TranslationSnapshot>(readSnapshot(), {
    equals: sameSnapshot,
  }),
} as const;

const actions = {
  updateInputLanguage: (languageCode: LanguageCode) =>
    properties.inputLanguage.set(languageCode),
  updateOutputLanguage: (languageCode: LanguageCode) =>
    properties.outputLanguage.set(languageCode),
  updateAudioInput: (input: InputDevice) =>
    properties.selectedAudioInput.set(input),
  updateInputLevel: (levelDb: number | null) =>
    properties.inputLevel.set(levelDb),
  /** Re-reads the Rust session; the controller polls this while mounted. */
  refreshSession: () => properties.session.set(readSnapshot()),
  /** Starts translation on the selected device and language pair. */
  startSession: () => {
    const device = properties.selectedAudioInput();
    if (!device) {
      return;
    }
    void Translation.start(
      device.id,
      properties.inputLanguage(),
      properties.outputLanguage(),
    ).catch(() => {
      // A failed bridge call leaves the session stopped; polling shows that.
    });
  },
  /** Stops capture and ends the provider stream, if a session is active. */
  stopSession: () => {
    try {
      Translation.stop();
      properties.session.set(readSnapshot());
    } catch {
      // The native module can disappear only during shutdown.
    }
  },
  /** Clears both previews without stopping the session. */
  clearCaptions: () => {
    try {
      Translation.clear();
      properties.session.set(readSnapshot());
    } catch {
      // The native module can disappear only during shutdown.
    }
  },
} as const;

export const LiveState = {
  ...properties,
  ...actions,
} as const;
