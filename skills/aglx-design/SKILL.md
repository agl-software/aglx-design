---
name: aglx-design
description: Use the AGLX Design harness for UI/UX taste loops. Trigger when the builder wants design options, mockups, layout variants, or visual judgment in a browser canvas independent of the agent harness (Warp, Claude Code, Codex, Cursor).
---

# AGLX Design

You are equipped with the **AGLX Design** design harness: a per-project browser **canvas** for the **taste loop**. Produce disposable **design artifacts** (self-contained HTML); the **builder** judges them in the browser; you continue from that **judgment**.

Read the project `GLOSSARY.md` if present. Do not invent a different vocabulary.

## When to use

- Layout or visual options the builder must see, not only read
- Hi-fi or lo-fi UI exploration before implementation
- Comparing **variants** side by side (separate artifacts or one artifact with clear choices)

Do **not** use this for production app implementation handoff in v1—that is out of scope. After judgment, implement in the real codebase using normal tools if asked.

## One MCP, many projects

Register **aglx-design once** in the agent harness (global MCP config). Do **not** require a per-repo MCP entry.

At the start of every design loop, bind the canvas to the repo you are actually in:

1. Resolve the absolute working directory (shell cwd / project root).
2. Call `use_design_project` with `{ "cwd": "/absolute/path/to/that/repo" }`  
   (or pass the same `cwd` on later tool calls).
3. Each project gets its own project canvas and `.aglx-design/` store.

## Loop

1. `use_design_project` with the agent’s absolute cwd (or `design_session_info` with `cwd`).
2. Note `canvasUrl`; tell the builder to open it if needed  
   (`aglx-design open [--artifact <id>]`, or `npx -y @aglx/design open …`, run from the project directory).
   `open` reuses an already-open canvas tab (jumps it to `--artifact` and asks for attention)
   and only opens a new tab when none is connected. Use it instead of `open <canvasUrl>` so
   the builder doesn't collect duplicate tabs; never pass `--new` unless asked.
3. Author one or more full HTML documents (inline CSS; minimal JS). Prefer distinctive, intentional visual design—not generic AI-slop layouts.
4. `create_design_artifact` for each option (clear `title`, e.g. "Nav — dense" / "Nav — airy"). Prefer including `cwd` if you have not bound yet.
5. `await_judgment` (or poll `get_judgments`) until the builder acts.
6. Interpret the payload (`choice: approve|reject|note|pick`, or custom payload from `window.aglx.judge(...)`) and continue.

## Explore → refine (multi-variant ideation)

Do **not** jump straight to one polished full-page when the builder is still choosing a direction. Match Claude-style ideation boards:

1. **Explore round** — 3–6 small, comparable variants that share one `set` string (e.g. `"Spoke — color directions"`). Same layout skeleton; change only the axis under test (palette, type, density, hero treatment). Keep each artifact short so board tiles stay readable.
2. **Board judgment** — canvas **Board** mode grids variants by `set`. Builder **Pick**s one (payload often `{ choice: "pick", set, title, author, model }`), or Notes what to blend.
3. **Refine round** — new `set` (e.g. `"Spoke — landing v2"`) with 1–3 deeper artifacts on the chosen direction, then Focus + Approve.

Always pass the same `set` on every variant in a round. Distinct titles describe the difference (`Azure + ultraviolet`, not `Option 1`).

## Two production modes (same canvas)

The board does not care *who* authored a tile—only that variants share a `set`. Choose intentionally:

### A. Solo multi-variant (default)

One agent invents N directions and calls `create_design_artifact` N times with the same `set`. Fast, cheap, coherent. Use when exploring color/type/layout axes under one taste.

### B. Swarm multi-agent (optional)

Orchestrator fans out independent children (optionally different models). Each child publishes **one** strong direction into the **same** project canvas and `set`. Builder still sees one Board pane—like four solo tiles, but each tile may be a wholly different concept from a different agent/model.

