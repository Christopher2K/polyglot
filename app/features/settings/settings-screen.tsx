import {
  Badge,
  Button,
  Card,
  IconButton,
  ScreenContent,
  SettingRow,
  TextField,
  Typography,
} from "@app/components";
import { switchTab } from "@app/routing";
import { theme, useThemeColors } from "@app/styles/theme";
import { signal, View } from "nsh";
import { CredentialDialog } from "./components/credential-dialog";
import { CredentialRow } from "./components/credential-row";
import type {
  CredentialFailure,
  CredentialKind,
  CredentialState,
  CredentialStorage,
} from "./credentials";

const privacyItems = [
  {
    title: "Audio stays in memory",
    description: "Bounded buffers stream directly to Soniox over TLS.",
  },
  {
    title: "No transcript history",
    description: "Only the current caption window and theme are retained.",
  },
  {
    title: "No analytics or tracking",
    description: "No Polyglot cloud, account, relay, or font downloads.",
  },
];

/** Which credential row opened the dialog. */
type CredentialEditor = {
  /** Soniox key being edited. */
  kind: CredentialKind;
  /** Whether the row already has a key. */
  configured: boolean;
};

/** Sample credential state until the Rust secret bridge is wired. */
const projectCredential = signal<CredentialState>("verified");
const organizationCredential = signal<CredentialState>("verified");
const credentialStorage = signal<CredentialStorage>("secure");

/** Signal holding one credential's row state. */
const credentialState = (kind: CredentialKind) =>
  kind === "project" ? projectCredential : organizationCredential;

/** Sample verification until the native credential bridge can check keys. */
const verifyCredential = (key: string): Promise<CredentialFailure | null> =>
  new Promise((resolve) => {
    setTimeout(() => {
      resolve(key.length < 24 ? "invalid" : null);
    }, 650);
  });

