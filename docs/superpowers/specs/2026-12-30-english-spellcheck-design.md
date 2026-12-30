# English spell check with suggestions — design

## Intent

Add an offline English spell checker to Draftline: misspelled words get a subtle wavy underline while writing, and tapping/clicking one shows a small suggestion popover to replace it. No silent auto-replacement, no AI, no network.

## Goals

- Flag unrecognized English words in every prose writing surface (editor blocks, section synopsis, outline synopses, story notes/descriptions, timeline descriptions, note text).
- Tap/click a flagged word to see up to 5 ranked suggestions; choosing one replaces just that word and keeps the caret there.
- "Add to dictionary" remembers custom words (character/place names, invented words) on-device; "Ignore" dismisses for the session.
- Settings toggle: **English spell check** (on by default), persisted locally.
- Lazy-loaded dictionary so app start and home screen are unaffected.

## Non-goals

- Silent auto-correction while typing.
- Grammar checking, style suggestions, or non-English dictionaries.
- Spell checking single-line fields (titles, names, short labels) to avoid noise.
- Syncing settings/custom words across devices or into `.draftline` project backups.

## Constraints

- Local-first: bundled dictionary and pure client-side code; no accounts, telemetry, AI, or network calls.
- Must work in Android WebView, Electron, and desktop browsers.
- No new runtime services; only a bundled English dictionary dependency.

## Approaches considered

- **A. Bundled Hunspell dictionary (`nspell` + `dictionary-en`) with overlay underlines and popover suggestions** — chosen. Accurate vocabulary and real affix-aware suggestions; ~500 KB dictionary loaded lazily. Works offline everywhere.
- **B. Small hand-written typo list** — tiny but misses ordinary vocabulary and gives weak suggestions.
- **C. Native browser/OS spellcheck only** — no consistent underlines/suggestions in Android WebView.

## Design

### Dictionary and checking

- New core module handles tokenization, word lookup, suggestions, and replacement ranges.
- Load `dictionary-en` affix/dic data lazily when spell check is enabled; initialize once with `nspell`.
- Tokenize letter/apostrophe words. Normalize case when checking and preserve case in suggestions.
- Check abbreviation/case handling so capitalized and all-caps forms work.
- Custom dictionary words are loaded from local settings and added to the checker.
- Suggestions come from `nspell.suggest`, capped at 5, cached per word.
- On first open, wait for dictionary lazily; fields re-render once ready.

### UI

- `AutoTextarea` renders an optional underline mirror layer behind the textarea using the same typography/padding/classes so wavy underlines align with words. Works automatically across all existing prose fields.
- A tapped/clicked misspelled word opens a small popover anchored near the word: suggestion buttons, "Add to dictionary", "Ignore".
- Replacing a suggestion updates the owning field through its existing change handler and restores focus/caret after the inserted word.
- Popover closes on outside tap, Escape, scrolling away, or replacing.

### Settings and persistence

- Add `spellcheck: boolean` (default `true`) and `customWords: string[]` to app settings, persisted in IndexedDB meta.
- Settings modal gets a "Writing" section with the spell-check toggle and accepts "Add to dictionary" from the popover.
- Turning the toggle off hides underlines/popovers immediately.

### Edge cases

- Empty fields, single letters, numbers, and words containing digits are ignored.
- Possessives/contractions are checked with straight/smart apostrophes normalized.
- Custom words match case-insensitively.
- Field widths/zoom/editor text size changes keep underlines aligned because the mirror shares the textarea's classes and auto-size measurement.

## Verification

- Unit tests for tokenization, range replacement, dictionary acceptance, typo rejection, suggestions (e.g. `teh → the`, `recieve → receive`), custom words, and case handling.
- UI test: misspelled block text gets an underline mark; tapping shows suggestions; replacing updates text; Settings toggle disables it.
- Typecheck, lint, unit tests, UI test, web build, and Android APK build.
