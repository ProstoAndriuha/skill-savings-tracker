import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { analyze, parseLocalDateBound, projectFromPath, toDayKey } from "../scripts/analyzer.mjs";
import { analyzeBudget } from "../scripts/budget.mjs";
import { analyzeCacheDoctor } from "../scripts/cache-doctor.mjs";
import {
  formatBudgetMarkdown,
  formatBudgetText,
  formatCacheDoctorMarkdown,
  formatCacheDoctorText,
  formatCsv,
  formatHooksMarkdown,
  formatHooksText,
  formatJson,
  formatMarkdown,
  formatText,
} from "../scripts/formatters.mjs";
import { analyzeHooks } from "../scripts/hooks-audit.mjs";
import { redactTranscript } from "../scripts/redact.mjs";
import { formatBudgetSvg, formatCacheDoctorSvg, formatSavingsSvg } from "../scripts/svg-card.mjs";

function makeTempBrain(chats) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sst-test-"));
  for (const [convId, entries] of Object.entries(chats)) {
    const logDir = path.join(root, convId, ".system_generated", "logs");
    fs.mkdirSync(logDir, { recursive: true });
    const content = entries.map((e) => JSON.stringify(e)).join("\n") + "\n";
    fs.writeFileSync(path.join(logDir, "transcript.jsonl"), content, "utf8");
  }
  return root;
}

