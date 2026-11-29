//! The caption theme the overlay paints with, validated at the boundary.
//!
//! The controller owns appearance persistence; it sends the whole theme on
//! every edit. These values are not secret, but they reach a browser canvas,
//! so every field is checked and clamped before it is stored or served.

use nsh_core::prelude::*;
use serde::Serialize;

/// Horizontal alignment of caption lines.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PropEnum, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum CaptionAlignment {
    /// Lines start at the left edge.
    Left,
    /// Lines are centered.
    #[default]
    Center,
    /// Lines end at the right edge.
    Right,
}

/// Where the caption block sits vertically.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PropEnum, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum CaptionPlacement {
    /// Near the top edge.
    Top,
    /// In the middle.
    Center,
    /// Near the bottom edge.
    #[default]
    Bottom,
}

/// One caption appearance configuration, shared with the controller.
#[derive(Debug, Clone, PartialEq, JsObject, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayTheme {
    /// Caption font family name; resolved by the browser's font system.
    pub font_family: String,
    /// Caption size in px at 1920 wide.
    pub caption_size: f64,
    /// Caption font weight, as a CSS weight number.
    pub font_weight: String,
    /// Caption text color.
    pub text_color: String,
    /// Caption background color.
    pub background_color: String,
    /// Caption text alignment.
    pub text_alignment: CaptionAlignment,
    /// Caption placement.
    pub placement: CaptionPlacement,
    /// Maximum caption width in px at 1920 wide.
    pub max_width: f64,
    /// Vertical offset in px at 1920 wide.
    pub vertical_offset: f64,
    /// Horizontal offset in px at 1920 wide.
    pub horizontal_offset: f64,
    /// Background padding in px at 1920 wide.
    pub background_padding: f64,
    /// Background corner radius in px at 1920 wide.
    pub corner_radius: f64,
    /// Horizontal page padding in px at 1920 wide.
    pub page_padding: f64,
    /// Finalized segments kept on screen.
    pub finalized_segments: usize,
    /// Line-height multiple.
    pub line_height: f64,
    /// Idle delay before captions fade, in seconds.
    pub idle_delay: f64,
    /// Fade duration in milliseconds.
    pub fade_duration: f64,
    /// Partial text opacity in percent.
    pub text_opacity: f64,
    /// Background opacity in percent.
    pub background_opacity: f64,
    /// Whether caption text uses a shadow.
    pub text_shadow: bool,
}

impl Default for OverlayTheme {
    /// Mirror of the controller's `DEFAULT_APPEARANCE`.
    fn default() -> Self {
        Self {
            font_family: "JetBrains Mono".to_owned(),
            caption_size: 36.0,
            font_weight: "600".to_owned(),
            text_color: "#FFFFFF".to_owned(),
            background_color: "#000000".to_owned(),
            text_alignment: CaptionAlignment::Center,
            placement: CaptionPlacement::Bottom,
            max_width: 1200.0,
            vertical_offset: 64.0,
            horizontal_offset: 0.0,
            background_padding: 20.0,
            corner_radius: 12.0,
            page_padding: 96.0,
            finalized_segments: 2,
            line_height: 1.25,
            idle_delay: 7.0,
            fade_duration: 500.0,
            text_opacity: 100.0,
            background_opacity: 80.0,
            text_shadow: true,
        }
    }
}

impl OverlayTheme {
    /// A copy whose every field is safe to store and serve.
    pub(crate) fn validated(mut self) -> Self {
        let fallback = Self::default();
        self.font_family = font_family(&self.font_family, &fallback.font_family);
        self.caption_size = clamp(self.caption_size, 8.0, 160.0, fallback.caption_size);
        self.font_weight = match self.font_weight.as_str() {
            "400" | "500" | "600" | "700" => self.font_weight,
            _ => fallback.font_weight,
        };
        self.text_color = hex_color(&self.text_color, &fallback.text_color);
        self.background_color = hex_color(&self.background_color, &fallback.background_color);
        self.max_width = clamp(self.max_width, 200.0, 1920.0, fallback.max_width);
        self.vertical_offset = clamp(self.vertical_offset, 0.0, 400.0, fallback.vertical_offset);
        self.horizontal_offset = clamp(self.horizontal_offset, 0.0, 400.0, 0.0);
        self.background_padding = clamp(
            self.background_padding,
            0.0,
            100.0,
            fallback.background_padding,
        );
        self.corner_radius = clamp(self.corner_radius, 0.0, 100.0, fallback.corner_radius);
        self.page_padding = clamp(self.page_padding, 0.0, 400.0, fallback.page_padding);
        self.finalized_segments = self.finalized_segments.min(5);
        self.line_height = clamp(self.line_height, 1.0, 2.0, fallback.line_height);
        self.idle_delay = clamp(self.idle_delay, 0.0, 60.0, fallback.idle_delay);
        self.fade_duration = clamp(self.fade_duration, 0.0, 5_000.0, fallback.fade_duration);
        self.text_opacity = clamp(self.text_opacity, 0.0, 100.0, 100.0);
        self.background_opacity = clamp(self.background_opacity, 0.0, 100.0, 80.0);
        self
    }
}

/// `value` when it is a finite number in range, else `fallback`.
fn clamp(value: f64, min: f64, max: f64, fallback: f64) -> f64 {
    if value.is_finite() && (min..=max).contains(&value) {
        value
    } else {
        fallback
    }
}

/// A `#RGB`, `#RGBA`, `#RRGGBB` or `#RRGGBBAA` color, else `fallback`.
fn hex_color(value: &str, fallback: &str) -> String {
    let digits = value.strip_prefix('#').unwrap_or("");
    let valid =
        matches!(digits.len(), 3 | 4 | 6 | 8) && digits.bytes().all(|b| b.is_ascii_hexdigit());
    if valid {
        value.to_ascii_uppercase()
    } else {
        fallback.to_owned()
    }
}

/// A font family name that cannot break the canvas font shorthand.
fn font_family(value: &str, fallback: &str) -> String {
    let name: String = value
        .trim()
        .chars()
        .filter(|c| c.is_alphanumeric() || matches!(c, ' ' | '.' | '-' | '_' | '+'))
        .take(128)
        .collect();
    let name = name.trim();
    if name.is_empty() {
        fallback.to_owned()
    } else {
        name.to_owned()
    }
}
