import {
  Button,
  Card,
  ColorField,
  ScreenContent,
  SelectField,
  SliderField,
  StatusNote,
  ToggleRow,
} from "@app/components";
import { theme } from "@app/styles/theme";
import { View } from "nsh";
import type { SliderValue } from "nsh/base";
import type { ViewProps } from "nsh/types";
import {
  ALIGNMENTS,
  AVAILABLE_FONTS,
  CAPTION_LINE_HEIGHTS,
  CAPTION_SIZES,
  FINALIZED_SIZES,
  MAX_FADE_DURATION,
  MAX_IDLE_DELAY,
  MAX_SEGMENT_COUNT,
  PLACEMENTS,
  WEIGHT,
} from "./appearance-constants";
import { AppearanceState } from "./appearance-state";
import { AppearancePreviewCard } from "./components/appearance-preview-card";

const fontFamilies = AVAILABLE_FONTS.map((font) => {
  const family = font.name();
  return { value: family, title: family };
});

const captionSizes = CAPTION_SIZES.map((size) => ({
  value: `${size}`,
  title: `${size} px`,
}));
const finalizedSizes = FINALIZED_SIZES.map((size) => ({
  value: `${size}`,
  title: `${size} px`,
}));
const fontWeights = Object.entries(WEIGHT).map(([value, title]) => ({
  value,
  title,
}));
const alignments = Object.entries(ALIGNMENTS).map(([value, title]) => ({
  value,
  title,
}));
const placements = Object.entries(PLACEMENTS).map(([value, title]) => ({
  value,
  title,
}));
const segmentCounts = Array.from(
  { length: MAX_SEGMENT_COUNT + 1 },
  (_, count) => ({
    value: `${count}`,
    title: `${count} ${count === 1 ? "segment" : "segments"}`,
  }),
);
const lineHeights = CAPTION_LINE_HEIGHTS.map((height) => ({
  value: `${height}`,
  title: `${height}`,
}));

const onSelect = <T extends string>(set: (value: T) => void) => {
  return (event: { value: string | null }) => {
    if (event.value !== null) {
      set(event.value as T);
    }
  };
};

const onNumberSelect = (set: (value: number) => void) => {
  return (event: { value: string | null }) => {
    if (event.value !== null) {
      set(Number(event.value));
    }
  };
};

const onSliderChange = (set: (value: number) => void) => {
  return (event: { value: SliderValue }) => {
    if (typeof event.value === "number") {
      set(event.value);
    }
  };
};

const percent = (value: number) => `${value}%`;
const pixels = (value: number) => `${value} px`;
const seconds = (value: number) => `${value} s`;
const milliseconds = (value: number) => `${value} ms`;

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