Orchestrator recipe:

1. `use_design_project` + note your `sessionId` and `canvasUrl` (tell the builder to open the canvas).
2. Pick a shared `set` name and N creative briefs (or “be wildly different”).
3. Spawn children (Warp `run_agents` or equivalent). Each child prompt must include:
   - absolute `cwd` / project root
   - the shared `set`
   - `judgeSessionId: <orchestrator sessionId>` so **Pick** returns to the parent
   - `author: <child name>` and `model: <model id>` for tile labels
   - instruction: one self-contained HTML artifact only; do not await judgment
4. Parent: `await_design_set({ set, count: N })` until tiles land, then `await_judgment`.
5. On `{ choice: "pick", ... }`, refine only the winner (solo or another small swarm).

Children must bind the same project (`use_design_project` / `cwd`). They share the project canvas automatically; they do **not** need separate canvases.

Prefer solo unless the builder asked for independent agents, model bake-offs, or divergent concepts that one agent tends to homogenize.

## Project design context (optional)

If the target project has `.aglx-design/context.css`, the canvas **injects it into every artifact iframe** (tokens, base type, brand colors). Prefer putting shared CSS variables there so variants stay on-brand without copying a full component library into disposable HTML.

Agents should:
1. Check for `.aglx-design/context.css` (and create a minimal token sheet if the repo has a known design system and the file is missing).
2. Still emit self-contained HTML; do not assume build tooling.
3. Prefer CSS variables from context over one-off hex when context exists.

## Artifact rules

- Self-contained HTML document
- No external build step
- Optional `set`: board/group label for side-by-side compare
- Optional `parentArtifactId`: makes this set a later **step** of a deliverable, following the variant picked in the previous step (see below)
- Optional `author` / `model`: shown on board tiles (swarm attribution)
- Optional `judgeSessionId`: who receives Pick/Approve (orchestrator in swarm mode)
- Optional in-artifact controls: `window.aglx.judge({ choice: "A" })` (injected on the canvas)
- Canvas chrome: **Board** (grid by set) and **Focus** (single artifact; Esc / ← Board to return); per-tile Pick / Reject / Note; Focus toolbar Approve / Reject / Note
- Judgment badges (`lastJudgment`) persist on tiles after the agent drains the queue
- Conventions (tokens as CSS variables, type scale) are encouraged; optional `.aglx-design/context.css` is the project hook

## Multi-session

Artifacts record the creating `sessionId`. Judgments go to `judgeSessionId` if set, otherwise the creator session. Swarm mode sets `judgeSessionId` to the orchestrator so children publish and the parent awaits. Other harnesses on the same project share the canvas; judgment queues stay session-scoped.


## Deliverables and steps

A **deliverable** is one thing the project needs designed: "Sign-up", "Landing hero", "Settings". A project can have several in progress; each top-level `set` is one deliverable, listed in the canvas rail.

Many deliverables are more than one screen: a sign-up flow asks for credentials, then a profile, then an address; a form has empty, error, and success states. Each of those is a **step**. Design the steps so the deliverable is one consistent design, not unrelated screens:

1. **Step 1:** variants with `set` = the deliverable name (`"Sign-up"`). `await_judgment` for the pick.
2. **Step 2:** variants with a new `set` named for the step (`"Profile"`) and **`parentArtifactId`** = the id of the **variant picked in step 1**. Carry that variant's visual language forward (type, color, radius, layout); vary only what the step needs.
3. **Step 3 and on:** same pattern, parented to the variant picked in the step before (`"Address"` → picked `"Profile"` variant).

The chain of picks is the deliverable's **path**. The rail shows each deliverable with its steps in order along the picked path. If the builder picks a different variant in an earlier step, steps parented to the old pick stay attached to it; create new steps under the new pick.

Don't create later steps as separate top-level sets; they would show up as unrelated deliverables.
