import {
  Badge,
  type BadgeTone,
  Button,
  SettingRow,
  Typography,
} from "@app/components";
import { split } from "nsh";
import type { StyleProp, ViewStyle } from "nsh/types";
import type { CredentialRowState } from "../credentials";

/** Settings row for one Soniox credential. */
export type CredentialRowProps = {
  /** Visible credential name. */
  title: string;
  /** Configured state and key role. */
  description: string;
  /** Current controller state. */
  state: CredentialRowState;
  /** Whether an absent key is optional. */
  optional?: boolean;
  /** Shows the inline removal confirmation. */
  confirming?: boolean;
  /** Locks add, replace, and remove while a session is active. */
  disabled?: boolean;
  /** Opens the add dialog. */
  onAdd: () => void;
  /** Opens the replace dialog. */
  onReplace: () => void;
  /** Starts the inline removal confirmation. */
  onRemove: () => void;
  /** Completes removal. */
  onConfirmRemove: () => void;
  /** Cancels removal. */
  onCancelRemove: () => void;
  /** Native styles applied to the row. */
  style?: StyleProp<ViewStyle>;
};

/** Credential setting with configured, missing, session, locked, and confirm states. */
export const CredentialRow = (props: CredentialRowProps) => {
  const [row] = split(props, [
    "title",
    "description",
    "state",
    "optional",
    "confirming",
    "disabled",
    "onAdd",
    "onReplace",
    "onRemove",
    "onConfirmRemove",
    "onCancelRemove",
    "style",
  ]);

  const badge = (): { label: string; tone: BadgeTone } => {
    switch (row.state) {
      case "checking":
        return { label: "Checking", tone: "neutral" };
      case "missing":
        return row.optional
          ? { label: "Optional", tone: "neutral" }
          : { label: "Not configured", tone: "warning" };
      case "locked":
        return { label: "Locked", tone: "warning" };
      case "unavailable":
        return { label: "Unavailable", tone: "warning" };
      case "verified":
        return { label: "Verified", tone: "live" };
      case "configured":
        return { label: "Configured", tone: "neutral" };
      case "session":
        return { label: "Session only", tone: "warning" };
    }
  };

  return (
    <SettingRow
      title={row.title}
      description={row.description}
      style={row.style}
    >
      {row.confirming ? (
        <>
          <Typography variant="caption" color="danger">
            Remove key?
          </Typography>
          <Button
            label="Cancel"
            tone="ghost"
            size="sm"
            disabled={row.disabled}
            onPress={row.onCancelRemove}
          />
          <Button
            label="Remove"
            tone="danger"
            size="sm"
            disabled={row.disabled}
            onPress={row.onConfirmRemove}
          />
        </>
      ) : (
        <>
          <Badge label={badge().label} tone={badge().tone} dot={false} />
          {row.state === "checking" ? null : row.state === "locked" ||
            row.state === "unavailable" ? (
            <Button
              label="Use session key"
              tone="secondary"
              size="sm"
              disabled={row.disabled}
              onPress={row.onAdd}
            />
          ) : row.state === "missing" ? (
            <Button
              label="Add key"
              tone="secondary"
              size="sm"
              disabled={row.disabled}
              onPress={row.onAdd}
            />
          ) : (
            <>
              <Button
                label="Replace"
                tone="ghost"
                size="sm"
                disabled={row.disabled}
                onPress={row.onReplace}
              />
              <Button
                label="Remove"
                tone="ghost"
                size="sm"
                disabled={row.disabled}
                onPress={row.onRemove}
              />
            </>
          )}
        </>
      )}
    </SettingRow>
  );
};