function cleanup(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

test("conservative cached-rate avoidCtx math for batched agy-fast ops", () => {
  const brain = makeTempBrain({
    c1: [
      {
        type: "PLANNER_RESPONSE",
        created_at: "2026-12-27T10:00:00Z",
        model: "gemini-4-neon-high",
        input_tokens: 10_000,
        cache_read_tokens: 90_000,
        output_tokens: 500,
        tool_calls: [
          {
            name: "mcp_agy-fast_fast_batch_search",
            args: { cwd: "/home/alice/Projects/demo-app", queries: [{ type: "text", pattern: "a" }, { type: "text", pattern: "b" }, { type: "text", pattern: "c" }] },
          },
        ],
      },
      { type: "GENERIC", created_at: "2026-12-27T10:00:01Z", content: "ok" },
    ],
  });

  try {
    const res = analyze({ dirs: [brain], tz: "UTC" });
    const agy = res.bySkill.find((s) => s.skill === "agy-fast");
    assert.ok(agy);
    assert.equal(agy.calls, 1);
    assert.equal(agy.ops, 3);
    assert.equal(agy.savedRounds, 2);
    assert.equal(agy.avoidCtxTok, 200_000);
    // neon cached rate = $0.15 / 1M => 200k * 0.15 / 1e6 = $0.03
    assert.ok(Math.abs(agy.savedUsdAvoidCtx - 0.03) < 1e-9);
    // upper bound includes uncached input difference ($3.00 vs $0.15 on 20k)
    assert.ok(agy.savedUsdAvoidCtxUpper > agy.savedUsdAvoidCtx);
  } finally {
    cleanup(brain);
  }
});

test("context-mode PreToolUse block does not double-count into baseline", () => {
  const brain = makeTempBrain({
    c2: [
      {
        type: "PLANNER_RESPONSE",
        created_at: "2026-12-27T10:00:00Z",
        model: "gemini-4-neon-high",
        input_tokens: 5_000,
        cache_read_tokens: 10_000,
        output_tokens: 200,
        tool_calls: [
          { name: "read_file", args: { Path: "/home/alice/Projects/demo/big.js" } },
          { name: "read_file", args: { Path: "/home/alice/Projects/demo/small.js" } },
        ],
      },
      {
        type: "GENERIC",
        created_at: "2026-12-27T10:00:01Z",
        error: "tool call denied by pre-tool hook: [context-mode protection: auto-indexed] File '/x/big.js' (16.0 KB) exceeded limit.",
      },
      {
        type: "GENERIC",
        created_at: "2026-12-27T10:00:02Z",
        content: "const x = 1;",
      },
    ],
  });

  try {
    const res = analyze({ dirs: [brain], tz: "UTC" });
    const cm = res.bySkill.find((s) => s.skill === "context-mode");
    const base = res.bySkill.find((s) => s.skill === "baseline");
    assert.equal(cm.calls, 1);
    assert.equal(base.calls, 1);
    assert.equal(res.audit.blockedBaselineCalls, 1);
    assert.equal(res.audit.byBaselineTool.read_file.calls, 1);
  } finally {
    cleanup(brain);
  }
});

test("FIFO queue resets on USER_INPUT and new PLANNER_RESPONSE", () => {
  const brain = makeTempBrain({
    c3: [
      {
        type: "PLANNER_RESPONSE",
        created_at: "2026-12-27T10:00:00Z",
        model: "gemini-4-helium-high",
        input_tokens: 1000,
        cache_read_tokens: 0,
        output_tokens: 100,
        tool_calls: [
          { name: "run_command", args: { CommandLine: "echo stale" } },
        ],
      },
      { type: "USER_INPUT", created_at: "2026-12-27T10:01:00Z", content: "cancel" },
      // Orphaned GENERIC should not match cleared queue
      { type: "GENERIC", created_at: "2026-12-27T10:01:01Z", content: "stale output" },
      {
        type: "PLANNER_RESPONSE",
        created_at: "2026-12-27T10:02:00Z",
        model: "gemini-4-helium-high",
        input_tokens: 1000,
        cache_read_tokens: 0,
        output_tokens: 100,
        tool_calls: [
          { name: "read_file", args: { Path: "/home/alice/Projects/app/a.ts" } },
        ],
      },
      { type: "GENERIC", created_at: "2026-12-27T10:02:01Z", content: "file content" },
    ],
  });

  try {
    const res = analyze({ dirs: [brain], tz: "UTC" });
    assert.equal(res.audit.byBaselineTool.run_command, undefined);
    assert.equal(res.audit.byBaselineTool.read_file.calls, 1);
  } finally {
    cleanup(brain);
  }
});

test("local timezone date bounds and day grouping", () => {
  const start = parseLocalDateBound("2026-12-27", false, "Europe/Kyiv");
  const end = parseLocalDateBound("2026-12-27", true, "Europe/Kyiv");
  // Europe/Kyiv in winter is UTC+2 => 2026-12-26T22:00:00Z .. 2026-12-27T21:59:59.999Z
  assert.equal(new Date(start).toISOString(), "2026-12-26T22:00:00.000Z");
  assert.equal(new Date(end).toISOString(), "2026-12-27T21:59:59.999Z");
  assert.equal(toDayKey("2026-12-26T23:30:00Z", "Europe/Kyiv"), "2026-12-27");
  assert.equal(toDayKey("2026-12-26T23:30:00Z", "UTC"), "2026-12-26");

  const brain = makeTempBrain({
    c4: [
      {
        type: "PLANNER_RESPONSE",
        created_at: "2026-12-26T23:30:00Z",
        model: "gemini-4-neon-high",
        input_tokens: 2000,
        cache_read_tokens: 0,
        output_tokens: 100,
        tool_calls: [],
      },
    ],
  });

  try {
    const kyiv = analyze({ dirs: [brain], since: "2026-12-27", until: "2026-12-27", tz: "Europe/Kyiv" });
    const utc = analyze({ dirs: [brain], since: "2026-12-27", until: "2026-12-27", tz: "UTC" });
    assert.equal(kyiv.chats, 1);
    assert.equal(Object.keys(kyiv.audit.byDay)[0], "2026-12-27");
    assert.equal(utc.chats, 0);
  } finally {
    cleanup(brain);
  }
});

test("A/B compare, audit diagnostics, and formatters", () => {
  const tmpFile = path.join(os.tmpdir(), `sst-outline-${Date.now()}.js`);
  fs.writeFileSync(tmpFile, "export function hello() {}\n".repeat(400), "utf8");

  const brain = makeTempBrain({
    c5: [
      { type: "SYSTEM_MESSAGE", created_at: "2026-12-25T10:00:00Z", content: "[lean-ctx] Warning: context over 150k." },
      {
        type: "PLANNER_RESPONSE",
        created_at: "2026-12-25T10:00:00Z",
        model: "gemini-4-neon-high",
        input_tokens: 40_000,
        cache_read_tokens: 10_000,
        output_tokens: 500,
        tool_calls: [
          { name: "read_file", args: { Path: "/home/alice/Projects/app/a.js" } },
          { name: "read_file", args: { Path: "/home/alice/Projects/app/a.js" } },
        ],
      },
      { type: "GENERIC", created_at: "2026-12-25T10:00:01Z", content: "x".repeat(4096) },
      { type: "GENERIC", created_at: "2026-12-25T10:00:02Z", content: "x".repeat(4096) },
      {
        type: "PLANNER_RESPONSE",
        created_at: "2026-12-27T10:00:00Z",
        model: "gemini-4-neon-high",
        input_tokens: 10_000,
        cache_read_tokens: 210_000,
        output_tokens: 300,
        tool_calls: [
          { name: "mcp_agy-fast_fast_quick_outline", args: { paths: [tmpFile] } },
        ],
      },
      { type: "GENERIC", created_at: "2026-12-27T10:00:01Z", content: "L1 hello" },
    ],
  });

  try {
    const res = analyze({ dirs: [brain], tz: "UTC", compare: "2026-12-26" });
    assert.equal(res.compare.before.turns, 1);
    assert.equal(res.compare.after.turns, 1);
    assert.equal(res.compare.before.fastSharePct, 0);
    assert.equal(res.compare.after.fastSharePct, 100);
    assert.equal(res.audit.dupReads, 1);
    assert.equal(res.audit.leanCtxNudges, 1);
    assert.equal(res.audit.cacheMissSpikes.count, 1);
    assert.equal(res.audit.compactOpportunity.turns, 1);
    assert.ok(res.audit.topNoisyTools.length >= 1);
    const agy = res.bySkill.find((s) => s.skill === "agy-fast");
    assert.ok(agy.compressTok > 0);

    const text = formatText(res, { showAudit: true });
    assert.ok(text.includes("A/B Comparison"));
    assert.ok(text.includes("Top 5 Noisy Tool Outputs"));
    assert.ok(text.includes("[lean-ctx] nudges: 1"));

    const md = formatMarkdown(res);
    assert.ok(md.includes("## By Skill"));
    assert.ok(md.includes("## A/B Comparison"));

    const csvProj = formatCsv(res, "projects");
    assert.ok(csvProj.startsWith("project,chats,turns,"));
    assert.ok(csvProj.includes("app"));

    const parsed = JSON.parse(formatJson(res));
    assert.equal(parsed.meta.version, "2.2.0");
    assert.equal(parsed.meta.methodology, "conservative-cached-rate");
  } finally {
    cleanup(brain);
    fs.rmSync(tmpFile, { force: true });
  }
});

test("cross-platform projectFromPath and real .git root discovery", () => {
  assert.equal(projectFromPath("/home/bob/Projects/my-web/src/index.ts", { homedir: "/home/other" }), "my-web");
  assert.equal(projectFromPath("/Users/carol/work/mobile-app/app.swift", { homedir: "/home/other" }), "mobile-app");
  assert.equal(projectFromPath("C:\\Users\\dan\\repos\\cli-tool\\main.rs", { homedir: "/home/other" }), "cli-tool");
  assert.equal(projectFromPath("/home/bob/.gemini/config/plugins/foo/bar.js"), "(plugins)");
  assert.equal(projectFromPath("/home/bob/.gemini/antigravity-cli/brain/123/scratch/exp/a.js"), "(scratch:exp)");

  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), "sst-git-repo-"));
  const nested = path.join(repoDir, "packages", "core");
  fs.mkdirSync(path.join(repoDir, ".git"), { recursive: true });
  fs.mkdirSync(nested, { recursive: true });
  try {
    assert.equal(projectFromPath(nested), path.basename(repoDir));
  } finally {
    cleanup(repoDir);
  }
});

