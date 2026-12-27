---
name: skill-savings-report
description: Read-only audit of Antigravity transcript.jsonl logs for token usage, batched round-trips, conservative API USD savings, A/B comparisons, and context bloat diagnostics across skills (agy-fast, context-mode, token-saver, baseline). Use when the user asks how much tokens, money, or limits skills saved (today, yesterday, last N days, or compared before/after a date).
---

# Skill Savings & Transcript Auditor

Run the zero-dependency, read-only transcript aggregator script and present the exact numbers. Note that `--today` / `--yesterday` / `--week` / `--month` use local timezone by default, and USD values use estimated reference pricing with a conservative cached-rate model for avoided context rounds.

```bash
node ~/.gemini/config/plugins/skill-savings-tracker/scripts/report.mjs --today
```

Common flags:
- Date presets (local timezone): `--today`, `--yesterday`, `--week`, `--month`
- Custom range: `--days N`, `--since YYYY-MM-DD`, `--until YYYY-MM-DD`, `--tz <IANA>`
- Filters: `--chat <conversationId>`, `--model <substr>`, `--project <substr>`, `--top N` (default `15`)
- Diagnostics: `--audit` (baseline breakdown, noisy outputs, cache-miss spikes, `/compact` opportunity, `[lean-ctx]` nudges, dup/seq reads, bloated chats, daily trend)
- A/B comparison: `--compare YYYY-MM-DD` (before vs after metrics)
- Output formats: `--json`, `--md`, `--csv [days|projects|skills|models]`
- Paths & config: `--dir <path>` (or `AGY_BRAIN_DIR`), `--config <path>` (defaults to `~/.gemini/config/skill-savings-config.json` if present)
