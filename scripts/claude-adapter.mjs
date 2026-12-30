import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CLAUDE_TOOL_MAP = {
  Read: "read_file",
  Bash: "run_command",
  Edit: "edit_file",
  MultiEdit: "edit_file",
  Write: "write_file",
  NotebookEdit: "edit_file",
};

export function resolveClaudeDirs(explicit) {
  if (Array.isArray(explicit) && explicit.length > 0) {
    return explicit.map((p) => path.resolve(String(p))).filter((p) => fs.existsSync(p));
  }
  const raw = (typeof explicit === "string" ? explicit : "") || process.env.CLAUDE_PROJECTS_DIR || "";
  if (raw) {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((p) => path.resolve(p))
      .filter((p) => fs.existsSync(p));
  }
  const home = os.homedir();
  const candidates = [
    path.join(home, ".claude", "projects"),
    path.join(home, ".config", "claude", "projects"),
  ];
  return candidates.filter((p) => fs.existsSync(p));
}

function projectNameFromClaudeSlug(slug) {
  if (!slug) return "(claude)";
  const cleaned = slug.replace(/^-+/, "");
  const parts = cleaned.split("-").filter(Boolean);
  if (parts.length === 0) return "(claude)";
  return parts[parts.length - 1];
}

export function listClaudeTranscripts(claudeDirs, filterChat) {
  const seen = new Map();
  for (const baseDir of claudeDirs) {
    let projDirs;
    try {
      projDirs = fs.readdirSync(baseDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const dirent of projDirs) {
      if (!dirent.isDirectory()) continue;
      const projPath = path.join(baseDir, dirent.name);
      let files;
      try {
        files = fs.readdirSync(projPath);
      } catch {
        continue;
      }
      const projectHint = projectNameFromClaudeSlug(dirent.name);
      for (const file of files) {
        if (!file.endsWith(".jsonl")) continue;
        const convId = file.slice(0, -6);
        if (filterChat && convId !== filterChat && !convId.startsWith(filterChat)) continue;
        const txPath = path.join(projPath, file);
        let mtimeMs = 0;
        try {
          mtimeMs = fs.statSync(txPath).mtimeMs;
        } catch {
          continue;
        }
        const prev = seen.get(convId);
        if (!prev || mtimeMs > prev.mtimeMs) {
          seen.set(convId, { convId, txPath, mtimeMs, format: "claude", projectHint });
        }
      }
    }
  }
  return [...seen.values()];
}

function mapClaudeToolName(name) {
  if (!name) return "";
  if (CLAUDE_TOOL_MAP[name]) return CLAUDE_TOOL_MAP[name];
  if (name.startsWith("mcp__")) {
    // Claude Code MCP tool names: mcp__<server>__<tool> -> mcp_<server>_<tool>
    const rest = name.slice(5);
    const sep = rest.indexOf("__");
    if (sep !== -1) {
      return `mcp_${rest.slice(0, sep)}_${rest.slice(sep + 2)}`;
    }
  }
  return name;
}

function mapClaudeToolArgs(name, input) {
  const args = input && typeof input === "object" ? { ...input } : {};
  if (name === "Read" && args.file_path && !args.Path) {
    args.Path = args.file_path;
  } else if ((name === "Edit" || name === "Write" || name === "MultiEdit") && args.file_path && !args.Path) {
    args.Path = args.file_path;
  } else if (name === "Bash" && args.command && !args.CommandLine) {
    args.CommandLine = args.command;
  }
  return args;
}

export function normalizeClaudeLine(raw) {
  if (!raw || typeof raw !== "object") return [];
  const created_at = raw.timestamp || raw.created_at || "";

  if (raw.type === "assistant" && raw.message && typeof raw.message === "object") {
    const msg = raw.message;
    const usage = msg.usage && typeof msg.usage === "object" ? msg.usage : {};
    const blocks = Array.isArray(msg.content) ? msg.content : [];
    const tool_calls = [];
    for (const b of blocks) {
      if (b && b.type === "tool_use") {
        tool_calls.push({
          name: mapClaudeToolName(b.name),
          args: mapClaudeToolArgs(b.name, b.input),
        });
      }
    }
    const inTok = Number(usage.input_tokens) || 0;
    const cacheTok = Number(usage.cache_read_input_tokens) || 0;
    const cacheCreateTok = Number(usage.cache_creation_input_tokens) || 0;
    const outTok = Number(usage.output_tokens) || 0;
    if (inTok + cacheTok + cacheCreateTok + outTok === 0 && tool_calls.length === 0) {
      return [];
    }
    return [
      {
        type: "PLANNER_RESPONSE",
        created_at,
        model: msg.model || "claude-unknown",
        input_tokens: inTok,
        cache_read_tokens: cacheTok,
        cache_creation_tokens: cacheCreateTok,
        output_tokens: outTok,
        tool_calls,
      },
    ];
  }

  if (raw.type === "user" && raw.message && typeof raw.message === "object") {
    const blocks = Array.isArray(raw.message.content) ? raw.message.content : null;
    if (blocks) {
      const results = [];
      for (const b of blocks) {
        if (b && b.type === "tool_result") {
          const content =
            typeof b.content === "string"
              ? b.content
              : Array.isArray(b.content)
                ? b.content.map((x) => (typeof x === "string" ? x : x?.text || JSON.stringify(x))).join("\n")
                : JSON.stringify(b.content || "");
          results.push({ type: "GENERIC", created_at, content });
        }
      }
      if (results.length > 0) return results;
    }
    return [{ type: "USER_INPUT", created_at }];
  }

  if (raw.type === "system") {
    const content = typeof raw.content === "string" ? raw.content : JSON.stringify(raw.content || raw.subtype || "");
    return [{ type: "SYSTEM_MESSAGE", created_at, content }];
  }

  return [];
}

export function extractClaudeCwd(lines) {
  for (let i = 0; i < Math.min(lines.length, 30); i++) {
    const line = lines[i];
    if (!line || !line.includes('"cwd"')) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj.cwd === "string" && obj.cwd.trim()) {
        return obj.cwd.trim();
      }
    } catch {
      // skip
    }
  }
  return "";
}
