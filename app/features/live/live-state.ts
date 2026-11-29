import { signal } from "nsh";
import { Audio, type InputDevice } from "polyglot-native";

export const AVAILABLE_LANGUAGES = {
  fr: "Francais",
  en: "English",
} as const;

export type LanguageCode = keyof typeof AVAILABLE_LANGUAGES;

const properties = {
  selectedAudioInput: signal<InputDevice | null>(
    Audio.getAudioDevices().find((d) => d.isDefault) ?? null,
  ),
  inputLanguage: signal<LanguageCode>("fr"),
  outputLanguage: signal<LanguageCode>("en"),
  inputLevel: signal<number | null>(null),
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
} as const;

export const LiveState = {
  ...properties,
  ...actions,
} as const;
