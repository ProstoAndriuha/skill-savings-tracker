# Skill Savings & Transcript Auditor

[![CI](https://github.com/ProstoAndriuha/skill-savings-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/ProstoAndriuha/skill-savings-tracker/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/node-%E2%89%A5%2018-brightgreen.svg)](package.json)

**Find out where your AI coding agent tokens actually go — 100% locally, zero dependencies, zero hook overhead.**

Read-only CLI auditor for **Google Antigravity** (`transcript.jsonl`) and **Claude Code** (`~/.claude/projects/**/*.jsonl`). Diagnose expensive prompt cache drops, measure your per-turn MCP/rules prompt tax, audit risky hooks, verify real optimizer savings (`agy-fast`, `context-mode`, `token-saver`), and export anonymized SVG summary cards.

```bash
# Find out how much prompt cache drops cost you in the last 7 days (zero install)
npx github:ProstoAndriuha/skill-savings-tracker --week --cache-doctor
```

<p align="center">
  <img src="assets/preview-cache-doctor.svg" alt="Prompt Cache Doctor preview card" width="780" />
</p>

<p align="center">
  <img src="assets/preview-savings.svg" alt="Skill Savings & Transcript Audit preview card" width="780" />
</p>

## Why?

- **Prompt Cache Doctor (`--cache-doctor`):** Pinpoints every non-cold prompt cache drop by root cause (`model-switch`, `ttl-idle-gap`, `system-or-hook-mutation`, `media-after-150k`, `context-compact-or-reset`, `unknown-prefix-change`), calculates exact extra USD wasted vs cached input rates, and prints prioritized mitigation recommendations.
- **Baseline Prompt Budget (`--budget`):** Audits always-on rules, enabled skill metadata, and MCP tool schemas (lazy vs eager + duplicate tool names across servers) to quantify your per-turn token tax before your first message.
- **Antigravity + Claude Code (`--agent auto|antigravity|claude`):** Auto-discovers `~/.gemini/antigravity/brain`, `~/.gemini/antigravity-cli/brain`, and `~/.claude/projects` (or custom paths via `--dir` / `--claude-dir`).
- **Shareable Anonymized SVG Cards (`--svg`):** Generates dark-mode SVG summary cards for savings, `--cache-doctor`, and `--budget` without chat IDs or local paths (`stdout` by default; writes to disk only with `--out <file>`).
- **Hook Guard Audit (`--hooks`):** Scans installed `hooks.json` files for missing scripts, wildcard hot-event matchers (`*` on `PreToolUse`/`PostToolUse`/`PreInvocation`), high timeouts (`>10s`), and competing duplicate hooks.
- **Safe Transcript Redaction (`--redact <id|file>`):** Strips API keys, tokens, JWTs, emails, non-loopback IPs, and home paths while keeping valid JSONL (`stdout` by default; opt-in `--out <file>`).
- **Honest A/B & Savings Math (`--compare`, `--audit`):** Evaluates avoided extra turns at the **cached** input rate (not inflated uncached rates), prevents double-counting intercepted reads, and checks before/after `$/turn`, `Avg Ctx`, and `Cache Hit %`.
- **Zero hooks, zero deps, 100% private:** Pure Node.js built-ins (`fs`, `os`, `path`, `url`). No `PostToolUse` hooks, no background processes, no network requests.

## Requirements

- Node.js 18+

## Quick Start

Run directly without installing:

```bash
# Diagnose prompt cache drops (last 7 days)
npx github:ProstoAndriuha/skill-savings-tracker --week --cache-doctor

# Audit baseline prompt token tax (rules, skills, MCP schemas)
npx github:ProstoAndriuha/skill-savings-tracker --budget

# Today's token spend & optimizer savings
npx github:ProstoAndriuha/skill-savings-tracker --today

# Audit Claude Code sessions only
npx github:ProstoAndriuha/skill-savings-tracker --agent claude --week --cache-doctor

# Generate an anonymized shareable SVG card
npx github:ProstoAndriuha/skill-savings-tracker --week --cache-doctor --svg --out cache-card.svg
```

Or install as a Google Antigravity plugin:

```bash
git clone https://github.com/ProstoAndriuha/skill-savings-tracker.git ~/.gemini/config/plugins/skill-savings-tracker
```

## Usage Examples

```bash
# Last 7 days with full bloat, noisy-tool & /compact audit
node scripts/report.mjs --week --audit

# A/B comparison before vs after enabling an optimizer
node scripts/report.mjs --compare 2026-12-26

# Inspect all installed hooks.json files for dead/risky/duplicate hooks
node scripts/report.mjs --hooks

# Safely redact a transcript before attaching to a bug report
node scripts/report.mjs --redact <chat-id-or-prefix> > redacted.jsonl

# Export Markdown, JSON, CSV, or SVG
node scripts/report.mjs --today --md
node scripts/report.mjs --week --csv=projects
node scripts/report.mjs --budget --svg --out budget.svg
```

### All Flags

| Flag | Description |
| :--- | :--- |
| `--today` / `--yesterday` | Local-timezone calendar day presets |
| `--week` / `--month` | Last 7 or 30 calendar days including today |
| `--days <N>` | Rolling last `N * 24h` |
| `--since <date>` / `--until <date>` | `YYYY-MM-DD` (local midnight / `23:59:59.999`) or ISO timestamp |
| `--tz <IANA>` | Timezone override (e.g. `UTC`, `Europe/Kyiv`) |
| `--agent <mode>` | Transcript source: `auto` (default), `antigravity`, or `claude` |
| `--chat <id>` | Filter to one conversation ID |
| `--model <substr>` | Filter by model substring (or pricing tier for `--budget`) |
| `--project <substr>` | Filter by inferred project name substring |
| `--top <N>` | Max projects shown in table (default: `15`) |
| `--audit` | Show diagnostics, baseline breakdown, top noisy outputs, bloated chats, daily trend |
| `--budget` | Audit baseline prompt token tax across rules, skill index, and MCP schemas |
| `--cache-doctor` | Diagnose prompt cache drops, extra USD wasted, and mitigation tips |
| `--ttl-min <N>` | Idle gap threshold in minutes for `--cache-doctor` (default: `5`) |
| `--hooks` | Audit installed `hooks.json` files (missing scripts, hot wildcards, timeouts, duplicates) |
| `--redact <id\|file>` | Redact secrets, emails, IPs, and home paths from a `transcript.jsonl` to `stdout` |
| `--out <file>` | Optional output file path for `--redact` or `--svg` (only writes when explicitly specified) |
| `--compare <YYYY-MM-DD>` | Before/after A/B comparison |
| `--json` / `--md` / `--svg` / `--csv [mode]` | Output format (`csv` mode: `days`, `projects`, `skills`, `models`) |
| `--dir <path>` | Antigravity brain directory override (comma-separated; env `AGY_BRAIN_DIR`) |
| `--claude-dir <path>` | Claude Code projects directory override (comma-separated; env `CLAUDE_PROJECTS_DIR`) |
| `--config <path>` | Optional JSON config override |
| `--config-dir <path>` | Antigravity config directory override for `--budget` / `--hooks` |
| `--mcp-dir <path>` | Antigravity MCP schema directory override for `--budget` |
| `-h`, `--help` | Show CLI help |

## Sample Output

### Prompt Cache Doctor (`--week --cache-doctor`)

```text
Prompt Cache Doctor v2.2.0 (chats: 178, last 7d (2026-12-24..2026-12-30), tz: UTC, ttl>=5m)
==================================================================================================
Turns: 6 672 | Cold starts: 178 | Cache miss events: 155 | Wasted: ~22 210 641 uncached tok ($44.81 extra vs cached)

By Root Cause:
--------------------------------------------------------------------------------------
Cause                          Events     UncachedTok      Extra$    Share
--------------------------------------------------------------------------------------
model-switch                       52       7 423 770      $15.22    34.0%
unknown-prefix-change              38       5 117 124      $10.36    23.1%
ttl-idle-gap                       38       5 885 163      $10.21    22.8%
system-or-hook-mutation            19       3 022 145       $6.97    15.6%
media-after-150k                    5         675 007       $1.92     4.3%
context-compact-or-reset            3          87 432      $0.125     0.3%

Recommendations:
- Avoid mid-chat model switches (52 events, $15.22 extra) — finish the current phase or open a fresh chat before switching models.
- 38 prefix-change misses ($10.36 extra) — check for dynamic rules, toggled MCP servers, or Plan-Mode toggles mid-session.
- 38 cache drops ($10.21 extra) came from idle gaps >=5m — run /compact or start a fresh chat before resuming long idle sessions.
- 19 cache drops ($6.97 extra) followed SYSTEM_MESSAGE/hook injections — run --hooks and trim noisy hot-event hooks.
```

### Baseline Prompt Budget (`--budget`)

```text
Baseline Prompt Budget Audit v2.2.0 (pricing tier: default)
================================================================================================
Rules: 8 enabled (6 always-on, 2 conditional) -> ~4 058 tok/turn
Skills index: 34 enabled -> ~3 502 tok/turn
MCP servers: 12 (232 tools) -> lazy ~1 730 tok | full schemas ~100 043 tok
Baseline tax / turn: ~9 290 tok (lazy MCP) .. ~107 603 tok (all eager)
Est. cost / 100 turns: cached $0.070..$0.807 | uncached $1.39..$16.14
```

### Skill Savings (`--week`)

```text
Skill Savings & Transcript Audit v2.2.0 (chats: 178, last 7d (2026-12-24..2026-12-30), tz: UTC)
======================================================================================================
Skill             Calls    Ops  SavedRnds    OutKB   DirectTok   AvoidCtxTok   Direct$   AvoidCtx$
------------------------------------------------------------------------------------------------------
agy-fast           1395   3686       2291   2860.1   4 458 210   242 810 120    $12.99      $31.37
context-mode        237    237          0    137.0   1 602 850             0     $4.32     $0.0000
baseline           7732   7732          0  18902.4           0             0   $0.0000     $0.0000
======================================================================================================
API equiv spent: $315.58 | Saved: $48.67 (13.4% of est. baseline) — direct $17.31, avoided ctx $31.37
```

## Methodology

This tool measures **local telemetry** from Antigravity `transcript.jsonl` and Claude Code JSONL logs, clearly separating measured counts from USD estimates:

1. **Direct savings (`DirectTok` / `Direct$`):**
   - **Schema overhead saved:** `savedRounds * 350` tokens at the model's `input` rate.
   - **Read interception (`context-mode`):** Estimated raw file size reported by the `[context-mode protection: ...]` message minus actual returned bytes (`/ 4` tok/byte) at the `input` rate. Blocked calls are **not** double-counted into `baseline`.
   - **Outline/skeleton compression (`quick_outline`, `token_saver_skeleton`):** If the target file(s) still exist on disk (`<= 5 MB` each) and `rawFileBytes > outputBytes`, credits `(rawFileBytes - outputBytes) / 4` tokens at the `input` rate.
2. **Avoided context re-sends (`AvoidCtxTok` / `AvoidCtx$`):**
   - For batched operations (`savedRounds = Math.max(0, ops - 1)` on `agy-fast` or `ctx_batch`), computes `savedRounds * (input_tokens + cache_read_tokens)`.
   - Priced conservatively at the **cached** input rate (`cached`), assuming an extra round-trip would hit prompt cache rather than re-billing full uncached input. (An uncached upper bound is included in JSON only as `savedUsdAvoidCtxUpper`.)
   - Pair with `--compare` to validate real-world `Spent/Turn`, `Avg Ctx`, and `Cache Hit %`.
3. **USD values:** Reference tier estimates only — not an actual invoice. Customize rates freely in config.

## Custom Config

Create `~/.gemini/config/skill-savings-config.json` (or pass `--config <path>`):

```json
{
  "pricing": {
    "my-custom-model": { "input": 2.0, "cached": 0.2, "output": 10.0, "cacheCreate": 2.5 }
  },
  "projectRoots": ["Projects", "work", "src"],
  "mcpSkillAliases": {
    "my-fast-mcp": "my-fast"
  }
}
```

## Privacy & Security

- Read-only filesystem access by default (`transcript.jsonl`, `~/.claude/projects/**/*.jsonl`, optional `.git` marker lookup, and file size `statSync` for outline/skeleton compression estimates).
- Writes to disk **only** when `--out <file>` is explicitly passed with `--redact` or `--svg`.
- Never modifies transcripts, never executes shell commands, never sends telemetry anywhere.

## Testing

```bash
npm test
```

## License

MIT — see [LICENSE](LICENSE).
