# AGLX Design

**A design review loop for coding agents.** Your agent sketches UI options as HTML, you judge them side by side in a local browser canvas, and the agent continues from your pick, without leaving your terminal workflow.

Works with any agent that speaks [MCP](https://modelcontextprotocol.io): Claude Code, Cursor, Codex, Warp, and others.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/board-dark.png">
  <img alt="AGLX Design board: four landing-page directions side by side, one picked, one rejected, one with a note" src="docs/images/board-light.png">
</picture>

## Why

Agents are good at producing UI and bad at knowing which version you'd like. Describing taste in chat is slow and lossy. AGLX Design gives the agent a place to **show** you options and gives you buttons to **answer**: Pick, Approve, Reject, or Note. Your judgment goes straight back to the agent, which keeps going.

- **Show, don't describe.** Variants render as real pages, grouped on a board for comparison.
- **Answers the agent can use.** Judgments return as structured data, not chat to interpret.
- **Local and private.** Everything runs on your machine; there's no service to sign up for.
- **Agent-agnostic.** One MCP server, any harness, any model. Several agents can share one board.

## Quickstart

Requires Node 20+.

**1. Add the MCP server** to your agent (example for Claude Code; others [below](#setup-by-agent)):

```bash
claude mcp add aglx-design -s user -- npx -y @aglx/design mcp
```

**2. Install the skill** (recommended; it teaches the agent the full loop):

```bash
npx skills add agl-software/aglx-design -g
```

**3. Ask for options:**

> Give me four directions for the landing page hero and let me pick on the design canvas.

The agent creates the variants, opens the canvas in your browser, and waits for you to pick. That's it.

The MCP server works without the skill: it gives the agent the basics when it connects. The skill adds design guidance, multi-step flows, and multi-agent patterns.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/how-it-works-dark.png">
  <img alt="Sequence: the agent binds to the project and creates variants through the aglx-design MCP server; the canvas updates live; you pick, approve, reject, or note; the judgment returns to the agent through await_judgment, and the agent refines the chosen direction" src="docs/images/how-it-works-light.png" width="720">
</picture>

- **Design artifacts** are self-contained HTML pages: disposable sketches, not your production app.
- **Deliverables** are the things you're designing in a project: a landing hero, a sign-up flow, a settings screen. Several can be in progress at once.
- **Variants** are alternative designs for a deliverable, shown side by side so you can compare them.
- **Board** view compares variants; **Focus** view shows one full size with Approve / Reject / Note.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/focus-dark.png">
  <img alt="Focus view: one landing-page variant full size with Approve, Reject, and Note controls" src="docs/images/focus-light.png">
</picture>

- **One canvas per project.** Each repository (and each git worktree) gets its own canvas and its own store in `.aglx-design/`. You register the MCP server once; agents bind to whichever project they're working in.
- **Tab reuse.** `aglx-design open` focuses the canvas tab you already have open instead of opening another.

## Setup by agent

All agents run the same command: `npx -y @aglx/design mcp`.

<details>
<summary><b>Claude Code</b></summary>

```bash
claude mcp add aglx-design -s user -- npx -y @aglx/design mcp
```
</details>

<details>
<summary><b>Cursor</b></summary>

Add to `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "aglx-design": { "command": "npx", "args": ["-y", "@aglx/design", "mcp"] }
  }
}
```
</details>

<details>
<summary><b>Codex</b></summary>

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.aglx-design]
command = "npx"
args = ["-y", "@aglx/design", "mcp"]
```
</details>

<details>
<summary><b>Warp</b></summary>

**Settings → Agents → MCP servers → Add**, then paste:

```json
{
  "aglx-design": { "command": "npx", "args": ["-y", "@aglx/design", "mcp"] }
}
```
</details>

<details>
<summary><b>Other MCP clients</b></summary>

Use stdio transport with command `npx` and arguments `-y @aglx/design mcp`.
</details>

Then install the skill for every agent at once: `npx skills add agl-software/aglx-design -g`.

**Tip:** pin a version (`@aglx/design@0.3.1`) if you don't want updates to arrive automatically.

## Features

### Explore, then refine
Ask for several small variants that differ on one axis (palette, type, density), pick one, then ask for deeper versions of the winner.

### Multi-step deliverables
Plenty of designs are more than one screen. A sign-up flow asks for credentials, then a profile, then an address; a form has empty, error, and success states. AGLX Design treats each of these as a **step** of one deliverable:

1. The agent shows variants for step 1 (*Credentials*). You pick one.
2. It designs step 2 (*Profile*) to match the variant you picked: same type, color, and layout language. You pick again.
3. And so on to the last step. The chain of picks is the deliverable's **path**, a sign-up flow designed as one piece rather than a set of unrelated screens.

The rail shows each deliverable with its steps in order along your path, and which steps still need a pick:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/steps-dark.png">
  <img alt="Sign-up deliverable in the rail: step 1 and step 2 picked, step 3 (Home harbor) waiting for a pick and shown in Focus view" src="docs/images/steps-light.png">
</picture>

Just ask for it: *"Design the three-step sign-up flow: credentials, profile, home harbor. Show me options for each step."* Agents create steps by setting `parentArtifactId` to the variant you picked in the previous step.

### Several agents, one board
Several agents (or models) can each publish one direction into the same set. Tiles show `author` and `model`; the orchestrating agent receives your pick through `judgeSessionId` and waits for everyone with `await_design_set`.

### On-brand previews
Put your design tokens in `.aglx-design/context.css` in your project. It's injected into every artifact, so variants use your colors and type without copying a component library. See [`examples/context.css`](examples/context.css).

### Custom judgments
Artifacts can include their own controls and report back with `window.aglx.judge({ choice: "B", density: "compact" })`.

## CLI

```text
aglx-design mcp                          MCP server on stdio (what agents run)
aglx-design open [--artifact <id>]       Start the canvas if needed; focus an open tab or open one
aglx-design serve [--open]               Run the canvas server in the foreground
aglx-design status                       Project root, health, artifact counts
aglx-design reset                        Clear artifacts and judgments for this project
```

Run without installing: `npx -y @aglx/design <command>`. Commands act on the git root of the current directory; override with `AGLX_DESIGN_PROJECT_ROOT`.

| Environment variable | Purpose |
|---|---|
| `AGLX_DESIGN_PROJECT_ROOT` | Use this project root instead of discovering it |
| `AGLX_DESIGN_SESSION_ID` | Stable agent session id across MCP restarts |

## MCP tools

| Tool | What it does |
|---|---|
| `use_design_project` | Bind the connection to a project (call first, with the agent's working directory) |
| `design_session_info` | Canvas URL, session id, project root |
| `create_design_artifact` | Add an HTML artifact: `set` (deliverable or step name), `parentArtifactId` (makes it a later step), `author`, `model`, `judgeSessionId` |
| `update_design_artifact` | Revise an artifact's HTML, title, set, or attribution |
| `list_design_artifacts` | List artifacts (optionally one set) |
| `remove_design_artifact` | Remove an artifact |
| `await_design_set` | Wait until a set has N artifacts (multi-agent fan-in) |
| `await_judgment` | Wait for your judgment, then return it |
| `get_judgments` | Return pending judgments without waiting |

## Security and privacy

- The canvas server listens on `127.0.0.1` only, and its API requires a per-project token.
- Artifacts run sandboxed: they can't reach the API, your other tabs, or make network requests (except loading `https:` images).
- `.aglx-design/` ignores itself in git, so the token and artifacts aren't committed.
- No telemetry, no accounts. Your designs and judgments stay in your project folder.

Details and how to report a vulnerability: [SECURITY.md](SECURITY.md).

## Why it's built this way

Design decisions are recorded as short ADRs in [`docs/adr/`](docs/adr/), and the project vocabulary (deliverable, step, variant, path, judgment…) is in [`GLOSSARY.md`](GLOSSARY.md). Highlights: the loop is about taste, not handoff ([0001](docs/adr/0001-v1-is-taste-loop.md)); artifacts are disposable, not a live preview of your app ([0002](docs/adr/0002-disposable-design-artifacts.md)); no vendor service in the critical path ([0003](docs/adr/0003-local-open-no-vendor-design-core.md)); one canvas per project ([0004](docs/adr/0004-per-project-canvas.md)).

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup.

## License

[MIT](LICENSE) © AGL Software. AGLX Design is part of the AGLX product line.
