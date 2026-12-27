# Contributing

Contributions are welcome!

## Development Setup

- Node.js 18+ (zero external npm dependencies)
- Run tests: `npm test`
- Run help smoke check: `node scripts/report.mjs --help`

## Architecture

- `config/defaults.json` — model pricing, standard `projectRoots`, and MCP server-to-skill aliases
- `scripts/analyzer.mjs` — read-only `transcript.jsonl` parser, metrics aggregator, and diagnostics
- `scripts/formatters.mjs` — `text`, `markdown`, `csv`, and `json` formatters
- `scripts/report.mjs` — CLI entrypoint
- `test/report.test.mjs` — `node:test` unit test suite on synthetic fixtures

## Pull Request Expectations

1. Keep the project zero-dependency, read-only, and free of runtime hooks.
2. Never hardcode personal user paths or real conversation data.
3. Add or update unit tests in `test/report.test.mjs` for behavior changes.
4. Explain methodology changes clearly in both code and `README.md`.
5. Run `npm test` and confirm all tests pass before opening a PR.
