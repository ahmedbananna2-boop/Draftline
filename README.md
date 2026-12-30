# Draftline

Draftline is a local-first story studio for every kind of writer. It runs on Android, Windows, and Linux; all data stays on the device (IndexedDB), with no accounts, no cloud, and no telemetry.

## Features

- **Formats**: novel/prose, screenplay, stage play, comic script, game story, freeform.
- **Core tools**: Write, Outline, People & Places, Timeline, Notes, Focus mode, word count + goal.
- **Backups**: `.draftline` JSON backup envelopes, plus automatic snapshots.
- **Export**: PDF, DOCX, Markdown, and plain text.
- **Spell-check**: offline `nspell` + `dictionary-en`. Misspelled words get wavy underlines and a suggestion popover (up to 5 suggestions). Add to dictionary / Ignore work per word; the Settings toggle is on by default; single-line title/name fields are skipped; custom words match case-insensitively; custom words and settings are not stored in project backups.
- **Shortcuts**: "Suggest at cursor" (default `Ctrl/⌘+Shift+.`). The customizable scope is **Everything** — app commands, writing shortcuts (Enter/Tab/Backspace/arrow navigation/block styles 1–9), and the spell-check suggestion shortcut. The shortcut editor (in Settings) uses press-to-record, rejects conflicts with a clear message, and Reset all restores defaults.

## Download

Artifacts are written to `release/`:

| Platform | Artifact | How |
| --- | --- | --- |
| Android | `release/draftline-debug.apk` (+ `.sha256`) | `pnpm android:apk` |
| Windows | `release/Draftline-0.1.0-portable.zip` | `pnpm desktop:pack` (win target: portable) |
| Linux | `release/Draftline-0.1.0-linux.tar.gz` | `pnpm desktop:pack` (linux target: AppImage; on this machine the unpacked build was shipped instead) |

`electron-builder.yml` configures `win.target: portable` and `linux.target: AppImage`, so a real run of `pnpm desktop:pack` produces a Windows portable zip and a Linux AppImage.

## Development

- `pnpm install`
- `pnpm dev` — web dev server
- `pnpm build` — typecheck + production build
- `pnpm test` — node tests
- `pnpm test:ui` — UI tests
- `pnpm typecheck`, `pnpm lint`
- `pnpm desktop:run` — run the Electron shell locally
- `pnpm desktop:pack` — package Windows/Linux desktop builds