/** Appearance controller backed by persisted appearance state. */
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
            value={AppearanceState.fontFamily()}
            onChange={onSelect(AppearanceState.updateFontFamily)}
          />
          <FieldPair>
            <SelectField
              label="Caption size"
              items={captionSizes}
              value={String(AppearanceState.captionSize())}
              onChange={onNumberSelect(AppearanceState.updateCaptionSize)}
            />
            <SelectField
              label="Finalized size"
              items={finalizedSizes}
              value={String(AppearanceState.finalizedSize())}
              onChange={onNumberSelect(AppearanceState.updateFinalizedSize)}
            />
          </FieldPair>
          <FieldPair>
            <SelectField
              label="Font weight"
              items={fontWeights}
              value={AppearanceState.fontWeight()}
              onChange={onSelect(AppearanceState.updateFontWeight)}
            />
            <SliderField
              label="Finalized opacity"
              valueLabel={percent(AppearanceState.finalizedOpacity())}
              value={AppearanceState.finalizedOpacity()}
              min={0}
              max={100}
              onChange={onSliderChange(AppearanceState.updateFinalizedOpacity)}
            />
          </FieldPair>
          <FieldPair>
            <ColorField
              label="Text color"
              value={AppearanceState.textColor()}
              onChange={AppearanceState.updateTextColor}
            />
            <ColorField
              label="Background"
              value={AppearanceState.backgroundColor()}
              onChange={AppearanceState.updateBackgroundColor}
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
              value={AppearanceState.textAlignment()}
              onChange={onSelect(AppearanceState.updateTextAlignment)}
            />
            <SelectField
              label="Placement"
              items={placements}
              value={AppearanceState.placement()}
              onChange={onSelect(AppearanceState.updatePlacement)}
            />
          </FieldPair>
          <FieldPair>
            <SliderField
              label="Maximum width"
              valueLabel={pixels(AppearanceState.maxWidth())}
              value={AppearanceState.maxWidth()}
              min={400}
              max={1600}
              step={20}
              onChange={onSliderChange(AppearanceState.updateMaxWidth)}
            />
            <SliderField
              label="Vertical offset"
              valueLabel={pixels(AppearanceState.verticalOffset())}
              value={AppearanceState.verticalOffset()}
              min={0}
              max={160}
              step={4}
              onChange={onSliderChange(AppearanceState.updateVerticalOffset)}
            />
          </FieldPair>
          <FieldPair>
            <SliderField
              label="Horizontal offset"
              valueLabel={pixels(AppearanceState.horizontalOffset())}
              value={AppearanceState.horizontalOffset()}
              min={0}
              max={160}
              step={4}
              onChange={onSliderChange(AppearanceState.updateHorizontalOffset)}
            />
            <SliderField
              label="Background padding"
              valueLabel={pixels(AppearanceState.backgroundPadding())}
              value={AppearanceState.backgroundPadding()}
              min={0}
              max={50}
              onChange={onSliderChange(AppearanceState.updateBackgroundPadding)}
            />
          </FieldPair>
          <FieldPair>
            <SliderField
              label="Corner radius"
              valueLabel={pixels(AppearanceState.cornerRadius())}
              value={AppearanceState.cornerRadius()}
              min={0}
              max={30}
              onChange={onSliderChange(AppearanceState.updateCornerRadius)}
            />
            <SliderField
              label="Page padding"
              valueLabel={pixels(AppearanceState.pagePadding())}
              value={AppearanceState.pagePadding()}
              min={0}
              max={160}
              step={4}
              onChange={onSliderChange(AppearanceState.updatePagePadding)}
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
              value={String(AppearanceState.finalizedSegments())}
              onChange={onNumberSelect(AppearanceState.updateFinalizedSegments)}
            />
            <SelectField
              label="Line height"
              items={lineHeights}
              value={String(AppearanceState.lineHeight())}
              onChange={onNumberSelect(AppearanceState.updateLineHeight)}
            />
          </FieldPair>
          <FieldPair>
            <SliderField
              label="Idle delay"
              valueLabel={seconds(AppearanceState.idleDelay())}
              value={AppearanceState.idleDelay()}
              min={0}
              max={MAX_IDLE_DELAY}
              step={0.5}
              onChange={onSliderChange(AppearanceState.updateIdleDelay)}
            />
            <SliderField
              label="Fade duration"
              valueLabel={milliseconds(AppearanceState.fadeDuration())}
              value={AppearanceState.fadeDuration()}
              min={0}
              max={MAX_FADE_DURATION}
              step={50}
              onChange={onSliderChange(AppearanceState.updateFadeDuration)}
            />
          </FieldPair>
          <FieldPair>
            <SliderField
              label="Text opacity"
              valueLabel={percent(AppearanceState.textOpacity())}
              value={AppearanceState.textOpacity()}
              min={0}
              max={100}
              onChange={onSliderChange(AppearanceState.updateTextOpacity)}
            />
            <SliderField
              label="Background opacity"
              valueLabel={percent(AppearanceState.backgroundOpacity())}
              value={AppearanceState.backgroundOpacity()}
              min={0}
              max={100}
              onChange={onSliderChange(AppearanceState.updateBackgroundOpacity)}
            />
          </FieldPair>
          <ToggleRow
            title="Text shadow"
            description="Improves readability on bright footage"
            checked={AppearanceState.textShadow()}
            onChange={AppearanceState.updateTextShadow}
          />
          <StatusNote label="Live edits never restart translation" />
        </ControlStack>
      </Card>
    </View>
  </ScreenContent>
);