test("budget audit calculates rules, skills, MCP schemas, duplicates, and disabled plugins", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sst-budget-"));
  const cfgDir = path.join(tmp, "config");
  const mcpDir = path.join(tmp, "mcp");
  fs.mkdirSync(path.join(cfgDir, "rules"), { recursive: true });
  fs.mkdirSync(path.join(cfgDir, "skills", "my-skill"), { recursive: true });
  fs.mkdirSync(path.join(cfgDir, "plugins", "disabled-p", "rules"), { recursive: true });
  fs.mkdirSync(path.join(mcpDir, "srv-a"), { recursive: true });
  fs.mkdirSync(path.join(mcpDir, "srv-b"), { recursive: true });

  fs.writeFileSync(path.join(cfgDir, "config.json"), JSON.stringify({ plugins: { "disabled-p": { enabled: false } } }));
  fs.writeFileSync(path.join(cfgDir, "rules", "always.md"), "A".repeat(8000));
  fs.writeFileSync(path.join(cfgDir, "plugins", "disabled-p", "rules", "off.md"), "B".repeat(4000));
  fs.writeFileSync(
    path.join(cfgDir, "skills", "my-skill", "SKILL.md"),
    "---\nname: my-skill\ndescription: Short test skill.\n---\nBody\n"
  );
  fs.writeFileSync(path.join(mcpDir, "srv-a", "search.json"), "{}".repeat(6500));
  fs.writeFileSync(path.join(mcpDir, "srv-b", "search.json"), "{\"x\":1}");

  try {
    const res = analyzeBudget({ configDir: cfgDir, mcpDir });
    assert.equal(res.summary.enabledRules, 1);
    assert.equal(res.summary.disabledPlugins, 1);
    assert.equal(res.summary.enabledSkills, 1);
    assert.equal(res.summary.mcpServers, 2);
    assert.equal(res.summary.mcpTools, 2);
    assert.equal(res.duplicateTools.length, 1);
    assert.equal(res.duplicateTools[0].tool, "search");
    assert.ok(res.mcpServers.find((s) => s.server === "srv-a").heavy);
    assert.ok(res.recommendations.length >= 2);
    assert.ok(formatBudgetText(res).includes("Baseline Prompt Budget Audit v2.2.0"));
    const budgetSvg = formatBudgetSvg(res);
    assert.ok(budgetSvg.startsWith("<svg") && budgetSvg.includes("Baseline Prompt Budget"));
    assert.ok(budgetSvg.includes("srv-a"));
    assert.ok(formatBudgetMarkdown(res).includes("## MCP Servers"));
  } finally {
    cleanup(tmp);
  }
});

