# Changelog

## v2.0.0 — 2026-12-27

### Added
- Read-only, zero-dependency modular architecture (`config/defaults.json`, `scripts/analyzer.mjs`, `scripts/formatters.mjs`, `scripts/report.mjs`).
- Auto-discovery of `~/.gemini/antigravity/brain` and `~/.gemini/antigravity-cli/brain` (+ `--dir` / `AGY_BRAIN_DIR`).
- Universal `.git` root project detection with cross-platform Linux, macOS, and Windows path fallbacks.
- Local-timezone date presets (`--today`, `--yesterday`, `--week`, `--month`), `--until`, and `--tz <IANA>`.
- A/B comparison mode (`--compare YYYY-MM-DD`).
- Extended `--audit` diagnostics: top 5 noisy tool outputs, cache-miss spikes, `/compact` opportunity, blocked baseline read count, and `[lean-ctx]` nudge count.
- Export formats: `--md` (GitHub-flavored Markdown) and `--csv [days|projects|skills|models]`.
- Optional user config override (`~/.gemini/config/skill-savings-config.json` or `--config <path>`).
- Unit test suite using `node:test` (`npm test`) and GitHub Actions CI.

### Changed
- Avoided context rounds are now priced conservatively at the **cached** input rate (uncached upper bound exposed in JSON as `savedUsdAvoidCtxUpper`).
- Removed hardcoded personal/locale paths.

### Fixed
- Eliminated double-counting of `context-mode` intercepted `PreToolUse` reads into `baseline`.
- Reset the FIFO tool-call queue on `USER_INPUT` and each `PLANNER_RESPONSE` to prevent drift after aborted turns.
- Added `cache_creation_tokens` accounting and file compression savings for `quick_outline` and `token_saver_skeleton`.

### Removed
- Removed unused `hooks.json` and `hooks/track.mjs` runtime hook overhead.
