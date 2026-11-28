import { View } from "nsh";
import type { ViewProps } from "nsh/types";
import { AppearancePreviewCard } from "../components/appearance-preview-card";
import { Button } from "../components/button";
import { Card } from "../components/card";
import { ColorField } from "../components/color-field";
import { ScreenContent } from "../components/screen-content";
import { SelectField } from "../components/select-field";
import { SliderField } from "../components/slider-field";
import { StatusNote } from "../components/status-note";
import { ToggleRow } from "../components/toggle-row";
import { theme } from "../styles/theme";

const fontFamilies = [{ value: "jetbrains-mono", title: "JetBrains Mono" }];
const captionSizes = [{ value: "36", title: "36 px" }];
const finalizedSizes = [{ value: "30", title: "30 px" }];
const fontWeights = [{ value: "600", title: "Semibold" }];
const alignments = [{ value: "center", title: "Center" }];
const placements = [{ value: "bottom", title: "Bottom" }];
const segmentCounts = [{ value: "2", title: "2 segments" }];
const lineHeights = [{ value: "1.25", title: "1.25" }];

const FieldPair = (props: Pick<ViewProps, "children">) => (
  <View
    style={{
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
      alignItems: "start",
      gap: theme.spacing.sm,
    }}
  >
    {props.children}
  </View>
);

const ControlStack = (props: Pick<ViewProps, "children">) => (
  <View style={{ flex: 1, minWidth: 0, gap: theme.spacing.md }}>
    {props.children}
  </View>
);

/** Static Appearance controller populated with representative mock values. */
export const AppearanceScreen = () => (
  <ScreenContent testID="appearance-screen">
    <AppearancePreviewCard />
    <View
      style={{
        width: "100%",
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)",
        alignItems: "stretch",
        gap: theme.spacing.lg,
      }}
    >
      <Card
        title="Typography"
        description="Validated local fonts and text styling"
        style={{ minHeight: 445 }}
        actions={<Button label="Import font" tone="secondary" size="sm" />}
      >
        <ControlStack>
          <SelectField
            label="Font family"
            items={fontFamilies}
            value="jetbrains-mono"
          />
          <FieldPair>
            <SelectField label="Caption size" items={captionSizes} value="36" />
            <SelectField
              label="Finalized size"
              items={finalizedSizes}
              value="30"
            />
          </FieldPair>
          <FieldPair>
            <SelectField label="Font weight" items={fontWeights} value="600" />
            <SliderField
              label="Finalized opacity"
              valueLabel="75%"
              defaultValue={75}
              min={0}
              max={100}
            />
          </FieldPair>
          <FieldPair>
            <ColorField
              label="Text color"
              color="captionText"
              value="--color-caption-text"
            />
            <ColorField
              label="Background"
              color="captionBackgroundBase"
              value="--color-caption-bg-base"
            />
          </FieldPair>
        </ControlStack>
      </Card>

      <Card
        title="Layout"
        description="Position, width, spacing, and alignment"
        style={{ minHeight: 445 }}
      >
        <ControlStack>
          <FieldPair>
            <SelectField
              label="Text alignment"
              items={alignments}
              value="center"
            />
            <SelectField label="Placement" items={placements} value="bottom" />
          </FieldPair>
          <FieldPair>
            <SliderField
              label="Maximum width"
              valueLabel="1200 px"
              defaultValue={1200}
              min={400}
              max={1600}
              step={20}
            />
            <SliderField
              label="Vertical offset"
              valueLabel="64 px"
              defaultValue={64}
              min={0}
              max={160}
              step={4}
            />
          </FieldPair>
          <FieldPair>
            <SliderField
              label="Horizontal offset"
              valueLabel="0 px"
              defaultValue={0}
              min={0}
              max={160}
              step={4}
            />
            <SliderField
              label="Background padding"
              valueLabel="20 px"
              defaultValue={20}
              min={0}
              max={50}
            />
          </FieldPair>
          <FieldPair>
            <SliderField
              label="Corner radius"
              valueLabel="12 px"
              defaultValue={12}
              min={0}
              max={30}
            />
            <SliderField
              label="Page padding"
              valueLabel="96 px"
              defaultValue={96}
              min={0}
              max={160}
              step={4}
            />
          </FieldPair>
          <StatusNote label="Changes saved automatically" />
        </ControlStack>
      </Card>

      <Card
        title="Visibility & timing"
        description="Predictable cleanup and caption visibility"
        style={{ minHeight: 445 }}
      >
        <ControlStack>
          <FieldPair>
            <SelectField
              label="Finalized segments"
              items={segmentCounts}
              value="2"
            />
            <SelectField label="Line height" items={lineHeights} value="1.25" />
          </FieldPair>
          <FieldPair>
            <SliderField
              label="Idle delay"
              valueLabel="7 s"
              defaultValue={7}
              min={0}
              max={9}
              step={0.5}
            />
            <SliderField
              label="Fade duration"
              valueLabel="500 ms"
              defaultValue={500}
              min={0}
              max={1250}
              step={50}
            />
          </FieldPair>
          <FieldPair>
            <SliderField
              label="Text opacity"
              valueLabel="100%"
              defaultValue={100}
              min={0}
              max={100}
            />
            <SliderField
              label="Background opacity"
              valueLabel="80%"
              defaultValue={80}
              min={0}
              max={100}
            />
          </FieldPair>
          <ToggleRow
            title="Text shadow"
            description="Improves readability on bright footage"
            initiallyChecked
          />
          <StatusNote label="Live edits never restart translation" />
        </ControlStack>
      </Card>
    </View>
  </ScreenContent>
);
