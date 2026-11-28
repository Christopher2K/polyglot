import { View } from "nsh";
import { Badge } from "../components/badge";
import { Button, IconButton } from "../components/button";
import { Card } from "../components/card";
import { ScreenContent } from "../components/screen-content";
import { SettingRow } from "../components/setting-row";
import { TextField } from "../components/text-field";
import { Typography } from "../components/typography";
import { switchTab } from "../routing";
import { theme, useThemeColors } from "../styles/theme";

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

/** Static Settings controller populated with representative mock values. */
export const SettingsScreen = () => {
  const colors = useThemeColors();

  return (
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
          actions={<Badge label="Secure storage" tone="live" dot={false} />}
        >
          <SettingRow
            title="Project API key"
            description="Configured · required for real-time translation"
          >
            <Badge label="Configured" tone="neutral" dot={false} />
            <Button label="Replace" tone="ghost" size="sm" />
          </SettingRow>
          <SettingRow
            title="Organization API key"
            description="Configured · read-only balance access"
          >
            <Badge label="Configured" tone="neutral" dot={false} />
            <Button label="Replace" tone="ghost" size="sm" />
          </SettingRow>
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
                backgroundColor: colors().live,
              }}
            />
            <Typography variant="caption" style={{ flex: 1 }}>
              Secret Service is unlocked. Keys never cross into controller
              state, settings files, URLs, logs, or overlay payloads.
            </Typography>
          </View>
        </Card>

        <Card
          testID="organization-balance-card"
          title="Organization balance"
          description="Remaining prepaid Soniox balance"
          actions={<Button label="Refresh" tone="secondary" size="sm" />}
        >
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
            <Badge label="Up to date" tone="live" />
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
              <Typography variant="overline">Last successful update</Typography>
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
            Polled every 5 minutes while visible · not a live per-caption meter
          </Typography>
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
  );
};
