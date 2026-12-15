# Contributing

Thanks for your interest in AGLX Design. Issues and pull requests are welcome.

## Before you start

- **Small fixes** (bugs, docs, typos): open a PR directly.
- **Features or behavior changes:** please open an issue first so we can agree on the shape before you spend time on it.
- **Security issues:** see [SECURITY.md](SECURITY.md). Don't file them publicly.

AGLX Design is maintained by a small team, so reviews may take a few days.

## Development

Requires Node 20+.

```bash
git clone https://github.com/agl-software/aglx-design.git
cd aglx-design
npm install
npm test               # vitest
npm run typecheck
npm run dev:serve -- --open   # canvas for the current directory
npm run dev:mcp               # MCP server on stdio
```

To try your working copy with an agent, point your harness's MCP config at the source:

```json
{ "command": "npx", "args": ["tsx", "/path/to/aglx-design/src/cli.ts", "mcp"] }
```

## How the project is organized

- `src/` — CLI, MCP server, canvas HTTP server, project store; `canvas.html` is the browser UI.
- `skills/aglx-design/` — the portable skill that teaches agents the taste loop.
- `GLOSSARY.md` — the project's vocabulary (taste loop, design artifact, judgment, project canvas…). Please use these terms in code and docs.
- `docs/adr/` — architecture decision records. If your change alters one of these decisions, add a new ADR rather than silently contradicting an old one.

## Pull requests

- Keep PRs focused on one change.
- Add or update tests for behavior changes (`src/*.test.ts`).
- Make sure `npm run typecheck` and `npm test` pass; CI runs both on macOS, Linux, and Windows.
- Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md) for user-visible changes.

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
