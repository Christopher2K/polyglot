import {
  Badge,
  type BadgeTone,
  Button,
  Card,
  IconButton,
  ScreenContent,
  SettingRow,
  TextField,
  Typography,
} from "@app/components";
import { OverlayBridge } from "@app/features/overlay/overlay-bridge";
import { switchTab } from "@app/routing";
import { theme, useThemeColors } from "@app/styles/theme";
import { effect, platform, signal, View } from "nsh";
import {
  Balance,
  type BalanceOutcome,
  type BalanceState,
  type CredentialKind,
  type CredentialResult,
  type CredentialStatus,
  Credentials,
} from "polyglot-native";
import { CredentialDialog } from "./components/credential-dialog";
import { CredentialRow } from "./components/credential-row";
import type { CredentialRowState, CredentialStorage } from "./credentials";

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

const unavailableStatus: CredentialStatus = {
  storage: "unavailable",
  project: "missing",
  organization: "missing",
  projectVerified: false,
  organizationVerified: false,
};

/** The operating system's credential store, named as its own UI does. */
const storageName =
  platform.select({
    macos: "the Keychain",
    windows: "Credential Manager",
    linux: "Secret Service",
    default: "secure storage",
  }) ?? "secure storage";

/** `text` with its first character uppercased, for the start of a sentence. */
const capitalized = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** Settings controller backed by the native credential and balance modules. */
export const SettingsScreen = () => {
  const colors = useThemeColors();
  const credentialStatus = signal<CredentialStatus | null>(null);
  const balance = signal<BalanceState | null>(null);
  const balanceRefreshing = signal(false);
  const removeError = signal("");
  const editor = signal<CredentialEditor | null>(null);
  const removing = signal<CredentialKind | null>(null);
  const overlay = () => OverlayBridge.status();
  const overlayRunning = () => overlay().running;

  effect(() => {
    let active = true;

    void Credentials.getStatus()
      .then((status) => {
        if (active) {
          credentialStatus.set(status);
        }
      })
      .catch(() => {
        if (active) {
          credentialStatus.set(unavailableStatus);
        }
      });

    try {
      balance.set(Balance.getState());
    } catch {
      balance.set(null);
    }

    const timer = setInterval(() => {
      if (!active) {
        return;
      }
      try {
        balance.set(Balance.getState());
      } catch {
        // The native module can disappear only during shutdown.
      }
    }, 15_000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  });

  const rowState = (kind: CredentialKind): CredentialRowState => {
    const status = credentialStatus();
    if (!status) {
      return "checking";
    }
    const presence = kind === "project" ? status.project : status.organization;
    const verified =
      kind === "project" ? status.projectVerified : status.organizationVerified;

    switch (presence) {
      case "missing":
        return "missing";
      case "session":
        return "session";
      case "keychain":
        return verified ? "verified" : "configured";
      case "unknown":
        return status.storage === "locked" ? "locked" : "unavailable";
    }
  };

  const storage = (): CredentialStorage => {
    const status = credentialStatus();
    if (!status) {
      return "unavailable";
    }
    switch (status.storage) {
      case "available":
        return "secure";
      case "locked":
        return "locked";
      case "unavailable":
      case "unsupported":
        return "unavailable";
    }
  };

  const storageBadge = (): { label: string; tone: BadgeTone } => {
    if (!credentialStatus()) {
      return { label: "Checking storage", tone: "neutral" };
    }
    switch (storage()) {
      case "secure":
        return { label: "Secure storage", tone: "live" };
      case "locked":
        return { label: "Storage locked", tone: "warning" };
      case "unavailable":
        return { label: "Storage unavailable", tone: "warning" };
    }
  };

  const storageNote = () => {
    if (!credentialStatus()) {
      return `Checking ${storageName}…`;
    }
    switch (storage()) {
      case "secure":
        return `${capitalized(storageName)} is available. Keys never cross into controller state, settings files, URLs, logs, or overlay payloads.`;
      case "locked":
        return `${capitalized(storageName)} is locked. Keys entered now are kept in memory only and are gone when Polyglot quits. Unlock it, then reopen Settings to save to ${storageName}.`;
      case "unavailable":
        return `${capitalized(storageName)} is unavailable. Keys entered now are kept in memory only and are gone when Polyglot quits.`;
    }
  };

  const openEditor = (kind: CredentialKind) => {
    const status = credentialStatus();
    if (!status) {
      return;
    }
    const presence = kind === "project" ? status.project : status.organization;
    editor.set({
      kind,
      configured: presence === "keychain" || presence === "session",
    });
    removing.set(null);
    removeError.set("");
  };

  const closeEditor = () => {
    const current = editor();
    if (current) {
      void Credentials.cancel(current.kind);
    }
    editor.set(null);
  };

  const applyResult = (result: CredentialResult) => {
    credentialStatus.set(result.status);
    if (result.balance != null) {
      balance.set(result.balance);
    }
  };

  const saveCredential = (
    kind: CredentialKind,
    key: string,
    sessionOnly: boolean,
  ) => Credentials.save(kind, key, sessionOnly);

  const removalMessage = (outcome: CredentialResult["outcome"]) => {
    switch (outcome) {
      case "storageUnavailable":
        return `${capitalized(storageName)} is locked. Unlock it and try again.`;
      case "storageFailed":
        return `Couldn't remove the key from ${storageName}. Try again.`;
      default:
        return "Couldn't remove the key. Try again.";
    }
  };

  const confirmRemoval = () => {
    const kind = removing();
    if (!kind) {
      return;
    }
    removeError.set("");
    void Credentials.remove(kind)
      .then((result) => {
        credentialStatus.set(result.status);
        if (result.balance != null) {
          balance.set(result.balance);
        }
        if (result.outcome === "removed") {
          removing.set(null);
        } else {
          removeError.set(removalMessage(result.outcome));
        }
      })
      .catch(() => {
        removeError.set("Couldn't remove the key. Try again.");
      });
  };

  const refreshBalance = () => {
    if (balanceRefreshing()) {
      return;
    }
    balanceRefreshing.set(true);
    void Balance.refresh()
      .then((result) => {
        balance.set(result.state);
        balanceRefreshing.set(false);
      })
      .catch(() => {
        balanceRefreshing.set(false);
      });
  };

  const projectDescription = () => {
    switch (rowState("project")) {
      case "checking":
        return "Checking Soniox credentials";
      case "missing":
        return "Required for real-time translation";
      case "locked":
        return `${capitalized(storageName)} is locked`;
      case "unavailable":
        return `${capitalized(storageName)} is unavailable`;
      case "session":
        return "Saved this session · real-time access checked at Start";
      case "configured":
        return "Saved · real-time access checked at Start";
      case "verified":
        return "Project key · required for real-time translation";
    }
  };

  const organizationDescription = () => {
    switch (rowState("organization")) {
      case "checking":
        return "Checking Soniox credentials";
      case "missing":
        return "Optional · only needed for balance display";
      case "locked":
        return `${capitalized(storageName)} is locked`;
      case "unavailable":
        return `${capitalized(storageName)} is unavailable`;
      case "session":
        return "Saved this session · read-only balance access";
      case "configured":
        return "Saved · read-only balance access";
      case "verified":
        return "Organization key · read-only balance access";
    }
  };

  const formatUpdated = (milliseconds: number | null | undefined) => {
    if (milliseconds == null) {
      return "Not yet";
    }
    const date = new Date(milliseconds);
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  };

  const balanceErrorLabel = (outcome: BalanceOutcome) => {
    switch (outcome) {
      case "missingKey":
        return "No organization key";
      case "storageLocked":
        return `${storageName} is locked`;
      case "storageUnavailable":
        return `${storageName} is unavailable`;
      case "invalid":
        return "Soniox rejected the organization key";
      case "permission":
        return "the key can't read organization balance";
      case "billing":
        return "the organization balance is exhausted";
      case "rateLimited":
        return "Soniox is rate-limiting balance checks";
      case "network":
        return "couldn't reach Soniox";
      case "timeout":
        return "Soniox didn't respond";
      case "server":
        return "Soniox is unavailable";
      case "updated":
        return "";
    }
  };

  const balanceBadge = (): { label: string; tone: BadgeTone } => {
    const current = balance();
    if (current?.balanceExhausted) {
      return { label: "Exhausted", tone: "warning" };
    }
    if (current?.stale) {
      return { label: "Stale", tone: "warning" };
    }
    if (current?.hasPaymentError) {
      return { label: "Payment issue", tone: "warning" };
    }
    return { label: "Up to date", tone: "live" };
  };

  const balanceNote = () => {
    const current = balance();
    if (current?.lastError) {
      return `Last refresh failed: ${balanceErrorLabel(current.lastError)} · showing the last known balance`;
    }
    if (current?.invoiceBillingEnabled) {
      return "Invoice billing enabled · prepaid balance is not drawn down";
    }
    return "Polled every 5 minutes while visible · not a live per-caption meter";
  };

  const balanceUnavailableNote = () => {
    const current = balance();
    return current?.lastError
      ? `Last refresh failed: ${balanceErrorLabel(current.lastError)}.`
      : "Refresh to check the organization balance.";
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
                label={storageBadge().label}
                tone={storageBadge().tone}
                dot={false}
              />
            }
          >
            <CredentialRow
              title="Project API key"
              description={projectDescription()}
              state={rowState("project")}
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
              state={rowState("organization")}
              optional
              confirming={removing() === "organization"}
              onAdd={() => openEditor("organization")}
              onReplace={() => openEditor("organization")}
              onRemove={() => removing.set("organization")}
              onConfirmRemove={confirmRemoval}
              onCancelRemove={() => removing.set(null)}
            />
            {Boolean(removeError()) && (
              <Typography
                variant="caption"
                color="danger"
                style={{ marginTop: theme.spacing.xs }}
              >
                {removeError()}
              </Typography>
            )}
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
                  backgroundColor: !credentialStatus()
                    ? colors().muted
                    : storage() === "secure"
                      ? colors().live
                      : colors().warning,
                }}
              />
              <Typography
                variant="caption"
                color={
                  !credentialStatus() || storage() === "secure"
                    ? "muted"
                    : "warning"
                }
                style={{ flex: 1 }}
              >
                {storageNote()}
              </Typography>
            </View>
          </Card>

          <Card
            testID="organization-balance-card"
            title="Organization balance"
            description="Remaining prepaid Soniox balance"
            actions={
              rowState("organization") === "missing" ||
              rowState("organization") === "checking" ? undefined : (
                <Button
                  label={balanceRefreshing() ? "Refreshing…" : "Refresh"}
                  tone="secondary"
                  size="sm"
                  disabled={balanceRefreshing()}
                  onPress={refreshBalance}
                />
              )
            }
          >
            <If when={rowState("organization") === "checking"}>
              <View
                style={{
                  flex: 1,
                  alignItems: "flex-start",
                  justifyContent: "center",
                }}
              >
                <Typography variant="caption">
                  Checking the organization key…
                </Typography>
              </View>
            </If>
            <If when={rowState("organization") === "missing"}>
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
            <If
              when={
                (rowState("organization") === "locked" ||
                  rowState("organization") === "unavailable") &&
                balance()?.availableBalanceUsd == null
              }
            >
              <View
                style={{
                  flex: 1,
                  alignItems: "flex-start",
                  justifyContent: "center",
                  gap: theme.spacing.xs,
                }}
              >
                <Badge
                  label={
                    rowState("organization") === "locked"
                      ? "Storage locked"
                      : "Storage unavailable"
                  }
                  tone="warning"
                  dot={false}
                />
                <Typography variant="sectionTitle">
                  Balance unavailable
                </Typography>
                <Typography variant="caption" style={{ maxWidth: 310 }}>
                  {rowState("organization") === "locked"
                    ? "Unlock secure storage and refresh, or use an organization key for this session."
                    : "Secure storage is unavailable. Use an organization key for this session, or restore secure storage."}
                </Typography>
                <Button
                  label="Use session key"
                  tone="secondary"
                  size="sm"
                  style={{ marginTop: theme.spacing.sm }}
                  onPress={() => openEditor("organization")}
                />
              </View>
            </If>
            <If
              when={
                rowState("organization") !== "missing" &&
                rowState("organization") !== "checking" &&
                rowState("organization") !== "locked" &&
                rowState("organization") !== "unavailable" &&
                balance()?.availableBalanceUsd == null
              }
            >
              <View
                style={{
                  flex: 1,
                  alignItems: "flex-start",
                  justifyContent: "center",
                  gap: theme.spacing.xs,
                }}
              >
                <Badge label="No balance" tone="warning" dot={false} />
                <Typography variant="sectionTitle">
                  Balance unavailable
                </Typography>
                <Typography variant="caption" style={{ maxWidth: 310 }}>
                  {balanceUnavailableNote()}
                </Typography>
              </View>
            </If>
            <If
              when={
                rowState("organization") !== "missing" &&
                rowState("organization") !== "checking" &&
                balance()?.availableBalanceUsd != null
              }
            >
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
                      <Typography variant="display">
                        ${balance()?.availableBalanceUsd}
                      </Typography>
                      <Typography variant="body" color="muted">
                        USD
                      </Typography>
                    </View>
                  </View>
                  <Badge
                    label={balanceBadge().label}
                    tone={balanceBadge().tone}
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
                      ${balance()?.freeBalanceUsd ?? "—"} USD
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
                      {formatUpdated(balance()?.updatedAtMs)}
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
                  {balanceNote()}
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
                <Badge
                  label={overlayRunning() ? "Healthy" : "Offline"}
                  tone={overlayRunning() ? "live" : "warning"}
                />
                <Button
                  label="Restart server"
                  tone="ghost"
                  size="sm"
                  disabled={OverlayBridge.restarting()}
                  onPress={OverlayBridge.restart}
                />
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
                defaultValue={overlay().bindAddress}
                hint="Non-loopback binding is unavailable"
                showHint
                readonly
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextField
                label="Port"
                defaultValue={String(overlay().port)}
                hint="Restart required"
                showHint
                readonly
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
                  backgroundColor: overlayRunning()
                    ? colors().live
                    : colors().warning,
                }}
              />
              <Typography
                variant="caption"
                color={overlayRunning() ? "live" : "warning"}
              >
                {overlayRunning()
                  ? `${overlay().clients} overlay${
                      overlay().clients === 1 ? "" : "s"
                    } connected · health check passing · OBS URL stable`
                  : (overlay().error ?? "The overlay server is not running.")}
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
          storage={storage()}
          onClose={closeEditor}
          onSave={saveCredential}
          onResult={applyResult}
        />
      </If>
    </View>
  );
};