test("cache-doctor classifies model-switch, media-after-150k, and ttl-idle-gap", () => {
  const brain = makeTempBrain({
    cd1: [
      {
        type: "PLANNER_RESPONSE",
        created_at: "2026-12-27T10:00:00Z",
        model: "gemini-4-neon-high",
        input_tokens: 20_000,
        cache_read_tokens: 140_000,
        output_tokens: 400,
        tool_calls: [{ name: "read_file", args: { Path: "/home/alice/Projects/app/shot.png" } }],
      },
      {
        type: "PLANNER_RESPONSE",
        created_at: "2026-12-27T10:01:00Z",
        model: "gemini-4-neon-high",
        input_tokens: 150_000,
        cache_read_tokens: 10_000,
        output_tokens: 400,
        tool_calls: [],
      },
      {
        type: "PLANNER_RESPONSE",
        created_at: "2026-12-27T10:02:00Z",
        model: "gemini-helium-medium",
        input_tokens: 160_000,
        cache_read_tokens: 0,
        output_tokens: 300,
        tool_calls: [],
      },
      {
        type: "PLANNER_RESPONSE",
        created_at: "2026-12-27T10:20:00Z",
        model: "gemini-helium-medium",
        input_tokens: 165_000,
        cache_read_tokens: 0,
        output_tokens: 300,
        tool_calls: [],
      },
    ],
  });

  try {
    const res = analyzeCacheDoctor({ dirs: [brain], tz: "UTC" });
    assert.equal(res.summary.totalTurns, 4);
    assert.equal(res.summary.coldStarts, 1);
    assert.equal(res.summary.missEvents, 3);
    const causes = new Set(res.byCause.map((c) => c.cause));
    assert.ok(causes.has("media-after-150k"));
    assert.ok(causes.has("model-switch"));
    assert.ok(causes.has("ttl-idle-gap"));
    assert.ok(res.summary.totalWastedUsd > 0);
    assert.ok(res.recommendations.length >= 3);
    assert.ok(formatCacheDoctorText(res).includes("Prompt Cache Doctor v2.2.0"));
    assert.ok(formatCacheDoctorText(res).includes("Recommendations:"));
    assert.ok(formatCacheDoctorMarkdown(res).includes("## Recommendations"));
    assert.ok(formatCacheDoctorMarkdown(res).includes("## By Root Cause"));
    const svg = formatCacheDoctorSvg(res);
    assert.ok(svg.startsWith("<svg") && svg.includes("Prompt Cache Doctor"));
    assert.ok(!svg.includes("cache-chat-1"));
  } finally {
    cleanup(brain);
  }
});

