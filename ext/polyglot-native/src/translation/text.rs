//! The bounded source and translated preview windows.

/// Characters after which a final token closes its segment.
const TERMINATORS: [char; 7] = ['.', '!', '?', '…', '。', '！', '？'];

/// The longest segment kept before it is closed at a word boundary.
const MAX_SEGMENT_CHARS: usize = 240;

/// The number of completed segments each preview keeps.
const MAX_SEGMENTS: usize = 5;

/// The longest in-progress text each preview keeps.
const MAX_PARTIAL_CHARS: usize = 400;

/// One preview: completed segments behind the text still in progress.
#[derive(Debug, Default)]
struct Window {
    finalized: Vec<String>,
    /// Every segment this session closed, including those dropped below.
    total: usize,
    /// Final tokens not yet closed into a segment.
    current: String,
    /// The latest response's non-final tokens.
    partial: String,
}

impl Window {
    /// Drops the last response's provisional text, which it replaces.
    fn reset_partial(&mut self) {
        self.partial.clear();
    }

    /// Appends one token; final tokens open or close a segment.
    fn push(&mut self, text: &str, is_final: bool) {
        if !is_final {
            self.partial.push_str(text);
            return;
        }

        self.current.push_str(text);
        self.close_if_ready();
    }

    /// Closes the open segment at a sentence end or at the length bound.
    fn close_if_ready(&mut self) {
        let trimmed = self.current.trim_end();
        if trimmed.is_empty() {
            return;
        }

        let ended = trimmed
            .chars()
            .last()
            .is_some_and(|last| TERMINATORS.contains(&last));

        if ended {
            let mut tail = String::new();
            std::mem::swap(&mut self.current, &mut tail);
            self.push_segment(tail.trim().to_owned());
            return;
        }

        if trimmed.chars().count() < MAX_SEGMENT_CHARS {
            return;
        }

        // Too long without punctuation: close at the last word boundary and
        // keep the unfinished tail in `current`.
        let split = self.current.rfind(' ').unwrap_or(self.current.len());
        let mut head = String::new();
        std::mem::swap(&mut self.current, &mut head);
        let tail = head[split..].trim_start().to_owned();
        let segment = head[..split].trim().to_owned();
        self.current = tail;
        if !segment.is_empty() {
            self.push_segment(segment);
        }
    }

    /// Keeps only the newest completed segments.
    fn push_segment(&mut self, segment: String) {
        if segment.is_empty() {
            return;
        }
        self.finalized.push(segment);
        self.total += 1;
        if self.finalized.len() > MAX_SEGMENTS {
            self.finalized.remove(0);
        }
    }

    /// Closes the open segment at an endpoint, punctuation or not.
    fn close(&mut self) {
        let segment = self.current.trim().to_owned();
        if segment.is_empty() {
            return;
        }
        self.current.clear();
        self.push_segment(segment);
    }

    /// The completed segments, oldest first.
    fn finalized(&self) -> Vec<String> {
        self.finalized.clone()
    }

    /// Every segment this session closed, including dropped ones.
    fn total(&self) -> usize {
        self.total
    }

    /// The final text not yet closed plus the current provisional text.
    fn partial(&self) -> String {
        let mut text = String::with_capacity(self.current.len() + self.partial.len());
        text.push_str(&self.current);
        text.push_str(&self.partial);
        let text = text.trim_start();
        let length = text.chars().count();
        if length <= MAX_PARTIAL_CHARS {
            return text.to_owned();
        }
        text.chars().skip(length - MAX_PARTIAL_CHARS).collect()
    }
}

/// One parsed provider token, already classified for its preview.
pub(crate) struct TokenText<'a> {
    /// The token's text.
    pub(crate) text: &'a str,
    /// Whether the provider confirmed it.
    pub(crate) is_final: bool,
    /// Whether it belongs to the translated preview.
    pub(crate) translated: bool,
}

/// The two previews a session maintains.
#[derive(Debug, Default)]
pub(crate) struct CaptionWindows {
    original: Window,
    translated: Window,
}

impl CaptionWindows {
    /// Applies one provider response: provisional text is replaced, final
    /// tokens are appended once.
    pub(crate) fn apply(&mut self, tokens: &[TokenText<'_>]) {
        self.original.reset_partial();
        self.translated.reset_partial();

        for token in tokens {
            let window = if token.translated {
                &mut self.translated
            } else {
                &mut self.original
            };
            window.push(token.text, token.is_final);
        }
    }

    /// The source preview: completed segments and in-progress text.
    pub(crate) fn original(&self) -> (Vec<String>, String) {
        (self.original.finalized(), self.original.partial())
    }

    /// The translated preview: completed segments and in-progress text.
    pub(crate) fn translated(&self) -> (Vec<String>, String) {
        (self.translated.finalized(), self.translated.partial())
    }

    /// Closes the source preview's open segment at an endpoint marker.
    pub(crate) fn close_original(&mut self) {
        self.original.close();
    }

    /// Closes the translated preview's open segment at an endpoint marker.
    pub(crate) fn close_translated(&mut self) {
        self.translated.close();
    }

    /// Every source segment this session closed, including dropped ones.
    pub(crate) fn original_total(&self) -> usize {
        self.original.total()
    }

    /// Every translated segment this session closed, including dropped ones.
    pub(crate) fn translated_total(&self) -> usize {
        self.translated.total()
    }
}
