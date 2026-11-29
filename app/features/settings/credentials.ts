import type { CredentialKind } from "polyglot-native";
import {
  check,
  maxLength,
  minLength,
  pipe,
  regex,
  safeParse,
  startsWith,
  string,
  trim,
} from "valibot";

/** Controller-side credential row state. */
export type CredentialRowState =
  | "checking"
  | "missing"
  | "locked"
  | "unavailable"
  | "verified"
  | "configured"
  | "session";

/** OS credential-store availability for the dialog. */
export type CredentialStorage = "secure" | "locked" | "unavailable";

const projectKeySchema = pipe(
  string(),
  trim(),
  minLength(1, "Paste a project key."),
  maxLength(256, "That key is too long. Paste a Soniox API key."),
  regex(
    /^[\x21-\x7E]+$/,
    "That key contains spaces or unsupported characters. Paste it again.",
  ),
  check(
    (value) => !value.startsWith("snx_org_"),
    "That's an organization key. It can read balance, not translate audio.",
  ),
);

const organizationKeySchema = pipe(
  string(),
  trim(),
  minLength(1, "Paste an organization key."),
  maxLength(256, "That key is too long. Paste a Soniox API key."),
  regex(
    /^[\x21-\x7E]+$/,
    "That key contains spaces or unsupported characters. Paste it again.",
  ),
  startsWith("snx_org_", "Organization keys begin with snx_org_."),
);

/** Validates and trims a pasted key without retaining the value. */
export const validateCredential = (
  kind: CredentialKind,
  value: string,
): { key: string } | { error: string } => {
  const result = safeParse(
    kind === "project" ? projectKeySchema : organizationKeySchema,
    value,
  );

  if (!result.success) {
    return {
      error: result.issues[0]?.message ?? "Check the key and try again.",
    };
  }

  return { key: result.output };
};
