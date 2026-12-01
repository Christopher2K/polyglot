import { computed, signal } from "nsh";
import {
  Audio,
  type InputDevice,
  type MicrophoneAccess,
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

/** The capture devices without trusting the native module to exist. */
const readAudioDevices = (): InputDevice[] => {
  try {
    return Audio.getAudioDevices();
  } catch {
    return [];
  }
};

/** This process's microphone permission, or the permissive default when the
 * native module is missing. */
const readMicrophoneAccess = (): MicrophoneAccess => {
  try {
    return Audio.getMicrophoneAccess();
  } catch {
    return "authorized";
  }
};

/** Whether two enumerations name the same devices in the same order. */
const sameAudioDevices = (left: InputDevice[], right: InputDevice[]) =>
  left.length === right.length &&
  left.every((device, index) => {
    const other = right[index];
    return (
      device.id === other.id &&
      device.name === other.name &&
      device.isDefault === other.isDefault
    );
  });

/** The system default device, or the first one when none is marked. */
const defaultAudioInput = (devices: InputDevice[]): InputDevice | null =>
  devices.find((device) => device.isDefault) ?? devices[0] ?? null;

const initialAudioDevices = readAudioDevices();

const properties = {
  audioDevices: signal<InputDevice[]>(initialAudioDevices, {
    equals: sameAudioDevices,
  }),
  microphoneAccess: signal<MicrophoneAccess>(readMicrophoneAccess()),
  selectedAudioInput: signal<InputDevice | null>(
    defaultAudioInput(initialAudioDevices),
  ),
  inputLanguage: signal<LanguageCode>("fr"),
  outputLanguage: signal<LanguageCode>("en"),
  inputLevel: signal<number | null>(null),
  session: signal<TranslationSnapshot>(readSnapshot(), {
    equals: sameSnapshot,
  }),
} as const;

/** The session's status alone, so effects that only care about it do not
 * re-run on every partial caption. */
const sessionStatus = computed(() => properties.session().status);

const actions = {
  /** Re-enumerates the capture devices, keeping the selected one while it
   * remains present and otherwise falling back to the system default. */
  refreshAudioDevices: () => {
    properties.microphoneAccess.set(readMicrophoneAccess());

    const devices = readAudioDevices();
    properties.audioDevices.set(devices);

    const selected = properties.selectedAudioInput();
    if (selected && devices.some((device) => device.id === selected.id)) {
      return;
    }

    properties.selectedAudioInput.set(defaultAudioInput(devices));
  },
  /** Re-reads the microphone permission; the system prompt settles separately. */
  refreshMicrophoneAccess: () =>
    properties.microphoneAccess.set(readMicrophoneAccess()),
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
  sessionStatus,
} as const;
