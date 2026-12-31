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

Installable builds are attached to the [latest GitHub release](https://github.com/ahmedbananna2-boop/Draftline/releases/latest):

| Platform | Download | How to use |
| --- | --- | --- |
| Android | [draftline-debug.apk](https://github.com/ahmedbananna2-boop/Draftline/releases/download/v0.1.0/draftline-debug.apk) | Install the APK on your device (allow install from unknown sources). |
| Windows | [Draftline-0.1.0-portable.zip](https://github.com/ahmedbananna2-boop/Draftline/releases/download/v0.1.0/Draftline-0.1.0-portable.zip) | Unzip anywhere and run `Draftline.exe`. |
| Linux | [Draftline-0.1.0-linux.tar.gz](https://github.com/ahmedbananna2-boop/Draftline/releases/download/v0.1.0/Draftline-0.1.0-linux.tar.gz) | Extract and run `linux-unpacked/draftline`. |

Local builds go to `release/`: Android via `pnpm android:apk`, and desktop builds via `pnpm desktop:pack` (which uses `electron-builder.yml`: `win.target: portable`, `linux.target: AppImage`).

## Development

- `pnpm install`
- `pnpm dev` — web dev server
- `pnpm build` — typecheck + production build
- `pnpm test` — node tests
- `pnpm test:ui` — UI tests
- `pnpm typecheck`, `pnpm lint`
- `pnpm desktop:run` — run the Electron shell locally
- `pnpm desktop:pack` — package Windows/Linux desktop builds
