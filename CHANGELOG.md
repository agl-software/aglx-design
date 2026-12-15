# Changelog

All notable changes to AGLX Design are documented here. The project follows [Semantic Versioning](https://semver.org/); while in `0.x`, breaking changes to the CLI or MCP tool contract bump the minor version.

## Unreleased

### Changed
- README "How it works" diagram is now an image, so it renders on npmjs.com as well as GitHub.
- npm package description and keywords, so the package can be found in npm search.

## 0.3.1 — first public release

### Added
- **Taste loop over MCP:** agents create disposable HTML design artifacts, the builder judges them on a per-project browser canvas (Pick, Approve, Reject, Note, or a custom payload via `window.aglx.judge()`), and the agent continues from that judgment.
- **Per-project canvas** with one global MCP registration; agents bind with `use_design_project`.
- **Board view** grouping variants into deliverables (`set`), plus **Focus view** for judging one artifact.
- **Solo and swarm variants on one board:** `author`, `model`, and `judgeSessionId` fields; `await_design_set` for fan-in.
- **Multi-step deliverables:** later steps (`parentArtifactId`) follow the variant picked in the step before; the rail shows each deliverable's steps along the picked path, at any depth.
- **Project context CSS:** optional `.aglx-design/context.css` injected into every artifact.
- **Persistent judgment badges** that survive the agent draining its judgment queue.
- **MCP server instructions** so agents know the loop even without the skill installed.
- **Tab reuse:** `aglx-design open` focuses an already-open canvas (and jumps to `--artifact <id>`) instead of opening another tab; `--new` forces one.
- CLI: `mcp`, `serve`, `open`, `status`, `reset`.

### Changed
- Renamed from AGL Design to **AGLX Design**: package `@aglx/design`, command `aglx-design`, store `.aglx-design/`, env vars `AGLX_DESIGN_*`. Existing `.agl-design/` stores are migrated automatically.

### Fixed
- `aglx-design open` works from an npm install (it no longer requires `tsx`) and opens the browser on macOS, Windows, and Linux.
- Board header shows the correct variant count for nested sets, and says "1 variant" rather than "1 variants".

### Security
- The project store writes its own `.gitignore` so the server token is never committed.
