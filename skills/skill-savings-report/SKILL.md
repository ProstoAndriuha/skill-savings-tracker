---
name: skill-savings-report
description: Read-only audit of Antigravity transcript.jsonl logs and local setup: token usage, batched round-trips, conservative API USD savings, A/B comparisons, baseline prompt budget (--budget), prompt cache drop diagnostics (--cache-doctor), hooks audit (--hooks), and transcript redaction (--redact). Use when the user asks how much tokens/money skills saved, why prompt cache dropped, what plugins/MCP/rules cost per turn, or to audit hooks or redact a transcript.
---

# Skill Savings & Transcript Auditor

Run the zero-dependency, read-only auditor script and present the exact numbers. Note that `--today` / `--yesterday` / `--week` / `--month` use local timezone by default, and USD values use estimated reference pricing with a conservative cached-rate model for avoided context rounds.

```bash
node ~/.gemini/config/plugins/skill-savings-tracker/scripts/report.mjs --today
```

Audit modes:
- Default: token spend, batched round-trips, conservative savings by skill/project/model
- `--budget`: baseline per-turn prompt tax from installed rules, skill index metadata, and MCP tool schemas
- `--cache-doctor`: diagnose prompt cache drops (model switches, TTL idle gaps, media reads after 150k, system/hook injections) and extra USD spent
- `--hooks`: inspect `hooks.json` across plugins for missing scripts, wildcard hot-event matchers, high timeouts, and duplicate hooks
- `--redact <chatId|file>` (optional `--out <file>`): sanitize secrets, emails, IPs, and home paths from a `transcript.jsonl` (stdout by default)

Common flags:
- Date presets (local timezone): `--today`, `--yesterday`, `--week`, `--month`
- Custom range: `--days N`, `--since YYYY-MM-DD`, `--until YYYY-MM-DD`, `--tz <IANA>`
- Filters: `--chat <conversationId>`, `--model <substr>`, `--project <substr>`, `--top N` (default `15`)
- Diagnostics: `--audit` (baseline breakdown, noisy outputs, cache-miss spikes, `/compact` opportunity, `[lean-ctx]` nudges, dup/seq reads, bloated chats, daily trend)
- A/B comparison: `--compare YYYY-MM-DD` (before vs after metrics)
- Output formats: `--json`, `--md`, `--svg` (anonymized summary card; optional `--out <file>`), `--csv [days|projects|skills|models]`
- Sources & paths: `--agent auto|antigravity|claude`, `--dir <path>` (or `AGY_BRAIN_DIR`), `--claude-dir <path>` (or `CLAUDE_PROJECTS_DIR`), `--config <path>`, `--config-dir <path>`, `--mcp-dir <path>`