/** Static Settings controller populated with representative mock values. */
export const SettingsScreen = () => {
  const colors = useThemeColors();
  const editor = signal<CredentialEditor | null>(null);
  const removing = signal<CredentialKind | null>(null);

  /** Opens the editor for one credential and clears any removal prompt. */
  const openEditor = (kind: CredentialKind) => {
    editor.set({
      kind,
      configured: credentialState(kind)() !== "missing",
    });
    removing.set(null);
  };

  const handleSaved = () => {
    const current = editor();
    if (!current) {
      return;
    }
    credentialState(current.kind).set(
      credentialStorage() === "secure" ? "verified" : "session",
    );
    editor.set(null);
  };

  const confirmRemoval = () => {
    const kind = removing();
    if (!kind) {
      return;
    }
    credentialState(kind).set("missing");
    removing.set(null);
  };

  const projectDescription = () => {
    switch (projectCredential()) {
      case "missing":
        return "Required for real-time transcription and translation";
      case "session":
        return "Saved this session · required for real-time translation";
      default:
        return "Project key · required for real-time translation";
    }
  };

  const organizationDescription = () => {
    switch (organizationCredential()) {
      case "missing":
        return "Optional · only needed for balance display";
      case "session":
        return "Saved this session · read-only balance access";
      default:
        return "Organization key · read-only balance access";
    }
  };

  return (
    <View style={{ flex: 1, minHeight: 0, minWidth: 0 }}>
      <ScreenContent testID="settings-screen">
        <View
          style={{
            width: "100%",
            minHeight: 832,
            flex: 1,
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
            gridTemplateRows: "370px 250px 172px",
            gap: theme.spacing.lg,
          }}
        >
          <Card
            testID="soniox-credentials-card"
            title="Soniox credentials"
            description="Two separate keys, held only by the operating system"
            actions={
              <Badge
                label={
                  credentialStorage() === "secure"
                    ? "Secure storage"
                    : "Storage locked"
                }
                tone={credentialStorage() === "secure" ? "live" : "warning"}
                dot={false}
              />
            }
          >
            <CredentialRow
              title="Project API key"
              description={projectDescription()}
              state={projectCredential()}
              confirming={removing() === "project"}
              onAdd={() => openEditor("project")}
              onReplace={() => openEditor("project")}
              onRemove={() => removing.set("project")}
              onConfirmRemove={confirmRemoval}
              onCancelRemove={() => removing.set(null)}
            />
            <CredentialRow
              title="Organization API key"
              description={organizationDescription()}
              state={organizationCredential()}
              optional
              confirming={removing() === "organization"}
              onAdd={() => openEditor("organization")}
              onReplace={() => openEditor("organization")}
              onRemove={() => removing.set("organization")}
              onConfirmRemove={confirmRemoval}
              onCancelRemove={() => removing.set(null)}
            />
            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: theme.spacing.sm,
                marginTop: "auto",
                padding: theme.spacing.sm,
                borderWidth: 1,
                borderStyle: "solid",
                borderColor: colors().border,
                borderRadius: theme.radii[8],
                backgroundColor: colors().surfaceSubtle,
              }}
            >
              <View
                style={{
                  width: 7,
                  height: 7,
                  marginTop: theme.spacing.xxs,
                  flexShrink: 0,
                  borderRadius: theme.radii.pill,
                  backgroundColor:
                    credentialStorage() === "secure"
                      ? colors().live
                      : colors().warning,
                }}
              />
              <Typography variant="caption" style={{ flex: 1 }}>
                {credentialStorage() === "secure"
                  ? "Secret Service is unlocked. Keys never cross into controller state, settings files, URLs, logs, or overlay payloads."
                  : "Secret Service is locked. Keys entered now are kept in memory only and are gone when Polyglot quits. Unlock it, then reopen Settings to save to the keychain."}
              </Typography>
            </View>
          </Card>

          <Card
            testID="organization-balance-card"
            title="Organization balance"
            description="Remaining prepaid Soniox balance"
            actions={
              organizationCredential() === "missing" ? undefined : (
                <Button label="Refresh" tone="secondary" size="sm" />
              )
            }
          >
            <If when={organizationCredential() === "missing"}>
              <View
                style={{
                  flex: 1,
                  alignItems: "flex-start",
                  justifyContent: "center",
                  gap: theme.spacing.xs,
                }}
              >
                <Badge label="No organization key" tone="warning" dot={false} />
                <Typography variant="sectionTitle">
                  Balance unavailable
                </Typography>
                <Typography variant="caption" style={{ maxWidth: 310 }}>
                  Add the organization key to display your prepaid Soniox
                  balance. It is only used for reads.
                </Typography>
                <Button
                  label="Add organization key"
                  tone="secondary"
                  size="sm"
                  style={{ marginTop: theme.spacing.sm }}
                  onPress={() => openEditor("organization")}
                />
              </View>
            </If>
            <If when={organizationCredential() !== "missing"}>
              <View style={{ flex: 1, minHeight: 0, flexDirection: "column" }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: theme.spacing.md,
                    paddingBottom: theme.spacing.md,
                    borderBottomWidth: 1,
                    borderStyle: "solid",
                    borderColor: colors().border,
                  }}
                >
                  <View>
                    <Typography variant="label">Available balance</Typography>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "baseline",
                        gap: theme.spacing.xxs,
                        marginTop: theme.spacing.xxs,
                      }}
                    >
                      <Typography variant="display">$42.18</Typography>
                      <Typography variant="body" color="muted">
                        USD
                      </Typography>
                    </View>
                  </View>
                  <Badge
                    label={
                      organizationCredential() === "session"
                        ? "Session only"
                        : "Up to date"
                    }
                    tone={
                      organizationCredential() === "session"
                        ? "warning"
                        : "live"
                    }
                  />
                </View>

                <View
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: theme.spacing.md,
                    paddingVertical: theme.spacing.md,
                  }}
                >
                  <View>
                    <Typography variant="overline">Granted / free</Typography>
                    <Typography
                      variant="label"
                      color="ink"
                      family="mono"
                      weight="regular"
                      style={{ marginTop: theme.spacing.xxs }}
                    >
                      $10.00 USD
                    </Typography>
                  </View>
                  <View>
                    <Typography variant="overline">
                      Last successful update
                    </Typography>
                    <Typography
                      variant="label"
                      color="ink"
                      family="mono"
                      weight="regular"
                      style={{ marginTop: theme.spacing.xxs }}
                    >
                      Today, 14:32:08
                    </Typography>
                  </View>
                </View>

                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: theme.spacing.xs,
                  }}
                >
                  <Button label="Open billing console" tone="ghost" size="sm" />
                  <IconButton
                    icon="arrow-square-out"
                    label="Open Soniox billing console"
                    tone="ghost"
                  />
                </View>
                <Typography variant="caption" style={{ marginTop: "auto" }}>
                  {organizationCredential() === "session"
                    ? "Balance reads use this session's organization key · available while Polyglot is running"
                    : "Polled every 5 minutes while visible · not a live per-caption meter"}
                </Typography>
              </View>
            </If>
          </Card>

          <Card
            testID="local-overlay-server-card"
            title="Local overlay server"
            description="Loopback-only HTTP and WebSocket delivery"
            actions={
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: theme.spacing.xs,
                }}
              >
                <Badge label="Healthy" tone="live" />
                <Button label="Restart server" tone="ghost" size="sm" />
              </View>
            }
          >
            <View
              style={{
                display: "grid",
                gridTemplateColumns: "1.4fr 0.7fr",
                gap: theme.spacing.sm,
              }}
            >
              <TextField
                label="Bind address"
                defaultValue="127.0.0.1"
                hint="Non-loopback binding is unavailable"
                showHint
                readonly
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextField
                label="Port"
                defaultValue="43117"
                hint="Restart required"
                showHint
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
            <View
              testID="server-status"
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.xs,
                marginTop: theme.spacing.md,
              }}
            >
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: theme.radii.pill,
                  backgroundColor: colors().live,
                }}
              />
              <Typography variant="caption" color="live">
                1 overlay connected · health check passing · OBS URL stable
              </Typography>
            </View>
          </Card>

          <Card
            testID="caption-behavior-card"
            title="Caption behavior"
            description="Bounded windows and predictable cleanup"
            actions={
              <Button
                label="Edit appearance"
                tone="ghost"
                size="sm"
                onPress={() => switchTab("appearance")}
              />
            }
          >
            <SettingRow
              title="Clear captions"
              description="Clears both previews without stopping capture"
            >
              <Badge label="Immediate" tone="accent" dot={false} />
            </SettingRow>
            <View
              testID="caption-behavior-note"
              style={{
                padding: theme.spacing.sm,
                borderRadius: theme.radii[8],
                backgroundColor: colors().surfaceSubtle,
              }}
            >
              <Typography variant="caption">
                Stop, terminal errors, and socket loss always clear the overlay.
                Reconnects never replay stale pre-outage captions.
              </Typography>
            </View>
          </Card>

          <Card
            testID="privacy-card"
            title="Privacy & local data"
            description="Only Soniox receives microphone audio and generated text"
            style={{ gridColumn: "1 / -1" }}
            actions={<Button label="Privacy details" tone="ghost" size="sm" />}
          >
            <View
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                width: "100%",
              }}
            >
              {privacyItems.map((item, index) => (
                <View
                  style={{
                    minWidth: 0,
                    paddingHorizontal: theme.spacing.lg,
                    paddingLeft: index === 0 ? 0 : theme.spacing.lg,
                    paddingRight:
                      index === privacyItems.length - 1 ? 0 : theme.spacing.lg,
                    borderRightWidth: index === privacyItems.length - 1 ? 0 : 1,
                    borderStyle: "solid",
                    borderColor: colors().border,
                  }}
                >
                  <Typography variant="label" color="ink" weight="semibold">
                    {item.title}
                  </Typography>
                  <Typography
                    variant="caption"
                    style={{
                      marginTop: theme.spacing.xxs,
                      numberOfLines: 2,
                      lineHeight:
                        theme.typography.fontSizes[11] *
                        theme.typography.lineHeights.compact,
                    }}
                  >
                    {item.description}
                  </Typography>
                </View>
              ))}
            </View>
          </Card>
        </View>
      </ScreenContent>
      <If when={editor() !== null}>
        <CredentialDialog
          kind={editor()?.kind ?? "project"}
          configured={editor()?.configured ?? false}
          storage={credentialStorage()}
          onClose={() => editor.set(null)}
          onVerify={verifyCredential}
          onSaved={handleSaved}
        />
      </If>
    </View>
  );
};
