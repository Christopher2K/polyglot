import {
  Button,
  Icon,
  IconButton,
  SecretField,
  Typography,
} from "@app/components";
import { theme, useThemeColors } from "@app/styles/theme";
import { signal, split, View } from "nsh";
import { Dialog } from "nsh/base";
import {
  type CredentialFailure,
  type CredentialKind,
  type CredentialStorage,
  validateCredential,
} from "../credentials";

/** Credential editor dialog properties. */
export type CredentialDialogProps = {
  /** Soniox key being added or replaced. */
  kind: CredentialKind;
  /** Whether a key is already stored. */
  configured: boolean;
  /** Whether the OS credential store is available. */
  storage: CredentialStorage;
  /** Closes the dialog and discards the typed key. */
  onClose: () => void;
  /** Verifies the key without retaining it in controller state. */
  onVerify: (key: string) => Promise<CredentialFailure | null>;
  /** Commits the verified key and updates the row. */
  onSaved: () => void;
};

/** Returns the user-facing copy for a verification failure. */
const failureMessage = (
  kind: CredentialKind,
  failure: CredentialFailure,
): string => {
  switch (failure) {
    case "invalid":
      return kind === "project"
        ? "Soniox rejected this key. Check that it is complete and from the right project."
        : "Soniox rejected this key. Check that it is complete and from the right organization.";
    case "permission":
      return kind === "project"
        ? "This key is missing the real-time transcription permission."
        : "This key can't read organization balance. Use a key with read access.";
    case "network":
      return "Couldn't reach Soniox. The key wasn't saved. Try again.";
  }
};

/** Focused modal for adding or replacing a Soniox API key. */
export const CredentialDialog = (props: CredentialDialogProps) => {
  const [dialog] = split(props, [
    "kind",
    "configured",
    "storage",
    "onClose",
    "onVerify",
    "onSaved",
  ]);
  const colors = useThemeColors();
  const error = signal("");
  const checking = signal(false);
  const canSave = signal(false);
  let draft = "";
  let attempt = 0;

  const organizer = () => dialog.kind === "organization";
  const title = () =>
    `${dialog.configured ? "Replace" : "Add"} ${organizer() ? "organization" : "project"} API key`;
  const description = () =>
    organizer()
      ? "Optional. Reads your prepaid balance; never used for translation."
      : "Required for real-time transcription and translation.";
  const keyLabel = () =>
    organizer() ? "Organization API key" : "Project API key";
  const placeholder = () => (organizer() ? "snx_org_…" : "Paste key");
  const keyHint = () =>
    organizer()
      ? "Begins with snx_org_ and needs read access."
      : "From your Soniox project settings.";

  const close = () => {
    attempt += 1;
    draft = "";
    dialog.onClose();
  };

  const change = (value: string) => {
    draft = value;
    canSave.set(value.trim().length > 0);
    if (error()) {
      error.set("");
    }
  };

  const submit = () => {
    if (checking()) {
      return;
    }

    const result = validateCredential(dialog.kind, draft);
    if ("error" in result) {
      error.set(result.error);
      return;
    }

    error.set("");
    checking.set(true);
    const current = ++attempt;

    void dialog
      .onVerify(result.key)
      .then((failure) => {
        if (current !== attempt) {
          return;
        }
        checking.set(false);
        if (failure) {
          error.set(failureMessage(dialog.kind, failure));
          return;
        }
        draft = "";
        dialog.onSaved();
      })
      .catch(() => {
        if (current !== attempt) {
          return;
        }
        checking.set(false);
        error.set("Couldn't check the key. Try again.");
      });
  };

  return (
    <Dialog
      open
      testID="credential-dialog"
      accessibilityLabel={title()}
      accessibilityDescription={description()}
      role="dialog"
      animation="fade"
      closeOnBackdropPress
      closeOnEscape
      onOpenChange={(event) => {
        if (!event.open) {
          close();
        }
      }}
      backdropStyle={{ backgroundColor: colors().scrim }}
      style={{
        position: "absolute",
        top: "50%",
        left: "50%",
        width: 392,
        boxSizing: "border-box",
        transform: "translate(-50%, -50%)",
        flexDirection: "column",
        gap: theme.spacing.lg,
        padding: theme.spacing.xl,
        borderWidth: 1,
        borderStyle: "solid",
        borderColor: colors().border,
        borderRadius: theme.radii[12],
        backgroundColor: colors().surface,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: theme.spacing.md,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Typography variant="pageTitle">{title()}</Typography>
          <Typography variant="description" style={{ marginTop: 6 }}>
            {description()}
          </Typography>
        </View>
        <IconButton
          icon="x"
          label="Close"
          tone="ghost"
          onPress={close}
          style={{ marginTop: -8, marginRight: -8 }}
        />
      </View>

      <View style={{ gap: theme.spacing.md }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: 10,
            paddingVertical: 10,
            paddingHorizontal: theme.spacing.sm,
            borderWidth: 1,
            borderStyle: "solid",
            borderColor:
              dialog.storage === "locked"
                ? colors().transparent
                : colors().border,
            borderRadius: theme.radii[8],
            backgroundColor:
              dialog.storage === "locked"
                ? colors().warningSoft
                : colors().surfaceSubtle,
          }}
        >
          <Icon
            name={
              dialog.storage === "locked" ? "warning-circle" : "lock-simple"
            }
            size={16}
            style={{
              marginTop: 1,
              tintColor:
                dialog.storage === "locked" ? colors().warning : colors().muted,
            }}
          />
          <Typography
            variant="caption"
            color={dialog.storage === "locked" ? "warning" : "muted"}
            style={{ flex: 1 }}
          >
            {dialog.storage === "locked"
              ? "Secure storage is locked. This key is kept in memory only until Polyglot quits."
              : "Encrypted by your operating system's keychain. Polyglot can't show it again."}
          </Typography>
        </View>

        <SecretField
          label={keyLabel()}
          placeholder={placeholder()}
          hint={checking() ? "Checking key with Soniox…" : keyHint()}
          error={error()}
          autoFocus
          onSubmit={submit}
          onValueChange={change}
        />
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: theme.spacing.xs,
          paddingTop: theme.spacing.md,
          borderTopWidth: 1,
          borderStyle: "solid",
          borderColor: colors().border,
        }}
      >
        <Button label="Cancel" tone="secondary" onPress={close} />
        <Button
          label={
            checking()
              ? "Checking key…"
              : dialog.storage === "locked"
                ? "Use for this session"
                : "Save key"
          }
          tone="primary"
          disabled={!canSave() || checking()}
          onPress={submit}
        />
      </View>
    </Dialog>
  );
};