test("hooks-audit detects missing scripts, wildcard hot events, high timeouts, and duplicates", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sst-hooks-"));
  const p1 = path.join(tmp, "plugins", "alpha");
  const p2 = path.join(tmp, "plugins", "beta");
  fs.mkdirSync(path.join(p1, "hooks"), { recursive: true });
  fs.mkdirSync(p2, { recursive: true });
  fs.writeFileSync(path.join(p1, "hooks", "ok.mjs"), "console.log('{}');");
  fs.writeFileSync(
    path.join(p1, "hooks.json"),
    JSON.stringify({
      alpha: {
        PostToolUse: [{ matcher: "*", hooks: [{ type: "command", command: "node ./hooks/ok.mjs", timeout: 15 }] }],
      },
    })
  );
  fs.writeFileSync(
    path.join(p2, "hooks.json"),
    JSON.stringify({
      beta: {
        PostToolUse: [{ type: "command", command: "node ./hooks/missing.mjs", timeout: 5 }],
      },
    })
  );

  try {
    const res = analyzeHooks({ configDir: tmp });
    assert.equal(res.summary.pluginsWithHooks, 2);
    assert.equal(res.summary.activeHooks, 2);
    const codes = new Set(res.findings.map((f) => f.code));
    assert.ok(codes.has("missing-script"));
    assert.ok(codes.has("wildcard-hot-event"));
    assert.ok(codes.has("high-timeout"));
    assert.ok(codes.has("duplicate-event-hook"));
    assert.ok(formatHooksText(res).includes("Hook Guard Audit v2.2.0"));
    assert.ok(formatHooksMarkdown(res).includes("## Findings"));
  } finally {
    cleanup(tmp);
  }
});

