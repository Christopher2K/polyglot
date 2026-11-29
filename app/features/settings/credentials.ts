import {
  check,
  minLength,
  pipe,
  regex,
  safeParse,
  startsWith,
  string,
  trim,
} from "valibot";

/** Soniox credential edited by the settings dialog. */
export type CredentialKind = "project" | "organization";

/** OS credential-store availability. */
export type CredentialStorage = "secure" | "locked";

/** Stored credential state exposed to the controller. */
export type CredentialState = "missing" | "verified" | "configured" | "session";

/** Verification failure returned by the native credential bridge. */
export type CredentialFailure = "invalid" | "permission" | "network";

const projectKeySchema = pipe(
  string(),
  trim(),
  minLength(1, "Paste a project key."),
  regex(/^\S+$/, "That key contains spaces or line breaks. Paste it again."),
  check(
    (value) => !value.startsWith("snx_org_"),
    "That's an organization key. It can read balance, not translate audio.",
  ),
);

const organizationKeySchema = pipe(
  string(),
  trim(),
  minLength(1, "Paste an organization key."),
  regex(/^\S+$/, "That key contains spaces or line breaks. Paste it again."),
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
