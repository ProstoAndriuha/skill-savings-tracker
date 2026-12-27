import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { analyze, parseLocalDateBound, projectFromPath, toDayKey } from "../scripts/analyzer.mjs";
import { formatCsv, formatJson, formatMarkdown, formatText } from "../scripts/formatters.mjs";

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
    assert.equal(parsed.meta.version, "2.0.0");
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