test("redactTranscript sanitizes secrets, emails, IPs, and home paths while keeping valid JSONL", () => {
  const brain = makeTempBrain({
    "deadbeef-1234-5678": [
      {
        type: "GENERIC",
        content:
          "Token ghp_abcdefghijklmnopqrstuvwxyz123456 email alice@example.com ip 192.168.1.42 loop 127.0.0.1 path /home/alice/secret.txt win C:\\Users\\bob\\file.txt",
      },
    ],
  });

  try {
    const res = redactTranscript("deadbeef", { dirs: [brain], homedir: "/home/alice" });
    assert.equal(res.meta.chatId, "deadbeef-1234-5678");
    assert.equal(res.meta.lines, 1);
    assert.ok(res.redactions.secrets >= 1);
    assert.equal(res.redactions.emails, 1);
    assert.equal(res.redactions.ips, 1);
    assert.ok(res.redactions.homePaths >= 2);
    assert.ok(!res.content.includes("ghp_"));
    assert.ok(!res.content.includes("alice@example.com"));
    assert.ok(!res.content.includes("192.168.1.42"));
    assert.ok(res.content.includes("127.0.0.1"));
    assert.ok(!res.content.includes("/home/alice"));
    assert.ok(!res.content.includes("Users\\bob"));
    const parsedLine = JSON.parse(res.content.trim());
    assert.equal(parsedLine.type, "GENERIC");
  } finally {
    cleanup(brain);
  }
});

test("claude-adapter parses Claude Code JSONL for savings, cache-doctor, and SVG cards", () => {
  const claudeRoot = fs.mkdtempSync(path.join(os.tmpdir(), "sst-claude-"));
  const projDir = path.join(claudeRoot, "-home-dev-Projects-demo-app");
  fs.mkdirSync(projDir, { recursive: true });
  const lines = [
    {
      type: "user",
      cwd: "/home/dev/Projects/demo-app",
      timestamp: "2026-12-29T10:00:00Z",
      message: { role: "user", content: "audit files" },
    },
    {
      type: "assistant",
      cwd: "/home/dev/Projects/demo-app",
      timestamp: "2026-12-29T10:00:05Z",
      message: {
        model: "claude-sonnet-4-20250514",
        usage: {
          input_tokens: 1_000,
          cache_read_input_tokens: 50_000,
          cache_creation_input_tokens: 500,
          output_tokens: 200,
        },
        content: [
          {
            type: "tool_use",
            name: "mcp__agy-fast_fast__batch_search",
            input: { queries: [{ type: "text", pattern: "a" }, { type: "text", pattern: "b" }] },
          },
        ],
      },
    },
    {
      type: "user",
      cwd: "/home/dev/Projects/demo-app",
      timestamp: "2026-12-29T10:00:07Z",
      message: { role: "user", content: [{ type: "tool_result", content: "found 2 matches" }] },
    },
    {
      type: "assistant",
      cwd: "/home/dev/Projects/demo-app",
      timestamp: "2026-12-29T10:01:00Z",
      message: {
        model: "claude-opus-4-20250514",
        usage: {
          input_tokens: 60_000,
          cache_read_input_tokens: 0,
          output_tokens: 300,
        },
        content: [{ type: "tool_use", name: "Read", input: { file_path: "/home/dev/Projects/demo-app/index.js" } }],
      },
    },
  ];
  fs.writeFileSync(path.join(projDir, "session-abc.jsonl"), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");

  try {
    const res = analyze({ agent: "claude", claudeDirs: [claudeRoot], tz: "UTC" });
    assert.equal(res.chats, 1);
    assert.equal(res.audit.turns, 2);
    assert.equal(res.totals.savedRounds, 1);
    assert.equal(res.byProject[0].project, "demo-app");

    const doc = analyzeCacheDoctor({ agent: "claude", claudeDirs: [claudeRoot], tz: "UTC" });
    assert.equal(doc.summary.missEvents, 1);
    assert.equal(doc.byCause[0].cause, "model-switch");
    assert.ok(doc.recommendations.length >= 1);

    const savingsSvg = formatSavingsSvg(res);
    assert.ok(savingsSvg.startsWith("<svg") && savingsSvg.includes("Skill Savings"));
    assert.ok(!savingsSvg.includes("demo-app"));
    assert.ok(!savingsSvg.includes("session-abc"));
  } finally {
    cleanup(claudeRoot);
  }
});
