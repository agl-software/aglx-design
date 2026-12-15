# AGLX Design

Agent-agnostic UI/UX design harness: agents produce disposable design work; a local browser canvas renders it; the human’s taste flows back into the agent turn.

## Language

**AGLX Design**:
The product: a local design harness any coding agent can equip, independent of vendor-specific design products.
_Avoid_: Claude Design, design mode (ambiguous), the design tool

**Taste loop**:
The core interaction: agent shows design options on the canvas → human judges (pick, dismiss, comment) → agent continues with that judgment.
_Avoid_: design session (too broad), chat, review cycle

**Canvas**:
The browser surface where design work is rendered for human judgment, running as a process separate from the agent.
_Avoid_: preview, IDE panel, artifact host

**Design artifact**:
A disposable, self-contained piece of design work shown on the canvas (typically HTML/CSS), not the production app under edit.
_Avoid_: mockup (too narrow), prototype (implies interactivity), page, screen (too UI-specific)

**Agent harness**:
The coding-agent host the human runs (Warp, Claude Code, Codex, Cursor, and similar).
_Avoid_: agent, IDE, tool (overloaded); do not shorten to “harness” alone when design harness is in scope

**Design harness**:
AGLX Design’s runtime + skill taken together—the thing you equip an agent harness with.
_Avoid_: MCP (implementation), plugin, extension

**Builder**:
The human operator of the taste loop: an AGL (or similar) engineer using agents to produce design work.
_Avoid_: user, client, stakeholder, designer (unless they are also the builder)

**Handoff**:
Turning accepted design artifacts into implementation in a real codebase. Out of scope for v1; named so it is not confused with the taste loop.
_Avoid_: export, codegen, implement

**Project**:
The working tree that owns a canvas—normally a git repository root (or a non-git directory treated as its own project). Design work for different projects does not share a canvas.
_Avoid_: workspace (harness-specific), folder, app

**Project canvas**:
The canvas bound to one project: its own local design server and browser surface, independent of other projects’ design work.
_Avoid_: singleton canvas, global canvas, machine canvas

**Judgment**:
A discrete builder action returned to the agent about one or more design artifacts (pick a variant, approve, reject, or a short structured payload from controls the agent embedded).
_Avoid_: feedback (too vague), comment (implies spatial annotation), edit

**Variant**:
One design artifact in a set offered for comparative judgment (e.g. three layout options).
_Avoid_: option, alternative, version (overloaded with file versioning)

**Set** (artifact set / board):
A shared label on related design artifacts so the project canvas can show them as one ideation board (side-by-side tiles) before the builder picks a direction to refine. A top-level set is a deliverable (or its first step); a set with a parent variant is a later step.
_Avoid_: folder, collection, batch (too ops-y); do not confuse with CSS set or mathematical set

**Deliverable**:
One thing the project needs designed, such as a sign-up flow, a landing hero, or a settings screen. A project canvas can hold several deliverables at once; each is listed in the rail.
_Avoid_: page (too narrow), task, ticket

**Step**:
One screen or state within a deliverable (e.g. Credentials → Profile → Address, or empty / error / success). Each step has its own variants and is designed to follow the variant picked in the step before it. A single-screen deliverable has one step.
_Avoid_: subpage, child deliverable, screen (too narrow for states)

**Path**:
The chain of picked variants through a deliverable's steps. The path is the deliverable's design; other variants are alternatives not taken.
_Avoid_: branch (implies git), flow (overloaded with user flows)

**Solo multi-variant**:
One agent session produces several variants into one set for board compare.
_Avoid_: single-agent only (ambiguous), batch generate

**Swarm** (design swarm):
Several agent sessions (often different models or briefs) each publish variants into the same project canvas and set; the builder still judges on one board. Judgments route to the orchestrator via `judgeSessionId`.
_Avoid_: multiplayer edit, parallel implement (handoff), agent team (too vague)

**Project root**:
The directory that identifies a project for canvas binding: git root by default, the working directory if there is no git root, or an explicit override when a finer boundary is needed (e.g. a package inside a monorepo).
_Avoid_: cwd (may be nested), workspace root (ambiguous across harnesses)

**Design store**:
Project-local on-disk state for the project canvas (artifacts, session metadata), kept under `.aglx-design/` in the project root.
_Avoid_: cache, database, sidecar dir

**Agent session**:
One continuous agent run attached to a project canvas. Artifacts and judgments are tagged to the session that created or awaited them so multiple harnesses on one project do not steal each other's judgments.
_Avoid_: conversation, thread, chat

**Design CLI**:
The single command-line entrypoint (`aglx-design`) that starts MCP, serves the project canvas, and opens the browser. Install channels all expose this CLI.
_Avoid_: binary (implementation), npm package (one channel only)
