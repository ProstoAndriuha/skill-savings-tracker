# Changelog

## v2.2.0 — 2026-12-30

### Added
- **Claude Code JSONL support (`scripts/claude-adapter.mjs`):** Auto-discovers `~/.claude/projects/**/*.jsonl` (or `--claude-dir <path>` / `CLAUDE_PROJECTS_DIR`) and normalizes Claude Code sessions for both the default savings/usage report and `--cache-doctor`. Select source with `--agent auto|antigravity|claude`.
- **Shareable Anonymized SVG Cards (`--svg`, `scripts/svg-card.mjs`):** Generates crisp dark-mode SVG summary cards for savings, `--cache-doctor`, and `--budget` without chat IDs or local paths (`stdout` by default; writes to disk only with `--out <file>`).
- **Actionable `--cache-doctor` Recommendations:** Prints prioritized, dollar-quantified mitigation tips for top cache-drop root causes (`model-switch`, `ttl-idle-gap`, `system-or-hook-mutation`, `media-after-150k`, `context-compact-or-reset`, `unknown-prefix-change`) in both text and Markdown outputs.
- **README Preview Cards:** Added anonymized SVG preview cards and updated v2.2.0 CLI examples for `--cache-doctor`, `--budget`, and savings.

## v2.1.0 — 2026-12-27

### Added
- **Baseline Prompt Budget (`--budget`, `scripts/budget.mjs`):** Measures always-on rules, enabled skill metadata index, and MCP tool schemas (lazy vs full), detects duplicate MCP tool names across servers, and estimates per-100-turn baseline cost.
- **Prompt Cache Doctor (`--cache-doctor`, `scripts/cache-doctor.mjs`):** Pinpoints non-cold prompt cache drops by root cause (`model-switch`, `media-after-150k`, `media-injected`, `ttl-idle-gap`, `context-compact-or-reset`, `system-or-hook-mutation`, `unknown-prefix-change`) and calculates extra USD wasted vs cached input rates.
- **Hook Guard Audit (`--hooks`, `scripts/hooks-audit.mjs`):** Audits `hooks.json` across `~/.gemini/config` and installed plugins for missing scripts, wildcard hot-event matchers, high timeouts (`>10s`), duplicate event/matcher registrations, and inline/network commands.
- **Safe Transcript Redaction (`--redact <id|file>`, `scripts/redact.mjs`):** Sanitizes API keys, GitHub/AWS/Slack tokens, JWTs, Bearer headers, emails, non-loopback IPv4s, and Linux/macOS/Windows home paths while preserving valid JSONL (`stdout` by default; opt-in `--out <file>`).
- Full `text`, `--md`, and `--json` formatting support for `--budget`, `--cache-doctor`, and `--hooks`.
- Unit tests covering all 4 new modules in `test/report.test.mjs`.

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
