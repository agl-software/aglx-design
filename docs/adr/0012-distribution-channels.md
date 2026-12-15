# Install is a CLI on PATH; channels layer on top

AGL Design is consumed as a single CLI (`agl-design` with subcommands such as `mcp`, `serve`, `open`). Agent harnesses standardize on that surface via MCP `command`/`args`, not per-harness installers.

Distribution layers, in order of commitment:

1. **npm package** (and `npx`) — default for development and early use; natural fit for the TypeScript/MCP runtime.
2. **Compiled single binary** per platform, published on GitHub Releases — removes a Node requirement for builders who want a plain install.
3. **OS package managers** (Homebrew, winget/Scoop, later Linux packages) — wrap the binary (or npm) for discovery and updates; they are distribution, not a separate product architecture.
4. Optional curl install script and version managers (mise/asdf) may point at the same binaries.

Do not block the taste-loop prototype on Homebrew or Chocolatey. Lock the CLI/MCP contract first; add binary CI and taps once the command surface is stable.
