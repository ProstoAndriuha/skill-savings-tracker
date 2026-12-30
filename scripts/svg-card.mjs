import { fmtNum, fmtUsd } from "./formatters.mjs";

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function fmtCompactTok(n) {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

function renderCardShell({ title, subtitle, version, kpis, barTitle, bars, footer }) {
  const width = 780;
  const barCount = Math.max(1, Math.min(bars.length, 5));
  const barStartY = 178;
  const barRowH = 28;
  const height = barStartY + barCount * barRowH + 54;

  const kpiWidth = 170;
  const kpiGap = 14;
  const kpiSvg = kpis
    .slice(0, 4)
    .map((k, idx) => {
      const x = 24 + idx * (kpiWidth + kpiGap);
      return `
  <rect x="${x}" y="72" width="${kpiWidth}" height="74" rx="10" fill="#161b22" stroke="#30363d"/>
  <text x="${x + 14}" y="94" fill="#8b949e" font-size="11" font-weight="600">${esc(k.label)}</text>
  <text x="${x + 14}" y="122" fill="${esc(k.color || "#f0f6fc")}" font-size="22" font-weight="700">${esc(k.value)}</text>
  <text x="${x + 14}" y="138" fill="#8b949e" font-size="10">${esc(k.sub || "")}</text>`;
    })
    .join("");

  const maxVal = Math.max(...bars.slice(0, 5).map((b) => b.value), 1);
  const trackW = 310;
  const barsSvg =
    bars.length === 0
      ? `<text x="24" y="${barStartY + 18}" fill="#8b949e" font-size="12">No events recorded in this period.</text>`
      : bars
          .slice(0, 5)
          .map((b, idx) => {
            const y = barStartY + idx * barRowH;
            const fillW = Math.max(4, Math.round((b.value / maxVal) * trackW));
            return `
  <text x="24" y="${y + 15}" fill="#c9d1d9" font-size="12" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace">${esc(b.label.slice(0, 26))}</text>
  <rect x="240" y="${y + 5}" width="${trackW}" height="12" rx="6" fill="#21262d"/>
  <rect x="240" y="${y + 5}" width="${fillW}" height="12" rx="6" fill="${esc(b.color || "#58a6ff")}"/>
  <text x="756" y="${y + 15}" fill="#e6edf3" font-size="12" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace">${esc(b.right)}</text>`;
          })
          .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0d1117"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" rx="14" fill="url(#bg)" stroke="#30363d" stroke-width="1.5"/>
  <text x="24" y="36" fill="#f0f6fc" font-size="18" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif">${esc(title)}</text>
  <rect x="${width - 96}" y="18" width="72" height="22" rx="11" fill="#1f6feb" fill-opacity="0.2" stroke="#58a6ff" stroke-opacity="0.6"/>
  <text x="${width - 60}" y="33" fill="#58a6ff" font-size="11" font-weight="700" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">v${esc(version)}</text>
  <text x="24" y="54" fill="#8b949e" font-size="12" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif">${esc(subtitle)}</text>
  <g font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif">${kpiSvg}
  </g>
  <text x="24" y="${barStartY - 8}" fill="#8b949e" font-size="11" font-weight="600" letter-spacing="0.4" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif">${esc(barTitle.toUpperCase())}</text>${barsSvg}
  <line x1="24" y1="${height - 34}" x2="${width - 24}" y2="${height - 34}" stroke="#21262d"/>
  <text x="24" y="${height - 14}" fill="#6e7681" font-size="11" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${esc(footer)}</text>
  <text x="${width - 24}" y="${height - 14}" fill="#6e7681" font-size="11" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">100% local · anonymized · zero deps</text>
</svg>`;
}

export function formatSavingsSvg(result) {
  const { meta, chats, totals, audit, bySkill } = result;
  const estBaseline = totals.spentUsd + totals.savedUsdTotal;
  const savePct = estBaseline > 0 ? ((totals.savedUsdTotal / estBaseline) * 100).toFixed(1) : "0.0";

  const bars = bySkill
    .filter((s) => s.savedUsdDirect + s.savedUsdAvoidCtx > 0 || s.calls > 0)
    .slice(0, 5)
    .map((s) => {
      const saved = s.savedUsdDirect + s.savedUsdAvoidCtx;
      return {
        label: s.skill,
        value: saved > 0 ? saved : s.calls * 0.0001,
        color: saved > 0 ? "#3fb950" : "#484f58",
        right: saved > 0 ? `${fmtUsd(saved)} (${fmtNum(s.savedRounds)} rnds)` : `${fmtNum(s.calls)} calls`,
      };
    });

  return renderCardShell({
    title: "Skill Savings & Transcript Audit",
    subtitle: `${meta.period} · ${fmtNum(chats)} chats · ${fmtNum(audit.turns)} turns · tz ${meta.timezone}`,
    version: meta.version,
    kpis: [
      { label: "EST. SAVED", value: fmtUsd(totals.savedUsdTotal), sub: `${savePct}% of est. baseline`, color: "#3fb950" },
      { label: "CACHE HIT", value: `${audit.cacheHitPct.toFixed(1)}%`, sub: `avg out ${fmtNum(audit.avgOutPerTurn)} tok/turn`, color: "#58a6ff" },
      { label: "SAVED ROUNDS", value: fmtNum(totals.savedRounds), sub: `avoided ~${fmtCompactTok(totals.avoidCtxTok)} ctx tok`, color: "#d2a8ff" },
      { label: "API EQUIV SPENT", value: fmtUsd(totals.spentUsd), sub: `direct saved ${fmtUsd(totals.savedUsdDirect)}`, color: "#f0f6fc" },
    ],
    barTitle: "Savings & Activity by Skill",
    bars,
    footer: "github.com/ProstoAndriuha/skill-savings-tracker",
  });
}

export function formatCacheDoctorSvg(res) {
  const { meta, summary, byCause } = res;
  const causeColors = {
    "model-switch": "#f85149",
    "ttl-idle-gap": "#f0883e",
    "system-or-hook-mutation": "#d29922",
    "media-after-150k": "#bc8cff",
    "context-compact-or-reset": "#58a6ff",
    "unknown-prefix-change": "#8b949e",
  };
  const bars = byCause.slice(0, 5).map((c) => ({
    label: c.cause,
    value: c.wastedUsd,
    color: causeColors[c.cause] || "#f0883e",
    right: `${fmtUsd(c.wastedUsd)} · ${c.sharePct.toFixed(1)}% (${c.count}x)`,
  }));

  return renderCardShell({
    title: "Prompt Cache Doctor",
    subtitle: `${meta.period} · ${fmtNum(summary.chats)} chats · ${fmtNum(summary.totalTurns)} turns · ttl >= ${meta.ttlGapMinutes}m`,
    version: meta.version,
    kpis: [
      { label: "EXTRA COST", value: fmtUsd(summary.totalWastedUsd), sub: "above cached rate", color: "#f85149" },
      { label: "CACHE DROPS", value: fmtNum(summary.missEvents), sub: `cold starts: ${fmtNum(summary.coldStarts)}`, color: "#f0883e" },
      { label: "UNCACHED TOK", value: fmtCompactTok(summary.totalWastedTok), sub: "re-billed at full rate", color: "#d29922" },
      { label: "TOP CAUSE", value: byCause[0] ? `${byCause[0].sharePct.toFixed(0)}%` : "0%", sub: byCause[0] ? byCause[0].cause : "none", color: "#58a6ff" },
    ],
    barTitle: "Cache Drop Root Causes (Extra USD)",
    bars,
    footer: "npx github:ProstoAndriuha/skill-savings-tracker --week --cache-doctor --svg",
  });
}

export function formatBudgetSvg(res) {
  const { meta, summary, mcpServers = [], duplicateTools = [] } = res;
  const bars = mcpServers.slice(0, 5).map((m) => ({
    label: m.server,
    value: m.schemaTok || 0,
    color: m.heavy ? "#f0883e" : "#58a6ff",
    right: `${fmtCompactTok(m.schemaTok || 0)} full (${m.tools || 0} tools)`,
  }));

  return renderCardShell({
    title: "Baseline Prompt Budget Audit",
    subtitle: `Per-turn prompt tax before your first message · pricing tier: ${meta.pricingTier}`,
    version: meta.version,
    kpis: [
      { label: "LAZY BASELINE", value: `${fmtCompactTok(summary.baselineMinTok || 0)} tok`, sub: `${fmtUsd(summary.costPer100TurnsCachedMin || 0)} / 100 cached turns`, color: "#3fb950" },
      { label: "EAGER CEILING", value: `${fmtCompactTok(summary.baselineMaxTok || 0)} tok`, sub: `${fmtUsd(summary.costPer100TurnsUncachedMax || 0)} / 100 uncached`, color: "#f0883e" },
      { label: "RULES + SKILLS", value: `${fmtCompactTok((summary.rulesTok || 0) + (summary.skillsIndexTok || 0))} tok`, sub: `${summary.enabledRules || 0} rules · ${summary.enabledSkills || 0} skills`, color: "#58a6ff" },
      { label: "MCP TOOLS", value: fmtNum(summary.mcpTools || 0), sub: `${summary.mcpServers || 0} servers · ${duplicateTools.length} dupes`, color: "#d2a8ff" },
    ],
    barTitle: "Heaviest MCP Server Schemas",
    bars,
    footer: "npx github:ProstoAndriuha/skill-savings-tracker --budget --svg",
  });
}
