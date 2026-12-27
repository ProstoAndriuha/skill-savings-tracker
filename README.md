# Skill Savings & Transcript Auditor

[![CI](https://github.com/ProstoAndriuha/skill-savings-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/ProstoAndriuha/skill-savings-tracker/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/node-%E2%89%A5%2018-brightgreen.svg)](package.json)

A **zero-dependency, 100% local, read-only** transcript auditor for Google Antigravity (`transcript.jsonl`).

Compare real tool efficiency across optimizer plugins (`agy-fast`, `context-mode`, `token-saver`, or any custom MCP server), spot context bloat before it hurts quotas, and run honest before/after A/B checks — with **zero runtime hook overhead**.

## Highlights

- **Zero hooks, zero overhead:** Pure offline CLI script reading `transcript.jsonl` on demand. No `PostToolUse` hooks, no background processes, no extra files written.
- **100% local & private:** Pure Node.js built-ins (`fs`, `os`, `path`, `url`). Zero npm dependencies, zero network requests.
- **Cross-platform auto-discovery:** Finds `~/.gemini/antigravity/brain` and `~/.gemini/antigravity-cli/brain` (or custom paths via `--dir` / `AGY_BRAIN_DIR`). Infers project names via `.git` root discovery with Linux, macOS, and Windows path fallbacks.
- **Conservative, transparent savings math:** Evaluates avoided extra turns at the **cached** input rate (not inflated uncached rates) and avoids double-counting `context-mode` blocked reads into `baseline`.
- **Actionable `--audit` diagnostics:** Top 5 noisy tool outputs, cache-miss spikes, `/compact` savings opportunity, duplicate/sequential `read_file` counts, `[lean-ctx]` nudge counts, bloated chats, and daily trends.
- **Prompt Cache Doctor (`--cache-doctor`):** Attributes every non-cold prompt cache drop to its likely root cause (`model-switch`, `media-after-150k`, `ttl-idle-gap`, `context-compact-or-reset`, `system-or-hook-mutation`) and calculates exact extra USD wasted vs cached rates.
- **Baseline Prompt Budget (`--budget`):** Audits always-on rules, enabled skill metadata, and MCP tool schemas (including duplicate tool names across servers) to quantify per-turn token tax before your first message.
- **Hook Guard Audit (`--hooks`):** Scans all installed `hooks.json` files for missing scripts, wildcard hot-event matchers (`*` on `PreToolUse`/`PostToolUse`/`PreInvocation`), high timeouts (`>10s`), and competing duplicate hooks.
- **Safe Transcript Redaction (`--redact <id|file>`):** Strips API keys, tokens, JWTs, emails, non-loopback IPs, and home paths while keeping valid JSONL (prints to `stdout` by default; writes to disk only with explicit `--out <file>`).
- **A/B comparisons (`--compare YYYY-MM-DD`):** Side-by-side before/after metrics (avg context, avg output, cache hit %, $/turn, save %, fast-tool share, >150k ctx turn %).
- **Flexible exports:** Terminal tables, JSON (`--json`), GitHub-flavored Markdown (`--md`), and RFC-4180 CSV (`--csv days|projects|skills|models`).

## Requirements

- Node.js 18+

## Installation

Run without installing:

```bash
npx github:ProstoAndriuha/skill-savings-tracker --today
```

Or clone into your Antigravity plugins directory:

```bash
git clone https://github.com/ProstoAndriuha/skill-savings-tracker.git ~/.gemini/config/plugins/skill-savings-tracker
```

Or run the script directly from anywhere:

```bash
node scripts/report.mjs --today
```

## Usage

```bash
# Today's savings (local timezone)
node scripts/report.mjs --today

# Last 7 days with full bloat & noise audit
node scripts/report.mjs --week --audit

# A/B comparison before vs after enabling an optimizer
node scripts/report.mjs --compare 2026-12-26

# Audit baseline prompt token tax (rules, skill index, MCP schemas)
node scripts/report.mjs --budget

# Diagnose why prompt cache dropped and how much USD it cost
node scripts/report.mjs --week --cache-doctor

# Inspect all installed hooks.json files for dead/risky/duplicate hooks
node scripts/report.mjs --hooks

# Safely redact a transcript before attaching to a bug report (stdout by default)
node scripts/report.mjs --redact <chat-id-or-prefix> > redacted.jsonl

# Export Markdown or CSV
node scripts/report.mjs --today --md
node scripts/report.mjs --week --csv=projects

# Custom date range, timezone, and filters
node scripts/report.mjs --since 2026-12-01 --until 2026-12-27 --tz UTC --project myapp --model neon
```

### All Flags

| Flag | Description |
| :--- | :--- |
| `--today` / `--yesterday` | Local-timezone calendar day presets |
| `--week` / `--month` | Last 7 or 30 calendar days including today |
| `--days <N>` | Rolling last `N * 24h` |
| `--since <date>` / `--until <date>` | `YYYY-MM-DD` (local midnight / `23:59:59.999`) or ISO timestamp |
| `--tz <IANA>` | Timezone override (e.g. `UTC`, `Europe/Kyiv`) |
| `--chat <id>` | Filter to one conversation ID |
| `--model <substr>` | Filter by model substring |
| `--project <substr>` | Filter by inferred project name substring |
| `--top <N>` | Max projects shown in table (default: `15`) |
| `--audit` | Show diagnostics, baseline breakdown, top noisy outputs, bloated chats, daily trend |
| `--budget` | Audit baseline prompt token tax across rules, skill index, and MCP schemas |
| `--cache-doctor` | Diagnose prompt cache drops and extra USD spent vs cached rate |
| `--ttl-min <N>` | Idle gap threshold in minutes for `--cache-doctor` (default: `5`) |
| `--hooks` | Audit installed `hooks.json` files (missing scripts, hot wildcards, timeouts, duplicates) |
| `--redact <id\|file>` | Redact secrets, emails, IPs, and home paths from a `transcript.jsonl` to `stdout` |
| `--out <file>` | Optional output file path for `--redact` (only writes when explicitly specified) |
| `--compare <YYYY-MM-DD>` | Before/after A/B comparison |
| `--json` / `--md` / `--csv [mode]` | Output format (`csv` mode: `days`, `projects`, `skills`, `models`) |
| `--dir <path>` | Brain directory override (comma-separated allowed; env `AGY_BRAIN_DIR`) |
| `--config <path>` | Optional JSON config override |
| `--config-dir <path>` | Antigravity config directory override for `--budget` / `--hooks` |
| `--mcp-dir <path>` | Antigravity MCP schema directory override for `--budget` |
| `-h`, `--help` | Show CLI help |

## Sample Output

```text
Skill Savings & Transcript Audit v2.0.0 (chats: 25, today (2026-12-27), tz: Europe/Kyiv)
======================================================================================================
Skill             Calls    Ops  SavedRnds    OutKB   DirectTok   AvoidCtxTok   Direct$   AvoidCtx$
------------------------------------------------------------------------------------------------------
agy-fast            223    652        429    511.0     150 150    60 958 341    $0.403       $6.85
context-mode         51     51          0     25.7     332 576             0    $0.910     $0.0000
baseline           1375   1375          0   3735.8           0             0   $0.0000     $0.0000
======================================================================================================
```

## Methodology

This tool measures **local telemetry** from `transcript.jsonl` and clearly separates measured counts from USD estimates:

1. **Direct savings (`DirectTok` / `Direct$`):**
   - **Schema overhead saved:** `savedRounds * 350` tokens at the model's `input` rate.
   - **Read interception (`context-mode`):** Estimated raw file size reported by the `[context-mode protection: ...]` message minus actual returned bytes (`/ 4` tok/byte) at the `input` rate. Blocked calls are **not** double-counted into `baseline`.
   - **Outline/skeleton compression (`quick_outline`, `token_saver_skeleton`):** If the target file(s) still exist on disk (`<= 5 MB` each) and `rawFileBytes > outputBytes`, credits `(rawFileBytes - outputBytes) / 4` tokens at the `input` rate.
2. **Avoided context re-sends (`AvoidCtxTok` / `AvoidCtx$`):**
   - For batched operations (`savedRounds = Math.max(0, ops - 1)` on `agy-fast` or `ctx_batch`), computes `savedRounds * (input_tokens + cache_read_tokens)`.
   - Priced conservatively at the **cached** input rate (`cached`), assuming an extra round-trip would hit prompt cache rather than re-billing full uncached input. (An uncached upper bound is included in JSON only as `savedUsdAvoidCtxUpper`.)
   - Note: Because baseline tools like `read_file` can also be invoked in parallel, `SavedRnds` reflects batched tool calls vs sequential single-op turns. Pair with `--compare` to validate real-world `Spent/Turn`, `Avg Ctx`, and `Cache Hit %`.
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

- Read-only filesystem access (`transcript.jsonl` + optional `.git` marker lookup + file size `statSync` for outline/skeleton compression estimates).
- Never modifies transcripts, never executes shell commands, never sends telemetry anywhere.
- No hardcoded user paths or personal identifiers.

## Testing

```bash
node --test test/report.test.mjs
```

## License

MIT — see [LICENSE](LICENSE).
